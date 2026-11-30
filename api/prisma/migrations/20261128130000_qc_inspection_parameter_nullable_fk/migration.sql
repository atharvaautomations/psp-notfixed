-- Migration: Make QcInspectionParameter.batchSpecificationParameterId nullable.
-- Legacy inspection parameter rows were created before the batch-specification
-- snapshot existed and carry a NULL reference; the column must allow NULL so
-- QC history reads do not fail. Idempotent and non-destructive.

ALTER TABLE "QcInspectionParameter"
  ALTER COLUMN "batchSpecificationParameterId" DROP NOT NULL;

-- Legacy inspections were recorded before the batch specification snapshot
-- existed; their batchSpecificationId is NULL and must remain readable.
ALTER TABLE "QcInspection"
  ALTER COLUMN "batchSpecificationId" DROP NOT NULL;