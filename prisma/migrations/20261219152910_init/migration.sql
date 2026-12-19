-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'SUPERVISOR', 'STAFF');

-- CreateEnum
CREATE TYPE "ItemKind" AS ENUM ('ROLL', 'SUITING', 'TAGA', 'THAAN', 'CUT');

-- CreateEnum
CREATE TYPE "ItemStatus" AS ENUM ('RECEIVED', 'IN_RACK', 'OUT_OF_RACK', 'SENT', 'RETURNED', 'DAMAGED', 'FINISHED');

-- CreateEnum
CREATE TYPE "Godown" AS ENUM ('MAIN', 'VADGAON');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('INWARD', 'LABEL_PRINTED', 'LABEL_REPRINTED', 'PUT_AWAY', 'TAKEN_OUT', 'RACK_MISMATCH', 'CUT', 'CHILD_MADE', 'SENT', 'RETURNED', 'MOVED', 'MARKED_DAMAGED', 'CORRECTION');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "pinHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'STAFF',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failedTries" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Merchant" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "gstin" TEXT,
    "phone" TEXT,
    "city" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Merchant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inward" (
    "id" SERIAL NOT NULL,
    "merchantId" INTEGER NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "inwardDate" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "createdById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Inward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rack" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "row" TEXT NOT NULL,
    "shelf" INTEGER NOT NULL,
    "godown" "Godown" NOT NULL DEFAULT 'MAIN',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "ItemKind" NOT NULL,
    "parentId" INTEGER,
    "depth" INTEGER NOT NULL DEFAULT 0,
    "nextChildNo" INTEGER NOT NULL DEFAULT 1,
    "inwardId" INTEGER,
    "category" TEXT NOT NULL,
    "count" INTEGER,
    "construction" TEXT,
    "finish" TEXT,
    "remark" TEXT,
    "millCm" INTEGER,
    "trimCm" INTEGER NOT NULL DEFAULT 0,
    "usableCm" INTEGER NOT NULL,
    "leftCm" INTEGER NOT NULL,
    "lossCm" INTEGER NOT NULL DEFAULT 0,
    "status" "ItemStatus" NOT NULL DEFAULT 'RECEIVED',
    "rackId" INTEGER,
    "destination" TEXT,
    "destRef" TEXT,
    "platform" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MillRef" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER NOT NULL,
    "materialNo" TEXT,
    "rollNo" TEXT,
    "batchNo" TEXT,
    "millBarcode" TEXT,

    CONSTRAINT "MillRef_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" SERIAL NOT NULL,
    "type" "EventType" NOT NULL,
    "itemId" INTEGER,
    "fromRackId" INTEGER,
    "toRackId" INTEGER,
    "cm" INTEGER,
    "destination" TEXT,
    "reference" TEXT,
    "childCode" TEXT,
    "warning" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "userId" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Label" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER,
    "rackId" INTEGER,
    "reprint" BOOLEAN NOT NULL DEFAULT false,
    "userId" INTEGER NOT NULL,
    "printedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Label_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Merchant_name_key" ON "Merchant"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Inward_merchantId_invoiceNo_key" ON "Inward"("merchantId", "invoiceNo");

-- CreateIndex
CREATE UNIQUE INDEX "Rack_code_key" ON "Rack"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Item_code_key" ON "Item"("code");

-- CreateIndex
CREATE INDEX "Item_status_idx" ON "Item"("status");

-- CreateIndex
CREATE INDEX "Item_category_idx" ON "Item"("category");

-- CreateIndex
CREATE INDEX "Item_rackId_idx" ON "Item"("rackId");

-- CreateIndex
CREATE INDEX "Item_parentId_idx" ON "Item"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "MillRef_itemId_key" ON "MillRef"("itemId");

-- CreateIndex
CREATE INDEX "MillRef_materialNo_idx" ON "MillRef"("materialNo");

-- CreateIndex
CREATE INDEX "MillRef_millBarcode_idx" ON "MillRef"("millBarcode");

-- CreateIndex
CREATE INDEX "Event_at_idx" ON "Event"("at");

-- CreateIndex
CREATE INDEX "Event_itemId_idx" ON "Event"("itemId");

-- CreateIndex
CREATE INDEX "Event_type_idx" ON "Event"("type");

-- AddForeignKey
ALTER TABLE "Inward" ADD CONSTRAINT "Inward_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inward" ADD CONSTRAINT "Inward_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_inwardId_fkey" FOREIGN KEY ("inwardId") REFERENCES "Inward"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_rackId_fkey" FOREIGN KEY ("rackId") REFERENCES "Rack"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MillRef" ADD CONSTRAINT "MillRef_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_fromRackId_fkey" FOREIGN KEY ("fromRackId") REFERENCES "Rack"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_toRackId_fkey" FOREIGN KEY ("toRackId") REFERENCES "Rack"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Label" ADD CONSTRAINT "Label_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Label" ADD CONSTRAINT "Label_rackId_fkey" FOREIGN KEY ("rackId") REFERENCES "Rack"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Label" ADD CONSTRAINT "Label_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
