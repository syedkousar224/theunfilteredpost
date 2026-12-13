// Server-side page templates. Every piece of user content goes through esc() first.
const Markup = require('../public/js/markup');
const { esc } = Markup;

const DEFAULTS = {
  siteName: 'The Unfiltered Post',
  tagline: 'News, as it happens.',
  about: '## About us\n\nWrite a few lines about your newsroom here: who you are, what you cover and how readers can reach you.',
  contact: 'You can reach the newsroom by email. Add your address and phone number in Settings, in the admin panel.',
  privacy: '## Privacy\n\nWe store the email addresses people give us for the newsletter, and the name and comment of people who comment. We do not sell this information. To remove your details, write to us.',
  moderateComments: true,
  gaId: '',
  supportOn: false,
  supportTitle: 'Support The Unfiltered Post',
  supportText: 'We want to keep our reporting free for everyone to read. If you value what we do, you can help us with a small contribution. Every bit goes towards keeping the site running and covering more stories.',
  supportButton: 'Support us',
  supportUrl: '',
  upiId: '',
  supportQr: '',
  timezone: 'Asia/Kolkata',
};

const asset = (p) => '/static/' + p;
const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

function fmtDate(d, tz) {
  try { return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz }).format(new Date(d)); }
  catch (e) { return new Date(d).toDateString(); }
}
function fmtTime(d, tz) {
  try { return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz }).format(new Date(d)); }
  catch (e) { return new Date(d).toString(); }
}
function today(tz) {
  try { return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }).format(new Date()); }
  catch (e) { return ''; }
}
function ago(d) {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' hr ago';
  if (s < 86400 * 7) return Math.round(s / 86400) + ' d ago';
  return null;
}
const readMins = (body) => Math.max(1, Math.round(Markup.plain(body).split(/\s+/).length / 200));
const href = (a) => '/article/' + encodeURIComponent(a.slug);
const imgUrl = (id) => '/img/' + id;

