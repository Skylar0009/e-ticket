import { users, systemPrompts, vehicles, challans, type User, type InsertUser, type SystemPrompt, type InsertSystemPrompt, type Vehicle, type InsertVehicle } from "@shared/schema";

type Challan = typeof challans.$inferSelect;
import { eq, desc, and } from "drizzle-orm";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByCnic(cnic: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: number, updates: Partial<Pick<User, 'fullName' | 'phoneNumber'>>): Promise<User>;
  getSystemPrompt(): Promise<string>;
  updateSystemPrompt(prompt: string): Promise<void>;
  getUserVehicles(userId: number): Promise<Vehicle[]>;
  addVehicle(vehicle: InsertVehicle): Promise<Vehicle>;
  deleteVehicle(userId: number, registrationNumber: string): Promise<boolean>;
  getVehicleCount(userId: number): Promise<number>;
  raiseChallanDispute(challanId: number, reason: string): Promise<Challan | undefined>;
  cancelChallanDispute(challanId: number, reason: string): Promise<Challan | undefined>;
  updateDisputeStatus(challanId: number, status: string): Promise<Challan | undefined>;
  updateChallanPayment(challanId: number, paid: boolean): Promise<Challan | undefined>;
  getChallansByVehicleNumber(vehicleNumber: string): Promise<Challan[]>;
  getChallanById(challanId: number): Promise<Challan | undefined>;
  getChallanByChallanNumber(challanNumber: string): Promise<Challan | undefined>;
  getVehicleOwnerCnic(vehicleNumber: string): Promise<string | null>;
  checkVehicleExists(vehicleNumber: string): Promise<boolean>;
}

export class MemStorage implements IStorage {
  private users: Map<number, User>;
  private systemPrompt: string;
  currentId: number;

  constructor() {
    this.users = new Map();
    this.systemPrompt = "";
    this.currentId = 1;
  }

  async getUser(id: number): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByCnic(cnic: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.cnic === cnic,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = this.currentId++;
    const user: User = { ...insertUser, id, createdAt: new Date() };
    this.users.set(id, user);
    return user;
  }

  async updateUser(id: number, updates: Partial<Pick<User, 'fullName' | 'phoneNumber'>>): Promise<User> {
    const user = this.users.get(id);
    if (!user) {
      throw new Error('User not found');
    }
    const updatedUser = { ...user, ...updates };
    this.users.set(id, updatedUser);
    return updatedUser;
  }

  async getSystemPrompt(): Promise<string> {
    return this.systemPrompt;
  }

  async updateSystemPrompt(prompt: string): Promise<void> {
    this.systemPrompt = prompt;
  }

  async getUserVehicles(userId: number): Promise<Vehicle[]> {
    // Mock implementation for MemStorage
    return [];
  }

  async addVehicle(vehicle: InsertVehicle): Promise<Vehicle> {
    // Mock implementation for MemStorage
    const newVehicle: Vehicle = {
      id: Date.now(),
      ...vehicle,
      make: vehicle.make || null,
      model: vehicle.model || null,
      createdAt: new Date(),
    };
    return newVehicle;
  }

  async deleteVehicle(userId: number, registrationNumber: string): Promise<boolean> {
    // Mock implementation for MemStorage
    return true;
  }

  async getVehicleCount(userId: number): Promise<number> {
    // Mock implementation for MemStorage
    return 0;
  }

  async raiseChallanDispute(challanId: number, reason: string): Promise<Challan | undefined> {
    // Mock implementation for MemStorage
    return undefined;
  }

  async cancelChallanDispute(challanId: number, reason: string): Promise<Challan | undefined> {
    // Mock implementation for MemStorage
    return undefined;
  }

  async updateDisputeStatus(challanId: number, status: string): Promise<Challan | undefined> {
    // Mock implementation for MemStorage
    return undefined;
  }

  async updateChallanPayment(challanId: number, paid: boolean): Promise<Challan | undefined> {
    // Mock implementation for MemStorage
    return undefined;
  }

  async getChallansByVehicleNumber(vehicleNumber: string): Promise<Challan[]> {
    return [];
  }

