-- Migration: Add free-text QC sign-off (inspected/approved by) to QcInspection
-- Idempotent: safe to run on existing databases.

ALTER TABLE "QcInspection" ADD COLUMN IF NOT EXISTS "inspectedByName" TEXT;
ALTER TABLE "QcInspection" ADD COLUMN IF NOT EXISTS "approvedByName" TEXT;