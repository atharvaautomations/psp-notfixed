-- Migration: Add QC batch specification snapshot, inspection attempts, and min/max tolerance fields
-- Idempotent: safe to run on existing databases.

-- 1. Add minValue and maxValue to QcSpecificationParameter
ALTER TABLE "QcSpecificationParameter" ADD COLUMN IF NOT EXISTS "minValue" DOUBLE PRECISION;
ALTER TABLE "QcSpecificationParameter" ADD COLUMN IF NOT EXISTS "maxValue" DOUBLE PRECISION;

-- 2. Create QcBatchSpecification table
CREATE TABLE IF NOT EXISTS "QcBatchSpecification" (
    "id" SERIAL NOT NULL,
    "finalBatchId" INTEGER NOT NULL,
    "specificationId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QcBatchSpecification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "QcBatchSpecification_finalBatchId_key" ON "QcBatchSpecification"("finalBatchId");
CREATE INDEX IF NOT EXISTS "QcBatchSpecification_finalBatchId_idx" ON "QcBatchSpecification"("finalBatchId");
CREATE INDEX IF NOT EXISTS "QcBatchSpecification_specificationId_idx" ON "QcBatchSpecification"("specificationId");

-- 3. Create QcBatchSpecificationParameter table
CREATE TABLE IF NOT EXISTS "QcBatchSpecificationParameter" (
    "id" SERIAL NOT NULL,
    "batchSpecificationId" INTEGER NOT NULL,
    "specificationParameterId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "testMethod" TEXT,
    "unit" TEXT,
    "targetValue" DOUBLE PRECISION,
    "tolerance" DOUBLE PRECISION,
    "toleranceType" TEXT,
    "minValue" DOUBLE PRECISION,
    "maxValue" DOUBLE PRECISION,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QcBatchSpecificationParameter_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "QcBatchSpecificationParameter_batchSpecificationId_idx" ON "QcBatchSpecificationParameter"("batchSpecificationId");
CREATE INDEX IF NOT EXISTS "QcBatchSpecificationParameter_specificationParameterId_idx" ON "QcBatchSpecificationParameter"("specificationParameterId");

-- 4. Add batchSpecificationId, attemptNumber, parentInspectionId to QcInspection
ALTER TABLE "QcInspection" ADD COLUMN IF NOT EXISTS "batchSpecificationId" INTEGER;
ALTER TABLE "QcInspection" ADD COLUMN IF NOT EXISTS "attemptNumber" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "QcInspection" ADD COLUMN IF NOT EXISTS "parentInspectionId" INTEGER;

CREATE INDEX IF NOT EXISTS "QcInspection_batchSpecificationId_idx" ON "QcInspection"("batchSpecificationId");
CREATE INDEX IF NOT EXISTS "QcInspection_parentInspectionId_idx" ON "QcInspection"("parentInspectionId");

-- 5. Add foreign key constraints for QcInspection new columns (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcInspection_batchSpecificationId_fkey'
      AND table_name = 'QcInspection'
  ) THEN
    ALTER TABLE "QcInspection"
      ADD CONSTRAINT "QcInspection_batchSpecificationId_fkey"
      FOREIGN KEY ("batchSpecificationId") REFERENCES "QcBatchSpecification"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcInspection_parentInspectionId_fkey'
      AND table_name = 'QcInspection'
  ) THEN
    ALTER TABLE "QcInspection"
      ADD CONSTRAINT "QcInspection_parentInspectionId_fkey"
      FOREIGN KEY ("parentInspectionId") REFERENCES "QcInspection"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 6. Add FK for QcBatchSpecification
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcBatchSpecification_finalBatchId_fkey'
      AND table_name = 'QcBatchSpecification'
  ) THEN
    ALTER TABLE "QcBatchSpecification"
      ADD CONSTRAINT "QcBatchSpecification_finalBatchId_fkey"
      FOREIGN KEY ("finalBatchId") REFERENCES "FinalBatch"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcBatchSpecification_specificationId_fkey'
      AND table_name = 'QcBatchSpecification'
  ) THEN
    ALTER TABLE "QcBatchSpecification"
      ADD CONSTRAINT "QcBatchSpecification_specificationId_fkey"
      FOREIGN KEY ("specificationId") REFERENCES "QcSpecification"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcBatchSpecificationParameter_batchSpecificationId_fkey'
      AND table_name = 'QcBatchSpecificationParameter'
  ) THEN
    ALTER TABLE "QcBatchSpecificationParameter"
      ADD CONSTRAINT "QcBatchSpecificationParameter_batchSpecificationId_fkey"
      FOREIGN KEY ("batchSpecificationId") REFERENCES "QcBatchSpecification"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcBatchSpecificationParameter_specificationParameterId_fkey'
      AND table_name = 'QcBatchSpecificationParameter'
  ) THEN
    ALTER TABLE "QcBatchSpecificationParameter"
      ADD CONSTRAINT "QcBatchSpecificationParameter_specificationParameterId_fkey"
      FOREIGN KEY ("specificationParameterId") REFERENCES "QcSpecificationParameter"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 7. Replace QcInspectionParameter.specificationParameterId FK with batchSpecificationParameterId FK
-- Add new column first
ALTER TABLE "QcInspectionParameter" ADD COLUMN IF NOT EXISTS "batchSpecificationParameterId" INTEGER;

-- Drop old FK constraint if it exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcInspectionParameter_specificationParameterId_fkey'
      AND table_name = 'QcInspectionParameter'
  ) THEN
    ALTER TABLE "QcInspectionParameter"
      DROP CONSTRAINT "QcInspectionParameter_specificationParameterId_fkey";
  END IF;
END $$;

-- Drop old column
ALTER TABLE "QcInspectionParameter" DROP COLUMN IF EXISTS "specificationParameterId";

-- Drop old index if it exists
DROP INDEX IF EXISTS "QcInspectionParameter_specificationParameterId_idx";

-- Add new FK constraint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcInspectionParameter_batchSpecificationParameterId_fkey'
      AND table_name = 'QcInspectionParameter'
  ) THEN
    ALTER TABLE "QcInspectionParameter"
      ADD CONSTRAINT "QcInspectionParameter_batchSpecificationParameterId_fkey"
      FOREIGN KEY ("batchSpecificationParameterId") REFERENCES "QcBatchSpecificationParameter"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "QcInspectionParameter_batchSpecificationParameterId_idx" ON "QcInspectionParameter"("batchSpecificationParameterId");

-- 8. Insert QC_RETEST_LIMIT system setting with default value 1
INSERT INTO "SystemSetting" ("key", "value", "description", "createdAt", "updatedAt")
VALUES ('QC_RETEST_LIMIT', '1', 'Maximum number of retest attempts allowed per batch', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- 9. Add FK for QcInspectionParameter.inspectionId if not already present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'QcInspectionParameter_inspectionId_fkey'
      AND table_name = 'QcInspectionParameter'
  ) THEN
    ALTER TABLE "QcInspectionParameter"
      ADD CONSTRAINT "QcInspectionParameter_inspectionId_fkey"
      FOREIGN KEY ("inspectionId") REFERENCES "QcInspection"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
