CREATE TABLE "user_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"hospital" text NOT NULL,
	"department" text NOT NULL,
	"post" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "criteria_versions" DROP CONSTRAINT "criteria_versions_version_unique";--> statement-breakpoint
DROP INDEX "audit_at_id_idx";--> statement-breakpoint
DROP INDEX "donors_state_idx";--> statement-breakpoint
DROP INDEX "donors_updated_idx";--> statement-breakpoint
DROP INDEX "donors_code_idx";--> statement-breakpoint
DROP INDEX "match_results_created_idx";--> statement-breakpoint
DROP INDEX "match_runs_status_created_idx";--> statement-breakpoint
DROP INDEX "match_runs_created_idx";--> statement-breakpoint
DROP INDEX "match_runs_subject_idx";--> statement-breakpoint
DROP INDEX "patients_state_idx";--> statement-breakpoint
DROP INDEX "patients_updated_idx";--> statement-breakpoint
DROP INDEX "patients_name_idx";--> statement-breakpoint
DROP INDEX "patients_listed_idx";--> statement-breakpoint
-- Rows from before per-user data belong to no signed-in user.
ALTER TABLE "audit_log" ADD COLUMN "owner_id" text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_log" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
-- Rows from before per-user data belong to no signed-in user.
ALTER TABLE "criteria_versions" ADD COLUMN "owner_id" text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE "criteria_versions" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
-- Rows from before per-user data belong to no signed-in user.
ALTER TABLE "donors" ADD COLUMN "owner_id" text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE "donors" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
-- Rows from before per-user data belong to no signed-in user.
ALTER TABLE "match_results" ADD COLUMN "owner_id" text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE "match_results" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
-- Rows from before per-user data belong to no signed-in user.
ALTER TABLE "match_runs" ADD COLUMN "owner_id" text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE "match_runs" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
-- Rows from before per-user data belong to no signed-in user.
ALTER TABLE "patients" ADD COLUMN "owner_id" text DEFAULT 'legacy' NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ALTER COLUMN "owner_id" DROP DEFAULT;--> statement-breakpoint
CREATE UNIQUE INDEX "criteria_versions_owner_version_uq" ON "criteria_versions" USING btree ("owner_id","version");--> statement-breakpoint
CREATE INDEX "audit_at_id_idx" ON "audit_log" USING btree ("owner_id","at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "donors_state_idx" ON "donors" USING btree ("owner_id","state") WHERE "donors"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "donors_updated_idx" ON "donors" USING btree ("owner_id","updated_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "donors_code_idx" ON "donors" USING btree ("owner_id","donor_code","id");--> statement-breakpoint
CREATE INDEX "match_results_created_idx" ON "match_results" USING btree ("owner_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "match_runs_status_created_idx" ON "match_runs" USING btree ("owner_id","status","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "match_runs_created_idx" ON "match_runs" USING btree ("owner_id","created_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "match_runs_subject_idx" ON "match_runs" USING btree ("owner_id","subject_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "patients_state_idx" ON "patients" USING btree ("owner_id","listing_state") WHERE "patients"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "patients_updated_idx" ON "patients" USING btree ("owner_id","updated_at" DESC NULLS FIRST,"id" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "patients_name_idx" ON "patients" USING btree ("owner_id","sort_name","id");--> statement-breakpoint
CREATE INDEX "patients_listed_idx" ON "patients" USING btree ("owner_id","listing_date" DESC NULLS FIRST,"id" DESC NULLS FIRST);