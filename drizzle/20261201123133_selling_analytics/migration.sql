CREATE TABLE "billing_events" (
	"id" text PRIMARY KEY,
	"order_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_mail" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"payload" text NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "billing_manual_grants" (
	"course_id" uuid,
	"user_id" text,
	"expires_at" timestamp with time zone,
	"active" boolean NOT NULL,
	CONSTRAINT "billing_manual_grants_pkey" PRIMARY KEY("user_id","course_id")
);
--> statement-breakpoint
CREATE TABLE "billing_payments" (
	"order_id" uuid PRIMARY KEY,
	"request_key" uuid NOT NULL UNIQUE,
	"request_hash" text NOT NULL,
	"title" text NOT NULL,
	"locale" text NOT NULL,
	"test_mode" boolean,
	"session_id" text UNIQUE,
	"checkout_url" text,
	"intent_id" text UNIQUE,
	"paid_at" timestamp with time zone,
	"disputed" boolean DEFAULT false NOT NULL,
	"reversed_minor" integer DEFAULT 0 NOT NULL,
	"original_minor" integer NOT NULL,
	"coupon_code" text
);
--> statement-breakpoint
CREATE TABLE "billing_prices" (
	"course_id" uuid PRIMARY KEY,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	CONSTRAINT "billing_price_amount" CHECK ("amount_minor" BETWEEN 0 AND 99999999)
);
--> statement-breakpoint
CREATE TABLE "coupons_codes" (
	"code" text PRIMARY KEY,
	"course_id" uuid,
	"kind" text NOT NULL,
	"value" integer NOT NULL,
	"currency" text,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"max_uses" integer,
	CONSTRAINT "coupon_value" CHECK ("value">0 and (("kind"='percent' and "value"<=100 and "currency" is null) or ("kind"='fixed' and "currency" is not null))),
	CONSTRAINT "coupon_limit" CHECK ("max_uses" is null or "max_uses">0)
);
--> statement-breakpoint
CREATE TABLE "coupons_reservations" (
	"order_id" uuid PRIMARY KEY,
	"code" text NOT NULL,
	"state" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "billing_events_order_id_occurred_at_index" ON "billing_events" ("order_id","occurred_at");--> statement-breakpoint
CREATE INDEX "billing_manual_grants_course_id_index" ON "billing_manual_grants" ("course_id");--> statement-breakpoint
CREATE INDEX "billing_payments_paid_at_index" ON "billing_payments" ("paid_at");--> statement-breakpoint
CREATE INDEX "billing_payments_coupon_code_index" ON "billing_payments" ("coupon_code");--> statement-breakpoint
CREATE INDEX "coupons_codes_course_id_index" ON "coupons_codes" ("course_id");--> statement-breakpoint
CREATE INDEX "coupons_reservations_code_state_index" ON "coupons_reservations" ("code","state");--> statement-breakpoint
ALTER TABLE "billing_events" ADD CONSTRAINT "billing_events_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_manual_grants" ADD CONSTRAINT "billing_manual_grants_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing_manual_grants" ADD CONSTRAINT "billing_manual_grants_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "billing_prices" ADD CONSTRAINT "billing_prices_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "coupons_codes" ADD CONSTRAINT "coupons_codes_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "coupons_reservations" ADD CONSTRAINT "coupons_reservations_order_id_orders_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "coupons_reservations" ADD CONSTRAINT "coupons_reservations_code_coupons_codes_code_fkey" FOREIGN KEY ("code") REFERENCES "coupons_codes"("code");