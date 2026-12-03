-- Extend the older hint-session table before the Test Now migration creates indexes.
DO $$ BEGIN
  CREATE TYPE "GameSessionMode" AS ENUM ('TEST_NOW');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE "GameSessionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ABANDONED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "GameSession"
  ADD COLUMN IF NOT EXISTS "mode" "GameSessionMode" NOT NULL DEFAULT 'TEST_NOW',
  ADD COLUMN IF NOT EXISTS "status" "GameSessionStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "setId" TEXT,
  ADD COLUMN IF NOT EXISTS "placementId" TEXT,
  ADD COLUMN IF NOT EXISTS "currentIndex" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "questionCount" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS "goldenSpawned" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "stateJson" JSONB,
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP(3);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
      AND table_name='GameSession' AND column_name='lane' AND data_type='text') THEN
    IF EXISTS (SELECT 1 FROM "GameSession" WHERE "lane" IS NOT NULL
        AND "lane" NOT IN ('TEST_NOW','TRAINING','CERTIFICATIONS','INTERVIEW')) THEN
      RAISE EXCEPTION 'Legacy GameSession contains an unrecognized lane; review before conversion';
    END IF;
    ALTER TABLE "GameSession" ALTER COLUMN "lane" TYPE "ContentLane"
      USING COALESCE("lane",'TEST_NOW')::"ContentLane";
  END IF;
END $$;
ALTER TABLE "GameSession" ALTER COLUMN "lane" SET DEFAULT 'TEST_NOW',
  ALTER COLUMN "lane" SET NOT NULL;
