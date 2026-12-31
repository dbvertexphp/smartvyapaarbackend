DELETE FROM "user_otps";

ALTER TABLE "user_otps" RENAME COLUMN "otpHash" TO "otp";
