CREATE TABLE "access_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"digest" text NOT NULL UNIQUE,
	"permissions" text[] NOT NULL,
	"expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ai_writing_usage" (
	"month" date PRIMARY KEY,
	"requests" integer NOT NULL,
	"tokens" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_affiliates" (
	"user_id" text PRIMARY KEY,
	"code" uuid DEFAULT gen_random_uuid() NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE "billing_commissions" (
	"order_id" uuid PRIMARY KEY,
	"affiliate_id" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"earned_minor" integer NOT NULL,
	"currency" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_document_numbers" (
	"series" text PRIMARY KEY,
	"last" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_documents" (
	"number" integer PRIMARY KEY,
	"order_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"credited_through" integer DEFAULT 0 NOT NULL,
	"invoice_number" integer,
	"issued_at" timestamp with time zone NOT NULL,
	"seller_name" text NOT NULL,
	"seller_address" text NOT NULL,
	"seller_tax_id" text NOT NULL,
	"buyer" text NOT NULL,
	"title" text NOT NULL,
	"locale" text NOT NULL,
	"currency" text NOT NULL,
	"net_minor" integer NOT NULL,
	"tax_minor" integer NOT NULL,
	"total_minor" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_offer_courses" (
	"offer_id" uuid,
	"course_id" uuid,
	CONSTRAINT "billing_offer_courses_pkey" PRIMARY KEY("offer_id","course_id")
);
--> statement-breakpoint
CREATE TABLE "billing_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"interval" text,
	"instalments" integer,
	"all_courses" boolean DEFAULT false NOT NULL,
	"published" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_order_courses" (
	"order_id" uuid,
	"course_id" uuid,
	CONSTRAINT "billing_order_courses_pkey" PRIMARY KEY("order_id","course_id")
);
--> statement-breakpoint
CREATE TABLE "billing_payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"affiliate_id" text NOT NULL,
	"actor_id" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"reference" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_plans" (
	"order_id" uuid PRIMARY KEY,
	"subscription_id" text UNIQUE,
	"customer_id" text,
	"paid_through" timestamp with time zone,
	"cancel_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"state_at" timestamp with time zone,
	"paid_count" integer DEFAULT 0 NOT NULL,
	"keep_access" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_recovery_optouts" (
	"email" text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE "storage_objects" (
	"key" text PRIMARY KEY,
	"backend" text NOT NULL,
	"size" bigint NOT NULL,
	"digest" text NOT NULL,
	"previous" text
);
--> statement-breakpoint
CREATE TABLE "video_course_settings" (
	"course_id" uuid PRIMARY KEY,
	"watermark" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "video_resume_positions" (
	"video_id" uuid,
	"user_id" text,
	"seconds" integer NOT NULL,
	CONSTRAINT "video_resume_positions_pkey" PRIMARY KEY("video_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "video_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"lesson_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"remote" text,
	"name" text NOT NULL,
	"size" bigint DEFAULT 0 NOT NULL,
	"offset" bigint DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"captions" jsonb DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"delivery_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"http_status" integer,
	"response" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"endpoint_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"event" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"url" text NOT NULL,
	"events" text[] NOT NULL,
	"secret" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "grow_contact" text;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "grow_process_token" text;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "provider" text DEFAULT 'stripe' NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "tax_mode" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "tax_behavior" text DEFAULT 'inclusive' NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "tax_minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "quoted_minor" integer;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "affiliate_id" text;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "commission_bps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "recovery_token" uuid;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "recovery_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "recovered_from" uuid;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "offer_id" uuid;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "plan_order_id" uuid;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "stripe_invoice_id" text;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "kind" text DEFAULT 'course' NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "interval" text;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "instalments" integer;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "all_courses" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "courses_asset_files" ALTER COLUMN "data" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_recovery_token_key" UNIQUE("recovery_token");--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_stripe_invoice_id_key" UNIQUE("stripe_invoice_id");--> statement-breakpoint
CREATE INDEX "access_tokens_owner_id_index" ON "access_tokens" ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_documents_order_id_kind_credited_through_index" ON "billing_documents" ("order_id","kind","credited_through");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_payouts_affiliate_id_reference_index" ON "billing_payouts" ("affiliate_id","reference");--> statement-breakpoint
CREATE INDEX "webhook_attempts_delivery_id_at_index" ON "webhook_attempts" ("delivery_id","at");--> statement-breakpoint
CREATE INDEX "webhook_deliveries_endpoint_id_created_at_index" ON "webhook_deliveries" ("endpoint_id","created_at");--> statement-breakpoint
ALTER TABLE "access_tokens" ADD CONSTRAINT "access_tokens_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing_affiliates" ADD CONSTRAINT "billing_affiliates_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_commissions" ADD CONSTRAINT "billing_commissions_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_commissions" ADD CONSTRAINT "billing_commissions_affiliate_id_users_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_documents" ADD CONSTRAINT "billing_documents_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_offer_courses" ADD CONSTRAINT "billing_offer_courses_offer_id_billing_offers_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "billing_offers"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing_offer_courses" ADD CONSTRAINT "billing_offer_courses_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_order_courses" ADD CONSTRAINT "billing_order_courses_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_order_courses" ADD CONSTRAINT "billing_order_courses_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_affiliate_id_users_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_payouts" ADD CONSTRAINT "billing_payouts_affiliate_id_users_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_payouts" ADD CONSTRAINT "billing_payouts_actor_id_users_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_plans" ADD CONSTRAINT "billing_plans_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "video_course_settings" ADD CONSTRAINT "video_course_settings_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "video_resume_positions" ADD CONSTRAINT "video_resume_positions_video_id_video_assets_id_fkey" FOREIGN KEY ("video_id") REFERENCES "video_assets"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "video_resume_positions" ADD CONSTRAINT "video_resume_positions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "video_assets" ADD CONSTRAINT "video_assets_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "webhook_attempts" ADD CONSTRAINT "webhook_attempts_delivery_id_webhook_deliveries_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "webhook_deliveries"("id");--> statement-breakpoint
ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_endpoint_id_webhook_subscriptions_id_fkey" FOREIGN KEY ("endpoint_id") REFERENCES "webhook_subscriptions"("id");