const express = require("express");
const { db, bucket, SCAN_ID, bad, pub, cors, authed } = require("../lib/soai");

// /api/scans — POST (app uploads a scan) + GET (lanes pull). Logic mirrors
// backend/functions/index.js v1 verbatim; only credential init differs.
const app = express();
app.use(express.json({ limit: "11mb" }));
app.use((req, res, next) => {
  if (cors(req, res)) return;
  next();
});

async function postScan(req, res) {
  if (!authed(req, res)) return;
  const { scanId, venue, notes, photos } = req.body || {};
  if (!SCAN_ID.test(String(scanId || ""))) return bad(res, 400, "invalid_body", ["scanId"]);
  if (!Array.isArray(photos) || photos.length < 1 || photos.length > 6) return bad(res, 400, "invalid_body", ["photos"]);
  for (const p of photos) if (!p || !p.dataBase64 || !(p.angleIndex >= 1) || !p.mimeType) return bad(res, 400, "invalid_body", ["photos"]);
  const ref = db().collection("scans").doc(String(scanId));
  const doc = await ref.get();
  if (doc.exists && doc.data().status === "ready") return bad(res, 409, "already_ready");
  for (const p of photos) {
    const f = bucket().file(`scans/${scanId}/photos/angle-${p.angleIndex}`);
    await f.save(Buffer.from(p.dataBase64, "base64"), { metadata: { contentType: p.mimeType }, resumable: false });
    await f.makePublic().catch(() => {});
  }
  const now = new Date().toISOString();
  await ref.set({ scanId, venue: venue || "", notes: notes || "", photoCount: photos.length,
    status: doc.exists ? "processing" : "received", revision: doc.exists ? doc.data().revision || 0 : 0,
    submittedAtUtc: doc.exists ? doc.data().submittedAtUtc : now, updatedAtUtc: now }, { merge: true });
  return res.status(202).json({ scanId, status: "received" });
}

async function listScans(req, res) {
  if (!authed(req, res)) return;
  const snap = await db().collection("scans").where("status", "==", req.query.status || "received").limit(20).get();
  const scans = [];
  for (const d of snap.docs) {
    const v = d.data();
    const photos = [];
    for (let i = 1; i <= v.photoCount; i++) photos.push({ angleIndex: i, url: pub(d.id, "photos", i) });
    scans.push({ scanId: d.id, venue: v.venue || "", notes: v.notes || "", photos });
  }
  res.json({ scans });
}

app.post("/api/scans", postScan);
app.get("/api/scans", listScans);
// Fallback route forms in case the platform delivers a root-relative path.
app.post("/", postScan);
app.get("/", listScans);

module.exports = app;
