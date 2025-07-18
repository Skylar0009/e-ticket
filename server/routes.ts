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

// Initialize Gemini AI
const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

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

    const [challan] = await db
      .select()
      .from(challans)
      .where(eq(challans.vehicleNumber, cleanVehicle));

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
      const vehicles = await storage.getUserVehicles(user.id);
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

  // Chat endpoint with streaming support - now protected and supports multiple vehicles
  app.post("/api/chat", authenticateJWT, async (req, res) => {
    try {
      const { message, history } = req.body;

      if (!message) {
        return res.status(400).json({ error: "Message is required" });
      }

      // Enhanced regex patterns for better detection
      const vehicleRegex = /[A-Z]{2,3}[-\s]?\d{3,4}/gi;
      const cnicRegex = /\d{5}[-\s]?\d{7}[-\s]?\d{1}/g;
      const challanRegex = /CH[-\s]?\d{4}[-\s]?\d{6}/gi;

      // Extract all possible lookup keys
      const vehicleMatches = message.match(vehicleRegex);
      const cnicMatches = message.match(cnicRegex);
      const challanMatches = message.match(challanRegex);

      // Set up streaming headers
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "Cache-Control");

      // REPLACED WITH DEBUG VERSION: Vehicle lookup section
      let contextData = "";
      let foundChallans = [];

      // Enhanced lookup logic with debugging
      if (vehicleMatches && vehicleMatches.length > 0) {
        console.log("🔍 Detected vehicle numbers:", vehicleMatches);

        // Try each detected vehicle number
        for (const vehicleMatch of vehicleMatches) {
          const normalizedVehicle = vehicleMatch
            .replace(/[-\s]/g, " ")
            .toUpperCase();
          console.log(
            `🔍 Processing vehicle: "${vehicleMatch}" → normalized: "${normalizedVehicle}"`,
          );

          const challan = await getChallanByVehicleNumber(normalizedVehicle);

          if (challan) {
            console.log(`✅ Found challan for ${normalizedVehicle}:`, challan);
            foundChallans.push(challan);
          } else {
            console.log(`❌ No challan found for ${normalizedVehicle}`);

            // Let's also try some variations to debug format issues
            const variations = [
              vehicleMatch.toUpperCase(), // Original format
              vehicleMatch.replace(/[-\s]/g, "").toUpperCase(), // No spaces/dashes
              vehicleMatch.replace(/[-\s]/g, "-").toUpperCase(), // With dashes
              vehicleMatch.replace(/\s/g, "").toUpperCase(), // No spaces only
            ];

            console.log(
              `🔍 Trying variations for ${vehicleMatch}:`,
              variations,
            );

            for (const variation of variations) {
              if (variation !== normalizedVehicle) {
                // Don't repeat the same query
                console.log(` Testing: "${variation}"`);
                const variationResult =
                  await getChallanByVehicleNumber(variation);
                if (variationResult) {
                  console.log(
                    `✅ Found with variation "${variation}":`,
                    variationResult,
                  );
                  foundChallans.push(variationResult);
                  break;
                }
              }
            }
          }
        }
      }

      // Build context data for all found challans
      if (foundChallans.length > 0) {
        contextData = `Found ${foundChallans.length} vehicle(s):\n`;

        foundChallans.forEach((challan, index) => {
          contextData += `
Vehicle ${index + 1}: ${challan.vehicleNumber}
- Violation: ${challan.violationType}
- Fine Amount: ${challan.fineAmount}
- Location: ${challan.location}
- Date & Time: ${challan.dateTime}
- Status: ${challan.status}
- Challan Number: ${challan.challanNumber}
- Evidence Available: ${challan.evidenceAvailable ? "Yes - Photo/video evidence available" : "No evidence available"}
- Payment Link: ${challan.paymentLink}
`;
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

          // Build enhanced conversation context following hybrid retrieval approach
          let conversationContext = systemPrompt + "\n\n";

          // Add specific instructions for humanized responses
          conversationContext += `If you are provided structured user information, use it to give clear and polite replies in plain English. If no data is available, kindly inform the user and help them with next steps.

Do not return markdown or symbols like *, #, or _.
Respond in plain, polite English with empathy.

---
`;

          // Update the conversation context building section for multiple vehicles
          if (foundChallans.length > 0) {
            conversationContext += `User Information - ${foundChallans.length} Vehicle(s) Found:
`;

            foundChallans.forEach((challan, index) => {
              conversationContext += `
Vehicle ${index + 1}:
Vehicle: ${challan.vehicleNumber}
Violation: ${challan.violationType}
Location: ${challan.location}
Fine: ${challan.fineAmount}
Time: ${challan.dateTime}
Status: ${challan.status}
Challan Number: ${challan.challanNumber}
Evidence: ${challan.evidenceAvailable ? "Photo/video evidence available" : "No evidence available"}
Payment Link: ${challan.paymentLink}

`;
            });
          } else {
            conversationContext +=
              "No user info was found for this request.\n\n";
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
        // Fallback responses when no API key - updated for multiple vehicles
        let response = "";
        const lowerMessage = message.toLowerCase();

        if (foundChallans.length > 1) {
          response = `I found details for ${foundChallans.length} vehicles:\n\n`;

          foundChallans.forEach((challan, index) => {
            response += `=== Vehicle ${index + 1}: ${challan.vehicleNumber} ===
• Challan Number: ${challan.challanNumber}
• Violation: ${challan.violationType}
• Fine Amount: ${challan.fineAmount}
• Location: ${challan.location}
• Date & Time: ${challan.dateTime}
• Status: ${challan.status}
${challan.evidenceAvailable ? "• Evidence: Photo/video available" : ""}
• Payment Link: ${challan.paymentLink}

`;
          });

          response +=
            "Would you like specific details about any of these vehicles or help with payment/dispute processes?";
        } else if (foundChallans.length === 1) {
          const challan = foundChallans[0];
          response = `Here are the details for vehicle ${challan.vehicleNumber}:

Challan Details:
• Challan Number: ${challan.challanNumber}
• Violation: ${challan.violationType}
• Fine Amount: ${challan.fineAmount}
• Location: ${challan.location}
• Date & Time: ${challan.dateTime}
• Status: ${challan.status}

${challan.evidenceAvailable ? "Photo/video evidence is available for this violation." : ""}

Payment Options:
You can pay online at: ${challan.paymentLink}

Would you like me to help you with:
• Viewing the evidence
• Starting a dispute process
• Payment assistance
• More information about this violation?`;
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
