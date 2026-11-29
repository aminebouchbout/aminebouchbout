-- DropForeignKey
ALTER TABLE "public"."IdentityDocument" DROP CONSTRAINT "IdentityDocument_providerId_fkey";

-- DropIndex
DROP INDEX "public"."User_username_key";

-- AlterTable
ALTER TABLE "public"."Category" DROP COLUMN "requiresIdentity";

-- AlterTable
ALTER TABLE "public"."ServiceProvider" DROP COLUMN "rejectReason",
DROP COLUMN "verificationStatus";

-- AlterTable
ALTER TABLE "public"."User" DROP COLUMN "phoneVerified",
DROP COLUMN "username",
ADD COLUMN     "address" TEXT NOT NULL,
ADD COLUMN     "failedLogins" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "passwordHash" TEXT NOT NULL;

-- DropTable
DROP TABLE "public"."IdentityDocument";

-- DropTable
DROP TABLE "public"."OtpCode";

-- DropEnum
DROP TYPE "public"."VerificationStatus";

