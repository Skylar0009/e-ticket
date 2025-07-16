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
  }
}

export const storage = new DatabaseStorage();
