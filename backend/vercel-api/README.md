# Stuff Organiser AI — API on Vercel (route 2, no card)

Port of backend/functions v1: same four endpoints, same Firestore, same bearer SHARED_SECRET.
Firebase Functions had admin credentials built in; on Vercel the service-account JSON is supplied via the FIREBASE_SERVICE_ACCOUNT env var.

## Norris's steps (free plan, no card, no command line)

1. **Firestore database** — console.firebase.google.com → project `stuff-organiser` → Build → Firestore Database → Create database → **Native mode**, any region, start in production mode.
2. **Lock it down** — Firestore → Rules tab → paste the block below → Publish (the API talks with admin rights, so clients stay locked out):
```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    match /scans/{scanId} { allow read, write: if false; }
    match /users/{uid}/{doc=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }
    match /{doc=**} { allow read, write: if false; }
  }
}
```
3. **Service-account key** — Project settings (gear) → Service accounts → **Generate new private key** → a JSON file downloads. Keep it private: don't commit it, don't email it to anyone (including Spruce).
4. **Vercel** — vercel.com → Sign up → **Continue with GitHub** (free, no card).
5. **Import the repo** — vercel.com/new → Import `norris-debug/stuff-organiser-ai` (authorize the GitHub app if asked) → in Configure Project:
   - set **Root Directory** = `backend/vercel-api`
   - add **Environment Variables** (Production):
     - `FIREBASE_SERVICE_ACCOUNT` → paste the **entire contents** of the service-account JSON
     - `SHARED_SECRET` → the same value from Spruce's Nov 24 note
   - Deploy.
6. **Reply `done` plus the URL** Vercel shows (looks like `soai-api-xxxx.vercel.app`). Spruce verifies the four endpoints and hands the lanes their keys.

Every future push to `backend/vercel-api` on main redeploys the API automatically — nothing to do.

## Endpoints (same paths as the Firebase plan)
- `POST /api/scans` — app → backend (bearer)
- `GET /api/scans?status=received` — lanes pull (bearer)
- `POST /api/renders/{scanId}` — Cellulose → backend (bearer)
- `GET /api/results/{scanId}` — app ← backend (no bearer, contract v1)

## Known v1 limits (honest flags)
- Vercel's free tier caps a single request body at ~4.5 MB — very large multi-photo scans can bounce with 413. The email fallback covers those; photos-straight-to-storage is the v2 fix.
- Scan/render bucket objects stay public-read at keyed URLs (same as Functions v1) — rotate to signed URLs in v2.
- Cold starts on the free tier can add a few seconds to the first call after idle.

## Troubleshooting
- `500 service_account_not_configured` → env var missing or JSON truncated when pasting; re-paste the whole file.
- `500 secret_not_configured` / `401 bad_bearer` → SHARED_SECRET env var missing or mismatched.
- `MODULE_NOT_FOUND` in deploy logs → Root Directory wasn't set to `backend/vercel-api`.
