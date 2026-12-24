-- AlterTable
ALTER TABLE "GuildDailyStats" ADD COLUMN     "voiceMinutes" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "LfgPost" (
    "id" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "messageId" TEXT,
    "hostId" TEXT NOT NULL,
    "game" TEXT NOT NULL,
    "note" TEXT,
    "slots" INTEGER NOT NULL,
    "playerIds" TEXT[],
    "voiceChannelId" TEXT,
    "emptySince" TIMESTAMP(3),
    "notifiedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "LfgPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QotdState" (
    "guildId" TEXT NOT NULL,
    "lastDay" TEXT,
    "lastQuestion" TEXT,
    "lastPostedAt" TIMESTAMP(3),
    "usedKeys" TEXT[],

    CONSTRAINT "QotdState_pkey" PRIMARY KEY ("guildId")
);

-- CreateTable
CREATE TABLE "CardImage" (
    "guildId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardImage_pkey" PRIMARY KEY ("guildId","kind")
);

-- CreateTable
CREATE TABLE "GuildHourlyStats" (
    "guildId" TEXT NOT NULL,
    "hour" TIMESTAMP(3) NOT NULL,
    "messages" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GuildHourlyStats_pkey" PRIMARY KEY ("guildId","hour")
);

-- CreateTable
CREATE TABLE "ChannelDailyStats" (
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "messages" INTEGER NOT NULL DEFAULT 0,
    "voiceMinutes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ChannelDailyStats_pkey" PRIMARY KEY ("guildId","day","channelId")
);

-- CreateIndex
CREATE UNIQUE INDEX "LfgPost_voiceChannelId_key" ON "LfgPost"("voiceChannelId");

-- CreateIndex
CREATE INDEX "LfgPost_guildId_closedAt_idx" ON "LfgPost"("guildId", "closedAt");

-- CreateIndex
CREATE INDEX "LfgPost_hostId_idx" ON "LfgPost"("hostId");

-- CreateIndex
CREATE INDEX "GuildHourlyStats_hour_idx" ON "GuildHourlyStats"("hour");

-- CreateIndex
CREATE INDEX "ChannelDailyStats_day_idx" ON "ChannelDailyStats"("day");

-- AddForeignKey
ALTER TABLE "CardImage" ADD CONSTRAINT "CardImage_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuildHourlyStats" ADD CONSTRAINT "GuildHourlyStats_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChannelDailyStats" ADD CONSTRAINT "ChannelDailyStats_guildId_fkey" FOREIGN KEY ("guildId") REFERENCES "Guild"("id") ON DELETE CASCADE ON UPDATE CASCADE;

