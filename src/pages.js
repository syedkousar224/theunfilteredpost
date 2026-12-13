// Public routes: pages, images, feeds and static files.
const fs = require('fs');
const path = require('path');
const db = require('./db');
const config = require('./config');
const { router } = require('./router');
const R = require('./render');
const { getUser } = require('./auth');
const Markup = require('../public/js/markup');

const PUBLIC = path.join(__dirname, '..', 'public');
const VERSION = Date.now().toString(36);
const PAGE = 12;
const live = () => ({ status: 'published', publishedAt: { $lte: new Date() } });
const NOBODY = { body: 0 };

// ---- small cache for settings and categories (changes are rare) ----
let cache = null;
function invalidate() { cache = null; }
async function shared() {
  if (cache && cache.until > Date.now()) return cache.data;
  const rows = await db.settings.find({});
  const settings = { ...R.DEFAULTS };
  rows.forEach((r) => { settings[r._id] = r.value; });
  const categories = await db.categories.find({}, { sort: { order: 1, name: 1 } });
  const catMap = {};
  categories.forEach((c) => { catMap[c._id] = c; });
  const data = { settings, categories, catMap };
  cache = { data, until: Date.now() + 15000 };
  return data;
}

function originOf(req) {
  if (config.siteUrl) return config.siteUrl;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0] || 'http';
  return proto + '://' + req.headers.host;
}

async function base(req) {
  const { settings, categories, catMap } = await shared();
  const ticker = await db.articles.find({ ...live(), breaking: true }, { sort: { publishedAt: -1 }, limit: 6, projection: NOBODY });
  const origin = originOf(req);
  return { settings, categories, catMap, origin, page: { settings, categories, ticker, origin, v: VERSION, nonce: req.nonce } };
}

// Content for the right-hand column on inner pages.
async function sideData(excludeId) {
  const latest = await db.articles.find(live(), { sort: { publishedAt: -1 }, limit: 8, projection: NOBODY });
  const alsoRead = latest.filter((a) => a._id !== excludeId).slice(0, 5);
  const mostRead = await db.articles.find({ ...live(), views: { $gt: 0 } }, { sort: { views: -1 }, limit: 5, projection: NOBODY });
  return { alsoRead, mostRead };
}

const urlOf = (req) => new URL(req.url, 'http://x');
const pageNo = (u) => Math.max(1, Math.min(200, parseInt(u.searchParams.get('page'), 10) || 1));
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---- home ----
router.get('/', async (req, res) => {
  const ctx = await base(req);
  const recent = await db.articles.find(live(), { sort: { publishedAt: -1 }, limit: 40, projection: NOBODY });
  let lead = recent.find((a) => a.featured) || recent[0] || null;
  const rest = recent.filter((a) => lead && a._id !== lead._id);
  const top = rest.slice(0, 4);
  // With only a few stories, the list below would be empty, so show the newest ones there too.
  let latest = rest.slice(4, 12);
  if (latest.length < 4) latest = rest.slice(0, 8);
  const mostRead = await db.articles.find({ ...live(), views: { $gt: 0 } }, { sort: { views: -1 }, limit: 5, projection: NOBODY });
  const sections = [];
  for (const c of ctx.categories) {
    if (sections.length >= 4) break;
    const items = recent.filter((a) => a.category === c._id && (!lead || a._id !== lead._id)).slice(0, 4);
    if (items.length) sections.push({ category: c, items });
  }
  res.html(R.homePage({ ...ctx, lead, top, latest, mostRead, sections }), 200, { 'Cache-Control': 'public, max-age=30' });
});

// ---- article ----
router.get('/article/:slug', async (req, res) => {
  const ctx = await base(req);
  let a = await db.articles.findOne({ slug: req.params.slug });
  const user = a && (a.status !== 'published' || new Date(a.publishedAt) > new Date()) ? await getUser(req) : null;
  if (!a || ((a.status !== 'published' || new Date(a.publishedAt) > new Date()) && !user)) return notFound(req, res, ctx);
  const preview = !!user && a.status !== 'published';
  if (!preview && req.method === 'GET') db.articles.updateOne({ _id: a._id }, { $inc: { views: 1 } }).catch(() => {});
  const related = await db.articles.find({ ...live(), category: a.category, _id: { $ne: a._id } }, { sort: { publishedAt: -1 }, limit: 3, projection: NOBODY });
  const comments = await db.comments.find({ articleId: a._id, status: 'approved' }, { sort: { createdAt: 1 }, limit: 200 });
  const html = R.articlePage({ ...ctx, ...(await sideData(a._id)), article: a, related, comments });
  res.html(html, 200, preview ? { 'Cache-Control': 'no-store' } : { 'Cache-Control': 'public, max-age=60' });
});

// ---- category ----
router.get('/category/:slug', async (req, res) => {
  const ctx = await base(req);
  const category = ctx.categories.find((c) => c.slug === req.params.slug);
  if (!category) return notFound(req, res, ctx);
  const page = pageNo(urlOf(req));
  const rows = await db.articles.find({ ...live(), category: category._id }, { sort: { publishedAt: -1 }, skip: (page - 1) * PAGE, limit: PAGE + 1, projection: NOBODY });
  res.html(R.categoryPage({ ...ctx, ...(await sideData()), category, items: rows.slice(0, PAGE), pg: page, hasMore: rows.length > PAGE }), 200, { 'Cache-Control': 'public, max-age=30' });
});

