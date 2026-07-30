-- DropIndex
DROP INDEX "stock_balances_materialId_locationType_teamId_key";

-- AlterTable
ALTER TABLE "stock_balances" ADD COLUMN "locationKey" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "stock_balances_materialId_locationKey_key" ON "stock_balances"("materialId", "locationKey");
