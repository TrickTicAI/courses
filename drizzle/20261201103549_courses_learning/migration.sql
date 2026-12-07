CREATE TABLE "courses_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"course_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"quiz_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"version" integer NOT NULL,
	"request_id" uuid NOT NULL,
	"correct" integer NOT NULL,
	"total" integer NOT NULL,
	"score" integer NOT NULL,
	"passed" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"course_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"learner" text NOT NULL,
	"course" text NOT NULL,
	"school" text NOT NULL,
	"color" text NOT NULL,
	"locale" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_details" (
	"course_id" uuid PRIMARY KEY,
	"position" integer DEFAULT 0 NOT NULL,
	"revision" integer NOT NULL,
	"default_locale" text NOT NULL,
	"translations" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"course_id" uuid,
	"titles" jsonb NOT NULL,
	"url" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"durationMinutes" integer NOT NULL,
	"intervalDays" integer NOT NULL,
	"occurrences" integer NOT NULL,
	"reminderMinutes" integer NOT NULL,
	"version" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_asset_files" (
	"asset_id" uuid PRIMARY KEY,
	"course_id" uuid NOT NULL,
	"name" text NOT NULL,
	"data" bytea NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_access_sources" (
	"course_id" uuid,
	"user_id" text,
	"source" text,
	"expires_at" timestamp with time zone,
	"revoked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "courses_access_sources_pkey" PRIMARY KEY("course_id","user_id","source")
);
--> statement-breakpoint
CREATE TABLE "courses_lesson_details" (
	"lesson_id" uuid PRIMARY KEY,
	"status" text NOT NULL,
	"preview" boolean NOT NULL,
	"translations" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"key" text NOT NULL,
	"titles" jsonb NOT NULL,
	"reference" text NOT NULL,
	"locale" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	"dismissed_at" timestamp with time zone,
	"mail_status" text DEFAULT 'queued' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_lesson_progress" (
	"user_id" text,
	"lesson_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"watched" jsonb NOT NULL,
	CONSTRAINT "courses_lesson_progress_pkey" PRIMARY KEY("user_id","lesson_id")
);
--> statement-breakpoint
CREATE TABLE "courses_quizzes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"course_id" uuid NOT NULL,
	"lesson_id" uuid,
	"version" integer NOT NULL,
	"content" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses_section_details" (
	"section_id" uuid PRIMARY KEY,
	"status" text NOT NULL,
	"titles" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX "courses_activity_course_id_created_at_index" ON "courses_activity" ("course_id","created_at");--> statement-breakpoint
CREATE INDEX "courses_activity_user_id_index" ON "courses_activity" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_attempts_quiz_id_user_id_request_id_index" ON "courses_attempts" ("quiz_id","user_id","request_id");--> statement-breakpoint
CREATE INDEX "courses_attempts_user_id_index" ON "courses_attempts" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_certificates_user_id_course_id_index" ON "courses_certificates" ("user_id","course_id");--> statement-breakpoint
CREATE INDEX "courses_certificates_course_id_index" ON "courses_certificates" ("course_id");--> statement-breakpoint
CREATE INDEX "courses_events_course_id_index" ON "courses_events" ("course_id");--> statement-breakpoint
CREATE INDEX "courses_events_starts_at_index" ON "courses_events" ("starts_at");--> statement-breakpoint
CREATE INDEX "courses_asset_files_course_id_index" ON "courses_asset_files" ("course_id");--> statement-breakpoint
CREATE INDEX "courses_access_sources_user_id_index" ON "courses_access_sources" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_notifications_user_id_key_index" ON "courses_notifications" ("user_id","key");--> statement-breakpoint
CREATE INDEX "courses_notifications_user_id_created_at_index" ON "courses_notifications" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "courses_lesson_progress_lesson_id_index" ON "courses_lesson_progress" ("lesson_id");--> statement-breakpoint
CREATE INDEX "courses_quizzes_course_id_index" ON "courses_quizzes" ("course_id");--> statement-breakpoint
CREATE INDEX "courses_quizzes_lesson_id_index" ON "courses_quizzes" ("lesson_id");--> statement-breakpoint
ALTER TABLE "courses_activity" ADD CONSTRAINT "courses_activity_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_activity" ADD CONSTRAINT "courses_activity_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_attempts" ADD CONSTRAINT "courses_attempts_quiz_id_courses_quizzes_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "courses_quizzes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_attempts" ADD CONSTRAINT "courses_attempts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_certificates" ADD CONSTRAINT "courses_certificates_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_certificates" ADD CONSTRAINT "courses_certificates_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_details" ADD CONSTRAINT "courses_details_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_events" ADD CONSTRAINT "courses_events_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_asset_files" ADD CONSTRAINT "courses_asset_files_asset_id_media_assets_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "media_assets"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_asset_files" ADD CONSTRAINT "courses_asset_files_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_access_sources" ADD CONSTRAINT "courses_access_sources_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_access_sources" ADD CONSTRAINT "courses_access_sources_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_lesson_details" ADD CONSTRAINT "courses_lesson_details_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_notifications" ADD CONSTRAINT "courses_notifications_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_lesson_progress" ADD CONSTRAINT "courses_lesson_progress_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_lesson_progress" ADD CONSTRAINT "courses_lesson_progress_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_quizzes" ADD CONSTRAINT "courses_quizzes_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_quizzes" ADD CONSTRAINT "courses_quizzes_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "courses_section_details" ADD CONSTRAINT "courses_section_details_section_id_sections_id_fkey" FOREIGN KEY ("section_id") REFERENCES "sections"("id") ON DELETE CASCADE;