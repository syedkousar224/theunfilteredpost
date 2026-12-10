// Optional photo hosting on Cloudinary (free plan). Turned on by setting CLOUDINARY_URL on Render:
//   cloudinary://API_KEY:API_SECRET@CLOUD_NAME
const crypto = require('crypto');

const m = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(process.env.CLOUDINARY_URL || '');
const cfg = m ? { key: m[1], secret: m[2], cloud: m[3] } : null;
const base = (process.env.CLOUDINARY_API_BASE || 'https://api.cloudinary.com').replace(/\/+$/, '');

async function upload(buf, type) {
  if (!cfg) throw new Error('Cloudinary is not set up.');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const folder = 'unfiltered-post';
  const signature = crypto.createHash('sha1').update('folder=' + folder + '&timestamp=' + timestamp + cfg.secret).digest('hex');
  const body = new URLSearchParams({ file: 'data:' + type + ';base64,' + buf.toString('base64'), api_key: cfg.key, timestamp, folder, signature });
  const r = await fetch(base + '/v1_1/' + encodeURIComponent(cfg.cloud) + '/image/upload', { method: 'POST', body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.secure_url) throw new Error((j.error && j.error.message) || 'The photo host refused the upload.');
  return j.secure_url;
}

module.exports = { enabled: !!cfg, upload };
