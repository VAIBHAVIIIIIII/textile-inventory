-- CreateEnum
CREATE TYPE "RollStatus" AS ENUM ('IN_STOCK', 'CUT', 'FINISHED');

-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "blend" TEXT,
ADD COLUMN     "supplierCode" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "ewayBillNo" TEXT,
ADD COLUMN     "freight" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "grossWtKg" DECIMAL(10,2),
ADD COLUMN     "lrNo" TEXT,
ADD COLUMN     "netWtKg" DECIMAL(10,2),
ADD COLUMN     "packages" INTEGER,
ADD COLUMN     "poNo" TEXT,
ADD COLUMN     "transporter" TEXT;

-- CreateTable
CREATE TABLE "Roll" (
    "id" SERIAL NOT NULL,
    "rollNo" TEXT NOT NULL,
    "articleId" INTEGER NOT NULL,
    "rackId" INTEGER NOT NULL,
    "supplierId" INTEGER,
    "invoiceId" INTEGER,
    "lotNo" TEXT,
    "grade" TEXT,
    "meters" DECIMAL(10,2) NOT NULL,
    "netWtKg" DECIMAL(8,2),
    "grossWtKg" DECIMAL(8,2),
    "pieces" TEXT,
    "status" "RollStatus" NOT NULL DEFAULT 'IN_STOCK',
    "note" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Roll_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Roll_articleId_status_idx" ON "Roll"("articleId", "status");

-- CreateIndex
CREATE INDEX "Roll_rackId_status_idx" ON "Roll"("rackId", "status");

-- CreateIndex
CREATE INDEX "Roll_lotNo_idx" ON "Roll"("lotNo");

-- CreateIndex
CREATE UNIQUE INDEX "Roll_supplierId_rollNo_key" ON "Roll"("supplierId", "rollNo");

-- CreateIndex
CREATE INDEX "Article_supplierCode_idx" ON "Article"("supplierCode");

-- AddForeignKey
ALTER TABLE "Roll" ADD CONSTRAINT "Roll_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roll" ADD CONSTRAINT "Roll_rackId_fkey" FOREIGN KEY ("rackId") REFERENCES "Rack"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roll" ADD CONSTRAINT "Roll_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roll" ADD CONSTRAINT "Roll_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
