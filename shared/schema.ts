import { pgTable, text, serial, integer, boolean, timestamp } from "drizzle-orm/pg-core";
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
  vehicleNumber: text("vehicle_number").notNull().unique(),
  challanNo: text("challan_no").notNull().unique(),
  penalty: integer("penalty").notNull(),
  dueDate: text("due_date").notNull(),
  offenseTime: text("offense_time").notNull(),
  violationType: text("violation_type").notNull(),
  placeOfViolation: text("place_of_violation").notNull(),
  owner: text("owner").notNull(),
  make: text("make").notNull(),
  year: text("year").notNull(),
  paid: boolean("paid").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const systemPrompts = pgTable("system_prompts", {
  id: serial("id").primaryKey(),
  prompt: text("prompt").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  cnic: true,
  fullName: true,
  phoneNumber: true,
  password: true,
});

export const loginSchema = createInsertSchema(users).pick({
  cnic: true,
  password: true,
});

export const checkCnicSchema = createInsertSchema(users).pick({
  cnic: true,
});

export const registerSchema = insertUserSchema.extend({
  confirmPassword: z.string(),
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

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Login = z.infer<typeof loginSchema>;
export type CheckCnic = z.infer<typeof checkCnicSchema>;
export type Register = z.infer<typeof registerSchema>;
export type InsertChallan = z.infer<typeof insertChallanSchema>;
export type Challan = typeof challans.$inferSelect;
export type InsertSystemPrompt = z.infer<typeof insertSystemPromptSchema>;
export type SystemPrompt = typeof systemPrompts.$inferSelect;