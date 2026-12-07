CREATE TABLE "sample_receipts" (
	"id" uuid PRIMARY KEY,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
