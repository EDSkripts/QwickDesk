-- AlterTable
ALTER TABLE "DiscordSettings" ADD COLUMN     "panelBannerAssetId" TEXT,
ADD COLUMN     "panelLoadText" TEXT NOT NULL DEFAULT 'Hier siehst du die aktuelle Auslastung unserer Tickets. Bei hoher Auslastung kann es zu längeren Bearbeitungszeiten kommen. Ein Ticket kannst du trotzdem jederzeit eröffnen.',
ADD COLUMN     "panelRules" TEXT NOT NULL DEFAULT 'Tickets nur für ernstgemeinte Anfragen öffnen
Doppelte Tickets werden ohne Rückmeldung geschlossen
Unser Team meldet sich so schnell wie möglich',
ADD COLUMN     "panelShowLoad" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "panelShowLogo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "panelSignature" TEXT NOT NULL DEFAULT '— Das **Maavim Modding Team** 🚀',
ADD COLUMN     "panelUpdatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "TicketCategory" ADD COLUMN     "blockWhenFull" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "maxOpen" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "panelText" TEXT;

-- CreateTable
CREATE TABLE "BotAsset" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BotAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotModule" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "config" JSONB NOT NULL DEFAULT '{}',
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotModule_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ReactionRolePanel" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channelId" TEXT,
    "messageId" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'BUTTONS',
    "exclusive" BOOLEAN NOT NULL DEFAULT false,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "color" TEXT NOT NULL DEFAULT '#3b82f6',
    "entries" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReactionRolePanel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModCase" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "type" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "targetTag" TEXT NOT NULL,
    "moderatorId" TEXT,
    "moderatorTag" TEXT NOT NULL,
    "reason" TEXT,
    "durationMs" INTEGER,
    "expiresAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "source" TEXT NOT NULL DEFAULT 'DISCORD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomCommand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "response" TEXT NOT NULL,
    "embed" BOOLEAN NOT NULL DEFAULT false,
    "embedTitle" TEXT,
    "color" TEXT NOT NULL DEFAULT '#3b82f6',
    "ephemeral" BOOLEAN NOT NULL DEFAULT false,
    "allowedRoleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomCommand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InviteJoin" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "memberTag" TEXT NOT NULL,
    "inviterId" TEXT,
    "inviterTag" TEXT,
    "code" TEXT,
    "fake" BOOLEAN NOT NULL DEFAULT false,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "InviteJoin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Poll" (
    "id" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "options" TEXT[],
    "channelId" TEXT NOT NULL,
    "messageId" TEXT,
    "multiple" BOOLEAN NOT NULL DEFAULT false,
    "endsAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdByTag" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Poll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PollVote" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "option" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PollVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmbedMessage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channelId" TEXT,
    "messageId" TEXT,
    "data" JSONB NOT NULL,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmbedMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TempChannel" (
    "channelId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "hubId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TempChannel_pkey" PRIMARY KEY ("channelId")
);

-- CreateTable
CREATE TABLE "SocialFeed" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "mentionRoleId" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastItemId" TEXT,
    "isLive" BOOLEAN NOT NULL DEFAULT false,
    "lastCheckedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SocialFeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CaptchaChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CaptchaChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportWaitSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userTag" TEXT NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notifyMessageId" TEXT,
    "handledById" TEXT,
    "handledByTag" TEXT,
    "handledAt" TIMESTAMP(3),
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "SupportWaitSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ModCase_number_key" ON "ModCase"("number");

-- CreateIndex
CREATE INDEX "ModCase_targetId_idx" ON "ModCase"("targetId");

-- CreateIndex
CREATE INDEX "ModCase_createdAt_idx" ON "ModCase"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CustomCommand_name_key" ON "CustomCommand"("name");

-- CreateIndex
CREATE INDEX "InviteJoin_inviterId_idx" ON "InviteJoin"("inviterId");

-- CreateIndex
CREATE INDEX "InviteJoin_memberId_idx" ON "InviteJoin"("memberId");

-- CreateIndex
CREATE INDEX "PollVote_pollId_idx" ON "PollVote"("pollId");

-- CreateIndex
CREATE UNIQUE INDEX "PollVote_pollId_userId_option_key" ON "PollVote"("pollId", "userId", "option");

-- CreateIndex
CREATE INDEX "CaptchaChallenge_userId_idx" ON "CaptchaChallenge"("userId");

-- CreateIndex
CREATE INDEX "SupportWaitSession_userId_idx" ON "SupportWaitSession"("userId");

-- CreateIndex
CREATE INDEX "SupportWaitSession_joinedAt_idx" ON "SupportWaitSession"("joinedAt");

-- AddForeignKey
ALTER TABLE "PollVote" ADD CONSTRAINT "PollVote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "Poll"("id") ON DELETE CASCADE ON UPDATE CASCADE;