function layout(o) {
  const s = o.settings;
  const title = o.title ? o.title + ' | ' + s.siteName : s.siteName + ': ' + s.tagline;
  const desc = o.description || s.tagline;
  const img = o.image ? (o.image.startsWith('http') ? o.image : o.origin + o.image) : o.origin + '/static/og-default.png';
  const canonical = o.origin + (o.path || '/');
  const nav = o.categories.map((c) => '<a href="/category/' + esc(c.slug) + '"' + (o.active === c.slug ? ' aria-current="page"' : '') + '>' + esc(c.name) + '</a>').join('');
  const ticker = o.ticker && o.ticker.length
    ? '<div class="ticker" role="region" aria-label="Breaking news"><span class="mark">Breaking</span><div class="ticker-viewport"><div class="ticker-track">' +
      o.ticker.map((t) => '<a href="' + href(t) + '">' + esc(t.title) + '</a>').join('') +
      '</div></div><button type="button" class="ticker-pause" aria-label="Pause the breaking news bar" hidden>Pause</button></div>'
    : '';

  return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + esc(title) + '</title>\n' +
    '<meta name="description" content="' + esc(desc) + '">\n' +
    (o.noindex ? '<meta name="robots" content="noindex">\n' : '') +
    '<link rel="canonical" href="' + esc(canonical) + '">\n' +
    '<link rel="alternate" type="application/rss+xml" title="' + esc(s.siteName) + '" href="/rss.xml">\n' +
    '<meta property="og:site_name" content="' + esc(s.siteName) + '">\n' +
    '<meta property="og:type" content="' + (o.type || 'website') + '">\n' +
    '<meta property="og:title" content="' + esc(o.title || s.siteName) + '">\n' +
    '<meta property="og:description" content="' + esc(desc) + '">\n' +
    '<meta property="og:url" content="' + esc(canonical) + '">\n' +
    '<meta property="og:image" content="' + esc(img) + '">\n' +
    '<meta name="twitter:card" content="summary_large_image">\n' +
    '<link rel="icon" href="/static/favicon-32.png" type="image/png" sizes="32x32">\n' +
    '<link rel="apple-touch-icon" href="/static/apple-touch-icon.png">\n' +
    '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
    '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Playfair+Display:wght@700;800;900&display=swap" rel="stylesheet">\n' +
    '<script src="' + asset('js/theme.js') + '?v=' + o.v + '"></script>\n' +
    '<link rel="stylesheet" href="' + asset('css/site.css') + '?v=' + o.v + '">\n' +
    (o.headStyle ? '<style nonce="' + esc(o.nonce || '') + '">' + o.headStyle + '</style>\n' : '') +
    (o.jsonld ? '<script type="application/ld+json">' + jsonLd(o.jsonld) + '</script>\n' : '') +
    '</head>\n<body>\n<a class="skip" href="#main">Skip to the news</a>\n' +
    '<header class="masthead">\n<div class="wrap">\n<div class="utility"><span class="today">' + esc(today(s.timezone)) + '</span><span class="util-links"><a href="/search">Search</a><a href="/#subscribe">Newsletter</a>' + (supportOn(s) ? '<a href="/support">' + esc(s.supportButton) + '</a>' : '') +
    '<button type="button" class="theme-btn" data-theme-toggle aria-label="Switch between light and dark mode" title="Light / dark"><svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button></span></div>\n' +
    '<a class="wordmark" href="/" aria-label="' + esc(s.siteName) + ', home"><img class="logo" src="/static/logo.png" alt="" width="44" height="52">' + esc(s.siteName) + '</a>\n' +
    '</div>\n<nav class="catnav" aria-label="Sections"><div class="wrap"><a href="/"' + (o.active === 'home' ? ' aria-current="page"' : '') + '>Home</a>' + nav + '</div></nav>\n' + ticker + '</header>\n' +
    '<main id="main" class="wrap">\n' + o.body + '\n</main>\n' +
    '<footer class="footer"><div class="wrap">\n' +
    '<div class="foot-brand"><div class="wordmark small"><img class="logo" src="/static/logo.png" alt="" width="28" height="33">' + esc(s.siteName) + '</div><p>' + esc(s.tagline) + '</p></div>\n' +
    '<div class="foot-col"><b>Sections</b>' + o.categories.map((c) => '<a href="/category/' + esc(c.slug) + '">' + esc(c.name) + '</a>').join('') + '</div>\n' +
    '<div class="foot-col"><b>The paper</b><a href="/about">About us</a><a href="/contact">Contact</a><a href="/privacy">Privacy</a>' + (supportOn(s) ? '<a href="/support">' + esc(s.supportButton) + '</a>' : '') + '<a href="/rss.xml">RSS feed</a></div>\n' +
    '</div><div class="wrap fine">&copy; ' + new Date().getFullYear() + ' ' + esc(s.siteName) + '. All rights reserved.</div></footer>\n' +
    '<script src="' + asset('js/site.js') + '?v=' + o.v + '"></script>\n' +
    (/^G-[A-Z0-9]{4,16}$/.test(s.gaId || '') ? '<script async src="https://www.googletagmanager.com/gtag/js?id=' + esc(s.gaId) + '"></script>\n<script src="' + asset('js/ga.js') + '?v=' + o.v + '" data-id="' + esc(s.gaId) + '"></script>\n' : '') +
    '</body>\n</html>';
}

// ---------- small pieces ----------
function thumb(a, cls) {
  return a.cover ? '<a class="thumb ' + (cls || '') + '" href="' + href(a) + '" tabindex="-1" aria-hidden="true"><img src="' + imgUrl(a.cover) + '" alt="" loading="lazy"></a>' : '';
}
function kicker(a, catMap) {
  const c = catMap[a.category];
  return c ? '<a class="kicker" href="/category/' + esc(c.slug) + '">' + esc(c.name) + '</a>' : '';
}
function when(a, tz) {
  const r = ago(a.publishedAt);
  return '<time datetime="' + new Date(a.publishedAt).toISOString() + '">' + esc(r || fmtDate(a.publishedAt, tz)) + '</time>';
}

