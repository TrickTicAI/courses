ALTER TYPE "role" ADD VALUE 'instructor' BEFORE 'learner';--> statement-breakpoint
CREATE TABLE "assignments_tasks" (
	"lesson_id" uuid PRIMARY KEY,
	"prompt" text NOT NULL,
	"required" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assignments_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"submission_id" uuid NOT NULL,
	"name" text NOT NULL,
	"data" bytea NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assignments_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"lesson_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"state" text DEFAULT 'pending' NOT NULL,
	"feedback" text,
	"score" integer,
	"reviewed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"attempt" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discussions_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"lesson_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"parent_id" uuid,
	"body" text NOT NULL,
	"instructor" boolean NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"removed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discussions_course_settings" (
	"course_id" uuid PRIMARY KEY,
	"enabled" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discussions_reports" (
	"comment_id" uuid,
	"user_id" text,
	CONSTRAINT "discussions_reports_pkey" PRIMARY KEY("comment_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "groups_courses" (
	"group_id" uuid,
	"course_id" uuid,
	"starts_at" timestamp with time zone,
	CONSTRAINT "groups_courses_pkey" PRIMARY KEY("group_id","course_id")
);
--> statement-breakpoint
CREATE TABLE "groups_cohorts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "groups_members" (
	"group_id" uuid,
	"user_id" text,
	CONSTRAINT "groups_members_pkey" PRIMARY KEY("group_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "learning_instructors" (
	"course_id" uuid,
	"user_id" text,
	CONSTRAINT "learning_instructors_pkey" PRIMARY KEY("course_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "notifications_preferences" (
	"user_id" text,
	"kind" text,
	"enabled" boolean NOT NULL,
	CONSTRAINT "notifications_preferences_pkey" PRIMARY KEY("user_id","kind")
);
--> statement-breakpoint
CREATE TABLE "release_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"course_id" uuid NOT NULL,
	"lesson_id" uuid,
	"section_id" uuid,
	"opens_at" timestamp with time zone,
	"after_days" integer,
	"required_lessons" uuid[] NOT NULL,
	"required_quiz" uuid
);
--> statement-breakpoint
CREATE TABLE "reviews_ratings" (
	"course_id" uuid,
	"user_id" text,
	"rating" integer NOT NULL,
	"body" text NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	CONSTRAINT "reviews_ratings_pkey" PRIMARY KEY("course_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "courses_access_sources" ADD COLUMN "gained_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "assignments_files_submission_id_index" ON "assignments_files" ("submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assignments_submissions_lesson_id_user_id_attempt_index" ON "assignments_submissions" ("lesson_id","user_id","attempt");--> statement-breakpoint
CREATE INDEX "assignments_submissions_lesson_id_state_index" ON "assignments_submissions" ("lesson_id","state");--> statement-breakpoint
CREATE INDEX "discussions_comments_lesson_id_created_at_index" ON "discussions_comments" ("lesson_id","created_at");--> statement-breakpoint
CREATE INDEX "groups_members_user_id_index" ON "groups_members" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "release_rules_lesson_id_index" ON "release_rules" ("lesson_id");--> statement-breakpoint
CREATE UNIQUE INDEX "release_rules_section_id_index" ON "release_rules" ("section_id");--> statement-breakpoint
ALTER TABLE "assignments_tasks" ADD CONSTRAINT "assignments_tasks_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assignments_files" ADD CONSTRAINT "assignments_files_submission_id_assignments_submissions_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "assignments_submissions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assignments_submissions" ADD CONSTRAINT "assignments_submissions_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assignments_submissions" ADD CONSTRAINT "assignments_submissions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assignments_submissions" ADD CONSTRAINT "assignments_submissions_reviewed_by_users_id_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "discussions_comments" ADD CONSTRAINT "discussions_comments_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "discussions_comments" ADD CONSTRAINT "discussions_comments_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "discussions_comments" ADD CONSTRAINT "discussions_comments_parent_id_discussions_comments_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "discussions_comments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "discussions_course_settings" ADD CONSTRAINT "discussions_course_settings_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "discussions_reports" ADD CONSTRAINT "discussions_reports_comment_id_discussions_comments_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "discussions_comments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "discussions_reports" ADD CONSTRAINT "discussions_reports_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "groups_courses" ADD CONSTRAINT "groups_courses_group_id_groups_cohorts_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups_cohorts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "groups_courses" ADD CONSTRAINT "groups_courses_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "groups_members" ADD CONSTRAINT "groups_members_group_id_groups_cohorts_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups_cohorts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "groups_members" ADD CONSTRAINT "groups_members_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "learning_instructors" ADD CONSTRAINT "learning_instructors_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "learning_instructors" ADD CONSTRAINT "learning_instructors_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications_preferences" ADD CONSTRAINT "notifications_preferences_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "release_rules" ADD CONSTRAINT "release_rules_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "release_rules" ADD CONSTRAINT "release_rules_lesson_id_lessons_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "release_rules" ADD CONSTRAINT "release_rules_section_id_sections_id_fkey" FOREIGN KEY ("section_id") REFERENCES "sections"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reviews_ratings" ADD CONSTRAINT "reviews_ratings_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reviews_ratings" ADD CONSTRAINT "reviews_ratings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;