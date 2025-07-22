import { pgTable, text, integer, boolean, timestamp, serial } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod";

// Users table with CNIC-based authentication
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  cnic: text("cnic").unique().notNull(),
  password: text("password").notNull(),
  fullName: text("full_name").notNull(),
  phoneNumber: text("phone_number").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Vehicles table - users can have up to 5 vehicles
export const vehicles = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  registrationNumber: text("registration_number").notNull(),
  makeModel: text("make_model").notNull(),
  vehicleType: text("vehicle_type").notNull(), // Car, Motorcycle, Bus, etc.
  year: text("year"),
  color: text("color"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Challans table - traffic violations for vehicles
export const challans = pgTable("challans", {
  id: serial("id").primaryKey(),
  vehicleNumber: text("vehicle_number").notNull(),
  challanNo: text("challan_no").unique().notNull(),
  violationType: text("violation_type").notNull(),
  penalty: integer("penalty").notNull(),
  dueDate: text("due_date").notNull(),
  offenseTime: text("offense_time").notNull(),
  placeOfViolation: text("place_of_violation").notNull(),
  owner: text("owner").notNull(),
  make: text("make").notNull(),
  year: text("year").notNull(),
  paid: boolean("paid").default(false),
  cnic: text("cnic").notNull(),
  disputeRaised: boolean("dispute_raised").default(false),
  disputeDate: timestamp("dispute_date"),
  disputeStatus: text("dispute_status"), // "Pending", "In Review", "Resolved", "Rejected"
  createdAt: timestamp("created_at").defaultNow(),
});

// Chat sessions for user interaction history
export const chatSessions = pgTable("chat_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  vehicleId: integer("vehicle_id").references(() => vehicles.id),
  sessionStart: timestamp("session_start").defaultNow(),
  sessionEnd: timestamp("session_end"),
  messageCount: integer("message_count").default(0),
});

// Chat messages for conversation history
export const chatMessages = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => chatSessions.id).notNull(),
  userId: integer("user_id").references(() => users.id).notNull(),
  message: text("message").notNull(),
  response: text("response").notNull(),
  queryType: text("query_type"), // "challan", "payment", "dispute", "vehicle"
  timestamp: timestamp("timestamp").defaultNow(),
});

// System prompts for AI assistant configuration
export const systemPrompts = pgTable("system_prompts", {
  id: serial("id").primaryKey(),
  promptType: text("prompt_type").unique().notNull(),
  promptText: text("prompt_text").notNull(),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
});

export const insertVehicleSchema = createInsertSchema(vehicles).omit({
  id: true,
  createdAt: true,
});

export const insertChallanSchema = createInsertSchema(challans).omit({
  id: true,
  createdAt: true,
});

export const insertChatSessionSchema = createInsertSchema(chatSessions).omit({
  id: true,
  sessionStart: true,
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  timestamp: true,
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Vehicle = typeof vehicles.$inferSelect;
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;
export type Challan = typeof challans.$inferSelect;
export type InsertChallan = z.infer<typeof insertChallanSchema>;
export type ChatSession = typeof chatSessions.$inferSelect;
export type InsertChatSession = z.infer<typeof insertChatSessionSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;

// Validation schemas for frontend forms
export const cnicSchema = z.string()
  .regex(/^\d{13}$/, "CNIC must be 13 digits")
  .refine(val => val.length === 13, "CNIC must be exactly 13 digits");

export const registrationSchema = z.string()
  .regex(/^[A-Z]{2,3}\s?\d{1,4}$/, "Registration format should be like 'ABC 1234'")
  .transform(val => val.replace(/\s+/g, ' ').toUpperCase());

export const vehicleFormSchema = z.object({
  registrationNumber: registrationSchema,
  makeModel: z.string().min(2, "Make/Model is required"),
  vehicleType: z.enum(["Car", "Motorcycle", "Bus", "Truck", "Auto-rickshaw"]),
  year: z.string().optional(),
  color: z.string().optional(),
});

export const authFormSchema = z.object({
  cnic: z.string().regex(/^\d{13}$/, "CNIC must be exactly 13 digits"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  fullName: z.string().min(2, "Full name is required").optional(),
  phoneNumber: z.string().regex(/^3\d{9}$/, "Invalid Pakistani phone number").optional(),
});