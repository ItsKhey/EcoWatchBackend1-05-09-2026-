# EcoWatch Backend — Firebase / FCM / Google Maps Setup

This document explains where the backend expects Firebase/FCM credentials and how the
Google Maps key relates to the backend. It mirrors the app setup guides.

> **Do not commit secrets.** `.env`, service-account JSON, private keys, and API keys
> must stay out of Git. The backend reads credentials from environment variables.

## App identity

The backend serves all three EcoWatch apps from the same deployment:

| App | Package / role | FCM channel |
| --- | --- | --- |
| Resident | `com.example.myecowatch1` | `ecowatch_notifications` |
| Admin | `com.example.ecowatchadmin1` | `ecowatch_admin_notifications` |
| Personnel / ESP1 | `com.example.ecowatchpersonnel1` | `ecowatch_personnel_notifications` |

Firebase Admin sends the pushes; the Android apps only register their device tokens.
Login remains EcoWatch username/password + JWT. Firebase is not an authentication
authority for login.

## 1) Where to put backend API keys/secrets

Copy the template once, then edit the local copy:

```bash
cp .env.example .env
```

`.env` is gitignored. For a hosted deployment, put the same variables in that host's
environment/secret settings instead of committing an `.env` file.

## 2) Firebase Admin / FCM credentials

`src/shared/fcmService.js` and `src/config/firebaseAdmin.js` initialize Firebase Admin.
Configure **one** of these options:

### Option A — one complete service-account JSON value (recommended)

```text
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account","project_id":"ecowatch1-4445f","client_email":"firebase-adminsdk@...iam.gserviceaccount.com","private_key":"-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"}
```

Notes:
- Paste the whole JSON as one line.
- Escape private-key newlines as `\\n`, or the loader normalizes literal `\n` for you.
- Do not commit the JSON file or its contents.

### Option B — split variables

```text
FIREBASE_PROJECT_ID=ecowatch1-4445f
FIREBASE_CLIENT_EMAIL=firebase-adminsdk@...iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

### Option C —Application Default Credentials

The server also accepts `GOOGLE_APPLICATION_CREDENTIALS` (path to a service-account
JSON mounted at runtime) or `GOOGLE_CLOUD_PROJECT`. This is useful when the host can
attach credentials without storing the key in an environment variable.

### Verification

After starting the backend, check health:

```text
GET /api/health
```

Look for:

```json
{
  "pushNotifications": "CONFIGURED",
  "emailVerification": "CONFIGURED"
}
```

`pushNotifications` checks FCM credentials. `emailVerification` checks that the same
service account can support verification/reset operations.

## 3) Firebase email verification + password reset

The same service-account credential above powers the verification/reset endpoints.
These are the related settings in `.env.example`:

```text
FIREBASE_CONTINUE_URL=https://ecowatch1-4445f.firebaseapp.com/finishSignUp
FIREBASE_VERIFICATION_CONTINUE_URL=https://ecowatch1-4445f.firebaseapp.com/finishSignUp
# FIREBASE_ANDROID_PACKAGE_NAME=com.example.myecowatch1
```

- The backend does **not** send verification/reset emails itself; the app sends them
  through the Firebase client SDK. The backend only confirms the resulting token or
  `oobCode`.
- The continue URLs must match the Android App Link host/path configured in the app.
- Registration/login authority remains the backend JWT, not Firebase.

Read-only verification:

```bash
npm run verify:firebase-email
```

## 4) FCM routes and sending behavior

Device-token routes:

| Purpose | Route | App |
| --- | --- | --- |
| Register/rotate token | `PUT /api/notifications/fcm-token` | Resident |
| Release token | `DELETE /api/notifications/fcm-token` | Resident |
| Register/rotate token | `POST /api/admin/fcm-token` | Admin |
| Release token | `DELETE /api/admin/fcm-token` | Admin |
| Register/rotate token | personnel token route | ESP1 |

Server-side notification creation happens after report assignments, responses,
cleaning status changes, denial, completion, and new-report events. The backend owns
the title/message/type/report/time; clients cannot forge notification content.

Push failures are logged and do not roll back the database transaction that triggered
them. If no token is registered, delivery is skipped as `NO_TOKEN`; if credentials are
missing, it is skipped as `NOT_CONFIGURED`.

Migrations used by these features:

```bash
npm run migrate:resident-notifications
npm run migrate:admin-fcm-token
npm run migrate:notification-preferences
npm run verify:phase-2c
npm run verify:phase-3a
```

## 5) Google Maps API key

The backend does **not** use Google Maps. No Maps SDK key is required by the Node API.

- Put the Google Maps key in the Android app manifests, not in backend `.env`.
- Admin/Personnel manifests use `com.google.android.geo.API_KEY`.
- The legacy `EcowatchAdminKey1` line in `.env.example` is not read by backend code;
  keep it as documentation only or remove it from local `.env`. Restrict the real key
  by package name + SHA-1 in Google Cloud Console.

If a deployment previously stored a Maps key in `.env`, rotate/restrict that key; do
not treat it as a backend secret the server needs.

## 6) Secret checklist

- [ ] `.env` exists locally but is not committed
- [ ] Firebase service account configured via one supported option
- [ ] `/api/health` reports `pushNotifications: CONFIGURED`
- [ ] `/api/health` reports `emailVerification: CONFIGURED`
- [ ] Continue URLs match the app's Firebase App Link host/path
- [ ] No service-account JSON/private key committed
- [ ] Google Maps key lives in the Android app, restricted by package + SHA-1