const supportOn = (s) => !!(s.supportOn && (s.supportUrl || s.upiId || s.supportQr));
function supportBox(s) {
  if (!supportOn(s)) return '';
  return '<section class="supportbox"><h2>' + esc(s.supportTitle) + '</h2><p>Independent news, free to read. Help us keep going.</p><a class="btn" href="/support">' + esc(s.supportButton) + '</a></section>';
}

function subscribeBox() {
  return '<section class="subscribe" id="subscribe"><h2>Get the day\'s news by email</h2><p>One short email with the stories that matter. No spam, and you can leave any time.</p>' +
    '<form class="sub-form" data-subscribe novalidate><label class="sr" for="sub-email">Email address</label><input id="sub-email" type="email" name="email" placeholder="you@example.com" autocomplete="email" required>' +
    '<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><button type="submit">Subscribe</button></form><p class="form-msg" role="status" aria-live="polite"></p></section>';
}

function sideBlock(ctx) {
  const { alsoRead = [], mostRead = [], catMap, settings: s } = ctx;
  return '<aside class="side" aria-label="More from ' + esc(s.siteName) + '">' +
    (alsoRead.length ? '<section class="also"><h2 class="section-title">Also read</h2>' + alsoRead.map((a) => '<article class="top-item"><div>' + kicker(a, catMap) + '<h3><a href="' + href(a) + '">' + esc(a.title) + '</a></h3><p class="meta">' + when(a, s.timezone) + '</p></div>' + thumb(a, 'sm') + '</article>').join('') + '</section>' : '') +
    (mostRead.length ? '<section class="most"><h2 class="section-title">Most read</h2><ol>' + mostRead.map((a) => '<li><a href="' + href(a) + '">' + esc(a.title) + '</a></li>').join('') + '</ol></section>' : '') +
    supportBox(s) + subscribeBox() + '</aside>';
}
function withSide(html, ctx, cls) { return '<div class="with-side' + (cls ? ' ' + cls : '') + '"><div class="main-col">' + html + '</div>' + sideBlock(ctx) + '</div>'; }

// ---------- pages ----------
function homePage(ctx) {
  const { lead, top, latest, mostRead, sections, catMap, settings: s } = ctx;
  let html = '';
  if (!lead) {
    html = '<div class="empty"><h1>No stories yet</h1><p>When the first article is published it will appear here.</p></div>';
  } else {
    html += '<section class="front">\n<article class="lead">' +
      (lead.cover ? '<a class="lead-img" href="' + href(lead) + '"><img src="' + imgUrl(lead.cover) + '" alt="" fetchpriority="high"></a>' : '') +
      '<div class="lead-text"><span class="mark">Top story</span> ' + kicker(lead, catMap) +
      '<h1><a href="' + href(lead) + '">' + esc(lead.title) + '</a></h1>' +
      (lead.summary ? '<p class="dek">' + esc(lead.summary) + '</p>' : '') +
      '<p class="meta">' + esc(lead.author || '') + (lead.author ? ' &middot; ' : '') + when(lead, s.timezone) + '</p></div></article>\n' +
      '<aside class="top" aria-label="More top stories"><h2 class="rail-title">Also making news</h2>' +
      top.map((a) => '<article class="top-item">' + '<div>' + kicker(a, catMap) + '<h3><a href="' + href(a) + '">' + esc(a.title) + '</a></h3><p class="meta">' + when(a, s.timezone) + '</p></div>' + thumb(a, 'sm') + '</article>').join('') +
      '</aside>\n</section>\n';

    html += '<div class="two">\n<section class="latest" aria-labelledby="latest-h"><h2 id="latest-h" class="section-title">Latest</h2>' +
      latest.map((a) => '<article class="row">' + '<div class="row-text">' + kicker(a, catMap) + '<h3><a href="' + href(a) + '">' + esc(a.title) + '</a></h3>' + (a.summary ? '<p>' + esc(a.summary) + '</p>' : '') + '<p class="meta">' + (a.author ? esc(a.author) + ' &middot; ' : '') + when(a, s.timezone) + '</p></div>' + thumb(a) + '</article>').join('') +
      '</section>\n<aside class="side">' +
      (mostRead.length ? '<section class="most"><h2 class="section-title">Most read</h2><ol>' + mostRead.map((a) => '<li><a href="' + href(a) + '">' + esc(a.title) + '</a></li>').join('') + '</ol></section>' : '') +
      supportBox(s) + subscribeBox() + '</aside>\n</div>\n';

    html += sections.map((sec) => '<section class="cat-block"><h2 class="section-title"><a href="/category/' + esc(sec.category.slug) + '">' + esc(sec.category.name) + '</a></h2><div class="cat-grid">' +
      sec.items.map((a, i) => '<article class="' + (i === 0 ? 'cat-first' : 'cat-item') + '">' + (i === 0 ? thumb(a, 'wide') : '') + '<h3><a href="' + href(a) + '">' + esc(a.title) + '</a></h3>' + (i === 0 && a.summary ? '<p>' + esc(a.summary) + '</p>' : '') + '<p class="meta">' + when(a, s.timezone) + '</p></article>').join('') +
      '</div></section>').join('');
  }
  return layout({ ...ctx.page, body: html, active: 'home', path: '/', title: '' });
}

