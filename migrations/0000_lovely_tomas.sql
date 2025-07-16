CREATE TABLE "challans" (
	"id" serial PRIMARY KEY NOT NULL,
	"vehicle_number" text NOT NULL,
	"challan_no" text NOT NULL,
	"penalty" integer NOT NULL,
	"due_date" text NOT NULL,
	"offense_time" text NOT NULL,
	"violation_type" text NOT NULL,
	"place_of_violation" text NOT NULL,
	"owner" text NOT NULL,
	"make" text NOT NULL,
	"year" text NOT NULL,
	"paid" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "challans_vehicle_number_unique" UNIQUE("vehicle_number"),
	CONSTRAINT "challans_challan_no_unique" UNIQUE("challan_no")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"password" text NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
