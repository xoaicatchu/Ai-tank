-- AlterTable
ALTER TABLE "User" ADD COLUMN "email" VARCHAR(100);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- Whoever registered while still carrying a guest's name is shown by the account's name from now on
UPDATE "User" SET "name" = left("username", 18) WHERE "username" IS NOT NULL AND "name" ~ '^(Pháo thủ|Gunner)( [0-9]{4})?$';
