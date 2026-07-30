-- AlterTable
ALTER TABLE "complaints" ADD COLUMN "sourceDocumentId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "complaints_sourceDocumentId_key" ON "complaints"("sourceDocumentId");

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_sourceDocumentId_fkey" FOREIGN KEY ("sourceDocumentId") REFERENCES "source_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
