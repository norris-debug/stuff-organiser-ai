const express = require("express");
const { db, bad, cors } = require("../../lib/soai");

// GET /api/results/:scanId — app fetches results (contract v1 §2, verbatim).
// No bearer on this GET, exactly like the Functions version.
const app = express();
app.use((req, res, next) => {
  if (cors(req, res)) return;
  next();
});

async function getResults(req, res) {
  const doc = await db().collection("scans").doc(req.params.scanId).get();
  if (!doc.exists) return bad(res, 404, "unknown_scan_id");
  const v = doc.data();
  return res.json({ scanId: req.params.scanId, status: v.status === "ready" ? "ready" : "processing",
    revision: v.revision || 0, venue: v.venue || "", renders: v.renderUrls || [],
    itemList: v.itemList || [], tidyPlan: v.tidyPlan || [], assumptions: v.assumptions || [],
    deliveredAtUtc: v.deliveredAtUtc || null });
}

app.get("/api/results/:scanId", getResults);
// Fallback route form in case the platform delivers a root-relative path.
app.get("/:scanId", getResults);

module.exports = app;
