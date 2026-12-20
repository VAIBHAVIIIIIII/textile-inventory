-- Client answers (Dec 2026): Vadgaon is a store with no racks, and the godown has named spots
-- (open area, under the table) that are scanned like racks.
ALTER TYPE "ItemStatus" ADD VALUE 'AT_VADGAON';
ALTER TABLE "Rack" ADD COLUMN "name" TEXT;
