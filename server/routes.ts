import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { authenticateToken, hashPassword, comparePasswords, generateToken } from "./auth";
import { insertUserSchema, insertVehicleSchema, authFormSchema, vehicleFormSchema, cnicSchema } from "@shared/schema";
import { z } from "zod";

export function registerRoutes(app: Express): Server {
  
  // ===== AUTHENTICATION ROUTES =====
  
  // Check if CNIC exists in database
  app.post("/api/auth/check-cnic", async (req, res) => {
    try {
      const cnic = req.body.cnic;
      
      // Validate CNIC format (13 digits)
      if (!cnic || !/^\d{13}$/.test(cnic)) {
        return res.status(400).json({ error: "CNIC must be exactly 13 digits" });
      }
      
      const user = await storage.getUserByCnic(cnic);
      
      res.json({ 
        exists: !!user,
        cnic: cnic 
      });
    } catch (error) {
      console.error("CNIC check error:", error);
      res.status(500).json({ error: "Failed to check CNIC" });
    }
  });

  // User registration
  app.post("/api/auth/register", async (req, res) => {
    try {
      const validatedData = authFormSchema.parse(req.body);
      
      if (!validatedData.fullName || !validatedData.phoneNumber) {
        return res.status(400).json({ error: "Full name and phone number are required for registration" });
      }

      // Check if user already exists
      const existingUser = await storage.getUserByCnic(validatedData.cnic);
      if (existingUser) {
        return res.status(400).json({ error: "User with this CNIC already exists" });
      }

      // Hash password and create user
      const hashedPassword = await hashPassword(validatedData.password);
      const newUser = await storage.createUser({
        cnic: validatedData.cnic,
        password: hashedPassword,
        fullName: validatedData.fullName,
        phoneNumber: validatedData.phoneNumber,
      });

      // Generate JWT token
      const token = generateToken(newUser);
      
      res.status(201).json({ 
        user: {
          id: newUser.id,
          cnic: newUser.cnic,
          fullName: newUser.fullName,
          phoneNumber: newUser.phoneNumber
        },
        token 
      });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(400).json({ error: "Registration failed" });
    }
  });

  // User login
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { cnic, password } = authFormSchema.parse(req.body);
      
      // Get user by CNIC
      const user = await storage.getUserByCnic(cnic);
      if (!user) {
        return res.status(401).json({ error: "Invalid CNIC or password" });
      }

      // Verify password
      const isValidPassword = await comparePasswords(password, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ error: "Invalid CNIC or password" });
      }

      // Generate JWT token
      const token = generateToken(user);
      
      res.json({ 
        user: {
          id: user.id,
          cnic: user.cnic,
          fullName: user.fullName,
          phoneNumber: user.phoneNumber
        },
        token 
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(400).json({ error: "Login failed" });
    }
  });

  // Get current user (protected route)
  app.get("/api/auth/user", authenticateToken, async (req, res) => {
    try {
      const user = await storage.getUserByCnic(req.user!.cnic);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }

      res.json({
        id: user.id,
        cnic: user.cnic,
        fullName: user.fullName,
        phoneNumber: user.phoneNumber
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch user" });
    }
  });

  // ===== VEHICLE MANAGEMENT ROUTES =====

  // Get user's vehicles
  app.get("/api/vehicles", authenticateToken, async (req, res) => {
    try {
      const vehicles = await storage.getUserVehicles(req.user!.id);
      res.json(vehicles);
    } catch (error) {
      console.error("Error fetching vehicles:", error);
      res.status(500).json({ error: "Failed to fetch vehicles" });
    }
  });

  // Add new vehicle
  app.post("/api/vehicles", authenticateToken, async (req, res) => {
    try {
      const vehicleData = vehicleFormSchema.parse(req.body);
      
      // Check if user already has 5 vehicles
      const vehicleCount = await storage.getVehicleCount(req.user!.id);
      if (vehicleCount >= 5) {
        return res.status(400).json({ error: "Maximum 5 vehicles allowed per user" });
      }

      // Check if registration number already exists for this user
      const existingVehicle = await storage.getVehicleByRegistration(
        vehicleData.registrationNumber, 
        req.user!.id
      );
      if (existingVehicle) {
        return res.status(400).json({ error: "Vehicle with this registration number already exists" });
      }

      // Create vehicle
      const newVehicle = await storage.createVehicle({
        userId: req.user!.id,
        registrationNumber: vehicleData.registrationNumber,
        makeModel: vehicleData.makeModel,
        vehicleType: vehicleData.vehicleType,
        year: vehicleData.year || "",
        color: vehicleData.color || "",
      });

      res.status(201).json(newVehicle);
    } catch (error) {
      console.error("Error adding vehicle:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0]?.message || "Invalid vehicle data" });
      }
      res.status(500).json({ error: "Failed to add vehicle" });
    }
  });

  // Delete vehicle
  app.delete("/api/vehicles/:registrationNumber", authenticateToken, async (req, res) => {
    try {
      const { registrationNumber } = req.params;
      const success = await storage.deleteVehicle(registrationNumber, req.user!.id);
      
      if (!success) {
        return res.status(404).json({ error: "Vehicle not found" });
      }

      res.json({ message: "Vehicle deleted successfully" });
    } catch (error) {
      console.error("Error deleting vehicle:", error);
      res.status(500).json({ error: "Failed to delete vehicle" });
    }
  });

  // ===== CHALLAN ROUTES =====

  // Get challans for a specific vehicle
  app.get("/api/challans/:vehicleNumber", authenticateToken, async (req, res) => {
    try {
      const { vehicleNumber } = req.params;
      const result = await storage.getChallansByVehicle(vehicleNumber, req.user!.cnic);
      
      res.json(result);
    } catch (error) {
      console.error("Error fetching challans:", error);
      res.status(500).json({ error: "Failed to fetch challans" });
    }
  });

  // Raise dispute for a challan
  app.post("/api/challans/:challanId/dispute", authenticateToken, async (req, res) => {
    try {
      const { challanId } = req.params;
      const { reason } = req.body;
      
      if (!reason || reason.trim().length < 10) {
        return res.status(400).json({ error: "Please provide a detailed reason for the dispute (minimum 10 characters)" });
      }

      // Get challan to verify ownership and status
      const challan = await storage.getChallanById(parseInt(challanId));
      if (!challan) {
        return res.status(404).json({ error: "Challan not found" });
      }

      if (challan.cnic !== req.user!.cnic) {
        return res.status(403).json({ error: "You are not authorized to dispute this challan" });
      }

      if (challan.paid) {
        return res.status(400).json({ error: "Cannot dispute a paid challan" });
      }

      if (challan.disputeRaised) {
        return res.status(400).json({ error: "Dispute has already been raised for this challan" });
      }

      // Raise dispute
      const success = await storage.raiseChallanDispute(parseInt(challanId), reason);
      
      if (!success) {
        return res.status(500).json({ error: "Failed to raise dispute" });
      }

      res.json({ message: "Your dispute has been submitted successfully. Our team will review it, and you'll receive an update within 72 hours." });
    } catch (error) {
      console.error("Error raising dispute:", error);
      res.status(500).json({ error: "Failed to raise dispute" });
    }
  });

  // Get dispute status
  app.get("/api/challans/:challanId/dispute-status", authenticateToken, async (req, res) => {
    try {
      const { challanId } = req.params;
      const challan = await storage.getChallanById(parseInt(challanId));
      
      if (!challan) {
        return res.status(404).json({ error: "Challan not found" });
      }

      if (challan.cnic !== req.user!.cnic) {
        return res.status(403).json({ error: "You are not authorized to view this challan" });
      }

      res.json({
        challanId: challan.id,
        challanNo: challan.challanNo,
        disputeRaised: challan.disputeRaised,
        disputeStatus: challan.disputeStatus,
        disputeDate: challan.disputeDate,
      });
    } catch (error) {
      console.error("Error fetching dispute status:", error);
      res.status(500).json({ error: "Failed to fetch dispute status" });
    }
  });

  // Get all user disputes
  app.get("/api/user/disputes", authenticateToken, async (req, res) => {
    try {
      const disputes = await storage.getUserDisputes(req.user!.cnic);
      res.json(disputes);
    } catch (error) {
      console.error("Error fetching user disputes:", error);
      res.status(500).json({ error: "Failed to fetch disputes" });
    }
  });

  // ===== CHAT ROUTES =====

  // Get chat history
  app.get("/api/chat/history", authenticateToken, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const history = await storage.getChatHistory(req.user!.id, limit);
      res.json(history);
    } catch (error) {
      console.error("Error fetching chat history:", error);
      res.status(500).json({ error: "Failed to fetch chat history" });
    }
  });

  // AI Chat endpoint (simplified for now)
  app.post("/api/chat", authenticateToken, async (req, res) => {
    try {
      const { message, vehicleNumber } = req.body;
      
      if (!message || message.trim().length === 0) {
        return res.status(400).json({ error: "Message is required" });
      }

      // Basic AI response logic (to be enhanced with actual AI integration)
      let response = "Thank you for your message. I'm here to help you with your E-Challan related queries.";
      
      if (vehicleNumber) {
        const challanData = await storage.getChallansByVehicle(vehicleNumber, req.user!.cnic);
        if (challanData.challans.length > 0) {
          response = `I found ${challanData.totalChallans} challan(s) for vehicle ${vehicleNumber}. ` +
                    `Total penalty: PKR ${challanData.totalPenalty}. ` +
                    `Paid: ${challanData.paidChallans}, Unpaid: ${challanData.unpaidChallans}.`;
        } else {
          response = `No challans found for vehicle ${vehicleNumber}.`;
        }
      }

      // Save chat message (simplified)
      const session = await storage.createChatSession({
        userId: req.user!.id,
        vehicleId: null, // Will be enhanced later
      });

      await storage.addChatMessage({
        sessionId: session.id,
        userId: req.user!.id,
        message: message,
        response: response,
        queryType: "general",
      });

      res.json({ response });
    } catch (error) {
      console.error("Chat error:", error);
      res.status(500).json({ error: "Chat service unavailable" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}