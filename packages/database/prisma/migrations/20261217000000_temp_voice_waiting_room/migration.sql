-- AlterTable
ALTER TABLE "TempChannel" ADD COLUMN     "waitingRoomId" TEXT;

-- AlterTable
ALTER TABLE "TempVoicePreference" ADD COLUMN     "waitingRoom" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "TempChannel_waitingRoomId_key" ON "TempChannel"("waitingRoomId");

