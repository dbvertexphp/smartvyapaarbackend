# Smart Vyapar NestJS Admin Backend

## Setup

1. Install and start PostgreSQL, then set `DATABASE_URL` in `.env` to your PostgreSQL connection string. Copy `.env.example` as a starting point.
2. Install dependencies:

```powershell
cd backend
npm install
npm run prisma:migrate
```

3. Start the backend:

```powershell
npm run start:dev
```

`npm run prisma:migrate` creates/applies the Prisma migration and generates the Prisma client. For production deployments, run `npm run prisma:deploy` to apply committed migrations.

The API runs at `http://localhost:3001/api`.

## Default admin

On every application startup, the backend creates the admin if missing and synchronizes its credentials:

- Email: `admin@gmail.com`
- Password: `Admin@123`

## User signup API

Apply the pending database migration before starting the API:

```powershell
npm run prisma:migrate
npm run start:dev
```

Send a `POST` request to `http://localhost:3001/api/v1/auth/sign-up` with JSON:

```json
{
  "f_name": "Amit",
  "l_name": "Kumar",
  "phone": "+919876543210",
  "email": "amit@example.com",
  "password": "StrongPass123",
  "ref_code": "",
  "cm_firebase_token": "",
  "guest_id": "",
  "name": "Amit Kumar"
}
```

Set `Content-Type: application/json`. A successful request returns the user profile; the password and its stored hash are never returned. Phone numbers must include a country code and passwords must contain at least 8 characters. `ref_code`, `cm_firebase_token`, `guest_id`, and `name` are optional; when `name` is omitted, it is built from `f_name` and `l_name`. If OTP login has already created a user for this phone number, signup completes that record. Signup does not require an access token.

## Guest request API

Apply the guest table migration and regenerate Prisma Client before starting the API:

```powershell
npm run prisma:deploy
npm run prisma:generate
npm run start:dev
```

Send `POST http://localhost:3001/api/v1/auth/guest/request` with
`Content-Type: application/json` and body:

```json
{
  "fcm_token": "firebase_device_token"
}
```

The response contains the numeric `guest_id`, for example
`{ "guest_id": 2740 }`. Repeating a request with the same token returns the
same ID. Pass that ID as a string in the existing signup request's `guest_id`
field; the User model continues to store that association in its existing
`guestId` column.

## User authentication and access token

Configure `USER_JWT_SECRET` in `.env` with a strong secret different from the admin `JWT_SECRET`. User access tokens have no expiry by design, so they remain valid until the user secret is rotated. Do not expose either secret to clients.

`POST /api/v1/auth/login` supports OTP and password flows:

- To request an OTP, send `login_type: "otp"` and a country-coded phone number. A new phone number is first saved as an unverified user.
- OTP values are stored directly in the database until they expire or are verified.
- Submit the OTP to `POST /api/v1/auth/verify-phone` or the OTP verification branch of the login endpoint. Successful verification returns `accessToken`.
- For an existing password account, send `login_type: "password"`, either `phone` or `email`, and `password`. Successful login returns `accessToken`.

## User update-info API

This endpoint updates the name and referral code of the phone-verified user identified by the Bearer access token. The optional `phone` and `email` fields are not used to identify the account.

```http
POST http://localhost:3001/api/v1/auth/update-info
Content-Type: application/json
Authorization: Bearer <user-access-token>

{
  "login_type": "otp",
  "name": "Db Vertex",
  "ref_code": "",
  "phone": "+919876543210",
  "email": ""
}
```

The account must already exist and have a verified phone number.

## Customer info API

Send a `GET` request to `http://localhost:3001/api/v1/customer/info` with the
customer access token in the `Authorization: Bearer <token>` header. The API
uses the token subject to retrieve that customer's profile and returns the
profile fields used by the existing user login response. Password hashes and
OTP records are not selected or returned. The original Smart Vyapaar response
shape is not documented in this project, so exact compatibility cannot be
confirmed.

