CREATE TABLE "auth_passkeys" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"name" text,
	"public_key" text NOT NULL,
	"credential_id" text NOT NULL UNIQUE,
	"counter" bigint NOT NULL,
	"device_type" text NOT NULL,
	"backed_up" boolean NOT NULL,
	"transports" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "auth_two_factors" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"verified" boolean DEFAULT true,
	"failed_verification_count" integer DEFAULT 0,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "broadcasts_campaigns" (
	"id" uuid PRIMARY KEY,
	"locale" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"audience" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "broadcasts_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"campaign_id" uuid NOT NULL,
	"user_id" text,
	"status" text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "broadcasts_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE "broadcasts_members" (
	"group_id" uuid,
	"user_id" text,
	CONSTRAINT "broadcasts_members_pkey" PRIMARY KEY("group_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "broadcasts_unsubscribed" (
	"user_id" text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE "pages_documents" (
	"slug" text,
	"locale" text,
	"revision" integer NOT NULL,
	"draft" jsonb NOT NULL,
	"published" jsonb,
	"published_at" timestamp with time zone,
	CONSTRAINT "pages_documents_pkey" PRIMARY KEY("slug","locale")
);
--> statement-breakpoint
CREATE TABLE "privacy_erasure_requests" (
	"user_id" text PRIMARY KEY,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "second_step_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "two_factor_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts_invitations" ADD COLUMN "imported_courses" uuid[];--> statement-breakpoint
CREATE INDEX "auth_passkeys_user_id_index" ON "auth_passkeys" ("user_id");--> statement-breakpoint
CREATE INDEX "auth_two_factors_user_id_index" ON "auth_two_factors" ("user_id");--> statement-breakpoint
CREATE INDEX "auth_two_factors_secret_index" ON "auth_two_factors" ("secret");--> statement-breakpoint
CREATE UNIQUE INDEX "broadcasts_deliveries_campaign_id_user_id_index" ON "broadcasts_deliveries" ("campaign_id","user_id");--> statement-breakpoint
CREATE INDEX "broadcasts_deliveries_user_id_index" ON "broadcasts_deliveries" ("user_id");--> statement-breakpoint
CREATE INDEX "broadcasts_members_user_id_index" ON "broadcasts_members" ("user_id");--> statement-breakpoint
ALTER TABLE "auth_passkeys" ADD CONSTRAINT "auth_passkeys_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "auth_two_factors" ADD CONSTRAINT "auth_two_factors_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "broadcasts_deliveries" ADD CONSTRAINT "broadcasts_deliveries_campaign_id_broadcasts_campaigns_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "broadcasts_campaigns"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "broadcasts_deliveries" ADD CONSTRAINT "broadcasts_deliveries_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "broadcasts_members" ADD CONSTRAINT "broadcasts_members_group_id_broadcasts_groups_id_fkey" FOREIGN KEY ("group_id") REFERENCES "broadcasts_groups"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "broadcasts_members" ADD CONSTRAINT "broadcasts_members_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "broadcasts_unsubscribed" ADD CONSTRAINT "broadcasts_unsubscribed_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "privacy_erasure_requests" ADD CONSTRAINT "privacy_erasure_requests_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;