const HEX = /^#[0-9a-f]{6}$/i;
const LOOK_DEFAULT = { hc: '', sc: '', bc: '', hs: 'normal', ss: 'normal', bs: 'normal', bf: 'serif', cm: 'wide', ha: 'left' };
function lookOf(a) { return { ...LOOK_DEFAULT, ...(a.look || {}) }; }
function lookClasses(l) {
  return ' hs-' + l.hs + ' ss-' + l.ss + ' bs-' + l.bs + ' bf-' + l.bf + ' cm-' + l.cm + ' ha-' + l.ha;
}
function lookCss(l) {
  const out = [];
  if (HEX.test(l.hc)) out.push('.story-head h1{color:' + l.hc + '}');
  if (HEX.test(l.sc)) out.push('.story-head .dek{color:' + l.sc + '}');
  if (HEX.test(l.bc)) out.push('.story .prose,.story .prose p,.story .prose li,.story .prose blockquote{color:' + l.bc + '}');
  return out.join('');
}

function articlePage(ctx) {
  const { article: a, catMap, related, comments, settings: s, origin } = ctx;
  const c = catMap[a.category];
  const look = lookOf(a);
  const share = (u, t) => {
    const url = encodeURIComponent(origin + '/article/' + a.slug), txt = encodeURIComponent(a.title);
    return { wa: 'https://wa.me/?text=' + txt + '%20' + url, fb: 'https://www.facebook.com/sharer/sharer.php?u=' + url, x: 'https://twitter.com/intent/tweet?text=' + txt + '&url=' + url, tg: 'https://t.me/share/url?url=' + url + '&text=' + txt };
  };
  const sh = share();
  const body =
    '<article class="story' + lookClasses(look) + '">\n<header class="story-head">' + (c ? '<a class="kicker" href="/category/' + esc(c.slug) + '">' + esc(c.name) + '</a>' : '') +
    '<h1>' + esc(a.title) + '</h1>' + (a.summary ? '<p class="dek">' + esc(a.summary) + '</p>' : '') +
    '<p class="byline">' + (a.author ? '<b>' + esc(a.author) + '</b> &middot; ' : '') + '<time datetime="' + new Date(a.publishedAt).toISOString() + '">' + esc(fmtTime(a.publishedAt, s.timezone)) + '</time> &middot; ' + readMins(a.body) + ' min read' +
    (a.updatedAt && new Date(a.updatedAt) - new Date(a.publishedAt) > 3600e3 ? ' &middot; Updated ' + esc(fmtDate(a.updatedAt, s.timezone)) : '') + '</p></header>\n' +
    (a.cover && look.cm !== 'hide' ? '<figure class="cover"><img src="' + imgUrl(a.cover) + '" alt="' + esc(a.coverCaption || '') + '" fetchpriority="high">' + (a.coverCaption ? '<figcaption>' + esc(a.coverCaption) + '</figcaption>' : '') + '</figure>' : '') +
    '<div class="share" aria-label="Share this story"><span>Share</span><a href="' + esc(sh.wa) + '" target="_blank" rel="noopener">WhatsApp</a><a href="' + esc(sh.fb) + '" target="_blank" rel="noopener">Facebook</a><a href="' + esc(sh.x) + '" target="_blank" rel="noopener">X</a><a href="' + esc(sh.tg) + '" target="_blank" rel="noopener">Telegram</a><button type="button" data-copy="' + esc(origin + '/article/' + a.slug) + '">Copy link</button></div>\n' +
    '<div class="prose">' + Markup.render(a.body) + '</div>\n</article>\n' +
    (supportBox(s) ? '<div class="support-after">' + supportBox(s) + '</div>\n' : '') +
    (related.length ? '<section class="related"><h2 class="section-title">More in ' + esc(c ? c.name : 'the news') + '</h2><div class="rel-grid">' + related.map((r) => '<article>' + thumb(r, 'wide') + '<h3><a href="' + href(r) + '">' + esc(r.title) + '</a></h3><p class="meta">' + when(r, s.timezone) + '</p></article>').join('') + '</div></section>\n' : '') +
    '<section class="comments" id="comments"><h2 class="section-title">Comments (' + comments.length + ')</h2>' +
    (comments.length ? comments.map((m) => '<article class="comment"><b>' + esc(m.name) + '</b> <time>' + esc(fmtDate(m.createdAt, s.timezone)) + '</time><p>' + esc(m.text) + '</p></article>').join('') : '<p class="muted">No comments yet. Be the first to share your view.</p>') +
    '<form class="comment-form" data-comment="' + esc(a._id) + '" novalidate><h3>Add your comment</h3>' +
    '<label for="c-name">Name</label><input id="c-name" name="name" maxlength="60" autocomplete="name" required>' +
    '<label for="c-text">Comment</label><textarea id="c-text" name="text" rows="4" maxlength="1000" required></textarea>' +
    '<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
    '<button type="submit">Post comment</button><p class="form-msg" role="status" aria-live="polite"></p>' +
    '<p class="muted small">' + (s.moderateComments ? 'Comments appear after the editors have read them. ' : '') + 'Be respectful. Abusive comments are removed.</p></form></section>\n';

  const ld = {
    '@context': 'https://schema.org', '@type': 'NewsArticle', headline: a.title.slice(0, 110),
    datePublished: new Date(a.publishedAt).toISOString(), dateModified: new Date(a.updatedAt || a.publishedAt).toISOString(),
    author: { '@type': 'Person', name: a.author || s.siteName }, publisher: { '@type': 'Organization', name: s.siteName, logo: { '@type': 'ImageObject', url: origin + '/static/icon-192.png' } },
    mainEntityOfPage: origin + '/article/' + a.slug, description: a.summary || Markup.plain(a.body).slice(0, 200),
  };
  if (a.cover) ld.image = [origin + imgUrl(a.cover)];

  return layout({ ...ctx.page, body: withSide(body, ctx, 'is-article'), active: c ? c.slug : '', path: '/article/' + a.slug, title: a.title, headStyle: lookCss(look),
    description: a.summary || Markup.plain(a.body).slice(0, 180), image: a.cover ? imgUrl(a.cover) : '', type: 'article', jsonld: ld });
}

