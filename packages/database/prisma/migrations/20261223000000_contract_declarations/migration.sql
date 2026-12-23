-- CreateEnum
CREATE TYPE "DeclarationKind" AS ENUM ('CANCEL', 'WITHDRAW');

-- CreateEnum
CREATE TYPE "DeclarationStatus" AS ENUM ('PENDING', 'AWAITING', 'REVIEW', 'SCHEDULED', 'DONE');

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "cancelAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ContractDeclaration" (
    "id" TEXT NOT NULL,
    "kind" "DeclarationKind" NOT NULL,
    "status" "DeclarationStatus" NOT NULL DEFAULT 'PENDING',
    "extraordinary" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "contract" TEXT NOT NULL,
    "discord" TEXT,
    "wishedEnd" TIMESTAMP(3),
    "locale" TEXT NOT NULL DEFAULT 'de',
    "userId" TEXT,
    "stripeSubscriptionId" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "endsAt" TIMESTAMP(3),
    "refundCents" INTEGER,
    "lastError" TEXT,
    "claimedAt" TIMESTAMP(3),
    "receiptSentAt" TIMESTAMP(3),
    "outcomeSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContractDeclaration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContractDeclaration_status_idx" ON "ContractDeclaration"("status");

-- CreateIndex
CREATE INDEX "ContractDeclaration_stripeSubscriptionId_idx" ON "ContractDeclaration"("stripeSubscriptionId");

-- CreateIndex
CREATE INDEX "ContractDeclaration_userId_idx" ON "ContractDeclaration"("userId");
