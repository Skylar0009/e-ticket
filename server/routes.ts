import type { Express } from "express";
import { createServer, type Server } from "http";
import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from "@google/generative-ai";
import { db } from "./db";
import { challans, insertVehicleSchema } from "../shared/schema";
import { eq } from "drizzle-orm";
import { registerDatabaseRoutes } from "./database-routes";
import swaggerUi from "swagger-ui-express";
import { specs } from "./swagger";
import { storage } from "./storage";
import { registerAuthRoutes, authenticateJWT } from "./auth";
import {
  verifyVehicleAccess,
  checkVehicleExists,
} from "./vehicle-verification";
import {
  ChatVehicleHandler,
  VEHICLE_VERIFICATION_PROMPT,
} from "./chat-vehicle-handler";
import {
  getHumanizedSystemPrompt,
  getChallanStatusPrompt,
  getPaymentValidationMessage,
  getDisputeValidationMessage,
  getConversationalResponse,
} from "./humanized-prompts";

// Initialize Gemini AI
const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

// Vehicle access control helper function
async function checkVehicleAccessControl(
  userCnic: string,
  userId: number,
  vehicleNumber: string,
) {
  try {
    // Step 1: Check CNIC ownership
    const ownerCnic = await storage.getVehicleOwnerCnic(vehicleNumber);
    if (!ownerCnic || ownerCnic !== userCnic) {
      return {
        authorized: false,
        reason: "cnic_mismatch",
        message:
          "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it is confidential.",
      };
    }

    // Step 2: Check if vehicle is in user's registered list
    const userVehicles = await storage.getUserVehicles(userId);
    const isInVehicleList = userVehicles.some(
      (v) =>
        v.registrationNumber.trim().toUpperCase() ===
        vehicleNumber.trim().toUpperCase(),
    );

    if (!isInVehicleList) {
      return {
        authorized: false,
        reason: "not_in_list",
        message:
          "I can only provide challan information for vehicles that are registered in your account. If you own this vehicle, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle.",
      };
    }

    // Both conditions met - access granted
    return {
      authorized: true,
      reason: "access_granted",
      message: null,
    };
  } catch (error) {
    console.error("Error in vehicle access control:", error);
    return {
      authorized: false,
      reason: "error",
      message:
        "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it is confidential.",
    };
  }
}

// Vehicle number detection helper
function extractVehicleNumbers(text: string): string[] {
  const vehiclePattern = /\b[A-Z]{2,3}\s?\d{3,4}\b/g;
  return text.match(vehiclePattern) || [];
}

// Challan number detection helper
function extractChallanNumbers(text: string): string[] {
  const challanPattern = /\b\d{8,10}\b/g;
  return text.match(challanPattern) || [];
}

// Enhanced language detection with strict rules
function detectLanguage(text: string): "english" | "urdu" | "roman_urdu" {
  const cleanText = text.trim().toLowerCase();

  // Priority 1: Check for Urdu script characters (Unicode range for Arabic/Urdu)
  if (/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text)) {
    return "urdu";
  }

  // Priority 2: Enhanced Roman Urdu detection with more comprehensive indicators
  const romanUrduIndicators = [
    // Common Roman Urdu words
    "aap",
    "main",
    "kya",
    "hai",
    "hain",
    "karna",
    "chahta",
    "chahte",
    "hun",
    "hoon",
    "karo",
    "ke",
    "ki",
    "ka",
    "se",
    "mein",
    "me",
    "aur",
    "yeh",
    "woh",
    "is",
    "us",
    "jo",
    "jis",
    // Common phrases
    "kaise",
    "kaise hai",
    "theek hai",
    "nahi",
    "nahin",
    "bilkul",
    "zaroor",
    "shukriya",
    "shukria",
    "batao",
    "bataye",
    "dekho",
    "dekhen",
    "samjha",
    "samjhe",
    "gaya",
    "gayi",
    "tha",
    "thi",
    // Traffic/vehicle related Roman Urdu
    "gaari",
    "gari",
    "challan",
    "jurmana",
    "paisa",
    "rupay",
    "ada",
    "bharna",
    "dispute",
    "etraaz",
    "galat",
    "sahi",
    "theek",
    "problem",
    "masla",
    "help",
    "madad",
    "kaam",
    "baat",
  ];

  // Count Roman Urdu indicators vs English words
  const romanUrduMatches = romanUrduIndicators.filter((indicator) =>
    cleanText.includes(indicator.toLowerCase()),
  ).length;

  // Enhanced English detection
  const englishIndicators = [
    "the",
    "and",
    "for",
    "are",
    "but",
    "not",
    "you",
    "all",
    "can",
    "had",
    "her",
    "was",
    "one",
    "our",
    "have",
    "this",
    "will",
    "been",
    "call",
    "who",
    "did",
    "get",
    "may",
    "him",
    "old",
    "see",
    "now",
    "way",
    "could",
    "people",
    "than",
    "first",
    "been",
    "call",
    "who",
    "oil",
    "sit",
    "now",
    "find",
    "long",
    "down",
    "day",
    "did",
    "get",
    "come",
    "made",
    "may",
    "part",
    "want",
    "raise",
    "dispute",
    "payment",
    "fine",
    "vehicle",
    "challan",
    "help",
    "please",
    "thank",
    "thanks",
    "sorry",
  ];

  const englishMatches = englishIndicators.filter((indicator) =>
    cleanText.includes(indicator.toLowerCase()),
  ).length;

  // Decision logic with bias towards English for mixed content
  if (romanUrduMatches > 0 && romanUrduMatches >= englishMatches) {
    return "roman_urdu";
  }

  // Default to English for pure English text, numbers, vehicle numbers, etc.
  return "english";
}

// AI-powered dispute reason validation function
async function validateDisputeReason(
  reason: string,
  challan: any,
): Promise<boolean> {
  if (!genAI) {
    // Basic validation when no AI available
    const reasonLower = reason.toLowerCase();
    const validIndicators = [
      "was not",
      "wasn't",
      "incorrect",
      "wrong",
      "false",
      "mistake",
      "error",
      "not guilty",
      "not my fault",
      "emergency",
      "medical",
      "stolen",
      "borrowed",
      "speed limit",
      "max speed",
      "technical",
      "camera",
      "malfunction",
    ];
    return (
      validIndicators.some((indicator) => reasonLower.includes(indicator)) &&
      reason.length > 15
    );
  }

  try {
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      generationConfig: {
        temperature: 0.3,
        topP: 0.7,
        topK: 20,
        maxOutputTokens: 100,
        responseMimeType: "text/plain",
      },
    });
    const validationPrompt = `
You are validating a dispute reason for a traffic challan. Determine if the reason is valid and relevant.

Challan Details:
- Violation: ${challan.violationType}
- Fine: PKR ${challan.penalty}
- Vehicle: ${challan.vehicleNumber}
- Location: ${challan.placeOfViolation}

User's Dispute Reason: "${reason}"

A valid reason should:
1. Be specific and relevant to the violation type
2. Provide a clear explanation of why the challan is disputed
3. Not be vague or unrelated (like "I didn't do it" or "This is wrong")
4. Show genuine grounds for dispute (technical issues, emergency situations, incorrect details, etc.)

For violation type "${challan.violationType}":

Examples of VALID reasons:
- For Over Speeding: "I was not overspeeding, my vehicle's maximum speed is 60km/h" or "This was a medical emergency"
- For Red Light Violation: "The light was yellow when I crossed" or "Emergency situation, had to rush to hospital"
- For Wrong Lane: "I was avoiding an accident" or "Road construction forced lane change"

Examples of INVALID reasons (regardless of violation type):
- "I don't agree"
- "This is wrong"
- "I didn't do it"
- "It's not fair"
- Reasons that don't match the violation type (e.g., saying "didn't run red light" for speeding violation)

Respond with only "VALID" or "INVALID".
`;

    const result = await model.generateContent(validationPrompt);
    const response = result.response.text().trim().toUpperCase();
    return response.includes("VALID");
  } catch (error) {
    console.error("Error validating dispute reason:", error);
    // Enhanced fallback validation with violation type matching
    const reasonLower = reason.toLowerCase();
    const violationType = challan.violationType.toLowerCase();

    // Check for vague responses
    const vaguePhrases = [
      "wrong",
      "incorrect",
      "not fair",
      "i didn't do it",
      "this is wrong",
      "i don't agree",
    ];
    if (
      vaguePhrases.some((phrase) => reasonLower.includes(phrase)) &&
      reason.length < 30
    ) {
      return false;
    }

    // Check for violation type mismatch
    if (
      violationType.includes("speeding") &&
      reasonLower.includes("red light")
    ) {
      return false;
    }
    if (
      violationType.includes("red light") &&
      reasonLower.includes("speeding")
    ) {
      return false;
    }

    // Valid if reason is detailed enough and matches context
    return reason.length > 20;
  }
}

