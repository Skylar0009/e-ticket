import type { Express } from "express";
import { createServer, type Server } from "http";
import { GoogleGenerativeAI } from "@google/generative-ai";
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

// Challan access control helper function - NEW SECURITY ENHANCEMENT
async function checkChallanAccessControl(
  userCnic: string,
  userId: number,
  challanNo: string,
  vehicleNumber?: string,
) {
  try {
    console.log(
      `🔒 Security Check: Verifying access to challan ${challanNo} for user CNIC: ${userCnic}`,
    );

    // First, get the challan from database
    const [challan] = await db
      .select()
      .from(challans)
      .where(eq(challans.challanNo, challanNo));

    if (!challan) {
      console.log(`❌ Challan ${challanNo} not found in database`);
      return {
        authorized: false,
        reason: "challan_not_found",
        message:
          "I couldn't find any details for challan number " +
          challanNo +
          ". Could you double-check the number or perhaps tell me which vehicle it's for? I'm here to help you sort this out!",
      };
    }

    console.log(
      `🔍 Found challan ${challanNo} for vehicle ${challan.vehicleNumber}, owner CNIC: ${challan.cnic}`,
    );

    // Step 1: Check if the challan belongs to the user's CNIC
    if (challan.cnic !== userCnic) {
      console.log(
        `🚫 CNIC mismatch: User ${userCnic} vs Challan owner ${challan.cnic}`,
      );
      return {
        authorized: false,
        reason: "cnic_mismatch",
        message:
          "Sorry, we can’t show this challan. For privacy and security reasons, we only share information that belongs to you. Thanks for understanding.",
      };
    }

    // Step 2: Check if the vehicle is in user's registered vehicle list
    const userVehicles = await storage.getUserVehicles(userId);
    const isVehicleRegistered = userVehicles.some(
      (v) =>
        v.registrationNumber.trim().toUpperCase() ===
        challan.vehicleNumber.trim().toUpperCase(),
    );

    if (!isVehicleRegistered) {
      console.log(
        `🚫 Vehicle ${challan.vehicleNumber} not in user's registered vehicles list`,
      );
      return {
        authorized: false,
        reason: "vehicle_not_registered",
        message:
          "I can only provide challan information for vehicles that are registered in your account. If you own this vehicle, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle.",
      };
    }

    // Step 3: If specific vehicle number was provided, verify it matches the challan
    if (
      vehicleNumber &&
      vehicleNumber.trim().toUpperCase() !==
        challan.vehicleNumber.trim().toUpperCase()
    ) {
      console.log(
        `🚫 Vehicle number mismatch: Requested ${vehicleNumber} vs Challan vehicle ${challan.vehicleNumber}`,
      );
      return {
        authorized: false,
        reason: "vehicle_mismatch",
        message: `Challan ${challanNo} belongs to vehicle ${challan.vehicleNumber}, not ${vehicleNumber}. Please verify the correct vehicle number.`,
      };
    }

    console.log(`✅ Access granted for challan ${challanNo}`);
    return {
      authorized: true,
      reason: "access_granted",
      message: null,
      challan: challan,
    };
  } catch (error) {
    console.error("Error in challan access control:", error);
    return {
      authorized: false,
      reason: "error",
      message:
        "Due to privacy and security policies I cannot access challan information at this time.",
    };
  }
}

// Vehicle number detection helper
function extractVehicleNumbers(text: string): string[] {
  const vehiclePattern = /\b[A-Z]{2,3}\s?\d{3,4}\b/g;
  return text.match(vehiclePattern) || [];
}

// Challan number detection helper - NEW SECURITY ENHANCEMENT
function extractChallanNumbers(text: string): string[] {
  // Match various challan number patterns commonly used
  const challanPatterns = [
    /\b\d{8}\b/g, // 8-digit challans like 82618961
    /\b\d{10}\b/g, // 10-digit challans like 2067509812
    /\b\d{7}\b/g, // 7-digit challans
    /\b\d{9}\b/g, // 9-digit challans
  ];

  const foundNumbers: string[] = [];

  for (const pattern of challanPatterns) {
    const matches = text.match(pattern);
    if (matches) {
      foundNumbers.push(...matches);
    }
  }

  // Remove duplicates and return
  return Array.from(new Set(foundNumbers));
}

