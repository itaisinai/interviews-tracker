ALTER TABLE "Company"
  ADD COLUMN "investmentRounds" TEXT,
  ADD COLUMN "roundsCount" INTEGER,
  ADD COLUMN "investors" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
