// JSON API: public (comments, newsletter, login) and admin (everything else).
const db = require('./db');
const { router, HttpError, readJson } = require('./router');
const sec = require('./security');
const { requireUser, getUser } = require('./auth');
const pages = require('./pages');
const wp = require('./wp-import');
const { DEFAULTS } = require('./render');
const cloud = require('./cloud');

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const bool = (v) => v === true || v === 'true';
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 80).replace(/-+$/, '') || 'story';
const limit = (req, name, n, ms) => { if (!sec.rateLimit(name + ':' + sec.clientIp(req), n, ms)) throw new HttpError(429, 'Too many tries. Please wait a few minutes.'); };
const safeUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, disabled: !!u.disabled });

async function uniqueSlug(coll, base, exceptId) {
  let slug = base, n = 2;
  for (;;) {
    const hit = await coll.findOne({ slug });
    if (!hit || hit._id === exceptId) return slug;
    slug = base + '-' + n++;
  }
}

// ================= sign in =================
router.post('/api/login', async (req, res) => {
  limit(req, 'login', 10, 10 * 60e3);
  const b = await readJson(req);
  const email = str(b.email, 200).toLowerCase();
  const u = await db.users.findOne({ email });
  // Always run a hash check so timing does not reveal whether the email exists.
  const ok = sec.checkPassword(String(b.password || ''), u ? u.password : 's1$00$00');
  if (!u || !ok || u.disabled) throw new HttpError(401, 'That email or password is not right.');
  res.setHeader('Set-Cookie', sec.sessionCookie(sec.makeSession(u._id), req));
  res.json({ user: safeUser(u) });
});
router.post('/api/logout', async (req, res) => { res.setHeader('Set-Cookie', sec.sessionCookie('', req, true)); res.json({ ok: true }); });
router.get('/api/me', async (req, res) => { const u = await getUser(req); res.json({ user: u ? safeUser(u) : null }); });

