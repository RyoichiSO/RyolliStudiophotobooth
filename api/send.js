const { createHash } = require("node:crypto");
const { isIP } = require("node:net");

const MAX_REQUEST_BYTES = 4.5 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 2.5 * 1024 * 1024;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RATE_LIMIT_WINDOW_SECONDS = 60 * 60;

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json").json(body);
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (typeof origin !== "string" || typeof host !== "string") return false;

  try {
    const parsedOrigin = new URL(origin);
    return (
      (parsedOrigin.protocol === "https:" || parsedOrigin.protocol === "http:") &&
      parsedOrigin.host.toLowerCase() === host.toLowerCase()
    );
  } catch (_) {
    return false;
  }
}

function decodeImage(content, type) {
  if (
    typeof content !== "string" ||
    content.length === 0 ||
    content.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(content)
  ) {
    return null;
  }

  const bytes = Buffer.from(content, "base64");
  if (bytes.length > MAX_ATTACHMENT_BYTES || bytes.toString("base64") !== content) {
    return null;
  }

  if (type === "gif") {
    const signature = bytes.subarray(0, 6).toString("ascii");
    if (signature !== "GIF87a" && signature !== "GIF89a") return null;
  } else if (
    type === "jpeg" &&
    (bytes.length < 4 ||
      bytes[0] !== 0xff ||
      bytes[1] !== 0xd8 ||
      bytes[2] !== 0xff ||
      bytes[bytes.length - 2] !== 0xff ||
      bytes[bytes.length - 1] !== 0xd9)
  ) {
    return null;
  }

  return bytes;
}

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function checkRateLimit(req, recipient) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const forwardedFor = req.headers["x-forwarded-for"];
  const clientIp =
    typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : "";

  if (!redisUrl || !redisToken || !clientIp || !isIP(clientIp)) {
    throw new Error("Rate limiter is not configured.");
  }

  const script = [
    "local ipCount = redis.call('INCR', KEYS[1])",
    "if ipCount == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end",
    "local recipientCount = redis.call('INCR', KEYS[2])",
    "if recipientCount == 1 then redis.call('EXPIRE', KEYS[2], ARGV[1]) end",
    "return {ipCount, recipientCount}",
  ].join("\n");
  const ipKey = `photobooth:email:ip:${hash(clientIp)}`;
  const recipientKey = `photobooth:email:recipient:${hash(
    `${redisToken}:${recipient.toLowerCase()}`
  )}`;
  const response = await fetch(redisUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${redisToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      "EVAL",
      script,
      "2",
      ipKey,
      recipientKey,
      String(RATE_LIMIT_WINDOW_SECONDS),
    ]),
  });
  if (!response.ok) throw new Error("Rate limiter request failed.");

  const result = await response.json();
  if (result.error || !Array.isArray(result.result)) {
    throw new Error("Rate limiter response was invalid.");
  }

  return {
    allowed: Number(result.result[0]) <= 10 && Number(result.result[1]) <= 3,
    retryAfter: RATE_LIMIT_WINDOW_SECONDS,
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Method not allowed." });
  }

  if (!isSameOrigin(req)) {
    return json(res, 403, { error: "Request origin is not allowed." });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    return json(res, 500, {
      error: "Email service is not configured.",
      code: "EMAIL_CONFIG_MISSING",
    });
  }

  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return json(res, 413, { error: "The photos are too large to email." });
  }

  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json(res, 400, { error: "Invalid request." });
  }
  if (Buffer.byteLength(JSON.stringify(body), "utf8") > MAX_REQUEST_BYTES) {
    return json(res, 413, { error: "The photos are too large to email." });
  }
  const { to, gif, strip } = body;
  const recipient = typeof to === "string" ? to.trim() : "";
  if (recipient.length > 254 || !EMAIL_RE.test(recipient)) {
    return json(res, 400, { error: "Please enter a valid email address." });
  }

  const gifBytes = decodeImage(gif, "gif");
  const stripBytes = decodeImage(strip, "jpeg");
  if (!gifBytes || !stripBytes) {
    return json(res, 400, { error: "The GIF or photo attachment is invalid." });
  }
  if (gifBytes.length + stripBytes.length > MAX_REQUEST_BYTES) {
    return json(res, 413, { error: "The photos are too large to email." });
  }

  let rateLimit;
  try {
    rateLimit = await checkRateLimit(req, recipient);
  } catch (_) {
    console.error("Email rate limiter is unavailable.");
    return json(res, 503, { error: "Email is temporarily unavailable. Please try again later." });
  }
  if (!rateLimit.allowed) {
    res.setHeader("Retry-After", String(rateLimit.retryAfter));
    return json(res, 429, { error: "Too many emails. Please try again in an hour." });
  }

  let response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [recipient],
        subject: "Your Ryolli Studio photos",
        text: "Thank you for using Ryolli Studio. Your GIF and photo strip are attached.",
        html: [
          "<div style=\"font-family:Arial,sans-serif;color:#24170f\">",
          "<h2>Your Ryolli Studio photos</h2>",
          "<p><strong>Animated GIF</strong></p>",
          "<img src=\"cid:ryolli-photos-gif\" alt=\"Your Ryolli Studio animated GIF\" ",
          "style=\"display:block;max-width:480px;width:100%;height:auto;border-radius:8px\">",
          "<p>Your photo strip is attached as ryolli-strip.jpg.</p>",
          "</div>",
        ].join(""),
        attachments: [
          {
            filename: "ryolli-photos.gif",
            content: gif,
            content_type: "image/gif",
            content_id: "ryolli-photos-gif",
            content_disposition: "inline",
          },
          {
            filename: "ryolli-strip.jpg",
            content: strip,
            content_type: "image/jpeg",
            content_disposition: "attachment",
          },
        ],
      }),
    });
  } catch (_) {
    console.error("Email provider request failed.");
    return json(res, 502, { error: "Could not reach the email provider." });
  }

  if (!response.ok) {
    console.error("Email provider rejected the request:", response.status);
    return json(res, 502, { error: "The email provider rejected the request." });
  }

  return json(res, 200, { ok: true });
};
