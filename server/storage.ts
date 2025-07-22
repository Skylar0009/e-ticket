import { users, vehicles, challans, chatSessions, chatMessages, systemPrompts } from "@shared/schema";
import type { User, InsertUser, Vehicle, InsertVehicle, Challan, InsertChallan, ChatSession, InsertChatSession, ChatMessage, InsertChatMessage } from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, count } from "drizzle-orm";
export interface IStorage {
  // User management
  getUserByCnic(cnic: string): Promise<User | undefined>;
  createUser(insertUser: InsertUser): Promise<User>;
  updateUser(id: number, updates: Partial<InsertUser>): Promise<User | undefined>;
  
  // Vehicle management
  getUserVehicles(userId: number): Promise<Vehicle[]>;
  getVehicleByRegistration(registrationNumber: string, userId: number): Promise<Vehicle | undefined>;
  createVehicle(insertVehicle: InsertVehicle): Promise<Vehicle>;
  deleteVehicle(registrationNumber: string, userId: number): Promise<boolean>;
  getVehicleCount(userId: number): Promise<number>;
  
  // Challan management
  getChallansByVehicle(vehicleNumber: string, userCnic: string): Promise<{
    vehicleNumber: string;
    challans: Challan[];
    totalChallans: number;
    paidChallans: number;
    unpaidChallans: number;
    totalPenalty: number;
    authorized: boolean;
  }>;
  getChallanById(id: number): Promise<Challan | undefined>;
  raiseChallanDispute(challanId: number, reason: string): Promise<boolean>;
  updateDisputeStatus(challanId: number, status: string): Promise<boolean>;
  getUserDisputes(userCnic: string): Promise<Challan[]>;
  
  // Chat management
  createChatSession(insertSession: InsertChatSession): Promise<ChatSession>;
  addChatMessage(insertMessage: InsertChatMessage): Promise<ChatMessage>;
  getChatHistory(userId: number, limit?: number): Promise<ChatMessage[]>;
  
  // System
  getSystemPrompt(type: string): Promise<string | null>;
}

export class DatabaseStorage implements IStorage {
  constructor() {
    // Initialize storage
  }

  // User management
  async getUserByCnic(cnic: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.cnic, cnic));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUser(id: number, updates: Partial<InsertUser>): Promise<User | undefined> {
    const [user] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    return user || undefined;
  }

  // Vehicle management
  async getUserVehicles(userId: number): Promise<Vehicle[]> {
    return await db.select().from(vehicles).where(eq(vehicles.userId, userId)).orderBy(desc(vehicles.createdAt));
  }

  async getVehicleByRegistration(registrationNumber: string, userId: number): Promise<Vehicle | undefined> {
    const [vehicle] = await db.select().from(vehicles).where(
      and(eq(vehicles.registrationNumber, registrationNumber), eq(vehicles.userId, userId))
    );
    return vehicle || undefined;
  }

  async createVehicle(insertVehicle: InsertVehicle): Promise<Vehicle> {
    const [vehicle] = await db.insert(vehicles).values(insertVehicle).returning();
    return vehicle;
  }

  async deleteVehicle(registrationNumber: string, userId: number): Promise<boolean> {
    const result = await db.delete(vehicles).where(
      and(eq(vehicles.registrationNumber, registrationNumber), eq(vehicles.userId, userId))
    );
    return (result.rowCount ?? 0) > 0;
  }

  async getVehicleCount(userId: number): Promise<number> {
    const [result] = await db.select({ count: count() }).from(vehicles).where(eq(vehicles.userId, userId));
    return result.count;
  }

  // Challan management
  async getChallansByVehicle(vehicleNumber: string, userCnic: string): Promise<{
    vehicleNumber: string;
    challans: Challan[];
    totalChallans: number;
    paidChallans: number;
    unpaidChallans: number;
    totalPenalty: number;
    authorized: boolean;
  }> {
    console.log(`Looking for challans for vehicle: "${vehicleNumber}"`);
    
    const vehicleChallans = await db.select().from(challans).where(
      eq(challans.vehicleNumber, vehicleNumber)
    );

    console.log(`Found ${vehicleChallans.length} challans for ${vehicleNumber}`);

    // Check if user is authorized to view these challans
    const authorized = vehicleChallans.length === 0 || vehicleChallans.some(c => c.cnic === userCnic);
    
    if (!authorized) {
      return {
        vehicleNumber,
        challans: [],
        totalChallans: 0,
        paidChallans: 0,
        unpaidChallans: 0,
        totalPenalty: 0,
        authorized: false
      };
    }

    const userChallans = vehicleChallans.filter(c => c.cnic === userCnic);
    const paidChallans = userChallans.filter(c => c.paid).length;
    const unpaidChallans = userChallans.filter(c => !c.paid).length;
    const totalPenalty = userChallans.reduce((sum, c) => sum + c.penalty, 0);

    return {
      vehicleNumber,
      challans: userChallans,
      totalChallans: userChallans.length,
      paidChallans,
      unpaidChallans,
      totalPenalty,
      authorized: true
    };
  }

  async getChallanById(id: number): Promise<Challan | undefined> {
    const [challan] = await db.select().from(challans).where(eq(challans.id, id));
    return challan || undefined;
  }

  async raiseChallanDispute(challanId: number, reason: string): Promise<boolean> {
    const result = await db.update(challans).set({
      disputeRaised: true,
      disputeDate: new Date(),
      disputeStatus: "Pending"
    }).where(eq(challans.id, challanId));
    return (result.rowCount ?? 0) > 0;
  }

  async updateDisputeStatus(challanId: number, status: string): Promise<boolean> {
    const result = await db.update(challans).set({
      disputeStatus: status
    }).where(eq(challans.id, challanId));
    return (result.rowCount ?? 0) > 0;
  }

  async getUserDisputes(userCnic: string): Promise<Challan[]> {
    return await db.select().from(challans).where(
      and(eq(challans.cnic, userCnic), eq(challans.disputeRaised, true))
    ).orderBy(desc(challans.disputeDate));
  }

  // Chat management
  async createChatSession(insertSession: InsertChatSession): Promise<ChatSession> {
    const [session] = await db.insert(chatSessions).values(insertSession).returning();
    return session;
  }

  async addChatMessage(insertMessage: InsertChatMessage): Promise<ChatMessage> {
    const [message] = await db.insert(chatMessages).values(insertMessage).returning();
    return message;
  }

  async getChatHistory(userId: number, limit = 50): Promise<ChatMessage[]> {
    return await db.select().from(chatMessages)
      .where(eq(chatMessages.userId, userId))
      .orderBy(desc(chatMessages.timestamp))
      .limit(limit);
  }

  async getSystemPrompt(type: string): Promise<string | null> {
    const [prompt] = await db.select().from(systemPrompts).where(
      and(eq(systemPrompts.promptType, type), eq(systemPrompts.isActive, true))
    );
    return prompt?.promptText || null;
  }
}

export const storage = new DatabaseStorage();