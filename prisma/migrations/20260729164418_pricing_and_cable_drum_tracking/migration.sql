-- CreateEnum
CREATE TYPE "InstallationType" AS ENUM ('NEW', 'RELOCATION_LV2', 'RENEW');

-- AlterTable
ALTER TABLE "job_materials" ADD COLUMN     "cableDrumMeterAfter" INTEGER,
ADD COLUMN     "cableDrumMeterBefore" INTEGER,
ADD COLUMN     "cableDrumNo" TEXT;

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "installationType" "InstallationType",
ADD COLUMN     "servicePlanId" TEXT;

-- CreateTable
CREATE TABLE "service_plans" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "mbps" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "service_plans_label_key" ON "service_plans"("label");

-- AddForeignKey
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_servicePlanId_fkey" FOREIGN KEY ("servicePlanId") REFERENCES "service_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;
