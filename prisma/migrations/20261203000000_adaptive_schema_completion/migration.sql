-- Fill schema gaps without dropping legacy tables used outside Prisma.
ALTER TYPE "ContentLane" ADD VALUE IF NOT EXISTS 'INTERVIEW';

-- CreateTable
CREATE TABLE IF NOT EXISTS "UserSkill" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "subdomain" TEXT NOT NULL DEFAULT 'GENERAL',
    "questionType" TEXT NOT NULL DEFAULT 'GENERAL',
    "mastery" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "correct" INTEGER NOT NULL DEFAULT 0,
    "avgScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avgResponseMs" DOUBLE PRECISION,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSkill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "QuestionExposure" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "domain" TEXT,
    "subdomain" TEXT,
    "questionType" TEXT,
    "score" DOUBLE PRECISION,
    "isCorrect" BOOLEAN,
    "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionExposure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "QuestionCalibration" (
    "questionId" TEXT NOT NULL,
    "timesSeen" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "observedAccuracy" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avgResponseMs" DOUBLE PRECISION,
    "difficultyDrift" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionCalibration_pkey" PRIMARY KEY ("questionId")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "UserSkill_userId_domain_idx" ON "UserSkill"("userId", "domain");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "UserSkill_userId_domain_subdomain_idx" ON "UserSkill"("userId", "domain", "subdomain");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "QuestionExposure_userId_seenAt_idx" ON "QuestionExposure"("userId", "seenAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "QuestionExposure_userId_questionId_seenAt_idx" ON "QuestionExposure"("userId", "questionId", "seenAt" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "QuestionCalibration_updatedAt_idx" ON "QuestionCalibration"("updatedAt" DESC);
