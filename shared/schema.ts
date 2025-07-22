import { pgTable, text, serial, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  cnic: text("cnic").notNull().unique(),
  fullName: text("full_name").notNull(),
  phoneNumber: text("phone_number").notNull(),
  password: text("password").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const challans = pgTable("challans", {
  id: serial("id").primaryKey(),
  vehicleNumber: text("vehicle_number").notNull(),
  challanNo: text("challan_no").notNull(),
  penalty: integer("penalty").notNull(),
  dueDate: text("due_date").notNull(),
  offenseTime: text("offense_time").notNull(),
  violationType: text("violation_type").notNull(),
  placeOfViolation: text("place_of_violation").notNull(),
  owner: text("owner").notNull(),
  make: text("make").notNull(),
  year: text("year").notNull(),
  paid: boolean("paid").notNull().default(false),
  cnic: text("cnic").notNull(), // Added CNIC column
  disputeRaised: boolean("dispute_raised").default(false),
  disputeDate: timestamp("dispute_date"),
  disputeStatus: text("dispute_status"), // pending, approved, rejected
  createdAt: timestamp("created_at").defaultNow(),
});

export const systemPrompts = pgTable("system_prompts", {
  id: serial("id").primaryKey(),
  prompt: text("prompt").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const vehicles = pgTable("vehicles", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  registrationNumber: text("registration_number").notNull(),
  make: text("make"),
  model: text("model"),
  vehicleType: text("vehicle_type").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Chat History Tables for Personalized Context
export const chatSessions = pgTable("chat_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  vehicleNumber: text("vehicle_number"), // Optional - if chat was vehicle-specific
  sessionTitle: text("session_title"), // Auto-generated or user-defined
  startedAt: timestamp("started_at").defaultNow(),
  lastMessageAt: timestamp("last_message_at").defaultNow(),
  messageCount: integer("message_count").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

export const chatMessages = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").notNull().references(() => chatSessions.id),
  userId: integer("user_id").notNull().references(() => users.id),
  content: text("content").notNull(),
  isUser: boolean("is_user").notNull(), // true for user messages, false for bot responses
  vehicleContext: text("vehicle_context"), // Vehicle number if message was vehicle-specific
  messageType: text("message_type").notNull().default("chat"), // chat, query, command, etc.
  metadata: jsonb("metadata"), // Additional context: query results, actions taken, etc.
  timestamp: timestamp("timestamp").defaultNow(),
});

export const userPreferences = pgTable("user_preferences", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id).unique(),
  preferredLanguage: text("preferred_language").notNull().default("english"),
  communicationStyle: text("communication_style").notNull().default("formal"), // formal, casual, technical
  frequentTopics: jsonb("frequent_topics").default("[]"), // Array of topics user asks about
  favoriteVehicles: jsonb("favorite_vehicles").default("[]"), // Array of frequently queried vehicles
  chatSettings: jsonb("chat_settings").default("{}"), // Custom chat preferences
  lastActiveVehicle: text("last_active_vehicle"), // Remember last selected vehicle
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const userInteractionPatterns = pgTable("user_interaction_patterns", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id).unique(),
  totalSessions: integer("total_sessions").notNull().default(0),
  totalMessages: integer("total_messages").notNull().default(0),
  averageSessionLength: integer("average_session_length").notNull().default(0), // in minutes
  mostActiveHours: jsonb("most_active_hours").default("[]"), // Array of hours user is most active
  commonQueries: jsonb("common_queries").default("{}"), // Frequency map of query types
  vehicleQueryFrequency: jsonb("vehicle_query_frequency").default("{}"), // How often user queries each vehicle
  lastLoginAt: timestamp("last_login_at"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  cnic: true,
  fullName: true,
  phoneNumber: true,
  password: true,
});

export const loginSchema = z.object({
  cnic: z.string()
    .min(13, 'CNIC must be exactly 13 digits')
    .max(13, 'CNIC must be exactly 13 digits')
    .regex(/^\d{13}$/, 'CNIC must contain only digits'),
  password: z.string()
    .min(1, 'Password is required')
    .max(50, 'Password cannot exceed 50 characters'),
});

export const checkCnicSchema = z.object({
  cnic: z.string()
    .min(13, 'CNIC must be exactly 13 digits')
    .max(13, 'CNIC must be exactly 13 digits')
    .regex(/^\d{13}$/, 'CNIC must contain only digits'),
});

export const registerSchema = z.object({
  cnic: z.string()
    .min(13, 'CNIC must be exactly 13 digits')
    .max(13, 'CNIC must be exactly 13 digits')
    .regex(/^\d{13}$/, 'CNIC must contain only digits'),
  fullName: z.string()
    .min(2, 'Full name must be at least 2 characters')
    .max(50, 'Full name cannot exceed 50 characters')
    .regex(/^[a-zA-Z\s]+$/, 'Full name can only contain letters and spaces'),
  phoneNumber: z.string()
    .min(10, 'Phone number must be at least 10 digits')
    .max(15, 'Phone number cannot exceed 15 digits')
    .regex(/^\d{10,15}$/, 'Phone number must contain only digits'),
  password: z.string()
    .min(6, 'Password must be at least 6 characters')
    .max(50, 'Password cannot exceed 50 characters')
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, 'Password must contain at least one uppercase letter, one lowercase letter, and one number'),
  confirmPassword: z.string()
    .min(1, 'Please confirm your password'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

export const insertChallanSchema = createInsertSchema(challans).omit({
  id: true,
  createdAt: true,
});

export const insertSystemPromptSchema = createInsertSchema(systemPrompts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertVehicleSchema = createInsertSchema(vehicles).omit({
  id: true,
  createdAt: true,
}).extend({
  registrationNumber: z.string()
    .min(6, 'Registration number must be at least 6 characters')
    .max(10, 'Registration number cannot exceed 10 characters')
    .regex(/^[A-Z]{2,3}\s?\d{3,4}$/i, 'Registration number must be in format ABC 1234 or AB 123'),
  vehicleType: z.enum(['Car', 'Motorcycle', 'Truck', 'Bus', 'Auto-rickshaw'], {
    errorMap: () => ({ message: 'Please select a valid vehicle type' })
  }),
  make: z.string().max(50, 'Make cannot exceed 50 characters').optional(),
  model: z.string().max(50, 'Model cannot exceed 50 characters').optional(),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Login = z.infer<typeof loginSchema>;
export type CheckCnic = z.infer<typeof checkCnicSchema>;
export type Register = z.infer<typeof registerSchema>;
export type InsertChallan = z.infer<typeof insertChallanSchema>;
export type Challan = typeof challans.$inferSelect;
export type InsertSystemPrompt = z.infer<typeof insertSystemPromptSchema>;
export type SystemPrompt = typeof systemPrompts.$inferSelect;
export type InsertVehicle = z.infer<typeof insertVehicleSchema>;
export type Vehicle = typeof vehicles.$inferSelect;

// Chat History Types
export type ChatSession = typeof chatSessions.$inferSelect;
export type InsertChatSession = typeof chatSessions.$inferInsert;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = typeof chatMessages.$inferInsert;
export type UserPreferences = typeof userPreferences.$inferSelect;
export type InsertUserPreferences = typeof userPreferences.$inferInsert;
export type UserInteractionPatterns = typeof userInteractionPatterns.$inferSelect;
export type InsertUserInteractionPatterns = typeof userInteractionPatterns.$inferInsert;

// Chat History Schemas for Validation
export const insertChatSessionSchema = createInsertSchema(chatSessions).omit({
  id: true,
  startedAt: true,
  lastMessageAt: true,
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  timestamp: true,
});

export const insertUserPreferencesSchema = createInsertSchema(userPreferences).omit({
  id: true,
  updatedAt: true,
});

export const insertUserInteractionPatternsSchema = createInsertSchema(userInteractionPatterns).omit({
  id: true,
  updatedAt: true,
});