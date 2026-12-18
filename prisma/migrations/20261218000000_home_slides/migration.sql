-- CreateTable
CREATE TABLE "public"."HomeSlide" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "fileName" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomeSlide_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HomeSlide_createdAt_idx" ON "public"."HomeSlide"("createdAt");

-- AddForeignKey
ALTER TABLE "public"."HomeSlide" ADD CONSTRAINT "HomeSlide_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
