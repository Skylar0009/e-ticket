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
import { verifyVehicleAccess, checkVehicleExists } from "./vehicle-verification";
import { ChatVehicleHandler, VEHICLE_VERIFICATION_PROMPT } from "./chat-vehicle-handler";
import { 
  getHumanizedSystemPrompt, 
  getChallanStatusPrompt, 
  getPaymentValidationMessage, 
  getDisputeValidationMessage,
  getConversationalResponse
} from "./humanized-prompts";

// Initialize Gemini AI
const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

// Use imported functions from humanized-prompts.ts

// AI-powered dispute reason validation function
async function validateDisputeReason(reason: string, challan: any): Promise<boolean> {
  if (!genAI) {
    // Basic validation when no AI available
    const reasonLower = reason.toLowerCase();
    const validIndicators = [
      'was not', 'wasn\'t', 'incorrect', 'wrong', 'false', 'mistake', 'error',
      'not guilty', 'not my fault', 'emergency', 'medical', 'stolen', 'borrowed',
      'speed limit', 'max speed', 'technical', 'camera', 'malfunction'
    ];
    return validIndicators.some(indicator => reasonLower.includes(indicator)) && reason.length > 15;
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
    return response.includes('VALID');
  } catch (error) {
    console.error('Error validating dispute reason:', error);
    // Enhanced fallback validation with violation type matching
    const reasonLower = reason.toLowerCase();
    const violationType = challan.violationType.toLowerCase();

    // Check for vague responses
    const vaguePhrases = ['wrong', 'incorrect', 'not fair', 'i didn\'t do it', 'this is wrong', 'i don\'t agree'];
    if (vaguePhrases.some(phrase => reasonLower.includes(phrase)) && reason.length < 30) {
      return false;
    }

    // Check for violation type mismatch
    if (violationType.includes('speeding') && reasonLower.includes('red light')) {
      return false;
    }
    if (violationType.includes('red light') && reasonLower.includes('speeding')) {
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
      const cleanSearch = cleanVehicle.replace(/\s+/g, '');
      console.log(`🔍 Trying flexible search for: "${cleanSearch}"`);

      const allChallans = await db
        .select()
        .from(challans);

      const foundChallan = allChallans.find(c => 
        c.vehicleNumber.replace(/\s+/g, '').toUpperCase() === cleanSearch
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
      console.log(`🚗 Fetching vehicles for user ID: ${user.id}, CNIC: ${user.cnic}`);
      const vehicles = await storage.getUserVehicles(user.id);
      console.log(`📋 Found ${vehicles.length} vehicles for user ${user.id}:`, vehicles.map(v => v.registrationNumber));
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
  app.post("/api/check-vehicle-ownership", authenticateJWT, async (req, res) => {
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
        exists
      });

      res.json({
        vehicleNumber,
        isOwned,
        exists,
        message: isOwned 
          ? "Vehicle owned by user" 
          : "Vehicle not owned by user or does not exist"
      });
    } catch (error) {
      console.error("Error checking vehicle ownership:", error);
      res.status(500).json({ error: "Failed to check vehicle ownership" });
    }
  });

  // Chat endpoint with streaming support
  app.post("/api/chat", authenticateJWT, async (req, res) => {
    try {
      const { message, vehicleNumber, vehicleNumbers, vehicleChallans, allVehicleData, history } = req.body;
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

      // Privacy-aware vehicle query detection
      const vehicleNumberPattern = /\b[A-Z]{2,3}\s?\d{3,4}\b/g;
      const detectedVehicles = message.match(vehicleNumberPattern);
      const otherVehicleKeywords = [
        'another vehicle', 'other vehicle', 'different vehicle', 'my other car',
        'second vehicle', 'new vehicle', 'کوئی اور گاڑی', 'دوسری گاڑی'
      ];
      const hasOtherVehicleQuery = otherVehicleKeywords.some(keyword => 
        message.toLowerCase().includes(keyword.toLowerCase())
      );

      console.log(`🔍 Privacy Detection Check:`, {
        message: message.substring(0, 100),
        detectedVehicles,
        hasOtherVehicleQuery,
        currentVehicle: vehicleNumber
      });

      // Check if user is asking about a different vehicle number
      let isOtherVehicleSpecified = false;
      let specifiedVehicle = '';
      if (detectedVehicles && detectedVehicles.length > 0 && vehicleNumber) {
        const normalizedCurrent = vehicleNumber.replace(/\s/g, '').toUpperCase();
        for (const detected of detectedVehicles) {
          const normalizedDetected = detected.replace(/\s/g, '').toUpperCase();
          if (normalizedDetected !== normalizedCurrent) {
            isOtherVehicleSpecified = true;
            specifiedVehicle = detected.trim();
            console.log(`🚨 Different vehicle detected: ${specifiedVehicle} vs current ${vehicleNumber}`);
            break;
          }
        }
      }

      if (hasOtherVehicleQuery || isOtherVehicleSpecified) {
        console.log(`🔒 Privacy protection triggered:`, {
          hasOtherVehicleQuery,
          isOtherVehicleSpecified,
          specifiedVehicle
        });
      }

      // Build context data for vehicle challans (support both single and multiple vehicles)
      let contextData = "";
      const currentVehicles = vehicleNumbers || (vehicleNumber ? [vehicleNumber] : []);
      let currentChallans = vehicleChallans || [];

      // If no challans provided but we have vehicles, fetch them with proper CNIC verification
      if (currentVehicles.length > 0 && currentChallans.length === 0) {
        console.log(`🔍 No challans provided, fetching for vehicles: ${currentVehicles.join(', ')} with user CNIC: ${user.cnic}`);

        try {
          const allVehicleChallans = [];
          for (const vehicle of currentVehicles) {
            const vehicleChallans = await storage.getChallansByVehicleNumber(vehicle);
            // Filter by user CNIC for security
            const authorizedChallans = vehicleChallans.filter(challan => challan.cnic === user.cnic);
            allVehicleChallans.push(...authorizedChallans);
          }
          currentChallans = allVehicleChallans;
          console.log(`✅ Fetched ${currentChallans.length} authorized challans for user ${user.cnic}`);
        } catch (error) {
          console.error('Error fetching challans in chat:', error);
        }
      }

      if (currentVehicles.length > 0) {
        if (currentVehicles.length === 1) {
          contextData = `Current Vehicle: ${currentVehicles[0]}\n`;
        } else {
          contextData = `Current Vehicles: ${currentVehicles.join(', ')} (${currentVehicles.length} vehicles selected)\n`;
        }

        contextData += `Total Challans: ${currentChallans.length}\n\n`;

        if (allVehicleData && allVehicleData.length > 0) {
          // Detailed breakdown by vehicle
          allVehicleData.forEach((vehicleData: any, vehicleIndex: number) => {
            if (vehicleData && vehicleData.challans && vehicleData.challans.length > 0) {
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
          console.log("Using system prompt from database:", systemPrompt.substring(0, 100) + "...");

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

            // === DISPUTE WORKFLOW DETECTION ===
            // Check for dispute-related keywords and context first
            const disputeKeywords = ['dispute', 'aetraz', 'اعتراض', 'etraaz', 'galat', 'غلط', 'emergency', 'injustice'];
            const hasDisputeKeyword = disputeKeywords.some(keyword => messageText.includes(keyword));

            // Check conversation history for dispute context
            const recentMessages = history ? history.slice(-3) : [];
            const hasDisputeContext = recentMessages.some((msg: any) => 
              !msg.isUser && (
                msg.content.toLowerCase().includes('dispute summary') ||
                msg.content.toLowerCase().includes('submit this dispute') ||
                msg.content.toLowerCase().includes('dispute for review') ||
                msg.content.toLowerCase().includes('specific reason') ||
                msg.content.toLowerCase().includes('emergency') && msg.content.toLowerCase().includes('reason')
              )
            );

            // === PAYMENT WORKFLOW DETECTION ===
            // Check for payment-related keywords and context
            const paymentKeywords = ['pay', 'payment', 'ادا', 'ada', 'paisa', 'paise', 'jazzcash', 'easypaisa', 'card'];
            const hasPaymentKeyword = paymentKeywords.some(keyword => messageText.includes(keyword));

            // Check conversation history for payment context
            const hasPaymentContext = recentMessages.some((msg: any) => 
              !msg.isUser && (
                msg.content.toLowerCase().includes('payment method') ||
                msg.content.toLowerCase().includes('jazzcash') ||
                msg.content.toLowerCase().includes('easypaisa') ||
                msg.content.toLowerCase().includes('credit card') ||
                msg.content.toLowerCase().includes('mobile number') ||
                msg.content.toLowerCase().includes('proceed with payment')
              )
            );

            // Process each challan independently
            for (const challan of currentChallans) {
              // === DISPUTE PROCESSING ===
              if ((hasDisputeKeyword || hasDisputeContext) && !challan.disputeRaised && !challan.paid) {
                // Check for dispute confirmation keywords
                const disputeConfirmations = /^(yes|submit|confirm|اس|han|haan)$/i.test(message.trim());
                
                if (disputeConfirmations && hasDisputeContext) {
                  try {
                    console.log(`🚨 Processing DISPUTE confirmation for challan ID ${challan.id}`);
                    
                    // Extract dispute reason from recent conversation or use generic
                    let disputeReason = "User confirmed dispute via chat";
                    const reasonMessage = recentMessages.find((msg: any) => 
                      msg.isUser && !['yes', 'submit', 'confirm', 'اس', 'han', 'haan'].includes(msg.content.toLowerCase().trim())
                    );
                    if (reasonMessage) {
                      disputeReason = reasonMessage.content;
                    }

                    const updatedChallan = await storage.raiseChallanDispute(challan.id, disputeReason);
                    if (updatedChallan) {
                      // Update ONLY dispute fields
                      challan.disputeRaised = true;
                      challan.disputeStatus = "UNDER REVIEW";
                      challan.disputeDate = updatedChallan.disputeDate;
                      disputeSubmittedInThisRequest = true;
                      
                      console.log(`✅ DISPUTE submitted successfully for challan ${challan.id}:`, {
                        disputeRaised: challan.disputeRaised,
                        disputeStatus: challan.disputeStatus,
                        disputeDate: challan.disputeDate,
                        paid: challan.paid // Should remain unchanged
                      });
                    }
                  } catch (error) {
                    console.error('Error submitting dispute:', error);
                  }
                  continue; // Skip payment processing for this challan
                }
              }

              // === PAYMENT PROCESSING (COMPLETELY SEPARATE) ===
              if ((hasPaymentKeyword || hasPaymentContext) && !challan.paid && !challan.disputeRaised) {
                // Check for payment confirmation keywords
                const paymentConfirmations = /^(yes|proceed|confirm|pay|submit)$/i.test(message.trim());
                
                // Validate payment details first
                const phoneNumberPattern = /^03\d{9}$/;
                const cardNumberPattern = /^\d{16}$/;
                const cvvPattern = /^\d{3}$/;
                const expiryPattern = /^(0[1-9]|1[0-2])\/\d{2}$/;

                if (phoneNumberPattern.test(message.trim())) {
                  console.log(`📱 Valid phone number detected for payment: ${message.trim()}`);
                  continue; // Just validate, don't process payment yet
                }

                if (cardNumberPattern.test(message.trim())) {
                  console.log(`💳 Valid card number detected for payment: ${message.trim()}`);
                  continue; // Just validate, don't process payment yet
                }

                if (cvvPattern.test(message.trim()) || expiryPattern.test(message.trim())) {
                  console.log(`🔒 Payment details detected: ${message.trim()}`);
                  continue; // Just validate, don't process payment yet
                }

                if (paymentConfirmations && hasPaymentContext) {
                  try {
                    console.log(`💰 Processing PAYMENT confirmation for challan ID ${challan.id}`);
                    
                    const updatedChallan = await storage.updateChallanPayment(challan.id, true);
                    if (updatedChallan) {
                      // Update ONLY payment field
                      challan.paid = true;
                      paymentProcessedInThisRequest = true;
                      
                      console.log(`✅ PAYMENT processed successfully for challan ${challan.id}:`, {
                        paid: challan.paid,
                        challanNo: challan.challanNo,
                        amount: challan.penalty,
                        disputeRaised: challan.disputeRaised // Should remain unchanged
                      });
                    }
                  } catch (error) {
                    console.error('Error processing payment:', error);
                  }
                  continue; // Skip dispute processing for this challan
                }
              }

              // === BLOCK PAYMENT IF DISPUTE IS ACTIVE ===
              if ((hasPaymentKeyword || hasPaymentContext) && challan.disputeRaised) {
                console.log(`🚫 PAYMENT blocked - dispute is active for challan ${challan.id} (Status: ${challan.disputeStatus})`);
                // Let AI handle the blocking message
                continue;
              }

              // === BLOCK DISPUTE IF PAYMENT IS MADE ===
              if ((hasDisputeKeyword || hasDisputeContext) && challan.paid) {
                console.log(`🚫 DISPUTE blocked - challan ${challan.id} is already paid`);
                // Let AI handle the blocking message
                continue;
              }
            }
          }

          // Build conversation context using ONLY the database system prompt
          let conversationContext = systemPrompt + "\n\n";

          // Add current challan status information for AI awareness (capture status BEFORE any updates)
          if (vehicleChallans && vehicleChallans.length > 0) {
            conversationContext += "CURRENT CHALLAN STATUS INFORMATION:\n";
            vehicleChallans.forEach((challan: any) => {
              conversationContext += `- Challan ${challan.challanNo}: `;
              if (challan.paid) {
                if (paymentProcessedInThisRequest) {
                  conversationContext += `PAYMENT JUST PROCESSED SUCCESSFULLY (Amount: Rs. ${challan.penalty}) - acknowledge the successful payment and provide receipt\n`;
                } else {
                  conversationContext += "ALREADY PAID (do not suggest payment)\n";
                }
              }
              if (challan.disputeRaised) {
                if (disputeSubmittedInThisRequest) {
                  conversationContext += `DISPUTE JUST SUBMITTED SUCCESSFULLY (Status: ${challan.disputeStatus}) - acknowledge the successful submission\n`;
                } else {
                  conversationContext += `DISPUTE ALREADY RAISED (Status: ${challan.disputeStatus}) - BLOCK ALL PAYMENT ATTEMPTS - inform user they cannot pay while dispute is active\n`;
                }
              }
              if (!challan.paid && !challan.disputeRaised) {
                conversationContext += "Available for payment or dispute\n";
              }
            });
            conversationContext += "\n";
          }

          // Add special instructions for recent actions
          if (paymentProcessedInThisRequest) {
            conversationContext += "IMPORTANT: A payment was just successfully processed in this conversation. Generate a receipt number and acknowledge the successful payment. Provide confirmation details.\n\n";
          }

          if (disputeSubmittedInThisRequest) {
            conversationContext += "IMPORTANT: A dispute was just successfully submitted in this conversation. Acknowledge the successful submission and provide next steps. Do not say the dispute was already raised before.\n\n";
          }

          // Handle privacy-aware vehicle queries
          if (hasOtherVehicleQuery && !isOtherVehicleSpecified) {
            conversationContext += "PRIVACY CHECK REQUIRED: User asked about another vehicle without specifying number. Ask: 'Do you want to know about another vehicle? (Yes/No)'. If yes, respond: 'Please go to the vehicles page to select a different vehicle: Settings → Vehicle Management'\n\n";
          }

          if (isOtherVehicleSpecified) {
            // STEP 1: Check CNIC ownership first
            const verification = await verifyVehicleAccess(user.id, user.cnic, specifiedVehicle);
            
            if (!verification.isOwner) {
              // User doesn't own vehicle by CNIC - deny access
              conversationContext += `IMPORTANT: User asked about vehicle ${specifiedVehicle} but they don't own it by CNIC. Provide privacy message: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential."\n\n`;
            } else {
              // STEP 2: Check if vehicle is in user's registered list
              const userVehicles = await storage.getUserVehicles(user.id);
              const isInVehicleList = userVehicles.some(v => v.registrationNumber.trim().toUpperCase() === specifiedVehicle.trim().toUpperCase());
              
              if (!isInVehicleList) {
                // Owned by CNIC but not in vehicle list - don't show details
                conversationContext += `IMPORTANT: User asked about vehicle ${specifiedVehicle} which they own by CNIC but is not in their registered vehicle list. Provide message: "I can only provide challan information for vehicles that are registered in your account. If you own vehicle ${specifiedVehicle}, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle."\n\n`;
              } else {
                // Both conditions met - proceed without asking questions
                conversationContext += `VEHICLE SWITCH: User asked about registered vehicle "${specifiedVehicle}" which is different from current vehicle "${vehicleNumber}". Switch immediately and show details without asking questions.\n\n`;
              }
            }
          }

          conversationContext += `CONVERSATION CONTEXT:\n`;

          // Handle vehicle number detection and switching logic
          const vehicleQuery = await ChatVehicleHandler.processVehicleQuery(
            message, 
            user.id, 
            user.cnic, 
            vehicleNumber
          );

          // Check for Yes/No responses to previous vehicle confirmation questions
          const isYesResponse = /^(yes|YES)$/i.test(message.trim());
          const isNoResponse = /^(no|NO)$/i.test(message.trim());

          // If user responded "Yes" to a generic vehicle request
          if (isYesResponse && history && history.length > 0) {
            const lastMessage = history[history.length - 1];
            if (lastMessage && !lastMessage.isUser && lastMessage.content.includes("Do you want to know about another vehicle?")) {
              conversationContext += `IMPORTANT: User confirmed they want to know about another vehicle. Provide redirect message: "Please go to the vehicles page to select a different vehicle. You can access it through: Settings → Vehicle Management"\n\n`;
            } else if (lastMessage && !lastMessage.isUser && lastMessage.content.includes("Do you want to query about vehicle")) {
              // Extract vehicle number from previous question
              const vehicleMatch = lastMessage.content.match(/vehicle\s+([A-Z]{2,3}\s?\d{3,4})/i);
              if (vehicleMatch) {
                const requestedVehicle = vehicleMatch[1];

                // Use comprehensive CNIC verification instead of just checking registered vehicles
                const verification = await verifyVehicleAccess(user.id, user.cnic, requestedVehicle);
                
                if (!verification.authorized) {
                  conversationContext += `IMPORTANT: User confirmed query about vehicle ${requestedVehicle} but access denied by CNIC verification. Provide privacy message: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential. If you own vehicle ${requestedVehicle}, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle."\n\n`;
                } else {
                  // Vehicle is owned by user - fetch its challan data and include in context
                  try {
                    const vehicleChallans = await storage.getChallansByVehicleNumber(requestedVehicle);
                    // Filter challans by user CNIC for security
                    const authorizedChallans = vehicleChallans.filter(challan => challan.cnic === user.cnic);

                    conversationContext += `SPECIAL_INSTRUCTION: ADD_VEHICLE_TO_SUMMARY:${requestedVehicle}\n`;

                    if (authorizedChallans.length > 0) {
                      conversationContext += `IMPORTANT: User confirmed query about owned vehicle ${requestedVehicle}. This vehicle has been added to your summary.\n\n`;
                      conversationContext += `${requestedVehicle} Challan Details:\n`;
                      authorizedChallans.forEach((challan: any, index: number) => {
                        conversationContext += `Challan ${index + 1} (${requestedVehicle}):\n`;
                        conversationContext += `- Challan No: ${challan.challanNo}\n`;
                        conversationContext += `- Violation: ${challan.violationType}\n`;
                        conversationContext += `- Fine Amount: PKR ${challan.penalty}\n`;
                        conversationContext += `- Location: ${challan.placeOfViolation}\n`;
                        conversationContext += `- Date: ${challan.dueDate}\n`;
                        conversationContext += `- Status: ${challan.paid ? "PAID" : "UNPAID"}\n`;
                        conversationContext += `- Owner: ${challan.owner}\n`;
                        conversationContext += `- Vehicle: ${challan.make} ${challan.year}\n`;
                        if (challan.disputeRaised) {
                          conversationContext += `- Dispute Status: ${challan.disputeStatus}\n`;
                        }
                        conversationContext += `\n`;
                      });
                    } else {
                      conversationContext += `IMPORTANT: User confirmed query about owned vehicle ${requestedVehicle}. This vehicle has been added to your summary but has no active challans.\n\n`;
                    }
                  } catch (error) {
                    console.error(`Error fetching challans for vehicle ${requestedVehicle}:`, error);
                    conversationContext += `SPECIAL_INSTRUCTION: ADD_VEHICLE_TO_SUMMARY:${requestedVehicle}\n`;
                    conversationContext += `IMPORTANT: User confirmed query about owned vehicle ${requestedVehicle}. This vehicle has been added to your summary.\n\n`;
                  }
                }
              }
            }
          }

          // If user responded "No" to vehicle confirmation
          if (isNoResponse && history && history.length > 0) {
            const lastMessage = history[history.length - 1];
            if (lastMessage && !lastMessage.isUser && (lastMessage.content.includes("Do you want to know about another vehicle?") || lastMessage.content.includes("Do you want to query about vehicle"))) {
              conversationContext += `IMPORTANT: User declined vehicle query. Continue with current conversation and ask if there's anything else you can help with.\n\n`;
            }
          }

          if (vehicleQuery.needsVehicleSelection) {
            conversationContext += `IMPORTANT: User wants to select another vehicle. Ask for confirmation first.\n\n`;
          } else if (vehicleQuery.needsVehicleSwitch && vehicleQuery.authorized) {
            conversationContext += `IMPORTANT: User is asking about vehicle ${vehicleQuery.vehicleNumber} which they own but is different from current vehicle ${vehicleNumber}. Ask if they want to switch to view that vehicle'sdetails.\n\n`;
          } else if (!vehicleQuery.authorized && vehicleQuery.vehicleNumber) {
            conversationContext += `IMPORTANT: User asked about vehicle ${vehicleQuery.vehicleNumber}. Ask for confirmation first before providing any information.\n\n`;
          }

          // Enhanced security protection with vehicle list verification
          const detectedVehicle = ChatVehicleHandler.containsVehicleNumber(message);
          if (detectedVehicle && (!vehicleNumber || detectedVehicle !== vehicleNumber)) {
            // Check if vehicle is in user's registered vehicle list
            const userVehicles = await storage.getUserVehicles(user.id);
            const isInVehicleList = userVehicles.some(v => v.registrationNumber.trim().toUpperCase() === detectedVehicle.trim().toUpperCase());

            if (!isInVehicleList) {
              conversationContext += `SECURITY ALERT: User mentioned vehicle ${detectedVehicle} which is not in their registered vehicle list. Provide security message immediately: "Due to privacy and security policies I cannot display challan information for the specified vehicle, because it's confidential. If ${detectedVehicle} belongs to you, please add it to your vehicle list by going to: Settings → Vehicle Management → Add Vehicle."\n\n`;
            } else if (!vehicleNumber) {
              conversationContext += `SECURITY ALERT: User mentioned registered vehicle ${detectedVehicle} without having a vehicle selected. Ask: "Do you want to query about vehicle ${detectedVehicle}? (Yes or No)" before providing any information.\n\n`;
            } else {
              conversationContext += `SECURITY ALERT: User mentioned registered vehicle ${detectedVehicle} which is different from current vehicle ${vehicleNumber}. Ask: "Do you want to query about vehicle ${detectedVehicle}? (Yes or No)" before providing any information.\n\n`;
            }
          }

          // Add vehicle and challan context if provided
          if (currentVehicles.length > 0 && currentChallans.length > 0) {
            if (currentVehicles.length === 1) {
              conversationContext += `User Information - Vehicle: ${currentVehicles[0]}`;
            } else {
              conversationContext += `User Information - Vehicles: ${currentVehicles.join(', ')} (${currentVehicles.length} vehicles)`;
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
            conversationContext += "No specific vehicle/challan information provided.\n\n";
          }

          if (history && history.length > 0) {
            conversationContext += "Full conversation history:\n";
            history.forEach((msg: any) => {
              conversationContext += `${msg.isUser ? "User" : "Assistant"}: ${msg.content}\n`;
            });
            conversationContext += "\n";
          }

          // CRITICAL: Language Detection and Response Language Enforcement
          const detectLanguage = (text: string): 'english' | 'urdu' | 'roman_urdu' => {
            // Check for Urdu script characters
            if (/[\u0600-\u06FF]/.test(text)) {
              return 'urdu';
            }
            
            // Check for Roman Urdu indicators
            const romanUrduIndicators = ['aap', 'main', 'kya', 'hai', 'karna', 'chahta', 'hun', 'karo', 'ke', 'se', 'mein', 'aur', 'yeh', 'woh'];
            const lowerText = text.toLowerCase();
            if (romanUrduIndicators.some(indicator => lowerText.includes(indicator))) {
              return 'roman_urdu';
            }
            
            // Default to English for vehicle numbers and English text
            return 'english';
          };

          const userLanguage = detectLanguage(message);
          
          // Add strict language enforcement instruction
          conversationContext += `\nCRITICAL LANGUAGE INSTRUCTION:
User wrote in: ${userLanguage.toUpperCase()}
YOU MUST respond in: ${userLanguage.toUpperCase()} ONLY
- If user language is ENGLISH: Respond only in English
- If user language is URDU: Respond only in Urdu script  
- If user language is ROMAN_URDU: Respond only in Roman Urdu
NEVER mix languages in your response!\n\n`;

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

          // Get system prompt even for error handling - no hardcoded responses
          try {
            const systemPrompt = await storage.getSystemPrompt();
            const errorContext = `${systemPrompt}\n\nIMPORTANT: You are experiencing a temporary technical issue with the AI service. Please respond as your character but inform the user about the technical difficulty and suggest they try again shortly. Do not use generic error messages.\n\nUser Message: ${message}\nAssistant:`;

            // Try to use the system prompt even for error responses
            if (genAI) {
              try {
                const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
                const errorResult = await model.generateContent(errorContext);
                const errorResponse = errorResult.response.text().replace(/[_*`#\-]/g, "");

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
            console.error("Error getting system prompt for error handling:", promptError);
          }

          // Final fallback - minimal response
          const fallbackResponse = "I'm experiencing technical difficulties. Please try again in a moment.";
          res.write(
            `data: ${JSON.stringify({ chunk: fallbackResponse, done: true, fullResponse: fallbackResponse })}\n\n`,
          );
          res.end();
        }
      } else {
        // Even when no API key is available, try to use system prompt for consistent messaging
        try {
          const systemPrompt = await storage.getSystemPrompt();
          const noApiContext = `${systemPrompt}\n\nIMPORTANT: The AI service is not configured (no API key). Please respond as your character but inform the user that the administrator needs to configure the AI service. Do not use generic technical messages.\n\nUser Message: ${message}\nAssistant:`;

          const response = "The AI service is not currently configured. Please contact the administrator to set up the system.";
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
  app.post("/api/challans/:challanId/dispute", authenticateJWT, async (req, res) => {
    try {
      const { challanId } = req.params;
      const { reason } = req.body;
      const user = (req as any).user;

      // Validate inputs
      if (!reason || reason.trim().length === 0) {
        return res.status(400).json({ 
          error: "Dispute reason is required" 
        });
      }

      // Get the challan to verify ownership and current status
      const challan = await storage.getChallanById(parseInt(challanId));
      if (!challan) {
        return res.status(404).json({ 
          error: "Challan not found" 
        });
      }

      // Verify user owns this vehicle (CNIC verification)
      if (challan.cnic !== user.cnic) {
        return res.status(403).json({ 
          error: "Unauthorized: You can only dispute your own challans" 
        });
      }

      // Check if challan is already paid
      if (challan.paid) {
        return res.status(400).json({ 
          error: "Cannot dispute a paid challan" 
        });
      }

      // Check if dispute already exists
      if (challan.disputeRaised) {
        return res.status(400).json({ 
          error: `You've already submitted a dispute for this challan. Current status: ${challan.disputeStatus}`,
          disputeStatus: challan.disputeStatus,
          disputeDate: challan.disputeDate
        });
      }

      // Raise the dispute
      const updatedChallan = await storage.raiseChallanDispute(parseInt(challanId), reason);

      // Simulate department assignment (in real system, this would trigger workflow)
      const assignedDepartments = [
        "Evidence Verification Department",
        "Traffic Investigation Unit", 
        "Dispute Resolution Cell"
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
          assignedDepartments
        }
      });

    } catch (error) {
      console.error("Error raising dispute:", error);
      res.status(500).json({ 
        error: "Failed to submit dispute" 
      });
    }
  });

  // Get dispute status for a challan
  app.get("/api/challans/:challanId/dispute-status", authenticateJWT, async (req, res) => {
    try {
      const { challanId } = req.params;
      const user = (req as any).user;

      const challan = await storage.getChallanById(parseInt(challanId));
      if (!challan) {
        return res.status(404).json({ 
          error: "Challan not found" 
        });
      }

      // Verify ownership
      if (challan.cnic !== user.cnic) {
        return res.status(403).json({ 
          error: "Unauthorized access" 
        });
      }

      res.json({
        challanId: challan.id,
        challanNo: challan.challanNo,
        vehicleNumber: challan.vehicleNumber,
        disputeRaised: challan.disputeRaised,
        disputeDate: challan.disputeDate,
        disputeStatus: challan.disputeStatus,
        canDispute: !challan.paid && !challan.disputeRaised
      });

    } catch (error) {
      console.error("Error getting dispute status:", error);
      res.status(500).json({ 
        error: "Failed to get dispute status" 
      });
    }
  });

  // Update dispute status (for department use - in real system would be restricted)
  app.put("/api/challans/:challanId/dispute-status", authenticateJWT, async (req, res) => {
    try {
      const { challanId } = req.params;
      const { status } = req.body;

      const validStatuses = ["Pending", "In Review", "Approved", "Rejected"];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ 
          error: "Invalid dispute status" 
        });
      }

      const updatedChallan = await storage.updateDisputeStatus(parseInt(challanId), status);
      if (!updatedChallan) {
        return res.status(404).json({ 
          error: "Challan not found" 
        });
      }

      res.json({
        success: true,
        message: "Dispute status updated",
        challan: {
          id: updatedChallan.id,
          challanNo: updatedChallan.challanNo,
          disputeStatus: updatedChallan.disputeStatus
        }
      });

    } catch (error) {
      console.error("Error updating dispute status:", error);
      res.status(500).json({ 
        error: "Failed to update dispute status" 
      });
    }
  });

  // Get all user's disputed challans
  app.get("/api/user/disputes", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;

      // Get all user vehicles first
      const userVehicles = await storage.getUserVehicles(user.id);
      const vehicleNumbers = userVehicles.map(v => v.registrationNumber);

      let allDisputes: any[] = [];

      // Get disputed challans for each vehicle
      for (const vehicleNumber of vehicleNumbers) {
        const challans = await storage.getChallansByVehicleNumber(vehicleNumber);
        const disputedChallans = challans.filter(c => c.disputeRaised);
        allDisputes = [...allDisputes, ...disputedChallans];
      }

      res.json({
        disputes: allDisputes.map(challan => ({
          id: challan.id,
          challanNo: challan.challanNo,
          vehicleNumber: challan.vehicleNumber,
          violationType: challan.violationType,
          penalty: challan.penalty,
          disputeDate: challan.disputeDate,
          disputeStatus: challan.disputeStatus,
          placeOfViolation: challan.placeOfViolation,
          dueDate: challan.dueDate
        }))
      });

    } catch (error) {
      console.error("Error getting user disputes:", error);
      res.status(500).json({ 
        error: "Failed to get disputes" 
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