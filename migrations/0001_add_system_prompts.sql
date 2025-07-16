
-- Migration to add system_prompts table
CREATE TABLE IF NOT EXISTS "system_prompts" (
	"id" serial PRIMARY KEY NOT NULL,
	"prompt" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

-- Insert default system prompt if table is empty
INSERT INTO "system_prompts" ("prompt", "created_at", "updated_at")
SELECT 
	'You are a friendly and professional assistant helping drivers understand their traffic fines in Punjab, Pakistan. You provide a helpful, empathetic service to users who may be confused or concerned about their challans through the Traffic Management System in Punjab, Pakistan via WhatsApp.',
	now(),
	now()
WHERE NOT EXISTS (SELECT 1 FROM "system_prompts");