// ---- search ----
router.get('/search', async (req, res) => {
  const ctx = await base(req);
  const u = urlOf(req);
  const q = (u.searchParams.get('q') || '').trim().slice(0, 80);
  const page = pageNo(u);
  let rows = [];
  if (q.length >= 2) {
    const re = { $regex: escRe(q), $options: 'i' };
    rows = await db.articles.find({ ...live(), $or: [{ title: re }, { summary: re }, { body: re }] }, { sort: { publishedAt: -1 }, skip: (page - 1) * PAGE, limit: PAGE + 1, projection: NOBODY });
  }
  res.html(R.searchPage({ ...ctx, ...(await sideData()), q, items: rows.slice(0, PAGE), pg: page, hasMore: rows.length > PAGE }));
});

// ---- about / contact / privacy come from Settings ----
for (const [p, key, title] of [['/about', 'about', 'About us'], ['/contact', 'contact', 'Contact'], ['/privacy', 'privacy', 'Privacy']]) {
  router.get(p, async (req, res) => {
    const ctx = await base(req);
    res.html(R.staticPage({ ...ctx, ...(await sideData()) }, title, ctx.settings[key] || '', p), 200, { 'Cache-Control': 'public, max-age=60' });
  });
}

// ---- support / donations (only when switched on in Settings) ----
router.get('/support', async (req, res) => {
  const ctx = await base(req);
  if (!R.supportOn(ctx.settings)) return notFound(req, res, ctx);
  res.html(R.supportPage({ ...ctx, ...(await sideData()) }), 200, { 'Cache-Control': 'public, max-age=60' });
});

// ---- images ----
router.get('/img/:id', async (req, res) => {
  if (!/^[a-f0-9]{8,32}$/i.test(req.params.id)) return res.text('Not found', 'text/plain', 404);
  const etag = '"' + req.params.id + '"';
  if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
  const img = await db.images.findOne({ _id: req.params.id });
  if (!img) return res.text('Not found', 'text/plain', 404);
  if (img.url) { res.writeHead(302, { Location: img.url, 'Cache-Control': 'public, max-age=86400' }); return res.end(); }
  const buf = Buffer.from(img.data, 'base64');
  res.writeHead(200, { 'Content-Type': img.type, 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=31536000, immutable', ETag: etag });
  res.end(req.method === 'HEAD' ? undefined : buf);
});

// ---- feeds ----
const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
router.get('/rss.xml', async (req, res) => {
  const { settings } = await shared();
  const origin = originOf(req);
  const items = await db.articles.find(live(), { sort: { publishedAt: -1 }, limit: 30, projection: NOBODY });
  const out = '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>' + xml(settings.siteName) + '</title><link>' + xml(origin) + '</link><description>' + xml(settings.tagline) + '</description><language>en</language>' +
    items.map((a) => '<item><title>' + xml(a.title) + '</title><link>' + xml(origin + '/article/' + a.slug) + '</link><guid isPermaLink="true">' + xml(origin + '/article/' + a.slug) + '</guid><pubDate>' + new Date(a.publishedAt).toUTCString() + '</pubDate><description>' + xml(a.summary || '') + '</description></item>').join('') + '</channel></rss>';
  res.text(out, 'application/rss+xml', 200, { 'Cache-Control': 'public, max-age=300' });
});
router.get('/sitemap.xml', async (req, res) => {
  const { categories } = await shared();
  const origin = originOf(req);
  const items = await db.articles.find(live(), { sort: { publishedAt: -1 }, limit: 1000, projection: NOBODY });
  const urls = [{ loc: origin + '/' }].concat(categories.map((c) => ({ loc: origin + '/category/' + c.slug })), items.map((a) => ({ loc: origin + '/article/' + a.slug, lastmod: new Date(a.updatedAt || a.publishedAt).toISOString() })));
  res.text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.map((u) => '<url><loc>' + xml(u.loc) + '</loc>' + (u.lastmod ? '<lastmod>' + u.lastmod + '</lastmod>' : '') + '</url>').join('') + '</urlset>', 'application/xml', 200, { 'Cache-Control': 'public, max-age=600' });
});
router.get('/robots.txt', (req, res) => {
  res.text('User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ' + originOf(req) + '/sitemap.xml\n');
});

// ---- admin shell and static files ----
router.get('/admin', (req, res) => sendFile(req, res, path.join(PUBLIC, 'admin.html'), 'no-store'));
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp' };
function sendFile(req, res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return res.text('Not found', 'text/plain', 404);
    const etag = '"' + st.size + '-' + Math.floor(st.mtimeMs) + '"';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, ETag: etag, 'Cache-Control': cache || 'public, max-age=3600' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}
router.get('/static/:a', (req, res) => serveStatic(req, res, req.params.a));
router.get('/static/:a/:b', (req, res) => serveStatic(req, res, req.params.a + '/' + req.params.b));
function serveStatic(req, res, rel) {
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep) || path.basename(file) === 'admin.html') return res.text('Not found', 'text/plain', 404);
  sendFile(req, res, file, req.url.includes('?v=') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
}

async function notFound(req, res, ctx) {
  ctx = ctx || await base(req);
  res.html(R.notFoundPage(ctx), 404);
}

module.exports = { notFound, invalidate, shared, originOf, VERSION };
