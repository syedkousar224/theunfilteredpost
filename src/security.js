// Passwords, signed login cookies, rate limits and security headers, using only Node's built-in crypto.
const crypto = require('crypto');
const config = require('./config');

// ---------- passwords (scrypt) ----------
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, 64);
  return 's1$' + salt.toString('hex') + '$' + hash.toString('hex');
}
function checkPassword(password, stored) {
  try {
    const [v, saltHex, hashHex] = String(stored || '').split('$');
    if (v !== 's1') return false;
    const expect = Buffer.from(hashHex, 'hex');
    const got = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), expect.length);
    return crypto.timingSafeEqual(expect, got);
  } catch (e) {
    return false;
  }
}

// ---------- signed session cookie ----------
const COOKIE = 'up_session';
const MAX_AGE = 7 * 24 * 3600;
const sign = (s) => crypto.createHmac('sha256', config.sessionSecret).update(s).digest('base64url');

function makeSession(userId) {
  const payload = Buffer.from(JSON.stringify({ u: userId, e: Math.floor(Date.now() / 1000) + MAX_AGE })).toString('base64url');
  return payload + '.' + sign(payload);
}
function readSession(value) {
  if (!value || typeof value !== 'string') return null;
  const [payload, sig] = value.split('.');
  if (!payload || !sig) return null;
  const good = sign(payload);
  const a = Buffer.from(sig), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!d.u || d.e < Date.now() / 1000) return null;
    return d.u;
  } catch (e) {
    return null;
  }
}
function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function sessionCookie(value, req, clear) {
  const secure = config.production || String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';
  return COOKIE + '=' + (clear ? '' : encodeURIComponent(value)) + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + (clear ? 0 : MAX_AGE) + (secure ? '; Secure' : '');
}

// ---------- rate limiting (in memory, per IP) ----------
const buckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    if (buckets.size > 20000) buckets.clear();
    buckets.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  b.n += 1;
  return b.n <= limit;
}
function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || req.socket.remoteAddress || 'unknown';
}

// ---------- headers ----------
const cspFor = (nonce) => [
  "default-src 'self'",
  "script-src 'self' https://www.googletagmanager.com",
  "style-src 'self' 'nonce-" + nonce + "' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: https:",
  "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
  "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function setSecurityHeaders(res) {
  // A fresh random value per request lets our own <style> blocks (story colours) through, and nothing else.
  res.nonce = crypto.randomBytes(16).toString('base64');
  res.setHeader('Content-Security-Policy', cspFor(res.nonce));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (config.production) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
}

// Browsers send Origin on cross-site writes. Reject writes that come from another site.
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch (e) { return false; }
}

module.exports = { hashPassword, checkPassword, makeSession, readSession, parseCookies, sessionCookie, rateLimit, clientIp, setSecurityHeaders, sameOrigin, COOKIE };