## Customer update-profile API

Send a `POST` request to `http://localhost:3001/api/v1/customer/update-profile`
with the signed-in customer's Bearer access token. Use `multipart/form-data`
when uploading `image`; text fields can be sent in the same form. Allowed image
types are PNG, JPG, WEBP, and GIF. Uploaded images are compressed to WEBP and
stored in `uploads/customer`; the `users.image` column stores the filename.

The authenticated customer can update `name`, `email`, and/or upload `image`.
Email is normalized to lowercase and must be unique; a duplicate email returns
`409 Conflict`. Email changes take effect immediately without a separate
verification step. The `phone`, `otp`, `button_type`, `session_info`,
`verification_on`, and `verification_medium` fields are accepted and validated
when supplied but are not stored or acted upon by this endpoint. Phone changes
and OTP verification are not implemented.

## Customer account removal API

The authenticated customer can permanently remove their own account with
`DELETE /api/v1/customer/remove-account`. Send the customer's Bearer access
token; no request body is required.

The endpoint deletes the account identified by the token (not an ID from the
request body), along with related OTP records, and removes the profile image
when present. A successful response is HTTP 200:

```json
{
  "message": "Customer account deleted successfully"
}
```

## Add customer address API

Apply the customer-address migration before starting the API:

```powershell
npm run prisma:deploy
npm run prisma:generate
npm run start:dev
```

Send `POST /api/v1/customer/address/add` with the signed-in customer's Bearer
access token and `Content-Type: application/json`. The address is linked to
the customer identified by the token; the request `id` is accepted as `null`
and never used to choose an owner.

```json
{
  "id": null,
  "address_type": "home",
  "contact_person_number": "+919876543210",
  "address": "182, Indrapuri Colony",
  "additional_address": "",
  "latitude": "22.73",
  "longitude": "75.86",
  "zone_id": 8,
  "zone_ids": [8],
  "_method": null,
  "contact_person_name": "",
  "road": "12",
  "house": "3",
  "floor": "4",
  "pincode": "452001",
  "area_ids": [],
  "contact_person_email": "amit@example.com"
}
```

`contact_person_email` is optional; omit it or provide a valid email address.
The response contains the newly created address and its database-generated ID.

## Customer address list API

Send `GET /api/v1/customer/address/list` with the customer's Bearer access
token. The API returns only addresses owned by the authenticated customer,
newest first. If the customer has not added any addresses, `addresses` is an
empty array.

```json
{
  "message": "Customer addresses retrieved successfully",
  "addresses": []
}
```

## Update customer address API

Send `PUT /api/v1/customer/address/update/{address_id}` with the signed-in
customer's Bearer access token and `Content-Type: application/json`. The
`address_id` is taken from the URL, and only an address owned by the
authenticated customer can be updated. Send one or more address fields from
the add-address request; `id` and `_method` are accepted as `null` for
compatibility but are not used.

```json
{
  "address": "Updated address",
  "contact_person_number": "+919876543210"
}
```

An empty update is rejected. A successful response returns the updated address;
an unknown address or one belonging to another customer returns `404`.

## Delete customer address API

Send `DELETE /api/v1/customer/address/delete?address_id={id}` with the signed-in
customer's Bearer access token. The address ID is read from the query string;
the API deletes it only if it belongs to the authenticated customer. A
successful request returns `{ "message": "Address deleted successfully" }`.
An unknown address or one belonging to another customer returns `404`.

Apply the additive user-image migration and regenerate Prisma Client before
starting the backend:

```powershell
npm run prisma:deploy
npm run prisma:generate
npm run start:dev
```

## Admin login API

```http
POST http://localhost:3001/api/auth/login
Content-Type: application/json

{
  "email": "admin@gmail.com",
  "password": "Admin@123"
}
```

Protected profile endpoint:

```http
GET http://localhost:3001/api/auth/profile
Authorization: Bearer <admin-access-token>
```