// Helper function to get challan data from PostgreSQL - UPDATED WITH DEBUG LOGGING
async function getChallanByVehicleNumber(vehicleNumber: string) {
  try {
    const cleanVehicle = vehicleNumber.trim().toUpperCase();
    console.log(`🔍 Database query for: "${cleanVehicle}"`);

    // First, let's see what vehicle numbers exist in the database
    const allVehicles = await db
      .select({ vehicleNumber: challans.vehicleNumber })
      .from(challans);
    console.log(
      "📋 All vehicles in database:",
      allVehicles.map((v) => v.vehicleNumber),
    );

    // Try exact match first
    let [challan] = await db
      .select()
      .from(challans)
      .where(eq(challans.vehicleNumber, cleanVehicle));

    // If no exact match, try flexible matching (remove spaces and compare)
    if (!challan) {
      const cleanSearch = cleanVehicle.replace(/\s+/g, "");
      console.log(`🔍 Trying flexible search for: "${cleanSearch}"`);

      const allChallans = await db.select().from(challans);

      const foundChallan = allChallans.find(
        (c) =>
          c.vehicleNumber.replace(/\s+/g, "").toUpperCase() === cleanSearch,
      );
      if (foundChallan) {
        challan = foundChallan;
      }
    }

    if (challan) {
      console.log(`✅ Database found challan for "${cleanVehicle}":`, {
        vehicleNumber: challan.vehicleNumber,
        challanNo: challan.challanNo,
        violationType: challan.violationType,
      });

      return {
        vehicleNumber: challan.vehicleNumber,
        challanNumber: challan.challanNo,
        violationType: challan.violationType,
        fineAmount: `Rs. ${challan.penalty}`,
        location: challan.placeOfViolation,
        dateTime: challan.offenseTime,
        status: challan.paid ? "Paid" : "Unpaid",
        owner: challan.owner,
        make: challan.make,
        year: challan.year,
        dueDate: challan.dueDate,
        evidenceAvailable: true,
      };
    } else {
      console.log(`❌ No challan found in database for "${cleanVehicle}"`);
    }
    return null;
  } catch (error) {
    console.error("❌ Error fetching challan data from PostgreSQL:", error);
    return null;
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Register authentication routes
  registerAuthRoutes(app);

  // Vehicle management routes - JWT protected
  app.get("/api/vehicles", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      console.log(
        `🚗 Fetching vehicles for user ID: ${user.id}, CNIC: ${user.cnic}`,
      );
      const vehicles = await storage.getUserVehicles(user.id);
      console.log(
        `📋 Found ${vehicles.length} vehicles for user ${user.id}:`,
        vehicles.map((v) => v.registrationNumber),
      );
      res.json(vehicles);
    } catch (error) {
      console.error("Error getting vehicles:", error);
      res.status(500).json({ error: "Failed to get vehicles" });
    }
  });

  app.post("/api/vehicles", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;

      // Check if user already has 5 vehicles
      const vehicleCount = await storage.getVehicleCount(user.id);
      if (vehicleCount >= 5) {
        return res
          .status(400)
          .json({ error: "Cannot add more than 5 vehicles" });
      }

      // Validate request body
      const validatedData = insertVehicleSchema.parse({
        ...req.body,
        userId: user.id,
      });

      const newVehicle = await storage.addVehicle(validatedData);
      res.json(newVehicle);
    } catch (error: any) {
      console.error("Error adding vehicle:", error);
      if (error.name === "ZodError") {
        return res
          .status(400)
          .json({ error: "Invalid vehicle data", details: error.errors });
      }
      res.status(500).json({ error: "Failed to add vehicle" });
    }
  });

  app.delete(
    "/api/vehicles/:registrationNumber",
    authenticateJWT,
    async (req, res) => {
      try {
        const user = (req as any).user;
        const { registrationNumber } = req.params;

        const deleted = await storage.deleteVehicle(
          user.id,
          registrationNumber,
        );
        if (!deleted) {
          return res.status(404).json({ error: "Vehicle not found" });
        }

        res.json({ success: true, message: "Vehicle deleted successfully" });
      } catch (error) {
        console.error("Error deleting vehicle:", error);
        res.status(500).json({ error: "Failed to delete vehicle" });
      }
    },
  );

  // New endpoint for dynamic vehicle ownership checking
  app.post(
    "/api/check-vehicle-ownership",
    authenticateJWT,
    async (req, res) => {
      try {
        const { vehicleNumber } = req.body;
        const user = (req as any).user;

        if (!vehicleNumber) {
          return res.status(400).json({ error: "Vehicle number is required" });
        }

        // Check if vehicle exists and get owner CNIC
        const ownerCnic = await storage.getVehicleOwnerCnic(vehicleNumber);
        const isOwned = ownerCnic === user.cnic;
        const exists = !!ownerCnic; // If we got a CNIC, vehicle exists

        console.log(`🔍 Vehicle ownership check for ${vehicleNumber}:`, {
          userCnic: user.cnic,
          ownerCnic,
          isOwned,
          exists,
        });

        res.json({
          vehicleNumber,
          isOwned,
          exists,
          message: isOwned
            ? "Vehicle owned by user"
            : "Vehicle not owned by user or does not exist",
        });
      } catch (error) {
        console.error("Error checking vehicle ownership:", error);
        res.status(500).json({ error: "Failed to check vehicle ownership" });
      }
    },
  );

  // Chat endpoint with streaming support - FIXED VEHICLE ACCESS CONTROL
  app.post("/api/chat", authenticateJWT, async (req, res) => {
    try {
      const {
        message,
        vehicleNumber,
        vehicleNumbers,
        vehicleChallans,
        allVehicleData,
        history,
      } = req.body;
      const user = (req as any).user;

      if (!message) {
        return res.status(400).json({ error: "Message is required" });
      }

      // Set up streaming headers
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "Cache-Control");

      // CRITICAL: Vehicle number and challan number detection
      const detectedVehicles = extractVehicleNumbers(message);
      const detectedChallans = extractChallanNumbers(message);

      console.log(`🔍 Detection Results:`, {
        message: message.substring(0, 100),
        detectedVehicles,
        detectedChallans,
        currentVehicle: vehicleNumber,
      });

      // Check if user mentioned any vehicle numbers or challan numbers directly
      let unauthorizedAccessDetected = false;
      let unauthorizedMessage = "";

      // Check vehicle numbers
      if (detectedVehicles.length > 0) {
        for (const detected of detectedVehicles) {
          // Skip if it's the same as current vehicle
          if (
            vehicleNumber &&
            detected.trim().toUpperCase() === vehicleNumber.trim().toUpperCase()
          ) {
            continue;
          }

          console.log(`🔒 Checking access for detected vehicle: ${detected}`);

          // Run immediate two-step verification
          const accessCheck = await checkVehicleAccessControl(
            user.cnic,
            user.id,
            detected,
          );

          if (!accessCheck.authorized) {
            unauthorizedAccessDetected = true;
            unauthorizedMessage = accessCheck.message!;
            console.log(
              `🚫 Access denied for vehicle ${detected}: ${accessCheck.reason}`,
            );
            break;
          } else {
            console.log(`✅ Access granted for vehicle ${detected}`);
          }
        }
      }

      // Check challan numbers if no vehicle violation found
      if (!unauthorizedAccessDetected && detectedChallans.length > 0) {
        for (const challanNo of detectedChallans) {
          console.log(`🔒 Checking access for detected challan: ${challanNo}`);

          // If we have a current vehicle, verify challan belongs to it and user
          if (vehicleNumber) {
            const { verifyChallanAccess } = await import(
              "./vehicle-verification"
            );
            const challanCheck = await verifyChallanAccess(
              user.cnic,
              vehicleNumber,
              challanNo,
            );

            if (!challanCheck.authorized) {
              unauthorizedAccessDetected = true;
              unauthorizedMessage = challanCheck.message!;
              console.log(
                `🚫 Access denied for challan ${challanNo}: ${challanCheck.debug?.reason}`,
              );
              break;
            } else {
              console.log(`✅ Access granted for challan ${challanNo}`);
            }
          } else {
            // If no current vehicle, check if user owns any vehicle with this challan number
            console.log(
              `🔍 No vehicle context, checking if user owns challan ${challanNo}`,
            );

            // Get the challan by number and check CNIC ownership
            const challanOwnership =
              await storage.getChallanByNumber(challanNo);

            if (!challanOwnership) {
              unauthorizedAccessDetected = true;
              unauthorizedMessage =
                "Due to privacy and security policies I cannot display challan information for the specified challan number, because it's confidential.";
              console.log(
                `🚫 Access denied for challan ${challanNo}: challan not found`,
              );
              break;
            }

            // Check if user's CNIC matches the challan owner's CNIC
            if (challanOwnership.cnic !== user.cnic) {
              unauthorizedAccessDetected = true;
              unauthorizedMessage =
                "Due to privacy and security policies I cannot display challan information for the specified challan number, because it's confidential.";
              console.log(
                `🚫 Access denied for challan ${challanNo}: CNIC mismatch - User: ${user.cnic}, Owner: ${challanOwnership.cnic}`,
              );
              break;
            }

            // Check if the vehicle is in user's registered list
            const userVehicles = await storage.getUserVehicles(user.id);
            const isVehicleRegistered = userVehicles.some(
              (v) =>
                v.registrationNumber.trim().toUpperCase() ===
                challanOwnership.vehicleNumber.trim().toUpperCase(),
            );

            if (!isVehicleRegistered) {
              unauthorizedAccessDetected = true;
              unauthorizedMessage =
                "I can only provide challan information for vehicles that are registered in your account. If you own this vehicle, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle.";
              console.log(
                `🚫 Access denied for challan ${challanNo}: vehicle ${challanOwnership.vehicleNumber} not in user's registered list`,
              );
              break;
            }

            console.log(
              `✅ Access granted for challan ${challanNo} - Vehicle: ${challanOwnership.vehicleNumber}`,
            );
          }
        }
      }

      // If unauthorized access detected, immediately block and return security message
      if (unauthorizedAccessDetected) {
        const userLanguage = detectLanguage(message);
        console.log(
          `🔒 Unauthorized access - Language: ${userLanguage}, Original message: "${message.substring(0, 50)}"`,
        );
        let securityMessage = unauthorizedMessage;

        // Translate security message based on detected language
        if (userLanguage === "urdu") {
          securityMessage =
            "پرائیویسی اور سیکیورٹی پالیسیوں کی وجہ سے میں مخصوص گاڑی یا چالان نمبر کی معلومات دکھا نہیں سکتا، کیونکہ یہ خفیہ ہے۔";
        } else if (userLanguage === "roman_urdu") {
          securityMessage =
            "Privacy aur security policies ki wajah se main specified vehicle ya challan number ki information display nahi kar sakta, kyunke ye confidential hai.";
        }

        console.log(
          `🔒 Security response in ${userLanguage}: "${securityMessage.substring(0, 50)}"`,
        );

        res.write(
          `data: ${JSON.stringify({ chunk: securityMessage, done: true, fullResponse: securityMessage })}\n\n`,
        );
        res.end();
        return;
      }

      // Build context data for vehicle challans (support both single and multiple vehicles)
      let contextData = "";
      const currentVehicles =
        vehicleNumbers || (vehicleNumber ? [vehicleNumber] : []);
      let currentChallans = vehicleChallans || [];

      // If no challans provided but we have vehicles, fetch them with proper CNIC verification
      if (currentVehicles.length > 0 && currentChallans.length === 0) {
        console.log(
          `🔍 No challans provided, fetching for vehicles: ${currentVehicles.join(", ")} with user CNIC: ${user.cnic}`,
        );

        try {
          const allVehicleChallans = [];
          for (const vehicle of currentVehicles) {
            // Verify access before fetching challans
            const accessCheck = await checkVehicleAccessControl(
              user.cnic,
              user.id,
              vehicle,
            );
            if (accessCheck.authorized) {
              const vehicleChallans =
                await storage.getChallansByVehicleNumber(vehicle);
              // Filter by user CNIC for additional security
              const authorizedChallans = vehicleChallans.filter(
                (challan) => challan.cnic === user.cnic,
              );
              allVehicleChallans.push(...authorizedChallans);
            } else {
              console.log(`🚫 Skipping unauthorized vehicle: ${vehicle}`);
            }
          }
          currentChallans = allVehicleChallans;
          console.log(
            `✅ Fetched ${currentChallans.length} authorized challans for user ${user.cnic}`,
          );
        } catch (error) {
          console.error("Error fetching challans in chat:", error);
        }
      }

      if (currentVehicles.length > 0) {
        if (currentVehicles.length === 1) {
          contextData = `Current Vehicle: ${currentVehicles[0]}\n`;
        } else {
          contextData = `Current Vehicles: ${currentVehicles.join(", ")} (${currentVehicles.length} vehicles selected)\n`;
        }

        contextData += `Total Challans: ${currentChallans.length}\n\n`;

        if (allVehicleData && allVehicleData.length > 0) {
          // Detailed breakdown by vehicle with access verification
          allVehicleData.forEach((vehicleData: any, vehicleIndex: number) => {
            if (
              vehicleData &&
              vehicleData.challans &&
              vehicleData.challans.length > 0
            ) {
              contextData += `=== ${vehicleData.vehicleNumber} ===\n`;
              contextData += `Vehicle Challans: ${vehicleData.challans.length}\n`;

              vehicleData.challans.forEach((challan: any, index: number) => {
                contextData += `Challan ${index + 1} (${vehicleData.vehicleNumber}):\n`;
                contextData += `- Challan No: ${challan.challanNo}\n`;
                contextData += `- Violation: ${challan.violationType}\n`;
                contextData += `- Fine Amount: PKR ${challan.penalty}\n`;
                contextData += `- Location: ${challan.placeOfViolation}\n`;
                contextData += `- Date: ${challan.dueDate}\n`;
                contextData += `- Status: ${challan.paid ? "PAID" : "UNPAID"}\n`;
                contextData += `- Owner: ${challan.owner}\n`;
                contextData += `- Vehicle: ${challan.make} ${challan.year}\n\n`;
              });
            } else {
              contextData += `=== ${vehicleData?.vehicleNumber || currentVehicles[vehicleIndex]} ===\n`;
              contextData += `No challans found for this vehicle\n\n`;
            }
          });
        } else if (currentChallans.length > 0) {
          // Use the fetched challans with CNIC verification
          currentChallans.forEach((challan: any, index: number) => {
            contextData += `Challan ${index + 1}:\n`;
            contextData += `- Vehicle: ${challan.vehicleNumber}\n`;
            contextData += `- Challan No: ${challan.challanNo}\n`;
            contextData += `- Violation: ${challan.violationType}\n`;
            contextData += `- Fine Amount: PKR ${challan.penalty}\n`;
            contextData += `- Location: ${challan.placeOfViolation}\n`;
            contextData += `- Date: ${challan.dueDate}\n`;
            contextData += `- Status: ${challan.paid ? "Paid" : "Unpaid"}\n`;
            contextData += `- Owner: ${challan.owner}\n`;
            contextData += `- Vehicle: ${challan.make} ${challan.year}\n\n`;
          });
        } else {
          contextData += `No challans found for the selected vehicle(s)\n\n`;
        }
      }

      if (genAI) {
        try {
          // Get system prompt from database - this is the ONLY source of AI behavior
          const systemPrompt = await storage.getSystemPrompt();
          console.log(
            "Using system prompt from database:",
            systemPrompt.substring(0, 100) + "...",
          );

          // ULTRA-ENHANCED Gemini model configuration with maximum hyperparameter variety for humanized responses
          const getRandomConfig = () => {
            // EXPANDED temperature range for maximum creativity and variety (0.6-1.2 range)
            const temperature = Math.random() * 0.6 + 0.6; // 0.6 to 1.2 for more diversity

            // WIDER topP range for nucleus sampling diversity
            const topP = Math.random() * 0.25 + 0.75; // 0.75 to 1.0 for broader token selection

            // LARGER topK range for token selection variety
            const topK = Math.floor(Math.random() * 40) + 20; // 20 to 60 for more choice diversity

            // DYNAMIC max tokens with conversation-aware scaling
            const baseTokens = 1200;
            const variableTokens = Math.floor(Math.random() * 1800) + 800; // 800-2600 range
            const maxTokens = baseTokens + variableTokens; // 2000 to 3800 total

            // RANDOMIZED candidate count for more response variety
            const candidateCount =
              Math.random() > 0.5 ? 1 : Math.floor(Math.random() * 3) + 1; // 1-4 candidates

            return {
              temperature: Math.round(temperature * 100) / 100,
              topP: Math.round(topP * 100) / 100,
              topK,
              maxOutputTokens: maxTokens,
              candidateCount,
              responseMimeType: "text/plain",
            };
          };

          const modelConfigs = [
            {
              name: "gemini-2.5-flash",
              config: getRandomConfig(),
            },
            {
              name: "gemini-1.5-flash",
              config: getRandomConfig(),
            },
            {
              name: "gemini-1.5-pro",
              config: getRandomConfig(),
            },
          ];

          let model;
          let modelUsed = "";
          let modelConfig;

          for (const { name, config } of modelConfigs) {
            try {
              model = genAI.getGenerativeModel({
                model: name,
                generationConfig: config,
                safetySettings: [
                  {
                    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                  },
                  {
                    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                  },
                  {
                    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                  },
                  {
                    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                    threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
                  },
                ],
              });
              modelUsed = name;
              modelConfig = config;
              console.log(
                `✅ Using ${name} with ULTRA-DYNAMIC hyperparameters:`,
                {
                  temperature: config.temperature,
                  topP: config.topP,
                  topK: config.topK,
                  maxTokens: config.maxOutputTokens,
                  candidateCount: config.candidateCount || 1,
                },
              );
              console.log(
                `🎯 Response creativity level: ${config.temperature > 1.0 ? "MAXIMUM" : config.temperature > 0.85 ? "HIGH" : config.temperature > 0.7 ? "MEDIUM" : "STANDARD"}`,
              );
              console.log(
                `🎨 Conversation variety: ${config.topP > 0.9 ? "ULTRA-DIVERSE" : config.topP > 0.8 ? "HIGHLY-VARIED" : "VARIED"}`,
              );
              break;
            } catch (modelError) {
              console.log(`Model ${name} not available, trying next...`);
              continue;
            }
          }

          if (!model) {
            throw new Error("No available Gemini models");
          }

          // === COMPLETELY SEPARATE DISPUTE AND PAYMENT WORKFLOWS ===
          let paymentProcessedInThisRequest = false;
          let disputeSubmittedInThisRequest = false;

          if (currentChallans && currentChallans.length > 0) {
            const messageText = message.trim().toLowerCase();

            // === DISPUTE WORKFLOW DETECTION ===
            const disputeKeywords = [
              "dispute",
              "aetraz",
              "اعتراض",
              "etraaz",
              "galat",
              "غلط",
              "emergency",
              "injustice",
            ];
            const hasDisputeKeyword = disputeKeywords.some((keyword) =>
              messageText.includes(keyword),
            );

            const recentMessages = history ? history.slice(-3) : [];
            const hasDisputeContext = recentMessages.some(
              (msg: any) =>
                !msg.isUser &&
                (msg.content.toLowerCase().includes("dispute summary") ||
                  msg.content.toLowerCase().includes("submit this dispute") ||
                  msg.content.toLowerCase().includes("dispute for review") ||
                  msg.content.toLowerCase().includes("specific reason") ||
                  (msg.content.toLowerCase().includes("emergency") &&
                    msg.content.toLowerCase().includes("reason"))),
            );

            // === PAYMENT WORKFLOW DETECTION ===
            const paymentKeywords = [
              "pay",
              "payment",
              "ادا",
              "ada",
              "paisa",
              "paise",
              "jazzcash",
              "easypaisa",
              "card",
            ];
            const hasPaymentKeyword = paymentKeywords.some((keyword) =>
              messageText.includes(keyword),
            );

            const hasPaymentContext = recentMessages.some(
              (msg: any) =>
                !msg.isUser &&
                (msg.content.toLowerCase().includes("payment method") ||
                  msg.content.toLowerCase().includes("jazzcash") ||
                  msg.content.toLowerCase().includes("easypaisa") ||
                  msg.content.toLowerCase().includes("credit card") ||
                  msg.content.toLowerCase().includes("mobile number") ||
                  msg.content.toLowerCase().includes("proceed with payment")),
            );

            // Process each challan independently
            for (const challan of currentChallans) {
              // === DISPUTE SUBMISSION PROCESSING ===
              if (
                (hasDisputeKeyword || hasDisputeContext) &&
                !challan.disputeRaised &&
                !challan.paid
              ) {
                const disputeConfirmations =
                  /^(yes|submit|confirm|اس|han|haan)$/i.test(message.trim());

                if (disputeConfirmations && hasDisputeContext) {
                  try {
                    console.log(
                      `🚨 Processing DISPUTE confirmation for challan ID ${challan.id}`,
                    );

                    let disputeReason = "User confirmed dispute via chat";
                    const reasonMessage = recentMessages.find(
                      (msg: any) =>
                        msg.isUser &&
                        ![
                          "yes",
                          "submit",
                          "confirm",
                          "اس",
                          "han",
                          "haan",
                        ].includes(msg.content.toLowerCase().trim()),
                    );
                    if (reasonMessage) {
                      disputeReason = reasonMessage.content;
                    }

                    const updatedChallan = await storage.raiseChallanDispute(
                      challan.id,
                      disputeReason,
                    );
                    if (updatedChallan) {
                      challan.disputeRaised = true;
                      challan.disputeStatus = "Pending";
                      challan.disputeDate = updatedChallan.disputeDate;
                      disputeSubmittedInThisRequest = true;

                      console.log(
                        `✅ DISPUTE submitted successfully for challan ${challan.id}`,
                      );
                    }
                  } catch (error) {
                    console.error("Error submitting dispute:", error);
                  }
                  continue;
                }
              }

              // === PAYMENT PROCESSING ===
              if (
                (hasPaymentKeyword || hasPaymentContext) &&
                !challan.paid &&
                !challan.disputeRaised
              ) {
                const paymentConfirmations =
                  /^(yes|proceed|confirm|pay|submit)$/i.test(message.trim());

                const phoneNumberPattern = /^03\d{9}$/;
                const cardNumberPattern = /^\d{16}$/;
                const cvvPattern = /^\d{3}$/;
                const expiryPattern = /^(0[1-9]|1[0-2])\/\d{2}$/;

                if (phoneNumberPattern.test(message.trim())) {
                  console.log(
                    `📱 Valid phone number detected for payment: ${message.trim()}`,
                  );
                  continue;
                }

                if (cardNumberPattern.test(message.trim())) {
                  console.log(
                    `💳 Valid card number detected for payment: ${message.trim()}`,
                  );
                  continue;
                }

                if (
                  cvvPattern.test(message.trim()) ||
                  expiryPattern.test(message.trim())
                ) {
                  console.log(`🔒 Payment details detected: ${message.trim()}`);
                  continue;
                }

                if (paymentConfirmations && hasPaymentContext) {
                  try {
                    console.log(
                      `💰 Processing PAYMENT confirmation for challan ID ${challan.id}`,
                    );

                    const updatedChallan = await storage.updateChallanPayment(
                      challan.id,
                      true,
                    );
                    if (updatedChallan) {
                      challan.paid = true;
                      paymentProcessedInThisRequest = true;

                      console.log(
                        `✅ PAYMENT processed successfully for challan ${challan.id}`,
                      );
                    }
                  } catch (error) {
                    console.error("Error processing payment:", error);
                  }
                  continue;
                }
              }

              // === BLOCK PAYMENT IF DISPUTE IS ACTIVE ===
              if (
                (hasPaymentKeyword || hasPaymentContext) &&
                challan.disputeRaised
              ) {
                console.log(
                  `🚫 PAYMENT blocked - dispute is active for challan ${challan.id}`,
                );
                continue;
              }

              // === BLOCK DISPUTE IF PAYMENT IS MADE ===
              if ((hasDisputeKeyword || hasDisputeContext) && challan.paid) {
                console.log(
                  `🚫 DISPUTE blocked - challan ${challan.id} is already paid`,
                );
                continue;
              }
            }
          }

          // Build conversation context using ONLY the database system prompt with IMMEDIATE user context integration
          let conversationContext = systemPrompt + "\n\n";

          // IMMEDIATE USER CONTEXT INTEGRATION - Build rich user profile from the start
          let userContextSummary = `
🔥 IMMEDIATE USER CONTEXT (USE THIS FROM FIRST RESPONSE):

USER PROFILE:
- CNIC: ${user.cnic}
- User ID: ${user.id}
- Full Name: ${user.fullName || 'Not provided'}
- Phone: ${user.phoneNumber || 'Not provided'}

VEHICLE OWNERSHIP SUMMARY:
`;

          // Get user's vehicle summary for immediate context
          try {
            const userVehicles = await storage.getUserVehicles(user.id);
            if (userVehicles.length > 0) {
              userContextSummary += `- Owns ${userVehicles.length} registered vehicle(s): ${userVehicles.map(v => v.registrationNumber).join(', ')}\n`;

              // Get quick challan summary for all vehicles
              let totalChallans = 0;
              let unpaidChallans = 0;
              let disputedChallans = 0;

              for (const vehicle of userVehicles) {
                try {
                  const vehicleChallans = await storage.getChallansByVehicleNumber(vehicle.registrationNumber);
                  const userChallans = vehicleChallans.filter(c => c.cnic === user.cnic);
                  totalChallans += userChallans.length;
                  unpaidChallans += userChallans.filter(c => !c.paid && !c.disputeRaised).length;
                  disputedChallans += userChallans.filter(c => c.disputeRaised).length;
                } catch (e) {
                  console.log(`Skipping challan fetch for ${vehicle.registrationNumber}`);
                }
              }

              userContextSummary += `- Total challans across all vehicles: ${totalChallans}\n`;
              userContextSummary += `- Unpaid challans: ${unpaidChallans}\n`;
              userContextSummary += `- Active disputes: ${disputedChallans}\n`;

              if (unpaidChallans > 0) {
                userContextSummary += `⚠️ PRIORITY: User has ${unpaidChallans} unpaid challan(s) that need attention\n`;
              }
              if (disputedChallans > 0) {
                userContextSummary += `📋 NOTE: User has ${disputedChallans} active dispute(s) in progress\n`;
              }
            } else {
              userContextSummary += `- No vehicles registered yet (guide them to add vehicles if they mention any)\n`;
            }
          } catch (error) {
            userContextSummary += `- Vehicle data temporarily unavailable\n`;
          }

          const userName = user.fullName || 'there';
          const primaryVehicle = currentVehicles.length > 0 ? currentVehicles[0] : 'vehicle';
          const totalAmount = currentChallans.reduce((sum: number, challan: any) => sum + challan.penalty, 0);
          const currentUnpaidChallans = currentChallans.filter((c: any) => !c.paid && !c.disputeRaised).length;

          userContextSummary += currentUnpaidChallans > 0 ?
            `Hi ${userName}! I can see your ${primaryVehicle} has an unpaid fine of PKR ${totalAmount}. Want to take care of that?` : `All your fines are paid up! Is this about a new challan?`;

          conversationContext += userContextSummary;

          // Enhanced response variety instructions with IMMEDIATE personalization
          const responseVarietyPrompt = `
🎯 IMMEDIATE PERSONALIZATION REQUIREMENTS:

FROM FIRST MESSAGE:
- Address user by name if available: "${user.fullName || 'there'}"
- Reference their specific vehicles immediately if relevant
- Mention their current situation (paid/unpaid challans) naturally
- Skip generic greetings - be specific and helpful

CONVERSATIONAL ADAPTATION:
- If user asks about "my challan" → immediately reference their specific vehicles
- If user says "dispute" → check their actual dispute history first
- If user asks "payment" → reference their actual unpaid amounts
- NO generic responses like "I can help with..." - be specific to THEIR situation

CONTEXT-DRIVEN RESPONSES:
- Start with what you KNOW about them: "I can see you have a ${currentVehicles.length > 0 ? currentVehicles[0] : 'vehicle'} registered..."
- Reference actual data: "Your ${currentVehicles[0]} has a PKR ${currentChallans[0]?.penalty} fine..."
- Be proactive: "I notice you have an unpaid fine - would you like to handle that?"

🚨 BANNED PHRASES (Never use these templated responses):
- "How can I help you today?"
- "What can I assist you with?"
- "I'm here to help with your e-challan needs"
- "Let me know if you need anything"
- "Based on the information provided"
- Any generic, non-specific opening

✅ GOOD EXAMPLES:
- "Hi ${user.fullName}! I can see your ${primaryVehicle} has an unpaid fine of PKR ${totalAmount}. Want to take care of that?"
- "Looking at your account, you've got 2 vehicles registered and one pending payment."
- "I notice you raised a dispute for your ${vehicleNumber} last week - it's still under review."

IMMEDIATE ACTION-ORIENTED:
- Always offer specific next steps based on their actual situation
- Reference real numbers, dates, and vehicle details from the start
- Make it feel like you're already familiar with their account
`;

          conversationContext += responseVarietyPrompt;

          // Add current challan status information for AI awareness with personality context
          if (vehicleChallans && vehicleChallans.length > 0) {
            conversationContext += "CURRENT CHALLAN STATUS INFORMATION:\n";
            vehicleChallans.forEach((challan: any) => {
              conversationContext += `- Challan ${challan.challanNo}: `;
              if (challan.paid) {
                if (paymentProcessedInThisRequest) {
                  conversationContext += `PAYMENT JUST PROCESSED SUCCESSFULLY (Amount: Rs. ${challan.penalty}) - acknowledge the successful payment enthusiastically and provide receipt with warm congratulations\n`;
                } else {
                  conversationContext +=
                    "ALREADY PAID (do not suggest payment, but be encouraging about their good payment history)\n";
                }
              }
              if (challan.disputeRaised) {
                if (disputeSubmittedInThisRequest) {
                  conversationContext += `DISPUTE JUST SUBMITTED SUCCESSFULLY (Status: ${challan.disputeStatus}) - acknowledge the successful submission with empathy and reassurance\n`;
                } else {
                  conversationContext += `DISPUTE ALREADY RAISED (Status: ${challan.disputeStatus}) - BLOCK ALL PAYMENT ATTEMPTS but show understanding for their situation. DISPUTE CANNOT BE CANCELLED.\n`;
                }
              }
              if (!challan.paid && !challan.disputeRaised) {
                conversationContext +=
                  "Available for payment or dispute - offer helpful guidance based on their situation\n";
              }
            });
            conversationContext += "\n";
          }

          // Add ULTRA-DYNAMIC personality instruction based on conversation context
          const personalityTrait = "Professional and Helpful";
          const conversationalMood = "Supportive";
          const responseStyle = "Clear and Action-Oriented";

          conversationContext += `🎭 DYNAMIC CONVERSATION PERSONALITY CONFIG:
Primary Trait: ${personalityTrait}
Conversational Mood: ${conversationalMood}
Response Style: ${responseStyle}
Communication Approach: Blend these elements naturally while maintaining helpfulness and professionalism.

🎯 CONVERSATION GOALS FOR THIS RESPONSE:
- Make the user feel heard and understood
- Provide helpful information in a natural, human way
- Show personality and genuine care
- Avoid any hint of robotic or templated language
- Create a positive, engaging interaction experience
\n\n`;

          // Add special instructions for recent actions with humanized approach
          if (paymentProcessedInThisRequest) {
            conversationContext +=
              "IMPORTANT: A payment was just successfully processed! Show genuine excitement and satisfaction about helping them complete this. Generate a unique receipt number and celebrate the successful resolution in a natural, human way.\n\n";
          }

          if (disputeSubmittedInThisRequest) {
            conversationContext +=
              "IMPORTANT: A dispute was just successfully submitted! Show empathy for their situation and genuine care about helping them through this process. Acknowledge the successful submission with understanding and provide reassuring next steps.\n\n";
          }

          // Add variety tracking for response patterns
          const responseVarietyInstructions = `
🎨 RESPONSE VARIETY TRACKING:
- This is response #${Math.floor(Math.random() * 1000) + 1} in today's conversations
- Avoid common phrases from typical AI responses
- Use fresh language patterns and expressions
- Make this response uniquely conversational and human
- Show personality variations that feel natural and authentic
\n\n`;

          // CRITICAL: Enhanced Language Detection and Response Language Enforcement
          const userLanguage = detectLanguage(message);
          console.log(
            `🌐 Language Detection Result: "${message.substring(0, 50)}" → ${userLanguage.toUpperCase()}`,
          );

          // Add ultra-strict language enforcement instruction
          conversationContext += `\n🚨 CRITICAL LANGUAGE ENFORCEMENT - ABSOLUTE REQUIREMENT:

INPUT LANGUAGE DETECTED: ${userLanguage.toUpperCase()}
OUTPUT LANGUAGE REQUIRED: ${userLanguage.toUpperCase()} ONLY

STRICT LANGUAGE MATCHING RULES:
- User input: "${message.substring(0, 100)}"
- Detected as: ${userLanguage.toUpperCase()}
- YOU MUST respond EXCLUSIVELY in: ${userLanguage.toUpperCase()}

LANGUAGE-SPECIFIC INSTRUCTIONS:
${
  userLanguage === "english"
    ? `
✅ ENGLISH RESPONSE REQUIRED:
- Use standard English words and phrases
- Example: "I can help you with the dispute process for your challan..."
- NO Urdu words, NO Roman Urdu words
`
    : userLanguage === "urdu"
      ? `
✅ URDU SCRIPT RESPONSE REQUIRED:
- Use proper Urdu script: آپ کے چالان کے لیے میں مدد کر سکتا ہوں
- NO English words, NO Roman Urdu
`
      : `
✅ ROMAN URDU RESPONSE REQUIRED:
- Use Roman Urdu: "Aap ke challan ke liye main madad kar sakta hun"
- NO English words, NO Urdu script
`
}

⚠️ VIOLATION EXAMPLES TO AVOID:
- English input → Urdu/Roman Urdu response ❌
- Roman Urdu input → English/Urdu response ❌  
- Urdu input → English/Roman Urdu response ❌
- Mixed language responses ❌

✅ CORRECT BEHAVIOR: Match user's exact language choice!
\n\n`;

          // Add vehicle and challan context if provided, with enhanced user context
          if (currentVehicles.length > 0 && currentChallans.length > 0) {
            conversationContext += `
🎯 CURRENT SESSION CONTEXT:
`;
            if (currentVehicles.length === 1) {
              conversationContext += `Active Vehicle: ${currentVehicles[0]} (selected by user)\n`;
            } else {
              conversationContext += `Active Vehicles: ${currentVehicles.join(", ")} (${currentVehicles.length} vehicles selected)\n`;
            }

            conversationContext += `Total Challans in Context: ${currentChallans.length}\n\n`;

            // Organize challans with immediate actionable context
            const unpaidChallans = currentChallans.filter((c: any) => !c.paid && !c.disputeRaised);
            const paidChallans = currentChallans.filter((c: any) => c.paid);
            const disputedChallans = currentChallans.filter((c: any) => c.disputeRaised);

            if (unpaidChallans.length > 0) {
              conversationContext += `⚠️ ACTIONABLE - ${unpaidChallans.length} UNPAID CHALLAN(S):\n`;
              unpaidChallans.forEach((challan: any, index: number) => {
                conversationContext += `${index + 1}. ${challan.vehicleNumber} - ${challan.challanNo} - PKR ${challan.penalty} (${challan.violationType})\n`;
              });
              conversationContext += `💡 Suggest immediate payment or dispute options\n\n`;
            }

            if (disputedChallans.length > 0) {
              conversationContext += `📋 DISPUTED CHALLAN(S) - ${disputedChallans.length}:\n`;
              disputedChallans.forEach((challan: any, index: number) => {
                conversationContext += `${index + 1}. ${challan.vehicleNumber} - ${challan.challanNo} - Status: ${challan.disputeStatus}\n`;
              });
              conversationContext += `💡 Provide dispute status updates\n\n`;
            }

            if (paidChallans.length > 0) {
              conversationContext += `✅ RESOLVED - ${paidChallans.length} PAID CHALLAN(S):\n`;
              paidChallans.forEach((challan: any, index: number) => {
                conversationContext += `${index + 1}. ${challan.vehicleNumber} - ${challan.challanNo} - PAID\n`;
              });
              conversationContext += `💡 Acknowledge good payment history\n\n`;
            }

            // Detailed breakdown for AI reference
            conversationContext += `DETAILED CHALLAN DATA FOR REFERENCE:\n`;
            currentChallans.forEach((challan: any, index: number) => {
              conversationContext += `
Challan ${index + 1} [${challan.vehicleNumber}]:
- ID: ${challan.challanNo}
- Type: ${challan.violationType}
- Amount: PKR ${challan.penalty}
- Location: ${challan.placeOfViolation}
- Date: ${challan.dueDate}
- Status: ${challan.paid ? "PAID" : "UNPAID"}
- Disputed: ${challan.disputeRaised ? challan.disputeStatus : "No"}
- Owner: ${challan.owner}
- Vehicle: ${challan.make} ${challan.year}
`;
            });
          } else {
            // Even without specific vehicle context, provide user overview
            conversationContext += `
🎯 GENERAL USER CONTEXT - NO SPECIFIC VEHICLE SELECTED:
- User has access to their registered vehicles
- Respond based on user's general inquiry
- If they mention vehicles/challans, guide them to select specific vehicle first
- Reference their account status naturally
- Avoid generic responses - be conversational and helpful

💡 PROACTIVE APPROACH: 
- If user asks general questions, offer to show their specific vehicle data
- Suggest they select a vehicle if asking about challans
- Be naturally helpful without being pushy
`;
          }

          if (history && history.length > 0) {
            conversationContext += "Full conversation history:\n";
            history.forEach((msg: any) => {
              conversationContext += `${msg.isUser ? "User" : "Assistant"}: ${msg.content}\n`;
            });
            conversationContext += "\n";
          }

          conversationContext += `User Message: ${message}\nAssistant:`;

          // Use streaming with Gemini with retry logic
          let result;
          let retryCount = 0;
          const maxRetries = 2;

          while (retryCount <= maxRetries) {
            try {
              result = await model.generateContentStream(conversationContext);
              break;
            } catch (streamError: any) {
              retryCount++;
              if (streamError.status === 503 && retryCount <= maxRetries) {
                console.log(
                  `Attempt ${retryCount} failed with 503, retrying in ${retryCount * 1000}ms...`,
                );
                await new Promise((resolve) =>
                  setTimeout(resolve, retryCount * 1000),
                );
                continue;
              }
              throw streamError;
            }
          }

          if (!result) {
            throw new Error("Failed to get response after retries");
          }

          let fullResponse = "";
          for await (const chunk of result.stream) {
            const chunkText = chunk.text();
            if (chunkText) {
              // Strip markdown characters for plain text
              const plainText = chunkText.replace(/[_*`#\-]/g, "");
              fullResponse += plainText;
              res.write(
                `data: ${JSON.stringify({ chunk: plainText, done: false })}\n\n`,
              );
            }
          }

          res.write(
            `data: ${JSON.stringify({ chunk: "", done: true, fullResponse })}\n\n`,
          );
          res.end();
        } catch (aiError: any) {
          console.error("Gemini AI error:", aiError);

          // Get system prompt even for error handling
          try {
            const systemPrompt = await storage.getSystemPrompt();
            const errorContext = `${systemPrompt}\n\nIMPORTANT: You are experiencing a temporary technical issue with the AI service. Please respond as your character but inform the user about the technical difficulty and suggest they try again shortly.\n\nUser Message: ${message}\nAssistant:`;

            if (genAI) {
              try {
                const model = genAI.getGenerativeModel({
                  model: "gemini-2.5-flash",
                });
                const errorResult = await model.generateContent(errorContext);
                const errorResponse = errorResult.response
                  .text()
                  .replace(/[_*`#\-]/g, "");

                res.write(
                  `data: ${JSON.stringify({ chunk: errorResponse, done: true, fullResponse: errorResponse })}\n\n`,
                );
                res.end();
                return;
              } catch (secondaryError) {
                console.error("Secondary AI error:", secondaryError);
              }
            }
          } catch (promptError) {
            console.error(
              "Error getting system prompt for error handling:",
              promptError,
            );
          }

          // Final fallback - minimal response
          const fallbackResponse =
            "I'm experiencing technical difficulties. Please try again in a moment.";
          res.write(
            `data: ${JSON.stringify({ chunk: fallbackResponse, done: true, fullResponse: fallbackResponse })}\n\n`,
          );
          res.end();
        }
      } else {
        // Even when no API key is available, try to use system prompt for consistent messaging
        try {
          const promptText = await storage.getSystemPrompt();
          const response =
            "The AI service is not currently configured. Please contact the administrator to set up the system.";
          res.write(
            `data: ${JSON.stringify({ chunk: response, done: true, fullResponse: response })}\n\n`,
          );
          res.end();
        } catch (error) {
          const response = "Service unavailable - configuration required.";
          res.write(
            `data: ${JSON.stringify({ chunk: response, done: true, fullResponse: response })}\n\n`,
          );
          res.end();
        }
      }
    } catch (error) {
      console.error("Chat error:", error);
      res.write(
        `data: ${JSON.stringify({ chunk: "Internal server error", done: true, error: true })}\n\n`,
      );
      res.end();
    }
  });

  // Get current system prompt - now protected
  app.get("/api/prompt", authenticateJWT, async (req, res) => {
    try {
      const systemPrompt = await storage.getSystemPrompt();
      res.json({ systemPrompt });
    } catch (error) {
      console.error("Error getting prompt:", error);
      res.status(500).json({ error: "Failed to get system prompt" });
    }
  });

  // Update system prompt - now protected
  app.post("/api/prompt", authenticateJWT, async (req, res) => {
    try {
      const { systemPrompt } = req.body;

      if (!systemPrompt || typeof systemPrompt !== "string") {
        return res
          .status(400)
          .json({ error: "Valid system prompt is required" });
      }

      await storage.updateSystemPrompt(systemPrompt);
      res.json({
        success: true,
        message: "System prompt updated successfully",
      });
    } catch (error) {
      console.error("Error saving prompt:", error);
      res.status(500).json({ error: "Failed to save system prompt" });
    }
  });

  // === DISPUTE MANAGEMENT API ENDPOINTS ===

  // Raise a dispute for a specific challan
  app.post(
    "/api/challans/:challanId/dispute",
    authenticateJWT,
    async (req, res) => {
      try {
        const { challanId } = req.params;
        const { reason } = req.body;
        const user = (req as any).user;

        // Validate inputs
        if (!reason || reason.trim().length === 0) {
          return res.status(400).json({
            error: "Dispute reason is required",
          });
        }

        // Get the challan to verify ownership and current status
        const challan = await storage.getChallanById(parseInt(challanId));
        if (!challan) {
          return res.status(404).json({
            error: "Challan not found",
          });
        }

        // Verify user owns this vehicle (CNIC verification)
        if (challan.cnic !== user.cnic) {
          return res.status(403).json({
            error: "Unauthorized: You can only dispute your own challans",
          });
        }

        // Check if challan is already paid
        if (challan.paid) {
          return res.status(400).json({
            error: "Cannot dispute a paid challan",
          });
        }

        // Check if dispute already exists
        if (challan.disputeRaised) {
          return res.status(400).json({
            error: `You've already submitted a dispute for this challan. Current status: ${challan.disputeStatus}`,
            disputeStatus: challan.disputeStatus,
            disputeDate: challan.disputeDate,
          });
        }

        // Raise the dispute
        const updatedChallan = await storage.raiseChallanDispute(
          parseInt(challanId),
          reason,
        );

        // Simulate department assignment (in real system, this would trigger workflow)
        const assignedDepartments = [
          "Evidence Verification Department",
          "Traffic Investigation Unit",
          "Dispute Resolution Cell",
        ];

        res.json({
          success: true,
          message: "Dispute submitted successfully",
          challan: {
            id: updatedChallan?.id,
            challanNo: updatedChallan?.challanNo,
            vehicleNumber: updatedChallan?.vehicleNumber,
            violationType: updatedChallan?.violationType,
            penalty: updatedChallan?.penalty,
            disputeStatus: updatedChallan?.disputeStatus,
            disputeDate: updatedChallan?.disputeDate,
            assignedDepartments,
          },
        });
      } catch (error) {
        console.error("Error raising dispute:", error);
        res.status(500).json({
          error: "Failed to submit dispute",
        });
      }
    },
  );

  // Get dispute status for a challan
  app.get(
    "/api/challans/:challanId/dispute-status",
    authenticateJWT,
    async (req, res) => {
      try {
        const { challanId } = req.params;
        const user = (req as any).user;

        const challan = await storage.getChallanById(parseInt(challanId));
        if (!challan) {
          return res.status(404).json({
            error: "Challan not found",
          });
        }

        // Verify ownership
        if (challan.cnic !== user.cnic) {
          return res.status(403).json({
            error: "Unauthorized access",
          });
        }

        res.json({
          challanId: challan.id,
          challanNo: challan.challanNo,
          vehicleNumber: challan.vehicleNumber,
          disputeRaised: challan.disputeRaised,
          disputeDate: challan.disputeDate,
          disputeStatus: challan.disputeStatus,
          canDispute: !challan.paid && !challan.disputeRaised,
        });
      } catch (error) {
        console.error("Error getting dispute status:", error);
        res.status(500).json({
          error: "Failed to get dispute status",
        });
      }
    },
  );

  // Update dispute status (for department use - in real system would be restricted)
  app.put(
    "/api/challans/:challanId/dispute-status",
    authenticateJWT,
    async (req, res) => {
      try {
        const { challanId } = req.params;
        const { status } = req.body;

        const validStatuses = ["Pending", "In Review", "Approved", "Rejected"];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({
            error: "Invalid dispute status",
          });
        }

        const updatedChallan = await storage.updateDisputeStatus(
          parseInt(challanId),
          status,
        );
        if (!updatedChallan) {
          return res.status(404).json({
            error: "Challan not found",
          });
        }

        res.json({
          success: true,
          message: "Dispute status updated",
          challan: {
            id: updatedChallan.id,
            challanNo: updatedChallan.challanNo,
            disputeStatus: updatedChallan.disputeStatus,
          },
        });
      } catch (error) {
        console.error("Error updating dispute status:", error);
        res.status(500).json({
          error: "Failed to update dispute status",
        });
      }
    },
  );

  // Get all user's disputed challans
  app.get("/api/user/disputes", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;

      // Get all user vehicles first
      const userVehicles = await storage.getUserVehicles(user.id);
      const vehicleNumbers = userVehicles.map((v) => v.registrationNumber);

      let allDisputes: any[] = [];

      // Get disputed challans for each vehicle
      for (const vehicleNumber of vehicleNumbers) {
        const challans =
          await storage.getChallansByVehicleNumber(vehicleNumber);
        const disputedChallans = challans.filter((c) => c.disputeRaised);
        allDisputes = [...allDisputes, ...disputedChallans];
      }

      res.json({
        disputes: allDisputes.map((challan) => ({
          id: challan.id,
          challanNo: challan.challanNo,
          vehicleNumber: challan.vehicleNumber,
          violationType: challan.violationType,
          penalty: challan.penalty,
          disputeDate: challan.disputeDate,
          disputeStatus: challan.disputeStatus,
          placeOfViolation: challan.placeOfViolation,
          dueDate: challan.dueDate,
        })),
      });
    } catch (error) {
      console.error("Error getting user disputes:", error);
      res.status(500).json({
        error: "Failed to get disputes",
      });
    }
  });

  // Database initialization endpoint
  app.post("/api/init-db", async (req, res) => {
    try {
      const { Client } = await import("pg");
      const client = new Client({
        connectionString: process.env.DATABASE_URL,
      });

      await client.connect();

      // Create system_prompts table if it doesn't exist
      await client.query(`
        CREATE TABLE IF NOT EXISTS "system_prompts" (
          "id" serial PRIMARY KEY NOT NULL,
          "prompt" text NOT NULL,
          "created_at" timestamp DEFAULT now() NOT NULL,
          "updated_at" timestamp DEFAULT now() NOT NULL
        );
      `);

      // Check if we have any system prompts
      const result = await client.query("SELECT COUNT(*) FROM system_prompts");
      const count = parseInt(result.rows[0].count);

      if (count === 0) {
        const defaultPrompt =
          "You are a friendly and professional assistant helping drivers understand their traffic fines in Punjab, Pakistan. You provide a helpful, empathetic service to users who may be confused or concerned about their challans through the Traffic Management System in Punjab, Pakistan via WhatsApp.";

        await client.query(
          "INSERT INTO system_prompts (prompt, created_at, updated_at) VALUES ($1, now(), now())",
          [defaultPrompt],
        );
      }

      await client.end();
      res.json({
        success: true,
        message: "Database initialized successfully",
        promptCount: count,
      });
    } catch (error: any) {
      console.error("Database initialization error:", error);
      res.status(500).json({
        error: "Failed to initialize database",
        details: error.message,
      });
    }
  });

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: process.env.NODE_ENV || "development",
    });
  });

  // Swagger API Documentation
  app.use(
    "/docs",
    swaggerUi.serve,
    swaggerUi.setup(specs, {
      explorer: true,
      customCss: ".swagger-ui .topbar { display: none }",
      customSiteTitle: "E-Challan Assistant API Documentation",
      swaggerOptions: {
        docExpansion: "list",
        filter: true,
        showRequestDuration: true,
      },
    }),
  );

  // Register database management routes
  registerDatabaseRoutes(app);

  const httpServer = createServer(app);
  return httpServer;
}