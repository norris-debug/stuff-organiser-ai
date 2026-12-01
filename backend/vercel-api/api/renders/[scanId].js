const express = require("express");
const { db, bucket, bad, pub, cors, authed } = require("../../lib/soai");

// POST /api/renders/:scanId — Cellulose posts render packages (contract v1).
// Logic mirrors backend/functions/index.js v1 verbatim; only credential init differs.
const app = express();
app.use(express.json({ limit: "11mb" }));
app.use((req, res, next) => {
  if (cors(req, res)) return;
  next();
});

async function postRender(req, res) {
  if (!authed(req, res)) return;
  const scanId = req.params.scanId;
  const ref = db().collection("scans").doc(scanId);
  const doc = await ref.get();
  if (!doc.exists) return bad(res, 404, "unknown_scan_id");
  const cur = doc.data();
  const b = req.body || {};
  const rev = Number(b.revision);
  if (!(rev >= 1)) return bad(res, 400, "invalid_body", ["revision"]);
  if (cur.status === "ready" && rev < (cur.revision || 1)) return bad(res, 409, "stale_revision", { currentRevision: cur.revision });
  const renders = Array.isArray(b.renders) ? b.renders : [];
  if (!renders.length) return bad(res, 400, "invalid_body", ["renders"]);
  for (const r of renders) {
    if (!r || !r.dataBase64 || !(r.angleIndex >= 1)) return bad(res, 400, "invalid_body", ["renders"]);
    const f = bucket().file(`scans/${scanId}/renders/angle-${r.angleIndex}`);
    await f.save(Buffer.from(r.dataBase64, "base64"), { metadata: { contentType: r.mimeType || "image/png" }, resumable: false });
    await f.makePublic().catch(() => {});
  }
  const now = new Date().toISOString();
  const renderUrls = renders.map(r => pub(scanId, "renders", r.angleIndex)).sort((a, c) => a.localeCompare(c));
  await ref.set({ status: "ready", revision: rev, venue: b.venue || cur.venue || "",
    itemList: b.itemList || [], tidyPlan: b.tidyPlan || [], assumptions: b.assumptions || [],
    renderUrls, deliveredAtUtc: b.deliveredAtUtc || now, updatedAtUtc: now }, { merge: true });
  return res.status(201).json({ scanId, status: "stored", revision: rev, renderUrls,
    resultsUrl: `https://storage.googleapis.com/${bucket().name}/scans/${scanId}/results.json`, receivedAtUtc: now });
}

app.post("/api/renders/:scanId", postRender);
// Fallback route form in case the platform delivers a root-relative path.
app.post("/:scanId", postRender);

module.exports = app;
