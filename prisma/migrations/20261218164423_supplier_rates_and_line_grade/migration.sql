-- AlterTable
ALTER TABLE "InvoiceLine" ADD COLUMN     "grade" TEXT;

-- CreateTable
CREATE TABLE "SupplierRate" (
    "id" SERIAL NOT NULL,
    "partyId" INTEGER NOT NULL,
    "articleId" INTEGER NOT NULL,
    "grade" TEXT NOT NULL DEFAULT '',
    "ratePerM" DECIMAL(10,2) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierRate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SupplierRate_partyId_articleId_grade_key" ON "SupplierRate"("partyId", "articleId", "grade");

-- AddForeignKey
ALTER TABLE "SupplierRate" ADD CONSTRAINT "SupplierRate_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierRate" ADD CONSTRAINT "SupplierRate_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE CASCADE ON UPDATE CASCADE;
