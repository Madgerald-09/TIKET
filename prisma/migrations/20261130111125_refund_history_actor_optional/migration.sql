-- DropForeignKey
ALTER TABLE "RefundHistory" DROP CONSTRAINT "RefundHistory_actorId_fkey";

-- AlterTable
ALTER TABLE "RefundHistory" ALTER COLUMN "actorId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "RefundHistory" ADD CONSTRAINT "RefundHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
