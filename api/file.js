// GET /api/file?id=xxxx&t=strip|gif[&dl=1]
// Streams the stored file from our own domain so the Download button really downloads
// (browsers ignore the download attribute on cross-origin links).
const { head } = require("@vercel/blob");
const { KEEP_MS, ID_RE, json } = require("./_lib");

const FILES = {
  strip: { path: "strip.jpg", type: "image/jpeg", name: "ryolli-photo-strip.jpg" },
  gif: { path: "photos.gif", type: "image/gif", name: "ryolli-photos.gif" },
};

module.exports = async function handler(req, res) {
  const id = String(req.query.id || "");
  const f = FILES[String(req.query.t || "")];
  if (!ID_RE.test(id) || !f) return json(res, 404, { error: "not found" });
  try {
    const meta = await head(`sessions/${id}/${f.path}`);
    if (Date.now() - new Date(meta.uploadedAt).getTime() > KEEP_MS) return json(res, 410, { error: "expired" });
    const upstream = await fetch(meta.url);
    if (!upstream.ok) return json(res, 404, { error: "not found" });
    const bytes = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", f.type);
    res.setHeader("Content-Length", bytes.length);
    res.setHeader("Cache-Control", "private, max-age=600");
    if (req.query.dl) res.setHeader("Content-Disposition", `attachment; filename="${f.name}"`);
    res.status(200).end(bytes);
  } catch (_) {
    return json(res, 404, { error: "not found" });
  }
};
