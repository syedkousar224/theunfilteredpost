// Reads a WordPress export file (Tools > Export > Posts) and turns posts into our article format.
const decode = (s) => String(s)
  .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const cdata = (s) => { const m = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(s); return m ? m[1] : decode(s); };
const tag = (block, name) => { const m = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>').exec(block); return m ? cdata(m[1]) : ''; };

function htmlToMarkup(html) {
  let s = String(html).replace(/\r/g, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<iframe[^>]*src=["']([^"']+)["'][^>]*>[\s\S]*?<\/iframe>/gi, (m, u) => '\n\n@[video](' + (u.startsWith('//') ? 'https:' + u : u) + ')\n\n');
  s = s.replace(/<img[^>]*?src=["'](https:[^"']+)["'][^>]*?>/gi, (m, u) => { const alt = /alt=["']([^"']*)["']/i.exec(m); return '\n\n![' + (alt ? decode(alt[1]).replace(/[\]\n]/g, ' ') : '') + '](' + u.replace(/\s/g, '%20') + ')\n\n'; });
  s = s.replace(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi, '\n\n## $1\n\n').replace(/<h[3-6][^>]*>([\s\S]*?)<\/h[3-6]>/gi, '\n\n### $1\n\n');
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (m, inner) => '\n\n> ' + inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() + '\n\n');
  s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1\n').replace(/<\/?(ul|ol)[^>]*>/gi, '\n\n');
  s = s.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**').replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '*$2*');
  s = s.replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (m, u, t) => (/^https?:/i.test(u) ? '[' + t.replace(/<[^>]+>/g, '').replace(/[\[\]]/g, '') + '](' + u + ')' : t));
  s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<p[^>]*>/gi, '');
  s = s.replace(/<[^>]+>/g, '');
  s = decode(s).replace(/\[caption[^\]]*\]|\[\/caption\]/g, '');
  return s.split('\n').map((l) => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function parse(xmlText) {
  const items = xmlText.split('<item>').slice(1).map((c) => c.split('</item>')[0]);
  const out = [];
  for (const it of items) {
    if (tag(it, 'wp:post_type') !== 'post') continue;
    const status = tag(it, 'wp:status');
    if (status !== 'publish' && status !== 'draft') continue;
    const cats = [];
    const re = /<category\s+domain="category"\s+nicename="([^"]*)"[^>]*>([\s\S]*?)<\/category>/g;
    let m;
    while ((m = re.exec(it))) cats.push({ slug: decode(m[1]), name: cdata(m[2]) });
    const gmt = tag(it, 'wp:post_date_gmt');
    const date = gmt && !gmt.startsWith('0000') ? new Date(gmt.replace(' ', 'T') + 'Z') : new Date(tag(it, 'pubDate') || Date.now());
    const body = htmlToMarkup(tag(it, 'content:encoded'));
    const excerpt = htmlToMarkup(tag(it, 'excerpt:encoded')).replace(/\s+/g, ' ');
    out.push({
      title: decode(tag(it, 'title')).trim() || 'Untitled',
      slug: tag(it, 'wp:post_name'),
      body, summary: excerpt.slice(0, 300),
      author: tag(it, 'dc:creator'),
      status: status === 'publish' ? 'published' : 'draft',
      date: isNaN(date) ? new Date() : date,
      category: cats[0] || null,
    });
  }
  return out;
}
module.exports = { parse, htmlToMarkup };
