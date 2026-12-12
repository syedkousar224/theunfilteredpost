// The Unfiltered Post: a news site with its own admin panel. Run with: npm start
const http = require('http');
const config = require('./src/config');
const db = require('./src/db');
const sec = require('./src/security');
const { router, extend, HttpError } = require('./src/router');
require('./src/pages');
require('./src/api');
const pages = require('./src/pages');

const SEED_CATEGORIES = ['India', 'World', 'Politics', 'Business', 'Sports', 'Tech', 'Opinion'];

async function seed() {
  if (!(await db.categories.countDocuments({}))) {
    let order = 1;
    for (const name of SEED_CATEGORIES) await db.categories.insertOne({ name, slug: name.toLowerCase(), order: order++ });
  }
  if (!(await db.users.countDocuments({}))) {
    if (config.adminEmail && config.adminPassword.length >= 8) {
      await db.users.insertOne({ email: config.adminEmail, name: 'Editor', role: 'admin', password: sec.hashPassword(config.adminPassword), createdAt: new Date() });
      console.log('Created the first admin account for ' + config.adminEmail);
    } else {
      console.warn('No users yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) and restart to create the first admin.');
    }
  }
}

const server = http.createServer(async (req, res) => {
  extend(res);
  sec.setSecurityHeaders(res);
  req.nonce = res.nonce;
  try {
    const pathname = req.url.split('?')[0];
    // Send visitors who arrive on the old *.onrender.com address to the real domain.
    if (config.siteUrl && /\.onrender\.com$/i.test(String(req.headers.host || '').split(':')[0]) && pathname !== '/healthz') {
      return res.redirect(config.siteUrl + req.url, 301);
    }
    if (pathname === '/healthz') return res.text('ok');
    if (!['GET', 'HEAD', 'POST', 'PUT', 'DELETE'].includes(req.method)) throw new HttpError(405, 'Method not allowed.');
    if (req.method !== 'GET' && req.method !== 'HEAD' && !sec.sameOrigin(req)) throw new HttpError(403, 'Blocked: request came from another site.');
    const m = router.match(req.method, pathname);
    if (!m) return await fallback(req, res, pathname);
    req.params = m.params;
    await m.handler(req, res);
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error(e);
    if (res.headersSent) return res.end();
    if (pathname0(req).startsWith('/api/')) return res.json({ error: status >= 500 ? 'Something went wrong on our side. Please try again.' : e.message }, status);
    res.text(status >= 500 ? 'Something went wrong.' : e.message, 'text/plain', status);
  }
});
const pathname0 = (req) => req.url.split('?')[0];

// Old WordPress links (/some-story-slug/ or /2024/05/some-story-slug/) go to the new address.
async function fallback(req, res, pathname) {
  if (pathname.startsWith('/api/')) return res.json({ error: 'Not found.' }, 404);
  const seg = pathname.split('/').filter(Boolean).pop();
  if (seg && !pathname.startsWith('/static/')) {
    const a = await db.articles.findOne({ slug: decodeURIComponent(seg), status: 'published' }, { projection: { body: 0 } });
    if (a) return res.redirect('/article/' + encodeURIComponent(a.slug), 301);
  }
  await pages.notFound(req, res);
}

process.on('unhandledRejection', (e) => console.error('Unhandled:', e));

(async () => {
  await db.connect();
  await seed();
  server.listen(config.port, () => console.log('The Unfiltered Post is running on port ' + config.port + (config.useMemory ? ' (temporary in-memory store)' : '')));
})().catch((e) => { console.error('Could not start:', e.message); process.exit(1); });
