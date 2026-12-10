// A very small router and request helpers (no framework needed).
const routes = [];

function compile(path) {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:([a-z]+)/gi, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  return { re, keys };
}
function add(method, path, handler) { routes.push({ method, ...compile(path), handler }); }
const router = {
  get: (p, h) => add('GET', p, h),
  post: (p, h) => add('POST', p, h),
  put: (p, h) => add('PUT', p, h),
  del: (p, h) => add('DELETE', p, h),
};

router.match = function match(method, pathname) {
  const m = method === 'HEAD' ? 'GET' : method;
  for (const r of routes) {
    if (r.method !== m) continue;
    const x = r.re.exec(pathname);
    if (x) {
      const params = {};
      r.keys.forEach((k, i) => { try { params[k] = decodeURIComponent(x[i + 1]); } catch (e) { params[k] = x[i + 1]; } });
      return { handler: r.handler, params };
    }
  }
  return null;
};

// ---- response helpers ----
function extend(res) {
  res.json = (obj, status = 200) => {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  };
  res.html = (str, status = 200, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
    res.end(str);
  };
  res.text = (str, type = 'text/plain', status = 200, headers = {}) => {
    res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', ...headers });
    res.end(str);
  };
  res.redirect = (to, status = 302) => { res.writeHead(status, { Location: to }); res.end(); };
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function readBody(req, max = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > max) { reject(new HttpError(413, 'That is too large.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req, max) {
  const type = String(req.headers['content-type'] || '');
  if (!type.includes('application/json')) throw new HttpError(415, 'Send JSON.');
  const buf = await readBody(req, max);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch (e) { throw new HttpError(400, 'That request was not valid JSON.'); }
}

module.exports = { router, extend, HttpError, readBody, readJson };
