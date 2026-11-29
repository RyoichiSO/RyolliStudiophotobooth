// GET /api/photos?id=xxxx  ->  { strip, gif, expires }  (used by the page the QR code opens)
const { head } = require("@vercel/blob");
const { KEEP_MS, ID_RE, json } = require("./_lib");

module.exports = async function handler(req, res) {
  const id = String(req.query.id || "");
  if (!ID_RE.test(id)) return json(res, 404, { error: "not found" });
  try {
    const [s, g] = await Promise.all([head(`sessions/${id}/strip.jpg`), head(`sessions/${id}/photos.gif`)]);
    const made = new Date(s.uploadedAt).getTime();
    if (Date.now() - made > KEEP_MS) return json(res, 410, { error: "expired" });
    res.setHeader("Cache-Control", "no-store");
    return json(res, 200, {
      strip: `/api/file?id=${id}&t=strip`,
      gif: `/api/file?id=${id}&t=gif`,
      expires: made + KEEP_MS,
    });
  } catch (_) {
    return json(res, 404, { error: "not found" });
  }
};
