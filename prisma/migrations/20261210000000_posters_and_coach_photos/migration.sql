-- CreateTable
CREATE TABLE "public"."CoachPhoto" (
    "coachId" TEXT NOT NULL,
    "headerData" BYTEA,
    "headerType" TEXT NOT NULL DEFAULT '',
    "circleData" BYTEA,
    "circleType" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoachPhoto_pkey" PRIMARY KEY ("coachId")
);

-- CreateTable
CREATE TABLE "public"."Poster" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Poster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Poster_createdAt_idx" ON "public"."Poster"("createdAt");

-- AddForeignKey
ALTER TABLE "public"."CoachPhoto" ADD CONSTRAINT "CoachPhoto_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "public"."Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Poster" ADD CONSTRAINT "Poster_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