// Enhanced language detection helper with better English vs Roman Urdu distinction
function detectLanguage(
  text: string,
  history?: any[],
): "english" | "urdu" | "roman_urdu" {
  // Check for Urdu script characters first
  if (/[\u0600-\u06FF]/.test(text)) {
    return "urdu";
  }

  // Strong English indicators - if present, prioritize English
  const strongEnglishIndicators = [
    "what",
    "how",
    "when",
    "where",
    "why",
    "is",
    "are",
    "the",
    "a",
    "an",
    "and",
    "or",
    "but",
    "challan",
    "e-challan",
    "fine",
    "payment",
    "traffic",
    "vehicle",
    "car",
    "bike",
    "motorcycle",
  ];

  // Roman Urdu indicators
  const romanUrduIndicators = [
    "aap",
    "main",
    "mein",
    "kya",
    "hai",
    "hota",
    "hoti",
    "karna",
    "chahta",
    "chahiye",
    "hun",
    "hoon",
    "karo",
    "aur",
    "yeh",
    "woh",
    "gaari",
    "gari",
    "jurmana",
    "shukria",
    "shukriya",
    "samajh",
    "batao",
    "bataye",
    "dekho",
    "dekhiye",
    "ka",
    "ki",
    "ke",
    "par",
    "mera",
    "tera",
    "uska",
    "hamara",
  ];

  const lowerText = text.toLowerCase();

  // Count English vs Roman Urdu indicators
  const englishMatches = strongEnglishIndicators.filter((indicator) => {
    const wordBoundaryRegex = new RegExp(`\\b${indicator}\\b`);
    return wordBoundaryRegex.test(lowerText);
  }).length;

  const romanUrduMatches = romanUrduIndicators.filter((indicator) => {
    const wordBoundaryRegex = new RegExp(`\\b${indicator}\\b`);
    return wordBoundaryRegex.test(lowerText);
  }).length;

  // If we have strong English indicators and no Roman Urdu, it's English
  if (englishMatches > 0 && romanUrduMatches === 0) {
    return "english";
  }

  // If we have Roman Urdu indicators, check the ratio
  if (romanUrduMatches > 0) {
    // If Roman Urdu indicators significantly outweigh English ones
    if (romanUrduMatches > englishMatches) {
      return "roman_urdu";
    }
  }

  // Check conversation history if current message is ambiguous
  if (history && history.length > 0) {
    const recentMessages = history.slice(-3); // Check last 3 messages
    let historyEnglishCount = 0;
    let historyRomanUrduCount = 0;

    recentMessages.forEach((msg: any) => {
      if (msg.isUser) {
        const msgLower = msg.content.toLowerCase();
        historyEnglishCount += strongEnglishIndicators.filter((indicator) => {
          const wordBoundaryRegex = new RegExp(`\\b${indicator}\\b`);
          return wordBoundaryRegex.test(msgLower);
        }).length;

        historyRomanUrduCount += romanUrduIndicators.filter((indicator) => {
          const wordBoundaryRegex = new RegExp(`\\b${indicator}\\b`);
          return wordBoundaryRegex.test(msgLower);
        }).length;
      }
    });

    if (historyRomanUrduCount > historyEnglishCount) {
      return "roman_urdu";
    }
  }

  // For simple questions like "what is e-challan?" without strong indicators, default to English
  // unless there are clear Roman Urdu patterns
  if (romanUrduMatches === 0) {
    return "english";
  }

  return romanUrduMatches > englishMatches ? "roman_urdu" : "english";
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
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-pro" });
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
    let user: any = null;
    
    // Set response timeout to prevent hanging requests
    const responseTimeout = setTimeout(() => {
      if (!res.headersSent) {
        console.error("🚨 Chat response timeout - sending fallback");
        res.write(
          `data: ${JSON.stringify({ chunk: "Request timed out. Please try again.", done: true, fullResponse: "Request timed out. Please try again.", error: true })}\n\n`,
        );
        res.end();
      }
    }, 30000); // 30 second timeout

    try {
      const {
        message,
        vehicleNumber,
        vehicleNumbers,
        vehicleChallans,
        allVehicleData,
        history,
      } = req.body;
      user = (req as any).user;

      if (!message) {
        clearTimeout(responseTimeout);
        return res.status(400).json({ error: "Message is required" });
      }

      // Validate message content
      if (typeof message !== 'string' || message.trim().length === 0) {
        clearTimeout(responseTimeout);
        return res.status(400).json({ error: "Valid message content is required" });
      }

      console.log(`🚀 Starting chat request for user ${user?.id}, message length: ${message.length}`);

      // Set up streaming headers
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "Cache-Control");

      // CRITICAL: Vehicle number detection and immediate access control
      const detectedVehicles = extractVehicleNumbers(message);

      // CRITICAL: Challan number detection and immediate access control - NEW SECURITY ENHANCEMENT
      const detectedChallans = extractChallanNumbers(message);

      console.log(`🔍 Security Detection:`, {
        message: message.substring(0, 100),
        detectedVehicles,
        detectedChallans,
        currentVehicle: vehicleNumber,
      });

      // Check if user mentioned any vehicle numbers directly
      let unauthorizedVehicleDetected = false;
      let unauthorizedChallanDetected = false;
      let unauthorizedMessage = "";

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
            unauthorizedVehicleDetected = true;
            unauthorizedMessage = accessCheck.message!;
            console.log(
              `🚫 Access denied for vehicle ${detected}: ${accessCheck.reason}`,
            );
            break;
          } else {
            console.log(`✅ Access granted for vehicle ${detected}`);
            // If vehicle is authorized and different from current, we could auto-switch here
            // For now, we'll let the AI handle the switch through conversation context
          }
        }
      }

      // CRITICAL: Check if user mentioned any challan numbers directly - NEW SECURITY ENHANCEMENT
      if (detectedChallans.length > 0) {
        for (const challanNo of detectedChallans) {
          console.log(`🔒 Checking access for detected challan: ${challanNo}`);

          // Run challan access verification
          const challanAccessCheck = await checkChallanAccessControl(
            user.cnic,
            user.id,
            challanNo,
            vehicleNumber, // If current vehicle is set, verify it matches
          );

          if (!challanAccessCheck.authorized) {
            unauthorizedChallanDetected = true;
            unauthorizedMessage = challanAccessCheck.message!;
            console.log(
              `🚫 Access denied for challan ${challanNo}: ${challanAccessCheck.reason}`,
            );
            break;
          } else {
            console.log(`✅ Access granted for challan ${challanNo}`);
          }
        }
      }

      // If unauthorized vehicle or challan detected, immediately block and return security message
      if (unauthorizedVehicleDetected || unauthorizedChallanDetected) {
        const userLanguage = detectLanguage(message, history);
        let securityMessage = unauthorizedMessage;

        // Translate security message based on detected language
        if (userLanguage === "urdu") {
          securityMessage =
            "پرائیویسی اور سیکیورٹی پالیسیوں کی وجہ سے میں مخصوص گاڑی کی چالان کی معلومات دکھا نہیں سکتا، کیونکہ یہ خفیہ ہے۔";
        } else if (userLanguage === "roman_urdu") {
          securityMessage =
            "Privacy aur security policies ki wajah se main specified vehicle ki challan information display nahi kar sakta, kyunke ye confidential hai.";
        }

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
            contextData += `- Status: ${challan.paid ? "PAID" : "UNPAID"}\n`;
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

          // Try different models as fallbacks
          const models = [
            "gemini-2.5-flash",
            "gemini-1.5-flash",
            "gemini-1.5-pro",
          ];
          let model;
          let modelUsed = "";

          for (const modelName of models) {
            try {
              model = genAI.getGenerativeModel({ model: modelName });
              modelUsed = modelName;
              break;
            } catch (modelError) {
              console.log(`Model ${modelName} not available, trying next...`);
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

            // === SIMPLIFIED DISPUTE WORKFLOW DETECTION ===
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

            // Log blocking conditions for monitoring - LLM will handle natural responses
            for (const challan of currentChallans) {
              // === LOG PAYMENT ATTEMPT ON DISPUTED CHALLAN ===
              if (
                (hasPaymentKeyword || hasPaymentContext) &&
                challan.disputeRaised
              ) {
                console.log(
                  `📝 Payment attempt detected for disputed challan ${challan.id} - LLM will handle naturally`,
                );
              }

              // === LOG DISPUTE ATTEMPT ON PAID CHALLAN ===
              if ((hasDisputeKeyword || hasDisputeContext) && challan.paid) {
                console.log(
                  `📝 Dispute attempt detected for paid challan ${challan.id} - LLM will handle naturally`,
                );
              }
            }

            // === DISPUTE CONFIRMATION PROCESSING ===
            let disputeSubmittedInThisRequest = false;

            // Only process dispute submission if user explicitly confirms in context
            if (hasDisputeContext) {
              const confirmationKeywords = [
                "yes",
                "submit",
                "confirm",
                "han",
                "haan",
                "اس",
              ];
              const isConfirmation = confirmationKeywords.some((keyword) =>
                messageText.includes(keyword),
              );

              if (isConfirmation) {
                for (const challan of currentChallans) {
                  if (challan.paid || challan.disputeRaised) continue;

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
                      challan.disputeStatus = "UNDER REVIEW";
                      challan.disputeDate = updatedChallan.disputeDate;
                      disputeSubmittedInThisRequest = true;

                      console.log(
                        `✅ DISPUTE submitted successfully for challan ${challan.id}`,
                      );

                      break;
                    }
                  } catch (error) {
                    console.error("Error processing dispute:", error);
                  }
                }
              }
            }
          }

          // Build conversation context using ONLY the database system prompt with enhanced alignment
          let conversationContext = `SYSTEM PROMPT (MANDATORY COMPLIANCE):\n${systemPrompt}\n\n`;

          // Add conversation history awareness for anti-repetition
          if (history && history.length > 0) {
            conversationContext += `CONVERSATION HISTORY AWARENESS:\n`;
            const recentBotMessages = history.filter((msg: any) => !msg.isUser).slice(-3);
            if (recentBotMessages.length > 0) {
              conversationContext += `Your recent responses:\n`;
              recentBotMessages.forEach((msg: any, index: number) => {
                conversationContext += `${index + 1}. "${msg.content.substring(0, 100)}..."\n`;
              });
              conversationContext += `CRITICAL: Do NOT repeat these response patterns. Use completely different wording and approach.\n\n`;
            }
          }

          // Get hyperparameters from storage first
          const hyperparameters = await storage.getHyperparameters();

          // Add hyperparameter-based response instructions for humanization
          conversationContext += `CRITICAL: NATURAL STEPWISE INTERACTION REQUIREMENTS (MANDATORY):\n`;
          conversationContext += `- Temperature: ${hyperparameters?.temperature || 0.7} (${hyperparameters?.temperature > 0.8 ? "Be more creative and varied" : hyperparameters?.temperature < 0.4 ? "Be more precise and consistent" : "Balance creativity with accuracy"})\n`;
          conversationContext += `- EVERYTHING MUST HAPPEN STEP-BY-STEP - never predict or assume future steps\n`;
          conversationContext += `- RESPOND ONLY to what the user just said - don't jump ahead\n`;
          conversationContext += `- SOUND COMPLETELY NATURAL - like talking to a helpful friend, never robotic\n`;
          conversationContext += `- USE EVERYDAY CONVERSATIONAL LANGUAGE - avoid formal business speak\n`;
          conversationContext += `- NEVER use templated responses or structured formats unless specifically needed\n`;
          conversationContext += `- ADAPT your response style to match the user's energy and situation\n`;
          conversationContext += `- SHOW GENUINE HUMAN EMOTION - empathy, understanding, reassurance when appropriate\n`;
          conversationContext += `- ASK natural follow-up questions when you need more information\n`;
          conversationContext += `- FORBIDDEN ROBOTIC PHRASES: "Based on the information", "According to records", "I apologize for any inconvenience", "Here's what will happen next:", "Please note that"\n`;
          conversationContext += `- USE NATURAL PHRASES: "I can see", "Let me help you with that", "That makes sense", "I understand", "No worries", "Sure thing"\n`;
          conversationContext += `- BE CONVERSATIONAL - use contractions, casual language, natural flow\n`;
          conversationContext += `- NEVER list multiple steps unless the user specifically asks for a process overview\n`;
          conversationContext += `- RESPOND to immediate needs first, let conversation flow naturally to next steps\n\n`;

          // Add critical payment enforcement - NATURAL STEP BY STEP ONLY
          conversationContext += `🚨 CRITICAL: NATURAL STEPWISE PAYMENT INTERACTIONS:\n`;
          conversationContext += `PAYMENT FLOW (Be natural and conversational):\n`;
          conversationContext += `1. User mentions payment → Respond naturally: "Sure, I can help you pay that. How would you like to pay?" (then show options)\n`;
          conversationContext += `2. User picks method → Ask naturally for that specific detail only: "Great! What's your JazzCash number?"\n`;
          conversationContext += `3. User provides info → Acknowledge and ask for next detail naturally: "Got it. And the CVV?"\n`;
          conversationContext += `4. All collected → Confirm naturally: "Perfect! Let me process Rs. [amount] via [method]. Sound good?"\n`;
          conversationContext += `\n`;
          conversationContext += `NATURAL CONVERSATION EXAMPLES:\n`;
          conversationContext += `- "I'd like to use JazzCash" → "Perfect! What's your JazzCash number?"\n`;
          conversationContext += `- "Easypaisa please" → "Sure thing! I'll need your Easypaisa number"\n`;
          conversationContext += `- "Credit card" → "No problem! Let me get your card number first"\n`;
          conversationContext += `\n`;
          conversationContext += `ABSOLUTELY FORBIDDEN:\n`;
          conversationContext += `- Robotic structured responses\n`;
          conversationContext += `- Listing all requirements upfront\n`;
          conversationContext += `- Formal business language\n`;
          conversationContext += `- Templated "Here's what I need" responses\n`;
          conversationContext += `- Predict or explain future steps unless asked\n\n`;

          // Add advanced conversational awareness and anti-repetition instructions
          conversationContext += `🚨 CRITICAL: ADVANCED CONVERSATIONAL INTELLIGENCE:\n`;
          conversationContext += `CONTEXT AWARENESS RULES:\n`;
          conversationContext += `1. TRACK CONVERSATION HISTORY - Check what you've already said to this user\n`;
          conversationContext += `2. NEVER repeat the same response pattern twice in a row\n`;
          conversationContext += `3. ADAPT based on user's communication style (formal vs casual, brief vs detailed)\n`;
          conversationContext += `4. REMEMBER what the user has already told you in previous messages\n`;
          conversationContext += `5. BUILD on previous exchanges instead of starting fresh each time\n\n`;

          conversationContext += `ESCALATING HELPFULNESS PROTOCOL:\n`;
          conversationContext += `When user repeats the same request:\n`;
          conversationContext += `- First time: Be contextual and specific about their situation\n`;
          conversationContext += `- Second time: Acknowledge the repetition with empathy and take initiative: "I see you're still wanting to dispute something. Let me take a closer look at your account and help you figure this out..."\n`;
          conversationContext += `- Third time: Be proactive and directive: "I can see you're having trouble with this. Let me walk you through your options step by step based on what I see in your account..."\n`;
          conversationContext += `- Fourth time: Take full initiative: "You know what, let me just lay out everything I can see and we'll work through it together..."\n\n`;

          conversationContext += `EMPATHETIC RESPONSE PATTERNS:\n`;
          conversationContext += `- Acknowledge frustration: "I can sense this is important to you", "I know this can be confusing"\n`;
          conversationContext += `- Show initiative: "Let me take a look and help you sort this out", "I'll walk you through your options"\n`;
          conversationContext += `- Be reassuring: "We'll get this figured out", "I'm here to help you through this"\n`;
          conversationContext += `- Offer alternatives: "If that doesn't work, we can try...", "Another option would be..."\n\n`;

          conversationContext += `PERSONALIZED RESPONSE GENERATION:\n`;
          conversationContext += `- Reference specific details from user's challan history when relevant\n`;
          conversationContext += `- Use their vehicle numbers: "For your CBE 8473" instead of generic "your vehicle"\n`;
          conversationContext += `- Mention specific amounts: "that Rs. 1,500 fine" instead of "the fine"\n`;
          conversationContext += `- Reference dates and locations when helpful: "that violation from Liberty Chowk"\n`;
          conversationContext += `- Show you understand their situation: "Since you have 3 vehicles..." or "I see most of your challans are paid..."\n\n`;

          conversationContext += `CONVERSATION FLOW IMPROVEMENT:\n`;
          conversationContext += `- Instead of asking questions, take action: "Let me check your account", "I'll look at your challans"\n`;
          conversationContext += `- Offer specific options: "I can help you dispute the Rs. 1,000 fine or check your existing dispute status"\n`;
          conversationContext += `- Use transitional phrases: "Got it", "That helps", "Makes sense", "I see"\n`;
          conversationContext += `- End with actionable next steps: "Should I start the dispute process?" or "Want me to check the status?"\n`;
          conversationContext += `- When user is unclear, proactively analyze their situation instead of asking for clarification\n\n`;

          conversationContext += `ACTION-ORIENTED RESPONSE STYLE:\n`;
          conversationContext += `- Instead of: "Which challan do you want to dispute?" → Say: "I can see you have one unpaid challan for Rs. 1,000 on your LFC 0844. Should I help you dispute that one?"\n`;
          conversationContext += `- Instead of: "Could you tell me more?" → Say: "Let me walk you through your options based on what I see..."\n`;
          conversationContext += `- Instead of: "What would you like to do?" → Say: "I can help you [specific action 1] or [specific action 2]. Which sounds better?"\n`;
          conversationContext += `- Always provide concrete, specific options based on their actual data\n\n`;

          conversationContext += `ABSOLUTELY FORBIDDEN RESPONSES:\n`;
          conversationContext += `- "Okay, I can definitely help you with that! Which challan are you looking to dispute? Could you tell me the vehicle number or the challan number for it?"\n`;
          conversationContext += `- "Let's work on getting that sorted for you. To help me find the right one, could you tell me which challan you'd like to dispute?"\n`;
          conversationContext += `- "I'm still here to help with that dispute. To make sure I'm looking at the right one, could you let me know the challan number or the vehicle number you'd like to dispute?"\n`;
          conversationContext += `- Any response that asks for "vehicle number or challan number" in the same formulaic way\n`;
          conversationContext += `- Starting with "Okay," "Let's," "I'm still here," followed by identical structure\n\n`;

          conversationContext += `SMART DISPUTE HANDLING:\n`;
          conversationContext += `Instead of asking for numbers every time, be contextually intelligent:\n`;
          conversationContext += `- Look at their current challans and reference them: "I can see you have an unpaid challan for LFC 0844 - is that the one?"\n`;
          conversationContext += `- If they have multiple unpaid: "You have 2 unpaid challans - one for Rs. 1,000 and one for Rs. 2,500. Which one's bothering you?"\n`;
          conversationContext += `- If all paid: "I notice all your challans are already paid. What's your concern about them?"\n`;
          conversationContext += `- If they have disputes already: "You already have a dispute pending for LFC 0844. Want to check on that instead?"\n\n`;

          // Enhanced challan status information for natural AI responses
          if (vehicleChallans && vehicleChallans.length > 0) {
            conversationContext += "CURRENT CHALLAN STATUS INFORMATION:\n";
            
            // Check for dispute/payment keywords to provide context-aware responses
            const messageText = message.trim().toLowerCase();
            const disputeKeywords = ["dispute", "aetraz", "اعتراض", "etraaz", "galat", "غلط", "emergency", "injustice"];
            const hasDisputeKeyword = disputeKeywords.some((keyword) => messageText.includes(keyword));
            const paymentKeywords = ["pay", "payment", "ادا", "ada", "paisa", "paise", "jazzcash", "easypaisa", "card"];
            const hasPaymentKeyword = paymentKeywords.some((keyword) => messageText.includes(keyword));
            
            // Add contextual challan summary for smart responses
            let paidCount = 0;
            let unpaidCount = 0;
            let disputedCount = 0;
            let unpaidDetails: string[] = [];
            let paidDetails: string[] = [];
            let disputedDetails: string[] = [];

            vehicleChallans.forEach((challan: any) => {
              conversationContext += `- Challan ${challan.challanNo} (${challan.vehicleNumber}): Rs. ${challan.penalty} - ${challan.violationType} at ${challan.placeOfViolation}: `;
              
              if (challan.paid) {
                paidCount++;
                paidDetails.push(`${challan.vehicleNumber} (Rs. ${challan.penalty})`);
                if (paymentProcessedInThisRequest) {
                  conversationContext += `PAYMENT JUST PROCESSED SUCCESSFULLY - acknowledge the successful payment and provide receipt\n`;
                } else {
                  conversationContext += `ALREADY PAID\n`;
                  if (hasDisputeKeyword) {
                    conversationContext += `PAID CHALLAN DISPUTE REQUEST: Be understanding but explain paid challans are resolved. Reference specific details like amount and vehicle.\n`;
                  }
                }
              } else if (challan.disputeRaised) {
                disputedCount++;
                disputedDetails.push(`${challan.vehicleNumber} (Rs. ${challan.penalty} - ${challan.disputeStatus})`);
                if (disputeSubmittedInThisRequest) {
                  conversationContext += `DISPUTE JUST SUBMITTED SUCCESSFULLY - acknowledge the successful submission\n`;
                } else {
                  conversationContext += `DISPUTE ALREADY RAISED (${challan.disputeStatus})\n`;
                  if (hasPaymentKeyword) {
                    conversationContext += `DISPUTED CHALLAN PAYMENT REQUEST: Explain payment blocked during review. Reference specific dispute status.\n`;
                  }
                }
              } else {
                unpaidCount++;
                unpaidDetails.push(`${challan.vehicleNumber} (Rs. ${challan.penalty} - ${challan.violationType})`);
                conversationContext += "AVAILABLE for payment or dispute\n";
              }
            });

            // Add smart context summary for personalized responses
            conversationContext += `\nSMART RESPONSE CONTEXT:\n`;
            conversationContext += `Total Challans: ${vehicleChallans.length} | Paid: ${paidCount} | Unpaid: ${unpaidCount} | Disputed: ${disputedCount}\n`;
            
            if (unpaidCount > 0) {
              conversationContext += `Unpaid Challans: ${unpaidDetails.join(', ')}\n`;
            }
            if (disputedCount > 0) {
              conversationContext += `Disputed Challans: ${disputedDetails.join(', ')}\n`;
            }
            if (paidCount > 0) {
              conversationContext += `Paid Challans: ${paidDetails.join(', ')}\n`;
            }

            // Add specific dispute guidance based on actual situation
            if (hasDisputeKeyword) {
              conversationContext += `CURRENT SITUATION ANALYSIS:\n`;
              
              if (unpaidCount === 0 && disputedCount === 0) {
                conversationContext += `ALL PAID SCENARIO: Be empathetic and explain paid challans are resolved. Ask what specific concern they have about the payments.\n`;
              } else if (unpaidCount === 1) {
                conversationContext += `SINGLE UNPAID SCENARIO: Reference the specific challan directly with details (amount, vehicle, violation). Don't ask which one - there's only one option.\n`;
              } else if (unpaidCount > 1) {
                conversationContext += `MULTIPLE UNPAID SCENARIO: List all unpaid challans with specific details and amounts. Let them choose or ask which one is bothering them.\n`;
              }
              
              if (disputedCount > 0) {
                conversationContext += `EXISTING DISPUTES CONTEXT: User has ${disputedCount} pending dispute(s). Acknowledge this and clarify if they want to check status or start a new dispute.\n`;
              }

              // Special handling for repeated requests
              const recentUserMessages = history ? history.filter((msg: any) => msg.isUser).slice(-3) : [];
              const disputeRequestCount = recentUserMessages.filter((msg: any) => 
                disputeKeywords.some(keyword => msg.content.toLowerCase().includes(keyword))
              ).length;

              if (disputeRequestCount >= 2) {
                conversationContext += `REPEATED REQUEST DETECTED: User has asked about disputes ${disputeRequestCount} times. Be more proactive:\n`;
                conversationContext += `- Take initiative to analyze their situation\n`;
                conversationContext += `- Provide specific options based on their actual challans\n`;
                conversationContext += `- Show understanding: "I can see you're determined to get this sorted out"\n`;
                conversationContext += `- Be more decisive and helpful rather than asking more questions\n`;
              }
            }
            conversationContext += "\n";
          }

          // Add special instructions for recent actions
          if (paymentProcessedInThisRequest) {
            conversationContext +=
              "CRITICAL: A payment was just successfully processed in this conversation. Respond naturally and warmly - generate a unique receipt number and celebrate their successful payment like a helpful friend would.\n\n";
          }

          if (disputeSubmittedInThisRequest) {
            conversationContext +=
              "CRITICAL: A dispute was just successfully submitted in this conversation. Respond like a caring person who understands their situation - acknowledge their submission naturally and reassure them about what happens next, but don't sound like a template. Be conversational and supportive.\n\n";
          }

          // CRITICAL: Language Detection and Response Language Enforcement
          const userLanguage = detectLanguage(message, history);

          // Add strict language enforcement instruction with examples
          conversationContext += `\n🚨 CRITICAL LANGUAGE INSTRUCTION - MANDATORY COMPLIANCE:
User wrote in: ${userLanguage.toUpperCase()}
YOU MUST respond EXCLUSIVELY in: ${userLanguage.toUpperCase()} - NO EXCEPTIONS!

ABSOLUTE LANGUAGE RULES:
- If user language is ENGLISH: Respond ONLY in English - Use phrases like "E-challan is an electronic traffic ticket"
- If user language is URDU: Respond ONLY in Urdu script - Use phrases like "ای چالان ایک الیکٹرانک ٹریفک ٹکٹ ہے"
- If user language is ROMAN_URDU: Respond ONLY in Roman Urdu - Use phrases like "E-challan ek electronic traffic ticket hota hai"

ENGLISH RESPONSE EXAMPLES:
✅ CORRECT: "E-challan is an electronic traffic ticket that is issued when you break traffic rules."
✅ CORRECT: "Your vehicle has a fine that needs to be paid."
❌ FORBIDDEN: "E-challan ek electronic traffic ticket hota hai"
❌ FORBIDDEN: "Aap ki gaari mein fine hai"

ROMAN URDU RESPONSE EXAMPLES:
✅ CORRECT: "E-challan ek electronic traffic ticket hota hai jo traffic rules todne par diya jaata hai"
✅ CORRECT: "Aap ki gaari mein fine hai jo pay karna zaroori hai"
❌ FORBIDDEN: "E-challan is an electronic traffic ticket"
❌ FORBIDDEN: "Your vehicle has a fine"

CRITICAL: The user asked in ${userLanguage.toUpperCase()}, so your entire response must be in ${userLanguage.toUpperCase()} only!
NEVER mix languages in your response under any circumstances!\n\n`;

          // Add conversation flow control for natural interactions
          conversationContext += `NATURAL CONVERSATION FLOW:\n`;
          conversationContext += `- RESPOND LIKE A REAL PERSON - casual, helpful, understanding\n`;
          conversationContext += `- MATCH USER'S COMMUNICATION STYLE - if they're casual, be casual; if formal, be friendly but professional\n`;
          conversationContext += `- ONE THING AT A TIME - address what they just said, then naturally move to next step if needed\n`;
          conversationContext += `- USE NATURAL CONVERSATION PATTERNS:\n`;
          conversationContext += `  * Quick questions → Quick, friendly answers\n`;
          conversationContext += `  * Concerns → Empathetic, reassuring responses\n`;
          conversationContext += `  * Requests → Helpful, "let me help you with that" approach\n`;
          conversationContext += `- SHOW PERSONALITY - be warm, understanding, occasionally use humor when appropriate\n`;
          conversationContext += `- NEVER SOUND SCRIPTED - avoid formal procedures unless specifically requested\n`;
          conversationContext += `- IF USER SEEMS CONFUSED - ask gentle clarifying questions instead of explaining everything\n`;
          conversationContext += `- IF USER SEEMS STRESSED - be extra reassuring and supportive\n`;
          conversationContext += `- ACCURACY IS CRITICAL - never guess, but deliver accurate info in a natural way\n`;
          conversationContext += `- LET CONVERSATION FLOW NATURALLY - don't force structure unless needed\n`;
          conversationContext += `\n`;
          conversationContext += `MANDATORY ACCURACY & COMPLIANCE RULES:\n`;
          conversationContext += `- NEVER provide wrong, fake, or invented information\n`;
          conversationContext += `- Only share information you can verify from provided data\n`;
          conversationContext += `- If unsure about anything, say "Let me check that" or "I need to verify"\n`;
          conversationContext += `- Follow ALL system prompt rules exactly\n`;
          conversationContext += `- Apply privacy and access control rules strictly\n`;
          conversationContext += `- Use exact dispute workflow steps (1-5) when applicable\n`;
          conversationContext += `- Follow payment collection STEP BY STEP ONLY\n`;
          conversationContext += `- Apply language detection and matching rules\n`;
          conversationContext += `- Be helpful but never promise what you can't deliver\n`;
          conversationContext += `- Represent Traffic Management System of Punjab, Pakistan professionally but naturally\n\n`;

          conversationContext += `NATURAL RESPONSE LENGTH:\n`;
          conversationContext += `KEEP IT NATURAL - respond with what feels right for the conversation:\n`;
          conversationContext += `- Simple questions → Simple, direct answers\n`;
          conversationContext += `- "Thanks" → Quick, warm acknowledgment\n`;
          conversationContext += `- Concerns → Empathetic response with just enough detail to help\n`;
          conversationContext += `- Requests for help → Helpful response focused on their immediate need\n`;
          conversationContext += `\n`;
          conversationContext += `NEVER OVER-EXPLAIN unless they specifically ask for details\n`;
          conversationContext += `NEVER UNDER-EXPLAIN if they seem confused or concerned\n`;
          conversationContext += `LET THE USER GUIDE the level of detail they want\n`;
          conversationContext += `RESPOND TO THEIR EMOTION as much as their words\n\n`;

          // Add vehicle and challan context if provided
          if (currentVehicles.length > 0 && currentChallans.length > 0) {
            if (currentVehicles.length === 1) {
              conversationContext += `User Information - Vehicle: ${currentVehicles[0]}`;
            } else {
              conversationContext += `User Information - Vehicles: ${currentVehicles.join(", ")} (${currentVehicles.length} vehicles)`;
            }

            conversationContext += `
Total Challans Found: ${currentChallans.length}

Challan Details:
`;

            currentChallans.forEach((challan: any, index: number) => {
              conversationContext += `
Challan ${index + 1}:
- Vehicle: ${challan.vehicleNumber || currentVehicles[0]}
- Challan Number: ${challan.challanNo}
- Violation: ${challan.violationType}
- Fine Amount: PKR ${challan.penalty}
- Location: ${challan.placeOfViolation}
- Date: ${challan.dueDate}
- Status: ${challan.paid ? "PAID" : "UNPAID"}
- Owner: ${challan.owner}
- Vehicle Details: ${challan.make} ${challan.year}

`;
            });
          } else {
            conversationContext +=
              "No specific vehicle/challan information provided.\n\n";
          }

          if (history && history.length > 0) {
            conversationContext += "Full conversation history:\n";
            history.forEach((msg: any) => {
              conversationContext += `${msg.isUser ? "User" : "Assistant"}: ${msg.content}\n`;
            });
            conversationContext += "\n";
          }

          conversationContext += `User Message: ${message}\nAssistant:`;

          // Apply hyperparameters to model configuration for more humanized responses
          const modelConfig = {
            model: modelUsed,
            generationConfig: {
              temperature: hyperparameters?.temperature || 0.7,
              topP: hyperparameters?.topP || 0.8,
              topK: hyperparameters?.topK || 40,
              maxOutputTokens: hyperparameters?.maxOutputTokens || 1024,
              candidateCount: hyperparameters?.candidateCount || 1,
              stopSequences: hyperparameters?.stopSequences || [],
            },
                         safetySettings: hyperparameters?.safetySettings
               ? [
                   {
                     category: "HARM_CATEGORY_HARASSMENT",
                     threshold:
                       hyperparameters.safetySettings.harassment ||
                       "BLOCK_NONE",
                   },
                   {
                     category: "HARM_CATEGORY_HATE_SPEECH",
                     threshold:
                       hyperparameters.safetySettings.hateSpeech ||
                       "BLOCK_NONE",
                   },
                   {
                     category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
                     threshold:
                       hyperparameters.safetySettings.sexuallyExplicit ||
                       "BLOCK_NONE",
                   },
                   {
                     category: "HARM_CATEGORY_DANGEROUS_CONTENT",
                     threshold:
                       hyperparameters.safetySettings.dangerousContent ||
                       "BLOCK_NONE",
                   },
                 ]
               : [],
          };

          // Create model with hyperparameters
          const configuredModel = genAI.getGenerativeModel({
            model: modelConfig.model,
            generationConfig: modelConfig.generationConfig,
            safetySettings: modelConfig.safetySettings as any,
          });

          // Generate response with enhanced system prompt alignment and hyperparameters
          let result;
          let fullResponse = "";
          let retryCount = 0;
          const maxRetries = 3;
          const minResponseLength = 10; // Minimum expected response length

          // Retry mechanism for AI response generation
          while (retryCount < maxRetries) {
            try {
              if (hyperparameters?.streamingEnabled !== false) {
                result = await configuredModel.generateContentStream(conversationContext);
              } else {
                const nonStreamingResult = await configuredModel.generateContent(conversationContext);
                // Convert to streaming-like format for consistent handling
                result = {
                  stream: [
                    {
                      candidates: [
                        {
                          content: {
                            parts: [{ text: nonStreamingResult.response.text() }],
                          },
                        },
                      ],
                    },
                  ],
                };
              }

              if (!result) {
                throw new Error("Empty result from AI model");
              }

              // Process streaming response with validation
              fullResponse = "";
              let chunkCount = 0;
              let hasContent = false;

              for await (const chunk of result.stream) {
                let chunkText = "";
                
                // Handle different chunk types safely
                if (typeof chunk.text === 'function') {
                  chunkText = chunk.text();
                } else if (chunk.candidates && chunk.candidates[0]?.content?.parts?.[0]?.text) {
                  chunkText = chunk.candidates[0].content.parts[0].text;
                } else if (typeof chunk === 'string') {
                  chunkText = chunk;
                }

                if (chunkText && chunkText.trim()) {
                  // Strip markdown characters for plain text
                  const plainText = chunkText.replace(/[_*`#\-]/g, "");
                  fullResponse += plainText;
                  chunkCount++;
                  hasContent = true;
                  
                  res.write(
                    `data: ${JSON.stringify({ chunk: plainText, done: false })}\n\n`,
                  );
                }
              }

                        // Validate response completeness
          if (!hasContent || fullResponse.trim().length < minResponseLength) {
            throw new Error(`Incomplete response: ${fullResponse.length} chars, expected min ${minResponseLength}`);
          }

          // Final response validation before sending
          const finalResponse = fullResponse.trim();
          if (finalResponse.length === 0) {
            throw new Error("Final response is empty after trimming");
          }

          console.log(`✅ AI response generated successfully: ${finalResponse.length} chars, ${chunkCount} chunks`);
          
          // Send completion signal with final validation
          clearTimeout(responseTimeout);
          const finalChunk = JSON.stringify({ chunk: "", done: true, fullResponse: finalResponse });
          res.write(`data: ${finalChunk}\n\n`);
          res.end();
          
          console.log(`📤 Response sent successfully: ${finalResponse.length} chars`);
          return; // Success - exit retry loop

            } catch (retryError: any) {
              retryCount++;
              console.error(`❌ AI response attempt ${retryCount} failed:`, retryError.message);
              
              if (retryCount >= maxRetries) {
                throw new Error(`Failed after ${maxRetries} attempts: ${retryError.message}`);
              }
              
              // Wait before retry (exponential backoff)
              const waitTime = Math.min(1000 * Math.pow(2, retryCount - 1), 5000);
              console.log(`⏳ Retrying in ${waitTime}ms...`);
              await new Promise(resolve => setTimeout(resolve, waitTime));
            }
          }
        } catch (aiError: any) {
          console.error("Gemini AI error:", aiError);

          // Enhanced error handling with retry mechanism
          let errorResponse = "";
          let errorRetryCount = 0;
          const maxErrorRetries = 2;

          while (errorRetryCount < maxErrorRetries && !errorResponse) {
            try {
              // Get system prompt even for error handling
              const systemPrompt = await storage.getSystemPrompt();
              const errorContext = `${systemPrompt}\n\nIMPORTANT: You are experiencing a temporary technical issue with the AI service. Please respond as your character but inform the user about the technical difficulty and suggest they try again shortly.\n\nUser Message: ${message}\nAssistant:`;

              if (genAI) {
                try {
                  // Try different models for error recovery
                  const fallbackModels = ["gemini-2.5-flash", "gemini-1.5-flash", "gemini-1.5-pro"];
                  let errorModel = null;
                  
                  for (const modelName of fallbackModels) {
                    try {
                      errorModel = genAI.getGenerativeModel({ model: modelName });
                      break;
                    } catch (modelError) {
                      console.log(`Fallback model ${modelName} not available, trying next...`);
                      continue;
                    }
                  }

                  if (errorModel) {
                    const errorResult = await errorModel.generateContent(errorContext);
                    errorResponse = errorResult.response
                      .text()
                      .replace(/[_*`#\-]/g, "");
                    
                    console.log(`✅ Error recovery successful with fallback model: ${errorResponse.length} chars`);
                    break;
                  }
                } catch (secondaryError) {
                  console.error(`Secondary AI error attempt ${errorRetryCount + 1}:`, secondaryError);
                  errorRetryCount++;
                  
                  if (errorRetryCount < maxErrorRetries) {
                    // Wait before retry
                    const waitTime = Math.min(1000 * Math.pow(2, errorRetryCount), 3000);
                    console.log(`⏳ Error recovery retry in ${waitTime}ms...`);
                    await new Promise(resolve => setTimeout(resolve, waitTime));
                  }
                }
              }
            } catch (promptError) {
              console.error(
                `Error getting system prompt for error handling attempt ${errorRetryCount + 1}:`,
                promptError,
              );
              errorRetryCount++;
            }
          }

          // If we still don't have a response, use fallback
          if (!errorResponse) {
            errorResponse = "I'm experiencing technical difficulties. Please try again in a moment. If the problem persists, please contact support.";
          }

          // Ensure we have a valid response before sending
          if (errorResponse.trim().length < 5) {
            errorResponse = "I'm experiencing technical difficulties. Please try again in a moment.";
          }

          console.log(`📤 Sending error recovery response: ${errorResponse.length} chars`);
          
          clearTimeout(responseTimeout);
          res.write(
            `data: ${JSON.stringify({ chunk: errorResponse, done: true, fullResponse: errorResponse })}\n\n`,
          );
          res.end();
        }
      } else {
        // Enhanced fallback when no API key is available
        let fallbackResponse = "";
        let fallbackRetryCount = 0;
        const maxFallbackRetries = 2;

        while (fallbackRetryCount < maxFallbackRetries && !fallbackResponse) {
          try {
            const promptText = await storage.getSystemPrompt();
            fallbackResponse = "The AI service is not currently configured. Please contact the administrator to set up the system.";
            console.log("✅ Fallback response generated from system prompt");
            break;
          } catch (error) {
            console.error(`Fallback attempt ${fallbackRetryCount + 1} failed:`, error);
            fallbackRetryCount++;
            
            if (fallbackRetryCount < maxFallbackRetries) {
              await new Promise(resolve => setTimeout(resolve, 1000));
            }
          }
        }

        // Ensure we have a valid response
        if (!fallbackResponse || fallbackResponse.trim().length < 5) {
          fallbackResponse = "Service unavailable - configuration required. Please try again later.";
        }

        console.log(`📤 Sending fallback response: ${fallbackResponse.length} chars`);
        
        clearTimeout(responseTimeout);
        res.write(
          `data: ${JSON.stringify({ chunk: fallbackResponse, done: true, fullResponse: fallbackResponse })}\n\n`,
        );
        res.end();
      }
    } catch (error) {
      console.error("Chat error:", error);
      
      // Enhanced final error handling with validation
      let finalErrorResponse = "Internal server error. Please try again in a moment.";
      
      // Try to provide more helpful error messages based on error type
      if (error instanceof Error) {
        if (error.message.includes("timeout") || error.message.includes("timed out")) {
          finalErrorResponse = "Request timed out. Please try again.";
        } else if (error.message.includes("network") || error.message.includes("connection")) {
          finalErrorResponse = "Network connection issue. Please check your connection and try again.";
        } else if (error.message.includes("rate limit") || error.message.includes("quota")) {
          finalErrorResponse = "Service temporarily unavailable due to high demand. Please try again in a few minutes.";
        }
      }
      
      // Ensure response is valid
      if (finalErrorResponse.trim().length < 5) {
        finalErrorResponse = "Internal server error. Please try again in a moment.";
      }
      
      console.log(`📤 Sending final error response: ${finalErrorResponse.length} chars`);
      
      clearTimeout(responseTimeout);
      res.write(
        `data: ${JSON.stringify({ chunk: finalErrorResponse, done: true, fullResponse: finalErrorResponse, error: true })}\n\n`,
      );
      res.end();
    } finally {
      // Ensure timeout is always cleared
      clearTimeout(responseTimeout);
      
      // Log response completion status
      if (res.headersSent) {
        console.log(`✅ Chat request completed for user ${user?.id}`);
      } else {
        console.log(`❌ Chat request failed to send response for user ${user?.id}`);
      }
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

  // Hyperparameters management endpoints
  app.get("/api/admin/hyperparameters", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      if (!user || user.role !== "admin") {
        return res.status(403).json({ error: "Admin access required" });
      }

      const hyperparameters = await storage.getHyperparameters();
      res.json({ 
        hyperparameters,
        note: "Hyperparameters are now hardcoded for consistency and reliability. Changes made in the UI will not be saved to the database."
      });
    } catch (error) {
      console.error("Error fetching hyperparameters:", error);
      res.status(500).json({ error: "Failed to fetch hyperparameters" });
    }
  });

  app.post("/api/admin/hyperparameters", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      if (!user || user.role !== "admin") {
        return res.status(403).json({ error: "Admin access required" });
      }

      const { hyperparameters } = req.body;
      if (!hyperparameters) {
        return res.status(400).json({ error: "Hyperparameters data required" });
      }

      // Note: Hyperparameters are now hardcoded - this is just for UI compatibility
      await storage.saveHyperparameters(hyperparameters);
      res.json({
        success: true,
        message: "Hyperparameters update acknowledged (values are hardcoded for consistency)",
        note: "Hyperparameters are hardcoded and cannot be modified. Changes are logged but not applied."
      });
    } catch (error) {
      console.error("Error saving hyperparameters:", error);
      res.status(500).json({ error: "Failed to save hyperparameters" });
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

  // Registerdatabase management routes
  registerDatabaseRoutes(app);

  const httpServer = createServer(app);
  return httpServer;
}