// POST /api/share  { strip: <base64 jpeg>, gif: <base64 gif> }  ->  { id, url, days }
// Stores the two files in Vercel Blob and hands back a short id for the QR code.
const { randomBytes, createHash } = require("node:crypto");
const { isIP } = require("node:net");
const { put, list, del } = require("@vercel/blob");
const { KEEP_DAYS, KEEP_MS, json, isSameOrigin } = require("./_lib");

const MAX_REQUEST_BYTES = 4.5 * 1024 * 1024;
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const PER_IP_PER_HOUR = 120;

function decodeImage(content, type) {
  if (
    typeof content !== "string" ||
    content.length === 0 ||
    content.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(content)
  ) return null;

  const bytes = Buffer.from(content, "base64");
  if (bytes.length > MAX_FILE_BYTES || bytes.toString("base64") !== content) return null;

  if (type === "gif") {
    const sig = bytes.subarray(0, 6).toString("ascii");
    if (sig !== "GIF87a" && sig !== "GIF89a") return null;
  } else if (
    bytes.length < 4 ||
    bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff ||
    bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9
  ) return null;
  return bytes;
}

// Optional: if the Upstash env vars are set, cap uploads per IP. If they aren't, skip it.
async function overLimit(req) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return false;
  const fwd = req.headers["x-forwarded-for"];
  const ip = typeof fwd === "string" ? fwd.split(",")[0].trim() : "";
  if (!ip || !isIP(ip)) return false;
  try {
    const key = "photobooth:share:" + createHash("sha256").update(ip).digest("hex");
    const r = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        "EVAL",
        "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return n",
        "1", key, "3600",
      ]),
    });
    const data = await r.json();
    return Number(data.result) > PER_IP_PER_HOUR;
  } catch (_) {
    return false;
  }
}

// Old sessions get cleared out every time someone uploads a new one.
async function sweepOld() {
  try {
    const { blobs } = await list({ prefix: "sessions/", limit: 1000 });
    const old = blobs.filter(b => Date.now() - new Date(b.uploadedAt).getTime() > KEEP_MS).map(b => b.url);
    if (old.length) await del(old);
  } catch (_) {}
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Method not allowed." });
  }
  if (!isSameOrigin(req)) return json(res, 403, { error: "Request origin is not allowed." });
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return json(res, 500, { error: "Photo storage is not set up yet (missing Blob token)." });
  }
  if (Number(req.headers["content-length"] || 0) > MAX_REQUEST_BYTES) {
    return json(res, 413, { error: "The photos are too large to share." });
  }

  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) return json(res, 400, { error: "Invalid request." });
  const strip = decodeImage(body.strip, "jpeg");
  const gif = decodeImage(body.gif, "gif");
  if (!strip || !gif) return json(res, 400, { error: "The photo strip or GIF is invalid." });

  if (await overLimit(req)) {
    res.setHeader("Retry-After", "3600");
    return json(res, 429, { error: "Too many uploads from this location. Try again in a bit." });
  }

  const id = randomBytes(9).toString("base64url");
  try {
    await Promise.all([
      put(`sessions/${id}/strip.jpg`, strip, { access: "public", contentType: "image/jpeg", addRandomSuffix: false }),
      put(`sessions/${id}/photos.gif`, gif, { access: "public", contentType: "image/gif", addRandomSuffix: false }),
    ]);
  } catch (_) {
    console.error("Blob upload failed.");
    return json(res, 502, { error: "Could not save the photos. Please try again." });
  }
  await sweepOld();

  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return json(res, 200, { id, url: `${proto}://${host}/s/${id}`, days: KEEP_DAYS });
};