function listRows(items, catMap, tz) {
  return items.map((a) => '<article class="row">' + '<div class="row-text">' + kicker(a, catMap) + '<h3><a href="' + href(a) + '">' + esc(a.title) + '</a></h3>' + (a.summary ? '<p>' + esc(a.summary) + '</p>' : '') + '<p class="meta">' + (a.author ? esc(a.author) + ' &middot; ' : '') + when(a, tz) + '</p></div>' + thumb(a) + '</article>').join('');
}
function pager(base, page, hasMore) {
  const join = base.includes('?') ? '&' : '?';
  if (page <= 1 && !hasMore) return '';
  return '<nav class="pager" aria-label="Pages">' + (page > 1 ? '<a href="' + base + (page > 2 ? join + 'page=' + (page - 1) : '') + '">&larr; Newer</a>' : '<span></span>') + '<span>Page ' + page + '</span>' + (hasMore ? '<a href="' + base + join + 'page=' + (page + 1) + '">Older &rarr;</a>' : '<span></span>') + '</nav>';
}

function categoryPage(ctx) {
  const { category, items, pg: page, hasMore, catMap, settings: s } = ctx;
  const body = '<div class="listing"><header class="list-head"><h1>' + esc(category.name) + '</h1></header>' +
    (items.length ? listRows(items, catMap, s.timezone) + pager('/category/' + category.slug, page, hasMore) : '<p class="muted">No stories in this section yet.</p>') + '</div>';
  return layout({ ...ctx.page, body: withSide(body, ctx), active: category.slug, path: '/category/' + category.slug + (page > 1 ? '?page=' + page : ''), title: category.name, description: 'The latest ' + category.name + ' news from ' + s.siteName + '.' });
}