// ================= public: comments & newsletter =================
router.post('/api/comments', async (req, res) => {
  limit(req, 'comment', 6, 10 * 60e3);
  const b = await readJson(req);
  if (b.website) return res.json({ message: 'Thank you.' }); // honeypot: bots fill this in
  const name = str(b.name, 60), text = str(b.text, 1000);
  if (!name || text.length < 2) throw new HttpError(400, 'Please add your name and a comment.');
  if ((text.match(/https?:\/\//g) || []).length > 2) throw new HttpError(400, 'Please remove some of the links.');
  const a = await db.articles.findOne({ _id: str(b.articleId, 40), status: 'published' });
  if (!a) throw new HttpError(404, 'That story was not found.');
  const { settings } = await pages.shared();
  const status = settings.moderateComments ? 'pending' : 'approved';
  await db.comments.insertOne({ articleId: a._id, articleTitle: a.title, name, text, status, createdAt: new Date() });
  res.json({ message: status === 'pending' ? 'Thank you. Your comment will appear once an editor has read it.' : 'Your comment has been posted.', reload: status === 'approved' });
});
router.post('/api/subscribe', async (req, res) => {
  limit(req, 'sub', 5, 10 * 60e3);
  const b = await readJson(req);
  if (b.website) return res.json({ message: 'Thank you.' });
  const email = str(b.email, 200).toLowerCase();
  if (!EMAIL.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
  if (!(await db.subscribers.findOne({ email }))) await db.subscribers.insertOne({ email, createdAt: new Date() });
  res.json({ message: 'You are subscribed. Thank you!' });
});

// ================= articles =================
const listFields = { body: 0 };
router.get('/api/articles', async (req, res) => {
  await requireUser(req);
  const u = new URL(req.url, 'http://x');
  const filter = {};
  const st = u.searchParams.get('status');
  if (st === 'draft' || st === 'published') filter.status = st;
  const q = str(u.searchParams.get('q') || '', 80);
  if (q) filter.title = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  const items = await db.articles.find(filter, { sort: { updatedAt: -1 }, limit: 300, projection: listFields });
  res.json({ items });
});
router.get('/api/articles/:id', async (req, res) => {
  await requireUser(req);
  const a = await db.articles.findOne({ _id: req.params.id });
  if (!a) throw new HttpError(404, 'Article not found.');
  res.json({ article: a });
});

const pick = (v, allowed, dflt) => (allowed.includes(v) ? v : dflt);
const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : '');
function cleanLook(l) {
  l = l && typeof l === 'object' ? l : {};
  return { hc: hex(l.hc), sc: hex(l.sc), bc: hex(l.bc), hs: pick(l.hs, ['small', 'normal', 'large', 'xl'], 'normal'), ss: pick(l.ss, ['small', 'normal', 'large'], 'normal'), bs: pick(l.bs, ['small', 'normal', 'large'], 'normal'), bf: pick(l.bf, ['serif', 'sans'], 'serif'), cm: pick(l.cm, ['wide', 'full', 'hide'], 'wide'), ha: pick(l.ha, ['left', 'center'], 'left') };
}

async function cleanArticle(b, existing) {
  const title = str(b.title, 200);
  if (!title) throw new HttpError(400, 'Add a headline before saving.');
  const body = typeof b.body === 'string' ? b.body.slice(0, 120000) : '';
  const status = b.status === 'published' ? 'published' : 'draft';
  if (status === 'published' && body.trim().length < 20) throw new HttpError(400, 'Write the story before publishing.');
  let category = str(b.category, 40);
  if (category && !(await db.categories.findOne({ _id: category }))) category = '';
  if (status === 'published' && !category) throw new HttpError(400, 'Choose a section before publishing.');
  let cover = str(b.cover, 40);
  if (cover && !(await db.images.findOne({ _id: cover }, { projection: { data: 0 } }))) cover = '';
  let publishedAt = existing && existing.publishedAt;
  if (status === 'published') {
    const given = b.publishedAt ? new Date(b.publishedAt) : null;
    publishedAt = given && !isNaN(given) ? given : publishedAt || new Date();
  }
  return { title, summary: str(b.summary, 300), body, author: str(b.author, 80), category, cover, coverCaption: str(b.coverCaption, 200), status, featured: bool(b.featured), breaking: bool(b.breaking), look: cleanLook(b.look), publishedAt: publishedAt || null };
}

router.post('/api/articles', async (req, res) => {
  const user = await requireUser(req);
  const b = await readJson(req, 300 * 1024);
  const data = await cleanArticle(b, null);
  const now = new Date();
  const slug = await uniqueSlug(db.articles, slugify(str(b.slug, 80) || data.title));
  const a = await db.articles.insertOne({ ...data, slug, views: 0, authorId: user._id, createdAt: now, updatedAt: now });
  pages.invalidate();
  res.json({ article: a }, 201);
});
router.put('/api/articles/:id', async (req, res) => {
  await requireUser(req);
  const a = await db.articles.findOne({ _id: req.params.id });
  if (!a) throw new HttpError(404, 'Article not found.');
  const b = await readJson(req, 300 * 1024);
  const data = await cleanArticle(b, a);
  const set = { ...data, updatedAt: new Date() };
  if (b.slug && slugify(b.slug) !== a.slug) set.slug = await uniqueSlug(db.articles, slugify(b.slug), a._id);
  await db.articles.updateOne({ _id: a._id }, { $set: set });
  pages.invalidate();
  res.json({ article: { ...a, ...set } });
});
router.del('/api/articles/:id', async (req, res) => {
  const user = await requireUser(req);
  const a = await db.articles.findOne({ _id: req.params.id }, { projection: { body: 0 } });
  if (!a) throw new HttpError(404, 'Article not found.');
  if (a.status === 'published' && user.role !== 'admin') throw new HttpError(403, 'Only an admin can delete a published story. You can unpublish it instead.');
  await db.articles.deleteOne({ _id: a._id });
  await db.comments.deleteMany({ articleId: a._id });
  res.json({ ok: true });
});

// ================= image upload =================
function sniff(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf.length > 12 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.length > 12 && buf.slice(0, 3).toString() === 'GIF') return 'image/gif';
  return '';
}
router.post('/api/upload', async (req, res) => {
  const user = await requireUser(req);
  limit(req, 'upload', 60, 10 * 60e3);
  const b = await readJson(req, 2.4 * 1024 * 1024);
  const raw = String(b.data || '').replace(/^data:[^,]*,/, '');
  const buf = Buffer.from(raw, 'base64');
  if (buf.length > 1.6 * 1024 * 1024) throw new HttpError(413, 'That image is too large. Try a smaller one.');
  const type = sniff(buf);
  if (!type) throw new HttpError(400, 'Please upload a JPG, PNG, WebP or GIF image.');
  const doc = { type, size: buf.length, name: str(b.name, 100), by: user._id, createdAt: new Date() };
  if (cloud.enabled) {
    try { doc.url = await cloud.upload(buf, type); }
    catch (e) { console.error('Photo host upload failed:', e.message); throw new HttpError(502, 'The photo host could not take that image right now. Please try again.'); }
  } else doc.data = buf.toString('base64');
  const img = await db.images.insertOne(doc);
  res.json({ id: img._id, url: '/img/' + img._id });
});

// ================= categories =================
router.get('/api/categories', async (req, res) => {
  const { categories } = await pages.shared();
  res.json({ items: categories });
});
router.post('/api/categories', async (req, res) => {
  await requireUser(req, 'admin');
  const b = await readJson(req);
  const name = str(b.name, 40);
  if (!name) throw new HttpError(400, 'Give the section a name.');
  const slug = await uniqueSlug(db.categories, slugify(name));
  const order = (await db.categories.countDocuments({})) + 1;
  const c = await db.categories.insertOne({ name, slug, order });
  pages.invalidate();
  res.json({ category: c }, 201);
});
router.put('/api/categories/:id', async (req, res) => {
  await requireUser(req, 'admin');
  const b = await readJson(req);
  const set = {};
  if (b.name !== undefined) { set.name = str(b.name, 40); if (!set.name) throw new HttpError(400, 'Give the section a name.'); }
  if (b.order !== undefined) set.order = Math.max(0, Math.min(999, parseInt(b.order, 10) || 0));
  await db.categories.updateOne({ _id: req.params.id }, { $set: set });
  pages.invalidate();
  res.json({ ok: true });
});
router.del('/api/categories/:id', async (req, res) => {
  await requireUser(req, 'admin');
  const used = await db.articles.countDocuments({ category: req.params.id });
  if (used) throw new HttpError(400, 'This section still has ' + used + ' ' + (used === 1 ? 'story' : 'stories') + '. Move them to another section first.');
  await db.categories.deleteOne({ _id: req.params.id });
  pages.invalidate();
  res.json({ ok: true });
});

// ================= comments (moderation) =================
router.get('/api/admin/comments', async (req, res) => {
  await requireUser(req);
  const u = new URL(req.url, 'http://x');
  const st = u.searchParams.get('status');
  const items = await db.comments.find(st ? { status: st } : {}, { sort: { createdAt: -1 }, limit: 300 });
  res.json({ items });
});
router.put('/api/comments/:id', async (req, res) => {
  await requireUser(req);
  const b = await readJson(req);
  if (!['approved', 'pending'].includes(b.status)) throw new HttpError(400, 'Unknown status.');
  await db.comments.updateOne({ _id: req.params.id }, { $set: { status: b.status } });
  res.json({ ok: true });
});
router.del('/api/comments/:id', async (req, res) => {
  await requireUser(req);
  await db.comments.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});

// ================= newsletter list =================
router.get('/api/subscribers', async (req, res) => {
  await requireUser(req, 'admin');
  res.json({ items: await db.subscribers.find({}, { sort: { createdAt: -1 }, limit: 5000 }) });
});
router.get('/api/subscribers.csv', async (req, res) => {
  await requireUser(req, 'admin');
  const items = await db.subscribers.find({}, { sort: { createdAt: -1 } });
  const csv = 'email,subscribed\n' + items.map((s) => s.email + ',' + new Date(s.createdAt).toISOString().slice(0, 10)).join('\n') + '\n';
  res.text(csv, 'text/csv', 200, { 'Content-Disposition': 'attachment; filename="subscribers.csv"', 'Cache-Control': 'no-store' });
});
router.del('/api/subscribers/:id', async (req, res) => {
  await requireUser(req, 'admin');
  await db.subscribers.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});

// ================= team =================
router.get('/api/users', async (req, res) => {
  await requireUser(req, 'admin');
  res.json({ items: (await db.users.find({}, { sort: { createdAt: 1 } })).map(safeUser) });
});
router.post('/api/users', async (req, res) => {
  await requireUser(req, 'admin');
  const b = await readJson(req);
  const email = str(b.email, 200).toLowerCase(), name = str(b.name, 60);
  if (!EMAIL.test(email) || !name) throw new HttpError(400, 'Add a name and a valid email.');
  if (String(b.password || '').length < 8) throw new HttpError(400, 'The password needs at least 8 characters.');
  if (await db.users.findOne({ email })) throw new HttpError(400, 'Someone with that email already exists.');
  const u = await db.users.insertOne({ email, name, role: b.role === 'admin' ? 'admin' : 'editor', password: sec.hashPassword(b.password), createdAt: new Date() });
  res.json({ user: safeUser(u) }, 201);
});
router.put('/api/users/:id', async (req, res) => {
  const me = await requireUser(req, 'admin');
  const b = await readJson(req);
  const set = {};
  if (b.password !== undefined) {
    if (String(b.password).length < 8) throw new HttpError(400, 'The password needs at least 8 characters.');
    set.password = sec.hashPassword(b.password);
  }
  if (b.role) set.role = b.role === 'admin' ? 'admin' : 'editor';
  if (b.disabled !== undefined) set.disabled = bool(b.disabled);
  if (req.params.id === me._id && (set.disabled || (set.role && set.role !== 'admin'))) throw new HttpError(400, 'You cannot lock yourself out.');
  await db.users.updateOne({ _id: req.params.id }, { $set: set });
  res.json({ ok: true });
});
router.del('/api/users/:id', async (req, res) => {
  const me = await requireUser(req, 'admin');
  if (req.params.id === me._id) throw new HttpError(400, 'You cannot remove yourself.');
  await db.users.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});
router.put('/api/me/password', async (req, res) => {
  const me = await requireUser(req);
  limit(req, 'pw', 8, 10 * 60e3);
  const b = await readJson(req);
  if (!sec.checkPassword(String(b.current || ''), me.password)) throw new HttpError(400, 'Your current password is not right.');
  if (String(b.password || '').length < 8) throw new HttpError(400, 'The new password needs at least 8 characters.');
  await db.users.updateOne({ _id: me._id }, { $set: { password: sec.hashPassword(b.password) } });
  res.json({ ok: true });
});

// ================= settings =================
const SETTING_KEYS = ['siteName', 'tagline', 'about', 'contact', 'privacy', 'moderateComments', 'gaId', 'supportOn', 'supportTitle', 'supportText', 'supportButton', 'supportUrl', 'upiId', 'supportQr'];
router.get('/api/settings', async (req, res) => {
  await requireUser(req);
  const { settings } = await pages.shared();
  const out = {};
  SETTING_KEYS.forEach((k) => { out[k] = settings[k]; });
  res.json({ settings: out });
});
router.put('/api/settings', async (req, res) => {
  await requireUser(req, 'admin');
  const b = await readJson(req, 100 * 1024);
  if (b.gaId !== undefined) {
    b.gaId = String(b.gaId).trim().toUpperCase();
    if (b.gaId && !/^G-[A-Z0-9]{4,16}$/.test(b.gaId)) throw new HttpError(400, 'The Google Analytics ID should look like G-ABC123XYZ4. Leave it empty to turn tracking off.');
  }
  if (b.supportUrl !== undefined) {
    b.supportUrl = String(b.supportUrl).trim();
    if (b.supportUrl && !/^https:\/\/[^\s"'<>]{4,300}$/i.test(b.supportUrl)) throw new HttpError(400, 'The support link must start with https:// (for example your Buy Me a Coffee or Razorpay page).');
  }
  if (b.upiId !== undefined) {
    b.upiId = String(b.upiId).trim();
    if (b.upiId && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(b.upiId)) throw new HttpError(400, 'The UPI ID should look like name@bank.');
  }
  if (b.supportQr) {
    b.supportQr = String(b.supportQr).trim();
    if (!(await db.images.findOne({ _id: b.supportQr }, { projection: { data: 0 } }))) b.supportQr = '';
  } else if (b.supportQr !== undefined) b.supportQr = '';
  for (const k of SETTING_KEYS) {
    if (b[k] === undefined) continue;
    const value = ['gaId', 'supportUrl', 'upiId', 'supportQr'].includes(k) ? b[k] : (k === 'moderateComments' || k === 'supportOn') ? bool(b[k]) : str(b[k], k === 'siteName' || k === 'tagline' ? 120 : 20000) || DEFAULTS[k];
    await db.settings.deleteOne({ _id: k });
    await db.settings.insertOne({ _id: k, value });
  }
  pages.invalidate();
  res.json({ ok: true });
});

// ================= dashboard counts =================
router.get('/api/stats', async (req, res) => {
  await requireUser(req);
  const [published, drafts, pending, subscribers] = await Promise.all([
    db.articles.countDocuments({ status: 'published' }), db.articles.countDocuments({ status: 'draft' }),
    db.comments.countDocuments({ status: 'pending' }), db.subscribers.countDocuments({}),
  ]);
  const top = await db.articles.find({ status: 'published' }, { sort: { views: -1 }, limit: 5, projection: { body: 0 } });
  res.json({ published, drafts, pending, subscribers, top });
});

// ================= WordPress import =================
router.post('/api/import', async (req, res) => {
  const user = await requireUser(req, 'admin');
  const b = await readJson(req, 25 * 1024 * 1024);
  const items = wp.parse(String(b.xml || ''));
  if (!items.length) throw new HttpError(400, 'No posts were found in that file. Use WordPress: Tools > Export > Posts.');
  let added = 0, skipped = 0;
  const catIds = {};
  for (const it of items) {
    let catId = '';
    if (it.category) {
      const key = it.category.slug || slugify(it.category.name);
      if (!catIds[key]) {
        let c = await db.categories.findOne({ slug: slugify(key) }) || await db.categories.findOne({ name: it.category.name });
        if (!c) c = await db.categories.insertOne({ name: it.category.name.slice(0, 40), slug: await uniqueSlug(db.categories, slugify(key)), order: (await db.categories.countDocuments({})) + 1 });
        catIds[key] = c._id;
      }
      catId = catIds[key];
    }
    const slug = slugify(it.slug || it.title);
    if (await db.articles.findOne({ slug })) { skipped++; continue; }
    await db.articles.insertOne({ title: it.title.slice(0, 200), slug, summary: it.summary, body: it.body.slice(0, 120000), author: it.author.slice(0, 80), category: catId, cover: '', coverCaption: '', status: it.status, featured: false, breaking: false, publishedAt: it.date, views: 0, authorId: user._id, createdAt: it.date, updatedAt: it.date });
    added++;
  }
  pages.invalidate();
  res.json({ added, skipped });
});

// ================= move stored photos to the photo host =================
router.get('/api/storage', async (req, res) => {
  await requireUser(req, 'admin');
  res.json({ cloud: cloud.enabled, inDatabase: await db.images.countDocuments({ url: { $exists: false } }) });
});
router.post('/api/storage/move', async (req, res) => {
  await requireUser(req, 'admin');
  if (!cloud.enabled) throw new HttpError(400, 'The photo host is not set up. Add CLOUDINARY_URL on Render first.');
  const batch = await db.images.find({ url: { $exists: false } }, { limit: 10 });
  let moved = 0;
  for (const img of batch) {
    if (!img.data) { await db.images.deleteOne({ _id: img._id }); continue; }
    try {
      const url = await cloud.upload(Buffer.from(img.data, 'base64'), img.type);
      await db.images.updateOne({ _id: img._id }, { $set: { url }, $unset: { data: '' } });
      moved++;
    } catch (e) { console.error('Move failed for', img._id, e.message); throw new HttpError(502, 'Stopped after ' + moved + ' photos: ' + e.message); }
  }
  res.json({ moved, remaining: await db.images.countDocuments({ url: { $exists: false } }) });
});
