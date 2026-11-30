-- Migration: Add draft flag to QC inspections so a saved specification can be
-- completed later without being counted as an inspection attempt.
-- Idempotent: safe to run on existing databases.

ALTER TABLE "QcInspection" ADD COLUMN IF NOT EXISTS "isDraft" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "QcInspection_finalBatchId_isDraft_idx" ON "QcInspection"("finalBatchId", "isDraft");