function searchPage(ctx) {
  const { q, items, pg: page, hasMore, catMap, settings: s } = ctx;
  const body = '<div class="listing"><header class="list-head"><h1>Search</h1><form class="search" action="/search" method="get" role="search"><label class="sr" for="q">Search the news</label><input id="q" name="q" value="' + esc(q) + '" maxlength="80" placeholder="Search stories" autofocus><button type="submit">Search</button></form></header>' +
    (q ? (items.length ? '<p class="muted">Results for &ldquo;' + esc(q) + '&rdquo;</p>' + listRows(items, catMap, s.timezone) + pager('/search?q=' + encodeURIComponent(q), page, hasMore) : '<p class="muted">Nothing found for &ldquo;' + esc(q) + '&rdquo;. Try different words.</p>') : '') + '</div>';
  return layout({ ...ctx.page, body: withSide(body, ctx), path: '/search', title: 'Search', noindex: true });
}

function supportPage(ctx) {
  const s = ctx.settings;
  const upi = s.upiId ? 'upi://pay?pa=' + encodeURIComponent(s.upiId) + '&pn=' + encodeURIComponent(s.siteName) + '&cu=INR' : '';
  const body = '<article class="story plain"><header class="story-head"><h1>' + esc(s.supportTitle) + '</h1></header><div class="prose">' + Markup.render(s.supportText) + '</div>' +
    '<div class="support-options">' +
    (s.supportUrl ? '<p><a class="btn" href="' + esc(s.supportUrl) + '" target="_blank" rel="noopener nofollow">' + esc(s.supportButton) + '</a></p>' : '') +
    (s.upiId ? '<div class="upi"><h2>Pay with UPI</h2>' + (s.supportQr ? '<img class="qr" src="' + imgUrl(s.supportQr) + '" alt="UPI QR code for ' + esc(s.siteName) + '" width="220" height="220">' : '') +
      '<p>UPI ID: <b class="upi-id">' + esc(s.upiId) + '</b> <button type="button" class="linkbtn" data-copy-text="' + esc(s.upiId) + '">Copy</button></p>' +
      '<p><a class="btn alt" href="' + esc(upi) + '">Open in a UPI app (phone)</a></p></div>' : (s.supportQr ? '<div class="upi"><img class="qr" src="' + imgUrl(s.supportQr) + '" alt="Payment QR code" width="220" height="220"></div>' : '')) +
    '</div><p class="muted small">Contributions are voluntary and do not influence our reporting.</p></article>';
  return layout({ ...ctx.page, body: withSide(body, ctx), path: '/support', title: s.supportTitle });
}

function staticPage(ctx, title, markup, path) {
  const body = '<article class="story plain"><header class="story-head"><h1>' + esc(title) + '</h1></header><div class="prose">' + Markup.render(markup) + '</div></article>';
  return layout({ ...ctx.page, body: withSide(body, ctx), path, title });
}

function notFoundPage(ctx) {
  const body = '<div class="empty"><h1>That page could not be found</h1><p>The story may have moved or been removed.</p><p><a class="btn" href="/">Go to the front page</a> <a class="btn alt" href="/search">Search</a></p></div>';
  return layout({ ...ctx.page, body, title: 'Page not found', noindex: true, path: '/' });
}

module.exports = { supportPage, supportOn, LOOK_DEFAULT, DEFAULTS, homePage, articlePage, categoryPage, searchPage, staticPage, notFoundPage, esc, fmtDate };
