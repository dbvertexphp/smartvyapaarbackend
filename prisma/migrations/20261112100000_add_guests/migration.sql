CREATE TABLE "guests" (
    "id" SERIAL NOT NULL,
    "fcm_token" TEXT NOT NULL,

    CONSTRAINT "guests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "guests_fcm_token_key" ON "guests"("fcm_token");
