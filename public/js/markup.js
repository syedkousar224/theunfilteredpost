// Turns the simple article markup into safe HTML. Used by the server (pages) and the admin editor (preview).
//   blank line = new paragraph          ## Heading   ### Subheading
//   > quote                             - list item (one per line)
//   ![caption](/img/ID)  image          @[video](https://youtu.be/ID)  video
//   **bold**  *italic*  [text](https://link)  {red|coloured words}  {hl|highlighted words}
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Markup = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function safeUrl(u) {
    u = String(u).trim();
    if (/^(https?:\/\/|mailto:)/i.test(u) || u.startsWith('/')) {
      if (u.startsWith('//')) return '';
      return u;
    }
    return '';
  }
  function safeImg(u) {
    u = String(u).trim();
    if (/^\/img\/[a-f0-9]{8,32}$/i.test(u) || /^https:\/\//i.test(u)) return u;
    return '';
  }

  function inline(text) {
    let s = esc(text);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const href = safeUrl(url.replace(/&amp;/g, '&'));
      if (!href) return label;
      const external = /^https?:/i.test(href);
      return '<a href="' + esc(href) + '"' + (external ? ' rel="noopener nofollow" target="_blank"' : '') + '>' + label + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    // {red|some words} colours text, {hl|some words} highlights it. Only these fixed names work.
    s = s.replace(/\{(red|orange|green|blue|purple|grey|hl)\|([^{}]+)\}/g, '<span class="tc-$1">$2</span>');
    return s;
  }

  function videoEmbed(url) {
    let m = /(?:youtube\.com\/watch\?(?:[^ ]*&)?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/.exec(url);
    if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1];
    m = /vimeo\.com\/(?:video\/)?(\d{6,12})/.exec(url);
    if (m) return 'https://player.vimeo.com/video/' + m[1];
    return '';
  }

  function render(src) {
    const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let para = [];
    let list = [];
    const flushPara = () => { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } };
    const flushList = () => { if (list.length) { out.push('<ul>' + list.map((i) => '<li>' + inline(i) + '</li>').join('') + '</ul>'); list = []; } };

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) { flushPara(); flushList(); continue; }
      let m;
      if ((m = /^(#{2,3})\s+(.+)$/.exec(line))) {
        flushPara(); flushList();
        const tag = m[1].length === 2 ? 'h2' : 'h3';
        out.push('<' + tag + '>' + inline(m[2]) + '</' + tag + '>');
      } else if ((m = /^>\s?(.*)$/.exec(line))) {
        flushPara(); flushList();
        out.push('<blockquote><p>' + inline(m[1]) + '</p></blockquote>');
      } else if ((m = /^[-*]\s+(.+)$/.exec(line))) {
        flushPara();
        list.push(m[1]);
      } else if ((m = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(line))) {
        flushPara(); flushList();
        const src2 = safeImg(m[2]);
        if (src2) out.push('<figure><img src="' + esc(src2) + '" alt="' + esc(m[1]) + '" loading="lazy">' + (m[1] ? '<figcaption>' + esc(m[1]) + '</figcaption>' : '') + '</figure>');
      } else if ((m = /^@\[video\]\(([^)\s]+)\)$/.exec(line))) {
        flushPara(); flushList();
        const embed = videoEmbed(m[1]);
        if (embed) out.push('<div class="video"><iframe src="' + esc(embed) + '" title="Video" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>');
      } else {
        flushList();
        para.push(line);
      }
    }
    flushPara(); flushList();
    return out.join('\n');
  }

  // Plain text of an article (for descriptions, read time, search).
  function plain(src) {
    return String(src || '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/@\[video\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\{(?:red|orange|green|blue|purple|grey|hl)\|([^{}]+)\}/g, '$1')
      .replace(/^(#{2,3}\s+|>\s?|[-*]\s+)/gm, '')
      .replace(/[*_]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  return { render, plain, esc };
});
