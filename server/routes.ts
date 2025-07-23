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
import { ChatHistoryService } from "./chat-history-service";
import { 
  getHumanizedSystemPrompt, 
  getChallanStatusPrompt, 
  getPaymentValidationMessage, 
  getDisputeValidationMessage,
  getConversationalResponse,
  detectLanguage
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
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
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

  // Chat endpoint with streaming support - Enhanced with personalized history
  app.post("/api/chat", authenticateJWT, async (req, res) => {
    try {
      const { message, vehicleNumber, vehicleChallans, history } = req.body;
      const user = (req as any).user;

      if (!message) {
        return res.status(400).json({ error: "Message is required" });
      }

      // Detect user's preferred language from their message
      const detectedLanguage = detectLanguage(message);
      console.log(`Detected language: ${detectedLanguage} for message: "${message}"`);
      
      // Store language preference for this session
      await ChatHistoryService.updateUserLanguage(user.id, detectedLanguage);

      // Record user interaction patterns
      await ChatHistoryService.recordUserLogin(user.id);
      
      // Analyze and record query type
      const queryType = ChatHistoryService.analyzeQueryType(message);
      await ChatHistoryService.recordQueryType(user.id, queryType);

      // Record vehicle query if vehicle number is provided
      if (vehicleNumber) {
        await ChatHistoryService.recordVehicleQuery(user.id, vehicleNumber);
        await ChatHistoryService.updateLastActiveVehicle(user.id, vehicleNumber);
      }

      // Get or create chat session
      const session = await ChatHistoryService.getOrCreateSession(user.id, vehicleNumber);

      // Generate comprehensive user context
      const userContext = await ChatHistoryService.generateUserContext(user.id, vehicleNumber);

      // Set up streaming headers
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "Cache-Control");

      // Build context data for vehicle challans
      let contextData = "";
      if (vehicleNumber && vehicleChallans && vehicleChallans.length > 0) {
        contextData = `Current Vehicle: ${vehicleNumber}\n`;
        contextData += `Total Challans: ${vehicleChallans.length}\n\n`;
        
        vehicleChallans.forEach((challan: any, index: number) => {
          contextData += `Challan ${index + 1}:\n`;
          contextData += `- Challan No: ${challan.challanNo}\n`;
          contextData += `- Violation: ${challan.violationType}\n`;
          contextData += `- Fine Amount: PKR ${challan.penalty}\n`;
          contextData += `- Location: ${challan.placeOfViolation}\n`;
          contextData += `- Date: ${challan.dueDate}\n`;
          contextData += `- Status: ${challan.paid ? "PAID" : "UNPAID"}\n`;
          contextData += `- Owner: ${challan.owner}\n`;
          contextData += `- Vehicle: ${challan.make} ${challan.year}\n\n`;
        });
      }

      if (genAI) {
        try {
          const systemPrompt = await storage.getSystemPrompt();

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

          // Enhanced Smart Validation: Check for payment/dispute validation first
          let validationMessage = "";
          if (vehicleChallans && vehicleChallans.length > 0) {
            for (const challan of vehicleChallans) {
              // Check for payment attempts on paid challans (multiple language keywords)
              const paymentKeywords = ['pay', 'payment', 'ada', 'paisa', 'رقم', 'ادائیگی', 'پیسے'];
              const hasPaymentKeyword = paymentKeywords.some(keyword => 
                message.toLowerCase().includes(keyword.toLowerCase())
              );
              
              if (hasPaymentKeyword && challan.paid) {
                validationMessage = getPaymentValidationMessage(challan, message);
                break;
              }
              
              // Check for dispute attempts on already disputed challans (multiple language keywords)
              const disputeKeywords = [
                'dispute', 'اعتراض', 'شکایت', 'itiraz', 'complaint', 'object', 'raise',
                'want to dispute', 'want to raise', 'file dispute', 'submit dispute',
                'challenge this', 'contest this', 'disagree with', 'raise the dispute'
              ];
              const hasDisputeKeyword = disputeKeywords.some(keyword => 
                message.toLowerCase().includes(keyword.toLowerCase())
              );
              
              if (hasDisputeKeyword) {
                if (challan.disputeRaised) {
                  validationMessage = `You've already submitted a dispute for this challan. It is currently marked as ${challan.disputeStatus}. You'll be notified once it is reviewed.`;
                  break;
                }
                // For new disputes, provide basic challan information
                validationMessage = `Challan Information:
• Vehicle: ${challan.vehicleNumber}
• Date: ${challan.dueDate}
• Violation: ${challan.violationType}
• Fine Amount: PKR ${challan.penalty}

Please briefly explain why you believe this challan is incorrect.`;
                break;
              }
              
              // Check if this might be a dispute reason (after initial dispute request)
              const disputeReasonIndicators = [
                'was not', 'wasn\'t', 'speed limit', 'wrong', 'incorrect', 'false', 'mistake', 
                'not guilty', 'not my fault', 'technical error', 'camera malfunction',
                'emergency', 'medical', 'stolen', 'borrowed', 'max speed', 'limit',
                'nahi tha', 'galat', 'ghalat', 'ghalti'
              ];
              const hasDisputeReasonKeywords = disputeReasonIndicators.some(indicator => 
                message.toLowerCase().includes(indicator.toLowerCase())
              );
              
              // If user is providing what seems like a dispute reason and challan exists
              if (hasDisputeReasonKeywords && !challan.disputeRaised && !challan.paid && message.length > 10) {
                // Validate the reason with AI before processing
                const isValidReason = await validateDisputeReason(message, challan);
                
                if (isValidReason) {
                  try {
                    const disputeResult = await storage.raiseChallanDispute(challan.id, message);
                    if (disputeResult) {
                      validationMessage = `Your dispute has been submitted successfully. Our team will review it, and you'll receive an update within 72 hours.`;
                      break;
                    }
                  } catch (error) {
                    console.error('Error auto-submitting dispute:', error);
                    validationMessage = `Unable to submit dispute at this time. Please try again later.`;
                    break;
                  }
                } else {
                  validationMessage = `Please provide a valid reason that clearly explains why this challan may be incorrect. The recorded violation is '${challan.violationType}'.`;
                  break;
                }
              }
              
              // Check for dispute status inquiries
              const statusKeywords = ['status', 'update', 'progress', 'کیا حال', 'kya haal', 'haal'];
              const hasStatusKeyword = statusKeywords.some(keyword => 
                message.toLowerCase().includes(keyword.toLowerCase())
              );
              
              if (hasStatusKeyword) {
                if (challan.disputeRaised) {
                  validationMessage = `Your dispute for Challan No. ${challan.challanNo} is currently marked as ${challan.disputeStatus}. You'll be notified once a decision is made.`;
                } else {
                  validationMessage = `No dispute has been submitted for this challan yet. Would you like to raise one now?`;
                }
                break;
              }
            }
          }

          // If validation message exists, return it immediately
          if (validationMessage) {
            res.write(`data: ${JSON.stringify({ chunk: validationMessage, done: true, fullResponse: validationMessage })}\n\n`);
            res.end();
            return;
          }

          // Build enhanced conversation context with humanized prompts
          let conversationContext = getHumanizedSystemPrompt(userContext, contextData, message);
          
          // Add challan status warnings for AI context
          if (vehicleChallans && vehicleChallans.length > 0) {
            vehicleChallans.forEach((challan: any) => {
              conversationContext += getChallanStatusPrompt(challan);
            });
          }

          // Language handling is now controlled by the system prompt

          conversationContext += `
---
`;

          // Add vehicle and challan context if provided
          if (vehicleNumber && vehicleChallans && vehicleChallans.length > 0) {
            conversationContext += `User Information - Vehicle: ${vehicleNumber}
Total Challans Found: ${vehicleChallans.length}

Challan Details:
`;

            vehicleChallans.forEach((challan: any, index: number) => {
              conversationContext += `
Challan ${index + 1}:
- Vehicle: ${challan.vehicleNumber}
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

          // Save both user message and bot response to history
          await ChatHistoryService.saveMessage(session.id, user.id, message, true, vehicleNumber, queryType);
          await ChatHistoryService.saveMessage(session.id, user.id, fullResponse, false, vehicleNumber, "response");

          // Add topic to frequent topics if it's a specific query type
          if (queryType !== "general_chat") {
            await ChatHistoryService.addFrequentTopic(user.id, queryType);
          }

          res.write(
            `data: ${JSON.stringify({ chunk: "", done: true, fullResponse })}\n\n`,
          );
          res.end();
        } catch (aiError: any) {
          console.error("Gemini AI error:", aiError);
          let errorMsg =
            "I'm having trouble connecting to my AI service right now. However, I can still help you with basic e-challan inquiries. Try entering a vehicle number like 'LEA-1234' to see challan details.";

          // Provide specific error messages for common issues
          if (aiError.status === 503) {
            errorMsg =
              "The AI service is temporarily busy. Please try again in a moment. In the meantime, I can help with basic e-challan queries - just provide your vehicle number.";
          } else if (aiError.status === 429) {
            errorMsg =
              "Too many requests to the AI service. Please wait a moment before trying again.";
          }

          res.write(
            `data: ${JSON.stringify({ chunk: errorMsg, done: true, fullResponse: errorMsg })}\n\n`,
          );
          res.end();
        }
      } else {
        // Fallback responses when no API key - use system prompt for guidance
        let response = "";
        const lowerMessage = message.toLowerCase();
        
        // Get the system prompt for context-aware responses
        const systemPrompt = await storage.getSystemPrompt();

        if (vehicleChallans && vehicleChallans.length > 1) {
          response = `I found ${vehicleChallans.length} challans for vehicle ${vehicleNumber}:\n\n`;

          vehicleChallans.forEach((challan: any, index: number) => {
            response += `=== Challan ${index + 1} ===
• Challan Number: ${challan.challanNo}
• Violation: ${challan.violationType}
• Fine Amount: PKR ${challan.penalty}
• Location: ${challan.placeOfViolation}
• Date: ${challan.dueDate}
• Status: ${challan.paid ? "PAID" : "UNPAID"}

`;
          });

          response += "Would you like help with payment or dispute processes for any of these challans?";
        } else if (vehicleChallans && vehicleChallans.length === 1) {
          const challan = vehicleChallans[0];
          response = `Here are the details for vehicle ${vehicleNumber}:

Challan Details:
• Challan Number: ${challan.challanNo}
• Violation: ${challan.violationType}
• Fine Amount: PKR ${challan.penalty}
• Location: ${challan.placeOfViolation}
• Date: ${challan.dueDate}
• Status: ${challan.paid ? "PAID" : "UNPAID"}
• Owner: ${challan.owner}
• Vehicle: ${challan.make} ${challan.year}

Would you like me to help you with:
• Payment assistance
• Starting a dispute process
• More information about this violation?`;
        } else if (lowerMessage.includes("what is e-challan") || lowerMessage.includes("what is e challan")) {
          // Use system prompt guidance for e-challan explanation
          response = `E-challan Pakistan mein traffic violations ke liye ek digital system hai. Jab koi traffic rule toota hai, to traffic police electronic tareeqay se ek challan jaari karti hai. Ismein aap apni violations ki details online dekh sakte hain aur fine bhi JazzCash, Easypaisa, ya bank transfer ke through online ada kar sakte hain. Iska maqsad challan process ko zyada efficient, transparent aur convenient banana hai.

How can I assist you further?
Drive safely!`;
        } else if (
          lowerMessage.includes("fine") ||
          lowerMessage.includes("detail")
        ) {
          response =
            "To view fine details, please provide your vehicle number (e.g., LEA-1234). I can show you comprehensive information about any pending challans.";
        } else if (lowerMessage.includes("dispute")) {
          response =
            "To dispute a fine, you'll need:\n• Valid driving license\n• Vehicle registration\n• Evidence supporting your case\n\nYou can file a dispute online or visit the nearest traffic police office. Would you like specific guidance for your case?";
        } else if (
          lowerMessage.includes("evidence") ||
          lowerMessage.includes("photo") ||
          lowerMessage.includes("video")
        ) {
          response =
            "Evidence (photos/videos) can be viewed online through the e-challan portal. Enter your vehicle number and I'll help you access the evidence for your specific challan.";
        } else if (lowerMessage.includes("pay")) {
          response =
            "You can pay your e-challan through:\n• Online portal: echallan.punjab.gov.pk\n• Mobile banking apps\n• ATM machines\n• Designated bank branches\n\nProvide your vehicle number for specific payment details.";
        } else {
          response =
            "Welcome to E-Challan Assistant! I can help you with:\n\n• View details of fines\n• Dispute process guidance\n• Evidence viewing\n• Payment options\n• General traffic information\n\nPlease tell me what you need help with, or provide your vehicle number for specific challan details.";
        }

        res.write(
          `data: ${JSON.stringify({ chunk: response, done: true, fullResponse: response })}\n\n`,
        );
        res.end();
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

  // Dispute submission endpoint
  app.post("/api/challans/:challanId/dispute", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      const { challanId } = req.params;
      const { reason, evidence } = req.body;

      // Get the challan first to verify ownership
      const [challan] = await db
        .select()
        .from(challans)
        .where(eq(challans.id, parseInt(challanId)));

      if (!challan) {
        return res.status(404).json({ error: "Challan not found" });
      }

      // Check if dispute already exists
      if (challan.disputeRaised) {
        return res.status(400).json({ 
          error: "Dispute already raised for this challan",
          disputeStatus: challan.disputeStatus,
          disputeDate: challan.disputeDate
        });
      }

      // Verify vehicle ownership through CNIC
      if (challan.cnic !== user.cnic) {
        return res.status(403).json({ error: "Not authorized to dispute this challan" });
      }

      // Update challan with dispute information
      const [updatedChallan] = await db
        .update(challans)
        .set({
          disputeRaised: true,
          disputeDate: new Date(),
          disputeStatus: "pending"
        })
        .where(eq(challans.id, parseInt(challanId)))
        .returning();

      res.json({
        success: true,
        message: "Dispute submitted successfully",
        challan: updatedChallan,
        disputeId: `DSP${challanId}${Date.now()}`
      });

    } catch (error) {
      console.error("Error submitting dispute:", error);
      res.status(500).json({ error: "Failed to submit dispute" });
    }
  });

  // ===== Chat History and User Preferences API Endpoints =====

  // Get user preferences
  app.get("/api/user/preferences", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      const preferences = await ChatHistoryService.getUserPreferences(user.id);
      res.json(preferences);
    } catch (error) {
      console.error("Error fetching user preferences:", error);
      res.status(500).json({ error: "Failed to fetch user preferences" });
    }
  });

  // Update user preferences
  app.put("/api/user/preferences", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      const updates = req.body;
      
      const updatedPreferences = await ChatHistoryService.updateUserPreferences(user.id, updates);
      res.json(updatedPreferences);
    } catch (error) {
      console.error("Error updating user preferences:", error);
      res.status(500).json({ error: "Failed to update user preferences" });
    }
  });

  // Get user interaction patterns
  app.get("/api/user/interaction-patterns", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      const patterns = await ChatHistoryService.getUserInteractionPatterns(user.id);
      res.json(patterns);
    } catch (error) {
      console.error("Error fetching interaction patterns:", error);
      res.status(500).json({ error: "Failed to fetch interaction patterns" });
    }
  });

  // Get user chat sessions
  app.get("/api/user/chat-sessions", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      const limit = parseInt(req.query.limit as string) || 10;
      const sessions = await ChatHistoryService.getUserSessions(user.id, limit);
      res.json(sessions);
    } catch (error) {
      console.error("Error fetching chat sessions:", error);
      res.status(500).json({ error: "Failed to fetch chat sessions" });
    }
  });

  // Get chat history for a specific session or vehicle
  app.get("/api/user/chat-history", authenticateJWT, async (req, res) => {
    try {
      const user = (req as any).user;
      const vehicleNumber = req.query.vehicleNumber as string;
      const limit = parseInt(req.query.limit as string) || 20;
      
      const history = await ChatHistoryService.getUserChatHistory(user.id, vehicleNumber, limit);
      res.json(history);
    } catch (error) {
      console.error("Error fetching chat history:", error);
      res.status(500).json({ error: "Failed to fetch chat history" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
