import { users, systemPrompts, type User, type InsertUser, type SystemPrompt, type InsertSystemPrompt } from "@shared/schema";
import { eq, desc } from "drizzle-orm";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getSystemPrompt(): Promise<string>;
  updateSystemPrompt(prompt: string): Promise<void>;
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

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = this.currentId++;
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getSystemPrompt(): Promise<string> {
    return this.systemPrompt;
  }

  async updateSystemPrompt(prompt: string): Promise<void> {
    this.systemPrompt = prompt;
  }
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    const { db } = await import("./db");
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const { db } = await import("./db");
    const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const { db } = await import("./db");
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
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
        return latestPrompt.prompt;
      }
      
      // Fallback to default prompt if none exists
      const defaultPrompt = 'You are a friendly and professional assistant helping drivers understand their traffic fines in Punjab, Pakistan. You provide a helpful, empathetic service to users who may be confused or concerned about their challans through the Traffic Management System in Punjab, Pakistan via WhatsApp.';
      
      // Insert default prompt into database
      await db.insert(systemPrompts).values({
        prompt: defaultPrompt,
        createdAt: new Date(),
        updatedAt: new Date()
      });
      
      return defaultPrompt;
    } catch (error) {
      console.error('Error getting system prompt from database:', error);
      // Return fallback prompt
      return 'You are a friendly and professional assistant helping drivers understand their traffic fines in Punjab, Pakistan. You provide a helpful, empathetic service to users who may be confused or concerned about their challans through the Traffic Management System in Punjab, Pakistan via WhatsApp.';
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
}

// Database storage implementation
export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    const { db } = await import("./db");
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const { db } = await import("./db");
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const { db } = await import("./db");
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  async getSystemPrompt(): Promise<string> {
    const { db } = await import("./db");
    const [promptRecord] = await db.select().from(systemPrompts).orderBy(desc(systemPrompts.updatedAt)).limit(1);
    return promptRecord?.prompt || "";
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
}

export const storage = new DatabaseStorage();