  async getChallanById(challanId: number): Promise<Challan | undefined> {
    return undefined;
  }

  async getChallanByChallanNumber(challanNumber: string): Promise<Challan | undefined> {
    return undefined;
  }

  async getVehicleOwnerCnic(vehicleNumber: string): Promise<string | null> {
    return null;
  }

  async checkVehicleExists(vehicleNumber: string): Promise<boolean> {
    return false;
  }
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    const { db } = await import("./db");
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return user;
  }

  async getUserByCnic(cnic: string): Promise<User | undefined> {
    try {
      const { db, withRetry } = await import("./db");
      return await withRetry(async () => {
        const [user] = await db.select().from(users).where(eq(users.cnic, cnic)).limit(1);
        return user;
      });
    } catch (error) {
      console.error('Error fetching user by CNIC:', error);
      throw new Error('Failed to fetch user');
    }
  }

  async createUser(user: InsertUser): Promise<User> {
    try {
      const { db, withRetry } = await import("./db");
      return await withRetry(async () => {
        const [newUser] = await db.insert(users).values(user).returning();
        return newUser;
      });
    } catch (error) {
      console.error('Error creating user:', error);
      throw new Error('Failed to create user');
    }
  }

  async updateUser(id: number, updates: Partial<Pick<User, 'fullName' | 'phoneNumber'>>): Promise<User> {
    const { db } = await import("./db");
    const [updatedUser] = await db.update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();

    if (!updatedUser) {
      throw new Error('User not found');
    }

    return updatedUser;
  }

  async getSystemPrompt(): Promise<string> {
    try {
      const { db } = await import("./db");

      // Get the most recent system prompt from database
      const [latestPrompt] = await db.select()
        .from(systemPrompts)
        .orderBy(desc(systemPrompts.updatedAt))
        .limit(1);

      if (latestPrompt?.prompt) {
        console.log('✅ Retrieved system prompt from database (length:', latestPrompt.prompt.length, 'chars)');
        return latestPrompt.prompt;
      }

      // Fallback to default prompt if none exists
      const defaultPrompt = 'You are a friendly and professional assistant helping drivers understand their traffic fines in Punjab, Pakistan. You provide a helpful, empathetic service to users who may be confused or concerned about their challans through the Traffic Management System in Punjab, Pakistan via WhatsApp.';

      console.log('⚠️ No system prompt found in database, inserting default prompt');
      // Insert default prompt into database
      await db.insert(systemPrompts).values({
        prompt: defaultPrompt,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      return defaultPrompt;
    } catch (error) {
      console.error('❌ Error getting system prompt from database:', error);
      // Return fallback prompt
      const fallbackPrompt = 'You are a friendly and professional assistant helping drivers understand their traffic fines in Punjab, Pakistan. You provide a helpful, empathetic service to users who may be confused or concerned about their challans through the Traffic Management System in Punjab, Pakistan via WhatsApp.';
      console.log('📝 Using fallback system prompt');
      return fallbackPrompt;
    }
  }

  async updateSystemPrompt(prompt: string): Promise<void> {
    try {
      const { db } = await import("./db");

      // Check if there's an existing prompt
      const [existingPrompt] = await db.select().from(systemPrompts).orderBy(desc(systemPrompts.updatedAt)).limit(1);

      if (existingPrompt) {
        // Update the existing prompt
        await db.update(systemPrompts)
          .set({
            prompt,
            updatedAt: new Date()
          })
          .where(eq(systemPrompts.id, existingPrompt.id));
      } else {
        // Insert new prompt record
        await db.insert(systemPrompts).values({
          prompt,
          createdAt: new Date(),
          updatedAt: new Date()
        });
      }
    } catch (error) {
      console.error('Error updating system prompt in database:', error);
      throw new Error('Failed to update system prompt');
    }
  }

  async getUserVehicles(userId: number): Promise<Vehicle[]> {
    try {
      const { db, withRetry } = await import("./db");
      return await withRetry(async () => {
        const userVehicles = await db.select()
          .from(vehicles)
          .where(eq(vehicles.userId, userId))
          .orderBy(desc(vehicles.createdAt));
        return userVehicles;
      });
    } catch (error) {
      console.error('Error getting user vehicles:', error);
      throw new Error('Failed to get user vehicles');
    }
  }

  async addVehicle(vehicle: InsertVehicle): Promise<Vehicle> {
    try {
      const { db } = await import("./db");
      const [newVehicle] = await db.insert(vehicles).values(vehicle).returning();
      return newVehicle;
    } catch (error) {
      console.error('Error adding vehicle:', error);
      throw new Error('Failed to add vehicle');
    }
  }

  async deleteVehicle(userId: number, registrationNumber: string): Promise<boolean> {
    try {
      const { db } = await import("./db");
      const result = await db.delete(vehicles)
        .where(and(
          eq(vehicles.userId, userId),
          eq(vehicles.registrationNumber, registrationNumber)
        ));
      return (result.rowCount || 0) > 0;
    } catch (error) {
      console.error('Error deleting vehicle:', error);
      throw new Error('Failed to delete vehicle');
    }
  }

  async getVehicleCount(userId: number): Promise<number> {
    try {
      const { db } = await import("./db");
      const userVehicles = await db.select()
        .from(vehicles)
        .where(eq(vehicles.userId, userId));
      return userVehicles.length;
    } catch (error) {
      console.error('Error getting vehicle count:', error);
      throw new Error('Failed to get vehicle count');
    }
  }

  // Dispute management methods
  async raiseChallanDispute(challanId: number, reason: string): Promise<Challan | undefined> {
    try {
      const { db } = await import("./db");

      console.log(`🚨 Attempting to raise dispute for challan ID ${challanId} with reason: "${reason}"`);

      // First check if challan exists and get current state
      const [existingChallan] = await db.select()
        .from(challans)
        .where(eq(challans.id, challanId))
        .limit(1);

      if (!existingChallan) {
        console.error(`❌ Challan with ID ${challanId} not found`);
        return undefined;
      }

      console.log(`📋 Current challan state before update:`, {
        id: existingChallan.id,
        vehicleNumber: existingChallan.vehicleNumber,
        disputeRaised: existingChallan.disputeRaised,
        disputeDate: existingChallan.disputeDate,
        disputeStatus: existingChallan.disputeStatus
      });

      // Check if dispute already exists
      if (existingChallan.disputeRaised) {
        console.log(`⚠️ Dispute already exists for challan ${challanId}, returning existing data`);
        return existingChallan;
      }

      const [updatedChallan] = await db
        .update(challans)
        .set({ 
          disputeRaised: true,
          disputeDate: new Date(),
          disputeStatus: 'Pending'
        })
        .where(eq(challans.id, challanId))
        .returning();

      console.log(`✅ Dispute raised successfully for challan ID ${challanId}:`, {
        id: updatedChallan?.id,
        vehicleNumber: updatedChallan?.vehicleNumber,
        disputeRaised: updatedChallan?.disputeRaised,
        disputeDate: updatedChallan?.disputeDate,
        disputeStatus: updatedChallan?.disputeStatus
      });

      return updatedChallan;
    } catch (error) {
      console.error(`❌ Error raising challan dispute for ID ${challanId}:`, error);
      throw new Error('Failed to raise dispute');
    }
  }

  async updateDisputeStatus(challanId: number, status: string): Promise<Challan | undefined> {
    try {
      const { db } = await import("./db");
      const [updatedChallan] = await db
        .update(challans)
        .set({ disputeStatus: status })
        .where(eq(challans.id, challanId))
        .returning();
      return updatedChallan;
    } catch (error) {
      console.error('Error updating dispute status:', error);
      throw new Error('Failed to update dispute status');
    }
  }

  async cancelChallanDispute(
    challanId: number,
    cancellationReason: string,
  ): Promise<Challan | undefined> {
    try {
      const { db } = await import("./db");

      console.log(`🚨 Attempting to cancel dispute for challan ID ${challanId} with reason: "${cancellationReason}"`);

      // First check if challan exists and get current state
      const [existingChallan] = await db.select()
        .from(challans)
        .where(eq(challans.id, challanId))
        .limit(1);

      if (!existingChallan) {
        console.error(`❌ Challan with ID ${challanId} not found`);
        return undefined;
      }

      console.log(`📋 Current challan state before cancellation:`, {
        id: existingChallan.id,
        vehicleNumber: existingChallan.vehicleNumber,
        disputeRaised: existingChallan.disputeRaised,
        disputeDate: existingChallan.disputeDate,
        disputeStatus: existingChallan.disputeStatus
      });
      
      if (existingChallan.disputeStatus === "Under Review" || existingChallan.disputeStatus === "UNDER REVIEW") {
        throw new Error("Cannot cancel dispute - it is already under review");
      }

      // Only allow cancellation if status is Pending
      if (existingChallan.disputeStatus !== "Pending") {
        throw new Error(`Cannot cancel dispute with status: ${existingChallan.disputeStatus}`);
      }

      // Reset dispute fields to cancel the dispute
      const [updatedChallan] = await db
        .update(challans)
        .set({ 
          disputeRaised: false,
          disputeDate: null,
          disputeStatus: 'CANCELLED'
        })
        .where(eq(challans.id, challanId))
        .returning();

      console.log(`✅ Dispute cancelled successfully for challan ID ${challanId}:`, {
        id: updatedChallan?.id,
        vehicleNumber: updatedChallan?.vehicleNumber,
        disputeRaised: updatedChallan?.disputeRaised,
        disputeDate: updatedChallan?.disputeDate,
        disputeStatus: updatedChallan?.disputeStatus
      });

      return updatedChallan;
    } catch (error) {
      console.error(`❌ Error cancelling challan dispute for ID ${challanId}:`, error);
      throw new Error('Failed to cancel dispute');
    }
  }

  async updateChallanPayment(challanId: number, paid: boolean): Promise<Challan | undefined> {
    try {
      const { db } = await import("./db");

      console.log(`💰 Attempting to update payment status for challan ID ${challanId} to ${paid ? 'PAID' : 'UNPAID'}`);

      // First check if challan exists and get current state
      const [existingChallan] = await db.select()
        .from(challans)
        .where(eq(challans.id, challanId))
        .limit(1);

      if (!existingChallan) {
        console.error(`❌ Challan with ID ${challanId} not found`);
        return undefined;
      }

      console.log(`📋 Current challan payment state before update:`, {
        id: existingChallan.id,
        vehicleNumber: existingChallan.vehicleNumber,
        paid: existingChallan.paid,
        penalty: existingChallan.penalty
      });

      const [updatedChallan] = await db
        .update(challans)
        .set({ paid })
        .where(eq(challans.id, challanId))
        .returning();

      console.log(`✅ Payment status updated successfully for challan ID ${challanId}:`, {
        id: updatedChallan?.id,
        vehicleNumber: updatedChallan?.vehicleNumber,
        paid: updatedChallan?.paid,
        penalty: updatedChallan?.penalty
      });

      return updatedChallan;
    } catch (error) {
      console.error(`❌ Error updating challan payment for ID ${challanId}:`, error);
      throw new Error('Failed to update payment status');
    }
  }

  async getChallansByVehicleNumber(vehicleNumber: string): Promise<Challan[]> {
    try {
      const { db } = await import("./db");
      const vehicleChallans = await db.select()
        .from(challans)
        .where(eq(challans.vehicleNumber, vehicleNumber))
        .orderBy(desc(challans.createdAt));
      return vehicleChallans;
    } catch (error) {
      console.error('Error getting challans by vehicle number:', error);
      throw new Error('Failed to get challans');
    }
  }

  async getChallanById(challanId: number): Promise<Challan | undefined> {
    try {
      const { db } = await import("./db");
      const [challan] = await db.select()
        .from(challans)
        .where(eq(challans.id, challanId))
        .limit(1);
      return challan;
    } catch (error) {
      console.error('Error getting challan by ID:', error);
      throw new Error('Failed to get challan');
    }
  }

  async getChallanByChallanNumber(challanNumber: string): Promise<Challan | undefined> {
    try {
      const { db } = await import("./db");
      const [challan] = await db.select()
        .from(challans)
        .where(eq(challans.challanNo, challanNumber))
        .limit(1);
      return challan;
    } catch (error) {
      console.error('Error getting challan by challan number:', error);
      throw new Error('Failed to get challan');
    }
  }

  async getVehicleOwnerCnic(vehicleNumber: string): Promise<string | null> {
    try {
      const { db } = await import("./db");
      const [challan] = await db.select({ cnic: challans.cnic })
        .from(challans)
        .where(eq(challans.vehicleNumber, vehicleNumber.trim().toUpperCase()))
        .limit(1);
      return challan?.cnic || null;
    } catch (error) {
      console.error('Error fetching vehicle owner CNIC:', error);
      return null;
    }
  }

  async checkVehicleExists(vehicleNumber: string): Promise<boolean> {
    try {
      const { db } = await import("./db");
      const [challan] = await db.select({ id: challans.id })
        .from(challans)
        .where(eq(challans.vehicleNumber, vehicleNumber.trim().toUpperCase()))
        .limit(1);
      return !!challan;
    } catch (error) {
      console.error('Error checking vehicle existence:', error);
      return false;
    }
  }

  async getHyperparameters(): Promise<any> {
    try {
      const { db } = await import("./db");
      const [result] = await db.select().from(systemPrompts).where(eq(systemPrompts.id, 2)).limit(1);

      if (!result) {
        const defaultHyperparameters = {
          temperature: 0.8, // Higher for more natural, varied responses
          topP: 0.9, // Increased for more creative word choices
          topK: 50, // Slightly higher for more variety
          maxOutputTokens: 1500, // More tokens for detailed, helpful responses
          candidateCount: 1,
          stopSequences: [],
          safetySettings: {
            harassment: 'BLOCK_MEDIUM_AND_ABOVE',
            hateSpeech: 'BLOCK_MEDIUM_AND_ABOVE', 
            sexuallyExplicit: 'BLOCK_MEDIUM_AND_ABOVE',
            dangerousContent: 'BLOCK_MEDIUM_AND_ABOVE'
          },
          responseFormat: 'text',
          streamingEnabled: true
        };

        // Insert default hyperparameters
        await db.insert(systemPrompts).values({
          id: 2,
          prompt: JSON.stringify(defaultHyperparameters),
          createdAt: new Date(),
          updatedAt: new Date()
        }).onConflictDoNothing();

        return defaultHyperparameters;
      }

      return JSON.parse(result.prompt);
    } catch (error) {
      console.error("Error fetching hyperparameters:", error);
      return {
        temperature: 0.8, // Higher for more natural, varied responses
        topP: 0.9, // Increased for more creative word choices  
        topK: 50, // Slightly higher for more variety
        maxOutputTokens: 1500, // More tokens for detailed, helpful responses
        candidateCount: 1,
        stopSequences: [],
        safetySettings: {
          harassment: 'BLOCK_MEDIUM_AND_ABOVE',
          hateSpeech: 'BLOCK_MEDIUM_AND_ABOVE',
          sexuallyExplicit: 'BLOCK_MEDIUM_AND_ABOVE', 
          dangerousContent: 'BLOCK_MEDIUM_AND_ABOVE'
        },
        responseFormat: 'text',
        streamingEnabled: true
      };
    }
  }

  async saveHyperparameters(hyperparameters: any): Promise<void> {
    try {
      const { db } = await import("./db");

      // Check if there's an existing prompt
      const [existingPrompt] = await db.select().from(systemPrompts).where(eq(systemPrompts.id, 2)).limit(1);

      if (existingPrompt) {
        // Update the existing prompt
        await db.update(systemPrompts)
          .set({
            prompt: JSON.stringify(hyperparameters),
            updatedAt: new Date()
          })
          .where(eq(systemPrompts.id, 2));
      } else {
        // Insert new prompt record
        await db.insert(systemPrompts).values({
          id: 2,
          prompt: JSON.stringify(hyperparameters),
          createdAt: new Date(),
          updatedAt: new Date()
        });
      }
    } catch (error) {
      console.error("Error saving hyperparameters:", error);
      throw error;
    }
  }
}



export const storage = new DatabaseStorage();