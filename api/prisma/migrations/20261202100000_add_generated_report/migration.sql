-- CreateTable
CREATE TABLE IF NOT EXISTS "GeneratedReport" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "reportType" TEXT NOT NULL,
    "generatedBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'GENERATED',
    "format" TEXT NOT NULL,
    "fileName" TEXT,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeneratedReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "GeneratedReport_createdAt_idx" ON "GeneratedReport"("createdAt");
CREATE INDEX IF NOT EXISTS "GeneratedReport_reportType_idx" ON "GeneratedReport"("reportType");