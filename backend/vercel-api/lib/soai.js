const admin = require("firebase-admin");

// Shared init for the Vercel port of the Stuff Organiser AI API.
// Firebase Functions had default admin credentials; on Vercel the service-account
// JSON arrives via the FIREBASE_SERVICE_ACCOUNT env var (set by Norris in the dashboard).
let _db = null;
let _bucket = null;

function soaiAdmin() {
  if (admin.apps.length) return admin;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("service_account_not_configured");
  const sa = JSON.parse(raw);
  admin.initializeApp({ credential: admin.credential.cert(sa) });
  return admin;
}

function db() {
  if (!_db) _db = soaiAdmin().firestore();
  return _db;
}

function bucket() {
  if (!_bucket) _bucket = soaiAdmin().storage().bucket();
  return _bucket;
}

const SCAN_ID = /^t\d+(-\d+)?$/;
const bad = (res, code, err, fields) => res.status(code).json({ error: err, ...(fields ? { fields } : {}) });
const pub = (scanId, kind, n) => `https://storage.googleapis.com/${bucket().name}/scans/${scanId}/${kind}/angle-${n}`;

// CORS + preflight, same headers as the Functions version.
function cors(req, res) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

// Bearer SHARED_SECRET gate — value identical to the Firebase route (env var on Vercel).
function authed(req, res) {
  const s = process.env.SHARED_SECRET;
  if (!s) {
    bad(res, 500, "secret_not_configured");
    return false;
  }
  if ((req.get("Authorization") || "") !== `Bearer ${s}`) {
    bad(res, 401, "bad_bearer");
    return false;
  }
  return true;
}

module.exports = { soaiAdmin, db, bucket, SCAN_ID, bad, pub, cors, authed };
