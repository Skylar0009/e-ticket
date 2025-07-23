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

