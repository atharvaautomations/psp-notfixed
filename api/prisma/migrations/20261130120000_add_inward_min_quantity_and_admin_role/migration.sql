-- Add per-entry minimum quantity so inventory can flag "Min Qty hit" once the
-- remaining stock of an inward entry drops to (or below) this threshold.
ALTER TABLE "InwardEntry" ADD COLUMN IF NOT EXISTS "minQuantity" DOUBLE PRECISION;

-- Add ADMIN role: full access to every module except System Config, can manage
-- users but cannot create/manage ADMIN or SUPER_ADMIN accounts.
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'ADMIN';
