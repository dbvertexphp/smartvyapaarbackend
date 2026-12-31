CREATE TABLE "customer_addresses" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "address_type" TEXT NOT NULL,
    "contact_person_number" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "additional_address" TEXT NOT NULL DEFAULT '',
    "latitude" TEXT NOT NULL,
    "longitude" TEXT NOT NULL,
    "zone_id" INTEGER NOT NULL,
    "zone_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "contact_person_name" TEXT NOT NULL DEFAULT '',
    "road" TEXT NOT NULL DEFAULT '',
    "house" TEXT NOT NULL DEFAULT '',
    "floor" TEXT NOT NULL DEFAULT '',
    "pincode" TEXT NOT NULL DEFAULT '',
    "area_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    "contact_person_email" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_addresses_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "customer_addresses_userId_idx" ON "customer_addresses"("userId");

ALTER TABLE "customer_addresses"
ADD CONSTRAINT "customer_addresses_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
