CREATE TABLE "accounts_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"digest" text NOT NULL UNIQUE,
	"email" text,
	"role" "role" DEFAULT 'learner'::"role" NOT NULL,
	"course_id" uuid,
	"order_id" uuid,
	"issuer_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "accounts_preferences" (
	"user_id" text PRIMARY KEY,
	"locale" text NOT NULL,
	"theme" text DEFAULT 'system' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "setup_installation" (
	"id" integer PRIMARY KEY DEFAULT 1,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "setup_singleton" CHECK ("id" = 1)
);
--> statement-breakpoint
CREATE INDEX "accounts_invitations_order_id_index" ON "accounts_invitations" ("order_id");--> statement-breakpoint
CREATE INDEX "accounts_invitations_created_at_index" ON "accounts_invitations" ("created_at");--> statement-breakpoint
ALTER TABLE "accounts_invitations" ADD CONSTRAINT "accounts_invitations_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "accounts_invitations" ADD CONSTRAINT "accounts_invitations_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "accounts_invitations" ADD CONSTRAINT "accounts_invitations_issuer_id_users_id_fkey" FOREIGN KEY ("issuer_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "accounts_preferences" ADD CONSTRAINT "accounts_preferences_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
--> statement-breakpoint
-- An installation provisioned on the platform baseline already has its first owner.
INSERT INTO setup_installation (id, completed_at)
SELECT 1, CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM users WHERE role = 'owner');
--> statement-breakpoint
-- Preserve an explicitly closed legacy registration setting as invitation-only.
INSERT INTO settings (key, value)
SELECT 'settings.signupMode', '{"value":"invitation"}'::jsonb
WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'auth.signup' AND value = '{"value":false}'::jsonb)
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- A pre-existing owner keeps the baseline open default even with installer variables now present.
INSERT INTO settings (key, value)
SELECT 'auth.signup', '{"value":true}'::jsonb WHERE EXISTS (SELECT 1 FROM setup_installation)
ON CONFLICT DO NOTHING;
