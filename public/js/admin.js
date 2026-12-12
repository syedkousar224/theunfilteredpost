(function () {
  'use strict';
  var app = document.getElementById('app');
  var me = null, counts = { pending: 0 };

  // ---------- helpers ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    for (var k in (attrs || {})) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  var tt;
  function toast(msg, bad) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(tt); tt = setTimeout(function () { t.className = ''; }, 3200);
  }
  function api(method, url, body) {
    var opt = { method: method, headers: {}, credentials: 'same-origin' };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'Something went wrong.'); e.status = r.status; throw e; }
        return j;
      });
    });
  }
  function fail(e) { if (e.status === 401) { me = null; render(); } toast(e.message, true); }
  function when(d) { return d ? new Date(d).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
  function ask(msg) { return window.confirm(msg); }

  // ---------- shell ----------
  var page = location.hash.slice(1) || 'dashboard';
  function go(p) { location.hash = p; }
  window.addEventListener('hashchange', function () { page = location.hash.slice(1) || 'dashboard'; render(); });

  function render() {
    clear(app);
    if (!me) return login();
    var parts = page.split('/');
    var view = parts[0];
    var main = h('div', { class: 'main' });
    var nav = [['dashboard', 'Dashboard'], ['articles', 'Stories'], ['edit', 'New story'], ['comments', 'Comments'], ['categories', 'Sections']];
    if (me.role === 'admin') nav.push(['subscribers', 'Newsletter'], ['team', 'Team'], ['settings', 'Settings'], ['import', 'Import']);
    var cur = view === 'edit' && parts[1] ? 'articles' : view;
    app.appendChild(h('div', { class: 'shell' },
      h('nav', { class: 'side', 'aria-label': 'Newsroom' },
        h('div', { class: 'brand' }, 'The Unfiltered Post', h('small', { text: 'Newsroom' })),
        nav.map(function (n) {
          return h('button', { class: 'nav' + (n[0] === cur ? ' on' : ''), onclick: function () { go(n[0]); } }, n[1], n[0] === 'comments' && counts.pending ? h('span', { class: 'badge', text: String(counts.pending) }) : null);
        }),
        h('a', { class: 'btn ghost', href: '/', target: '_blank', rel: 'noopener', style: 'margin:10px 4px 0' }, 'View site'),
        h('div', { class: 'who' }, me.name + ' (' + me.role + ')', h('button', { onclick: function () { go('password'); } }, 'Change password'), h('button', { onclick: logout }, 'Sign out'))),
      main));
    var fn = { dashboard: dashboard, articles: articles, edit: editor, comments: comments, categories: categories, subscribers: subscribers, team: team, settings: settings, 'import': importer, password: password }[view] || dashboard;
    fn(main, parts[1]);
    api('GET', '/api/admin/comments?status=pending').then(function (j) { counts.pending = j.items.length; var b = app.querySelector('.badge'); if (!b && j.items.length) { var btn = Array.prototype.find.call(app.querySelectorAll('button.nav'), function (x) { return x.firstChild.textContent === 'Comments'; }); if (btn) btn.appendChild(h('span', { class: 'badge', text: String(j.items.length) })); } else if (b && !j.items.length) b.remove(); else if (b) b.textContent = j.items.length; }).catch(function () {});
  }
  function logout() { api('POST', '/api/logout', {}).then(function () { me = null; render(); }); }

  // ---------- login ----------
  function login() {
    var err = h('p', { class: 'err', role: 'alert' });
    var form = h('form', { onsubmit: function (e) {
      e.preventDefault();
      api('POST', '/api/login', { email: form.email.value, password: form.password.value }).then(function (j) { me = j.user; render(); }).catch(function (x) { err.textContent = x.message; });
    } },
      h('label', { for: 'email' }, 'Email'), h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'username', required: true }),
      h('label', { for: 'password' }, 'Password'), h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password', required: true }),
      h('p', null, h('button', { type: 'submit' }, 'Sign in')), err);
    app.appendChild(h('div', { class: 'login' }, h('h1', { text: 'Newsroom sign in' }), h('p', { class: 'muted' }, 'The Unfiltered Post'), form));
  }

  // ---------- dashboard ----------
  function dashboard(main) {
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Dashboard' }), h('button', { onclick: function () { go('edit'); } }, 'Write a story')));
    var box = h('div'); main.appendChild(box);
    api('GET', '/api/stats').then(function (s) {
      box.appendChild(h('div', { class: 'stats' },
        [['Published', s.published], ['Drafts', s.drafts], ['Comments waiting', s.pending], ['Subscribers', s.subscribers]].map(function (x) { return h('div', { class: 'stat' }, h('b', { text: String(x[1]) }), x[0]); })));
      box.appendChild(h('div', { class: 'card' }, h('h2', { text: 'Most read' }), s.top.length ? h('table', null, s.top.map(function (a) { return h('tr', null, h('td', null, h('a', { href: '#edit/' + a._id }, a.title)), h('td', { class: 'act', text: (a.views || 0) + ' views' })); })) : h('p', { class: 'muted', text: 'Nothing published yet.' })));
    }).catch(fail);
  }

  // ---------- story list ----------
  function articles(main) {
    var filter = 'all', q = '';
    var tbody = h('tbody');
    function load() {
      api('GET', '/api/articles?status=' + (filter === 'all' ? '' : filter) + '&q=' + encodeURIComponent(q)).then(function (j) {
        clear(tbody);
        if (!j.items.length) tbody.appendChild(h('tr', null, h('td', { colspan: 4, class: 'muted' }, 'No stories found.')));
        j.items.forEach(function (a) {
          tbody.appendChild(h('tr', null,
            h('td', null, h('a', { href: '#edit/' + a._id, text: a.title }), h('div', { class: 'muted small' }, a.status === 'published' ? 'Published ' + when(a.publishedAt) : 'Edited ' + when(a.updatedAt))),
            h('td', null, h('span', { class: 'tag ' + (a.status === 'published' ? 'pub' : '') }, a.status === 'published' ? (new Date(a.publishedAt) > new Date() ? 'Scheduled' : 'Live') : 'Draft'), a.featured ? h('span', { class: 'tag mark' }, 'Top story') : null, a.breaking ? h('span', { class: 'tag mark' }, 'Breaking') : null),
            h('td', { text: String(a.views || 0) }),
            h('td', { class: 'act' },
              h('a', { class: 'btn ghost', href: '/article/' + a.slug, target: '_blank', rel: 'noopener' }, a.status === 'published' ? 'View' : 'Preview'),
              h('button', { class: 'danger', onclick: function () { if (ask('Delete "' + a.title + '"? This cannot be undone.')) api('DELETE', '/api/articles/' + a._id).then(function () { toast('Deleted'); load(); }).catch(fail); } }, 'Delete'))));
        });
      }).catch(fail);
    }
    var sel = h('select', { 'aria-label': 'Filter', onchange: function () { filter = sel.value; load(); } }, [['all', 'All stories'], ['published', 'Published'], ['draft', 'Drafts']].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
    var search = h('input', { type: 'text', placeholder: 'Search headlines', 'aria-label': 'Search headlines', oninput: function () { q = search.value; clearTimeout(search.t); search.t = setTimeout(load, 250); } });
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Stories' }), h('button', { onclick: function () { go('edit'); } }, 'New story')));
    main.appendChild(h('div', { class: 'card' }, h('div', { class: 'row2' }, sel, search), h('table', { style: 'margin-top:12px' }, h('thead', null, h('tr', null, h('th', null, 'Headline'), h('th', null, 'Status'), h('th', null, 'Views'), h('th'))), tbody)));
    load();
  }

  // ---------- editor ----------
  function resizeImage(file, max) {
    // Read the file as a data: address (the site's security rules block blob: addresses).
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error('That file could not be read. Try another photo.')); };
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var s = Math.min(1, max / Math.max(img.width, img.height));
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
          var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = function () { reject(new Error('This photo format is not supported by your browser (iPhone HEIC photos need to be saved as JPG first). Try a JPG or PNG.')); };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function upload(file) {
    return resizeImage(file, 1600).then(function (data) { return api('POST', '/api/upload', { data: data, name: file.name }); });
  }
  function pickFile(cb) {
    var inp = h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: function () { if (inp.files[0]) cb(inp.files[0]); inp.remove(); } });
    document.body.appendChild(inp); inp.click();
  }
  function localInput(d) { var x = new Date(d || Date.now()); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); }

  // A proper pop-up form (replaces the browser's plain prompt boxes).
  function modal(title, fields, okText) {
    return new Promise(function (resolve) {
      var dlg = h('dialog', { class: 'modal' });
      var form = h('form', { method: 'dialog' });
      var inputs = {}, done = false;
      form.appendChild(h('h2', { text: title }));
      fields.forEach(function (f, i) {
        var inp = h('input', { type: f.type || 'text', id: 'mf' + i, placeholder: f.placeholder || '', value: f.value || '' });
        inputs[f.name] = inp;
        form.appendChild(h('label', { for: 'mf' + i }, f.label));
        form.appendChild(inp);
        if (f.help) form.appendChild(h('p', { class: 'muted small', text: f.help }));
      });
      form.appendChild(h('div', { class: 'modal-actions' },
        h('button', { type: 'button', class: 'ghost', onclick: function () { dlg.close(); } }, 'Cancel'),
        h('button', { type: 'submit' }, okText || 'OK')));
      form.addEventListener('submit', function (e) {
        e.preventDefault(); done = true;
        var v = {}; for (var k in inputs) v[k] = inputs[k].value.trim();
        dlg.close(); resolve(v);
      });
      dlg.addEventListener('close', function () { dlg.remove(); if (!done) resolve(null); });
      dlg.appendChild(form); document.body.appendChild(dlg); dlg.showModal();
      var first = form.querySelector('input'); if (first) first.focus();
    });
  }

  var LOOK = { hc: '', sc: '', bc: '', hs: 'normal', ss: 'normal', bs: 'normal', bf: 'serif', cm: 'wide', ha: 'left' };
  var PALETTE = [['red', 'Red'], ['orange', 'Orange'], ['green', 'Green'], ['blue', 'Blue'], ['purple', 'Purple'], ['grey', 'Grey']];

  // How readable is a colour on the site's light (#ffffff) and dark (#0f1318) pages?
  function lum(hex) {
    var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(hex, bgHex) { var a = lum(hex), b = lum(bgHex); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }
  function readNote(hex) {
    var bad = [];
    if (contrast(hex, '#ffffff') < 3) bad.push('light mode');
    if (contrast(hex, '#0f1318') < 3) bad.push('dark mode');
    return bad.length ? 'Hard to read in ' + bad.join(' and ') + '. Pick a stronger colour.' : '';
  }

  function editor(main, id) {
    var art = { title: '', summary: '', body: '', author: me.name, category: '', cover: '', coverCaption: '', status: 'draft', featured: false, breaking: false, slug: '', publishedAt: null, look: {} };
    var cats = [];
    Promise.all([api('GET', '/api/categories'), id ? api('GET', '/api/articles/' + id) : Promise.resolve(null)]).then(function (r) {
      cats = r[0].items; if (r[1]) art = r[1].article;
      art.look = Object.assign({}, LOOK, art.look || {});
      build();
    }).catch(fail);

    function build() {
      clear(main);
      var L = art.look, dirty = false, tab = 'write', dateTouched = false;
      var vis = art.status === 'published' ? 'live' : 'draft';

      // ----- fields -----
      var title = h('input', { type: 'text', id: 'title', class: 'headline', maxlength: 200, value: art.title, placeholder: 'Write the headline' });
      var titleCount = h('span', { class: 'count' });
      var summary = h('textarea', { id: 'summary', rows: 2, maxlength: 300, placeholder: 'One or two sentences that sum up the story' }); summary.value = art.summary;
      var summaryCount = h('span', { class: 'count' });
      var body = h('textarea', { id: 'body', placeholder: 'Write the story here. Leave a blank line between paragraphs.' }); body.value = art.body;
      var preview = h('div', { class: 'pv', hidden: true });
      var category = h('select', { id: 'category' }, h('option', { value: '' }, 'Choose a section'), cats.map(function (c) { return h('option', { value: c._id }, c.name); })); category.value = art.category || '';
      var author = h('input', { type: 'text', id: 'author', maxlength: 80, value: art.author });
      var slug = h('input', { type: 'text', id: 'slug', value: art.slug || '', placeholder: 'made from the headline' });
      var featured = h('input', { type: 'checkbox', id: 'featured' }); featured.checked = !!art.featured;
      var breaking = h('input', { type: 'checkbox', id: 'breaking' }); breaking.checked = !!art.breaking;
      var caption = h('input', { type: 'text', id: 'caption', maxlength: 200, value: art.coverCaption || '', placeholder: 'For example: Snow in Gulmarg. Photo: Name' });
      var date = h('input', { type: 'datetime-local', id: 'date', value: localInput(art.publishedAt) });
      var dateBox = h('div');
      var chip = h('span', { class: 'chip' });
      var dirtyNote = h('span', { class: 'muted small', style: 'margin-right:10px' });
      var saveBtns = [];

      function statusText() {
        if (!art._id) return 'New story';
        if (art.status !== 'published') return 'Draft';
        return new Date(art.publishedAt) > new Date() ? 'Scheduled' : 'Live';
      }
      function primaryLabel() {
        if (vis === 'draft') return 'Save draft';
        var future = date.value && new Date(date.value) > new Date() && (dateTouched || !art._id || art.status !== 'published');
        if (future) return 'Schedule story';
        return art.status === 'published' ? 'Save changes' : 'Publish now';
      }
      function updateBar() {
        chip.textContent = statusText(); chip.className = 'chip ' + statusText().toLowerCase().replace(' ', '-');
        dirtyNote.textContent = dirty ? 'Unsaved changes' : '';
        saveBtns.forEach(function (b) { b.textContent = primaryLabel(); });
        dateBox.hidden = vis !== 'live';
        titleCount.textContent = title.value.length + ' / 200' + (title.value.length > 90 ? ' - long headlines get cut off on Google' : '');
        summaryCount.textContent = summary.value.length + ' / 300';
      }
      function mark() { if (!dirty) { dirty = true; window.onbeforeunload = function () { return 'You have unsaved changes.'; }; } updateBar(); if (tab === 'preview') drawPreview(); }
      [title, summary, body, category, author, slug, featured, breaking, caption].forEach(function (el) { el.addEventListener('input', mark); el.addEventListener('change', mark); });
      date.addEventListener('input', function () { dateTouched = true; mark(); });

      // ----- toolbar -----
      function afterEdit() { body.focus(); mark(); }
      function wrap(before, after, ph) {
        var s0 = body.selectionStart, e0 = body.selectionEnd, v = body.value, sel = v.slice(s0, e0) || ph || 'text';
        body.value = v.slice(0, s0) + before + sel + after + v.slice(e0);
        body.selectionStart = s0 + before.length; body.selectionEnd = s0 + before.length + sel.length; afterEdit();
      }
      function lineStart(prefix) {
        var s0 = body.selectionStart, v = body.value, ls = v.lastIndexOf('\n', s0 - 1) + 1;
        body.value = v.slice(0, ls) + prefix + v.slice(ls); body.selectionStart = body.selectionEnd = s0 + prefix.length; afterEdit();
      }
      function insertBlock(text) {
        var s0 = body.selectionStart, v = body.value;
        var pre = s0 > 0 && v.slice(s0 - 2, s0) !== '\n\n' ? (v[s0 - 1] === '\n' ? '\n' : '\n\n') : '';
        body.value = v.slice(0, s0) + pre + text + '\n\n' + v.slice(s0); afterEdit();
      }
      function tb(label, tip, fn, cls) { return h('button', { type: 'button', class: 'tb ' + (cls || ''), title: tip, 'aria-label': tip, onclick: fn }, label); }
      var colorSel = h('select', { class: 'tb', title: 'Colour the selected words', 'aria-label': 'Colour the selected words', onchange: function () { if (colorSel.value) wrap('{' + colorSel.value + '|', '}'); colorSel.selectedIndex = 0; } },
        h('option', { value: '' }, 'Text colour'), PALETTE.map(function (c) { return h('option', { value: c[0] }, c[1]); }));
      var tools = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'Formatting' },
        h('div', { class: 'tgroup' }, h('span', { class: 'tlabel', text: 'Text' }),
          tb('Heading', 'Big heading for a new part of the story', function () { lineStart('## '); }),
          tb('Subheading', 'Smaller heading', function () { lineStart('### '); }),
          tb('Bold', 'Make the selected words bold (Ctrl+B)', function () { wrap('**', '**'); }, 'b'),
          tb('Italic', 'Make the selected words italic (Ctrl+I)', function () { wrap('*', '*'); }, 'i')),
        h('div', { class: 'tgroup' }, h('span', { class: 'tlabel', text: 'Colour' }), colorSel,
          tb('Highlight', 'Highlight the selected words in yellow', function () { wrap('{hl|', '}'); })),
        h('div', { class: 'tgroup' }, h('span', { class: 'tlabel', text: 'Blocks' }),
          tb('Quote', 'Turn this line into a pull quote', function () { lineStart('> '); }),
          tb('Bullet list', 'Start a bullet list: one point per line', function () { lineStart('- '); }),
          tb('Link', 'Make the selected words a link', function () {
            var hasSel = body.selectionStart !== body.selectionEnd;
            var fields = (hasSel ? [] : [{ name: 'text', label: 'Words to show', placeholder: 'full statement' }]).concat([{ name: 'url', label: 'Web address', placeholder: 'https://example.com/page' }]);
            modal('Add a link', fields, 'Add link').then(function (v) {
              if (!v || !v.url) return;
              if (!/^https?:\/\//i.test(v.url)) return toast('The address must start with https://', true);
              if (hasSel) wrap('[', '](' + v.url + ')'); else insertInline('[' + (v.text || v.url) + '](' + v.url + ')');
            });
          })),
        h('div', { class: 'tgroup' }, h('span', { class: 'tlabel', text: 'Media' }),
          tb('Photo', 'Upload a photo and place it in the story', function () {
            pickFile(function (f) {
              toast('Uploading the photo...');
              upload(f).then(function (r) {
                modal('Photo caption', [{ name: 'caption', label: 'Caption (optional)', placeholder: 'Rain in Srinagar. Photo: Name', help: 'Shown under the photo. A credit is good practice.' }], 'Add photo').then(function (v) {
                  if (v) { insertBlock('![' + v.caption.replace(/[\]\n]/g, ' ') + '](' + r.url + ')'); toast('Photo added'); }
                });
              }).catch(fail);
            });
          }),
          tb('Video', 'Embed a YouTube or Vimeo video', function () {
            modal('Add a video', [{ name: 'url', label: 'YouTube or Vimeo link', placeholder: 'https://www.youtube.com/watch?v=...', help: 'Paste the link from the video page. The video plays inside the story.' }], 'Add video').then(function (v) {
              if (!v || !v.url) return;
              if (!/(youtube\.com|youtu\.be|vimeo\.com)\//i.test(v.url)) return toast('Only YouTube and Vimeo links work.', true);
              insertBlock('@[video](' + v.url + ')');
            });
          })));
      function insertInline(text) { var s0 = body.selectionStart, v = body.value; body.value = v.slice(0, s0) + text + v.slice(s0); afterEdit(); }
      body.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); wrap('**', '**'); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); wrap('*', '*'); }
      });

      // ----- tabs and preview -----
      var tabWrite = h('button', { type: 'button', role: 'tab', class: 'tab on', onclick: function () { setTab('write'); } }, 'Write');
      var tabPrev = h('button', { type: 'button', role: 'tab', class: 'tab', onclick: function () { setTab('preview'); } }, 'Preview');
      function setTab(t) {
        tab = t; tools.hidden = body.hidden = t !== 'write'; preview.hidden = t !== 'preview';
        tabWrite.className = 'tab' + (t === 'write' ? ' on' : ''); tabPrev.className = 'tab' + (t === 'preview' ? ' on' : '');
        if (t === 'preview') drawPreview();
      }
      function drawPreview() {
        clear(preview);
        preview.className = 'pv hs-' + L.hs + ' ss-' + L.ss + ' bs-' + L.bs + ' bf-' + L.bf + ' ha-' + L.ha;
        var h1 = h('h1', { text: title.value || 'Your headline appears here' }); if (L.hc) h1.style.color = L.hc;
        var dek = summary.value ? h('p', { class: 'pv-dek', text: summary.value }) : null; if (dek && L.sc) dek.style.color = L.sc;
        var by = h('p', { class: 'pv-by', text: (author.value || 'Byline') + ' - ' + new Date().toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) });
        var fig = art.cover && L.cm !== 'hide' ? h('figure', { class: 'pv-cover' + (L.cm === 'full' ? ' full' : '') }, h('img', { src: '/img/' + art.cover, alt: '' }), caption.value ? h('figcaption', { text: caption.value }) : null) : null;
        var bd = h('div', { class: 'pv-body' }); bd.innerHTML = window.Markup.render(body.value) || '<p class="muted">The story is empty.</p>'; if (L.bc) bd.style.color = L.bc;
                add(preview, [h1, dek, by, fig, bd]);
      }

      // ----- cover photo -----
      var coverBox = h('div', { class: 'cover-box' });
      function drawCover() {
        clear(coverBox);
        if (art.cover) coverBox.appendChild(h('img', { src: '/img/' + art.cover, alt: 'Current cover photo' }));
        
        coverBox.appendChild(h('button', { type: 'button', class: 'ghost', onclick: function () {
          pickFile(function (f) { toast('Uploading the photo...'); upload(f).then(function (r) { art.cover = r.id; drawCover(); mark(); toast('Cover photo added'); }).catch(fail); });
        } }, art.cover ? 'Replace photo' : 'Add cover photo'));
        if (art.cover) coverBox.appendChild(h('button', { type: 'button', class: 'ghost', style: 'margin-left:6px', onclick: function () { art.cover = ''; drawCover(); mark(); } }, 'Remove'));
      }
      drawCover();

      // ----- text style bar (above the headline) -----
      var warnLine = h('p', { class: 'stylewarn' });
      var swatches = [];
      function refreshWarn() {
        var names = { hc: 'headline', sc: 'summary', bc: 'story text' }, bad = [];
        swatches.forEach(function (sw) { var w = L[sw.key] ? readNote(L[sw.key]) : ''; sw.box.className = 'swatch' + (w ? ' bad' : ''); sw.box.title = w || ''; if (w) bad.push(names[sw.key]); });
        warnLine.textContent = bad.length ? 'Hard to read on the light or dark site: ' + bad.join(', ') + '. Choose a stronger colour.' : '';
      }
      function swatch(key, label) {
        var inp = h('input', { type: 'color', value: L[key] || '#000000', title: label + ' colour', 'aria-label': label + ' colour' });
        var x = h('button', { type: 'button', class: 'x', title: 'Back to the default colour', 'aria-label': 'Reset ' + label + ' colour', onclick: function () { L[key] = ''; paint(); mark(); } }, '×');
        var box = h('span', { class: 'swatch' }, h('label', { class: 'mini' }, 'Colour'), inp, x);
        function paint() { inp.className = L[key] ? '' : 'unset'; x.hidden = !L[key]; if (!L[key]) inp.value = '#000000'; refreshWarn(); }
        inp.addEventListener('input', function () { L[key] = inp.value; paint(); mark(); });
        swatches.push({ key: key, box: box });
        setTimeout(paint, 0);
        return box;
      }
      function sel(key, label, opts) {
        var el = h('select', { 'aria-label': label, title: label }, opts.map(function (o) { return h('option', { value: o[0] }, o[1]); }));
        el.value = L[key]; el.addEventListener('change', function () { L[key] = el.value; mark(); });
        return h('label', { class: 'mini' }, label, el);
      }
      var SIZES3 = [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']];
      var styleBar = h('div', { class: 'stylebar', role: 'group', 'aria-label': 'Text style' },
        h('div', { class: 'sgroup' }, h('b', { text: 'Headline' }), swatch('hc', 'Headline'), sel('hs', 'Size', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']]), sel('ha', 'Align', [['left', 'Left'], ['center', 'Centre']])),
        h('div', { class: 'sgroup' }, h('b', { text: 'Summary' }), swatch('sc', 'Summary'), sel('ss', 'Size', SIZES3)),
        h('div', { class: 'sgroup' }, h('b', { text: 'Story' }), swatch('bc', 'Story'), sel('bs', 'Size', SIZES3), sel('bf', 'Font', [['serif', 'Serif'], ['sans', 'Sans']])),
        warnLine);

      var coverMode = h('select', { id: 's-cm' }, [['wide', 'Wide (cropped)'], ['full', 'Full photo'], ['hide', 'Hide']].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
      coverMode.value = L.cm; coverMode.addEventListener('change', function () { L.cm = coverMode.value; mark(); });

      // ----- publishing -----
      function radio(value, label, help) {
        var r = h('input', { type: 'radio', name: 'vis', value: value }); r.checked = vis === value;
        r.addEventListener('change', function () { vis = value; mark(); });
        return h('label', { class: 'opt' }, r, h('span', null, h('b', { text: label }), h('span', { class: 'muted small', style: 'display:block', text: help })));
      }
      dateBox.appendChild(h('label', { for: 'date' }, 'Publish date and time'));
      dateBox.appendChild(date);
      dateBox.appendChild(h('p', { class: 'muted small', text: 'A later time schedules the story.' }));

      function save() {
        if (!title.value.trim()) { title.focus(); return toast('Write a headline first.', true); }
        var live = vis === 'live';
        var data = { title: title.value, summary: summary.value, body: body.value, author: author.value, category: category.value, cover: art.cover, coverCaption: caption.value, status: live ? 'published' : 'draft', featured: featured.checked, breaking: breaking.checked, slug: slug.value, look: L,
          publishedAt: live ? (dateTouched && date.value ? new Date(date.value).toISOString() : (art.publishedAt || null)) : null };
        saveBtns.forEach(function (b) { b.disabled = true; });
        var req = art._id ? api('PUT', '/api/articles/' + art._id, data) : api('POST', '/api/articles', data);
        return req.then(function (j) {
          var wasNew = !art._id, wasLive = art.status === 'published';
          art = j.article; art.look = Object.assign({}, LOOK, art.look || {});
          dirty = false; window.onbeforeunload = null;
          toast(art.status !== 'published' ? 'Draft saved' : (new Date(art.publishedAt) > new Date() ? 'Scheduled' : (wasLive ? 'Changes saved' : 'Published')));
          if (wasNew) history.replaceState(null, '', '#edit/' + art._id);
          page = 'edit/' + art._id; build();
        }).catch(function (e) { saveBtns.forEach(function (b) { b.disabled = false; }); fail(e); });
      }
      function saveButton() { var b = h('button', { type: 'button', class: 'primary', onclick: save }); saveBtns.push(b); return b; }
      document.onkeydown = function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && document.getElementById('title')) { e.preventDefault(); save(); } };

      // ----- page -----
      main.appendChild(h('div', { class: 'bar' },
        h('div', null, h('a', { href: '#articles', class: 'back' }, 'All stories'), h('h1', null, art._id ? 'Edit story ' : 'New story ', chip)),
        h('div', { class: 'bar-actions' }, dirtyNote,
          art._id ? h('a', { class: 'btn ghost', href: '/article/' + art.slug, target: '_blank', rel: 'noopener' }, art.status === 'published' ? 'View on site' : 'Preview on site') : null,
          saveButton())));
      main.appendChild(h('div', { class: 'editor' },
        h('div', { class: 'edit-main' }, h('div', { class: 'card' },
          styleBar,
          h('div', { class: 'lbl' }, h('label', { for: 'title' }, 'Headline'), titleCount),
          title,
          h('div', { class: 'lbl' }, h('label', { for: 'summary' }, 'Summary'), summaryCount),
          summary,
          h('div', { class: 'lbl' }, h('label', { for: 'body' }, 'Story'), h('div', { class: 'tabs', role: 'tablist' }, tabWrite, tabPrev)),
          tools, body, preview,
          h('details', { class: 'howto' }, h('summary', null, 'Formatting help'),
            h('ul', null,
              h('li', null, 'Blank line = new paragraph.'),
              h('li', null, 'Select words, then press a toolbar button.'),
              h('li', null, 'Typed codes: ', h('code', { text: '{red|words}' }), ' ', h('code', { text: '{hl|words}' }), ' ', h('code', { text: '**bold**' }), ' ', h('code', { text: '*italic*' })))))),
        h('div', { class: 'edit-side' },
          h('div', { class: 'card' }, h('h3', { text: 'Publish' }),
            radio('draft', 'Draft', 'Only your team sees it'),
            radio('live', 'Live', 'Everyone can read it'),
            dateBox, h('p', null, saveButton())),
          h('div', { class: 'card' }, h('h3', { text: 'Details' }),
            h('label', { for: 'category' }, 'Section'), category,
            h('label', { for: 'author' }, 'Byline'), author,
            h('label', { for: 'slug' }, 'Web address'), h('div', { class: 'slugrow' }, h('span', { class: 'muted small', text: '/article/' }), slug)),
          h('div', { class: 'card' }, h('h3', { text: 'Cover photo' }), coverBox,
            h('label', { for: 'caption' }, 'Caption and credit'), caption,
            h('label', { for: 's-cm' }, 'Show on story page'), coverMode),
          h('div', { class: 'card' }, h('h3', { text: 'Placement' }),
            h('label', { class: 'opt' }, featured, h('span', null, h('b', { text: 'Top story' }), h('span', { class: 'muted small', style: 'display:block', text: 'Big, at the top of the front page' }))),
            h('label', { class: 'opt' }, breaking, h('span', null, h('b', { text: 'Breaking news bar' }), h('span', { class: 'muted small', style: 'display:block', text: 'Headline moves in the bar under the menu' })))))));
      updateBar();
    }
  }

  // ---------- comments ----------
  function comments(main) {
    var list = h('div'), filter = 'pending';
    function load() {
      api('GET', '/api/admin/comments?status=' + filter).then(function (j) {
        clear(list);
        if (!j.items.length) list.appendChild(h('p', { class: 'muted', text: filter === 'pending' ? 'No comments are waiting.' : 'No comments yet.' }));
        j.items.forEach(function (c) {
          list.appendChild(h('div', { class: 'card' }, h('b', { text: c.name }), h('span', { class: 'muted small' }, ' on ' + (c.articleTitle || 'a story') + ' - ' + when(c.createdAt)), h('p', { style: 'white-space:pre-wrap;overflow-wrap:anywhere', text: c.text }),
            c.status === 'pending' ? h('button', { onclick: function () { api('PUT', '/api/comments/' + c._id, { status: 'approved' }).then(function () { toast('Approved'); load(); }).catch(fail); } }, 'Approve') : h('button', { class: 'ghost', onclick: function () { api('PUT', '/api/comments/' + c._id, { status: 'pending' }).then(function () { toast('Hidden'); load(); }).catch(fail); } }, 'Hide'),
            ' ', h('button', { class: 'danger', onclick: function () { if (ask('Delete this comment?')) api('DELETE', '/api/comments/' + c._id).then(function () { toast('Deleted'); load(); }).catch(fail); } }, 'Delete')));
        });
      }).catch(fail);
    }
    var sel = h('select', { 'aria-label': 'Filter', onchange: function () { filter = sel.value; load(); } }, h('option', { value: 'pending' }, 'Waiting for approval'), h('option', { value: 'approved' }, 'Approved'));
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Comments' }), sel)); main.appendChild(list); load();
  }

  // ---------- sections ----------
  function categories(main) {
    var list = h('div');
    function load() {
      api('GET', '/api/categories').then(function (j) {
        clear(list);
        j.items.forEach(function (c) {
          var name = h('input', { type: 'text', value: c.name, maxlength: 40, 'aria-label': 'Section name' });
          var order = h('input', { type: 'text', value: String(c.order || 0), style: 'width:70px', 'aria-label': 'Order' });
          list.appendChild(h('div', { class: 'card row2', style: 'grid-template-columns:1fr 80px auto' }, name, order, h('div', null,
            me.role === 'admin' ? [h('button', { onclick: function () { api('PUT', '/api/categories/' + c._id, { name: name.value, order: order.value }).then(function () { toast('Saved'); load(); }).catch(fail); } }, 'Save'), ' ',
              h('button', { class: 'danger', onclick: function () { if (ask('Delete the "' + c.name + '" section?')) api('DELETE', '/api/categories/' + c._id).then(function () { toast('Deleted'); load(); }).catch(fail); } }, 'Delete')] : null)));
        });
      }).catch(fail);
    }
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Sections' })));
    main.appendChild(h('p', { class: 'muted', text: 'Sections appear in the menu in this order (smaller numbers first).' }));
    if (me.role === 'admin') {
      var nm = h('input', { type: 'text', maxlength: 40, placeholder: 'New section name', 'aria-label': 'New section name' });
      main.appendChild(h('div', { class: 'card row2', style: 'grid-template-columns:1fr auto' }, nm, h('button', { onclick: function () { api('POST', '/api/categories', { name: nm.value }).then(function () { nm.value = ''; toast('Section added'); load(); }).catch(fail); } }, 'Add section')));
    }
    main.appendChild(list); load();
  }

  // ---------- newsletter ----------
  function subscribers(main) {
    var tbody = h('tbody');
    function load() {
      api('GET', '/api/subscribers').then(function (j) {
        clear(tbody);
        if (!j.items.length) tbody.appendChild(h('tr', null, h('td', { class: 'muted', colspan: 3 }, 'No subscribers yet.')));
        j.items.forEach(function (s) { tbody.appendChild(h('tr', null, h('td', { text: s.email }), h('td', { text: when(s.createdAt) }), h('td', { class: 'act' }, h('button', { class: 'danger', onclick: function () { if (ask('Remove ' + s.email + '?')) api('DELETE', '/api/subscribers/' + s._id).then(load).catch(fail); } }, 'Remove')))); });
      }).catch(fail);
    }
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Newsletter' }), h('a', { class: 'btn', href: '/api/subscribers.csv' }, 'Download list (CSV)')));
    main.appendChild(h('p', { class: 'muted', text: 'Download the list and paste the addresses into your email service (for example Brevo or Mailchimp) to send the newsletter.' }));
    main.appendChild(h('div', { class: 'card' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Email'), h('th', null, 'Joined'), h('th'))), tbody))); load();
  }

  // ---------- team ----------
  function team(main) {
    var tbody = h('tbody');
    function load() {
      api('GET', '/api/users').then(function (j) {
        clear(tbody);
        j.items.forEach(function (u) {
          tbody.appendChild(h('tr', null, h('td', null, h('b', { text: u.name }), h('div', { class: 'muted small', text: u.email })), h('td', null, u.role + (u.disabled ? ' (locked)' : '')),
            h('td', { class: 'act' }, u.id === me.id ? h('span', { class: 'muted', text: 'You' }) : [
              h('button', { class: 'ghost', onclick: function () { var p = window.prompt('New password for ' + u.name + ' (8+ characters)'); if (p) api('PUT', '/api/users/' + u.id, { password: p }).then(function () { toast('Password changed'); }).catch(fail); } }, 'Reset password'),
              h('button', { class: 'ghost', onclick: function () { api('PUT', '/api/users/' + u.id, { disabled: !u.disabled }).then(load).catch(fail); } }, u.disabled ? 'Unlock' : 'Lock'),
              h('button', { class: 'danger', onclick: function () { if (ask('Remove ' + u.name + '?')) api('DELETE', '/api/users/' + u.id).then(load).catch(fail); } }, 'Remove')])));
        });
      }).catch(fail);
    }
    var f = h('form', { class: 'card', onsubmit: function (e) {
      e.preventDefault();
      api('POST', '/api/users', { name: f.n.value, email: f.e.value, password: f.p.value, role: f.r.value }).then(function () { f.reset(); toast('Team member added'); load(); }).catch(fail);
    } }, h('h2', { text: 'Add a team member' }),
      h('div', { class: 'row2' }, h('div', null, h('label', { for: 'n' }, 'Name'), h('input', { type: 'text', id: 'n', name: 'n', required: true })), h('div', null, h('label', { for: 'e' }, 'Email'), h('input', { type: 'email', id: 'e', name: 'e', required: true }))),
      h('div', { class: 'row2' }, h('div', null, h('label', { for: 'p' }, 'Password (8+ characters)'), h('input', { type: 'password', id: 'p', name: 'p', required: true, autocomplete: 'new-password' })), h('div', null, h('label', { for: 'r' }, 'Role'), h('select', { id: 'r', name: 'r' }, h('option', { value: 'editor' }, 'Editor (writes and publishes stories)'), h('option', { value: 'admin' }, 'Admin (everything)')))),
      h('p', null, h('button', { type: 'submit' }, 'Add')));
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Team' }))); main.appendChild(f);
    main.appendChild(h('div', { class: 'card' }, h('table', null, h('tbody', null), tbody))); load();
  }

  // ---------- settings ----------
  function settings(main) {
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Settings' })));
    api('GET', '/api/settings').then(function (j) {
      var s = j.settings;
      var qr = s.supportQr || '';
      var qrBox = h('div');
      function drawQr() {
        clear(qrBox);
        if (qr) qrBox.appendChild(h('img', { src: '/img/' + qr, alt: 'QR code', style: 'width:140px;height:140px;background:#fff;padding:6px;border:1px solid var(--rule);display:block;margin-bottom:8px' }));
        qrBox.appendChild(h('button', { type: 'button', class: 'ghost', onclick: function () { pickFile(function (file) { toast('Uploading...'); upload(file).then(function (r) { qr = r.id; drawQr(); toast('QR code added. Press Save settings.'); }).catch(fail); }); } }, qr ? 'Replace QR code' : 'Upload QR code image'));
        if (qr) qrBox.appendChild(h('button', { type: 'button', class: 'ghost', style: 'margin-left:6px', onclick: function () { qr = ''; drawQr(); } }, 'Remove'));
      }
      drawQr();
      var f = h('form', { class: 'card', onsubmit: function (e) {
        e.preventDefault();
        api('PUT', '/api/settings', { siteName: f.siteName.value, tagline: f.tagline.value, about: f.about.value, contact: f.contact.value, privacy: f.privacy.value, moderateComments: f.mod.checked, gaId: f.gaId.value, supportOn: f.supportOn.checked, supportTitle: f.supportTitle.value, supportText: f.supportText.value, supportButton: f.supportButton.value, supportUrl: f.supportUrl.value, upiId: f.upiId.value, supportQr: qr }).then(function () { toast('Settings saved'); }).catch(fail);
      } },
        h('label', { for: 'siteName' }, 'Site name'), h('input', { type: 'text', id: 'siteName', name: 'siteName', value: s.siteName }),
        h('label', { for: 'tagline' }, 'Tagline'), h('input', { type: 'text', id: 'tagline', name: 'tagline', value: s.tagline }),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'mod', checked: !!s.moderateComments }), 'Hold new comments until an editor approves them'),
        h('h2', { style: 'margin-top:22px', text: 'Support and donations' }),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'supportOn', checked: !!s.supportOn }), 'Show a "Support us" page and button on the site'),
        h('label', { for: 'supportButton' }, 'Button text'), h('input', { type: 'text', id: 'supportButton', name: 'supportButton', value: s.supportButton, maxlength: 40 }),
        h('label', { for: 'supportTitle' }, 'Page title'), h('input', { type: 'text', id: 'supportTitle', name: 'supportTitle', value: s.supportTitle, maxlength: 120 }),
        h('label', { for: 'supportText' }, 'Message to readers'), h('textarea', { id: 'supportText', name: 'supportText', rows: 4 }),
        h('label', { for: 'supportUrl' }, 'Payment link (optional)'), h('input', { type: 'text', id: 'supportUrl', name: 'supportUrl', value: s.supportUrl || '', placeholder: 'https://www.buymeacoffee.com/yourname' }),
        h('p', { class: 'muted small', text: 'A page from Buy Me a Coffee, Ko-fi, Razorpay or similar. Must start with https://' }),
        h('label', { for: 'upiId' }, 'UPI ID (optional)'), h('input', { type: 'text', id: 'upiId', name: 'upiId', value: s.upiId || '', placeholder: 'yourname@bank', autocomplete: 'off' }),
        h('label', null, 'UPI QR code image (optional)'), qrBox,
        h('p', { class: 'muted small', text: 'Turn it on and fill in at least one of: payment link, UPI ID or QR code.' }),
        h('label', { for: 'gaId' }, 'Google Analytics measurement ID'), h('input', { type: 'text', id: 'gaId', name: 'gaId', value: s.gaId || '', placeholder: 'G-ABC123XYZ4', autocomplete: 'off' }),
        h('p', { class: 'muted small', text: 'Optional. Starts Google Analytics on every page. Leave empty to keep tracking off.' }),
        h('label', { for: 'about' }, 'About us page'), h('textarea', { id: 'about', name: 'about', rows: 6 }),
        h('label', { for: 'contact' }, 'Contact page'), h('textarea', { id: 'contact', name: 'contact', rows: 5 }),
        h('label', { for: 'privacy' }, 'Privacy page'), h('textarea', { id: 'privacy', name: 'privacy', rows: 7 }),
        h('p', { class: 'muted small', text: 'These pages use the same writing style as stories: blank lines between paragraphs, ## for headings.' }),
        h('p', null, h('button', { type: 'submit' }, 'Save settings')));
      f.about.value = s.about; f.contact.value = s.contact; f.privacy.value = s.privacy; f.supportText.value = s.supportText;
      main.appendChild(f);
      api('GET', '/api/storage').then(function (st) {
        var msg = h('p', { class: 'muted', text: st.cloud ? (st.inDatabase ? st.inDatabase + ' photos are still stored in the database.' : 'All photos are on the photo host.') : 'Photos are stored in the database. To use a free photo host, add CLOUDINARY_URL on Render (see the README).' });
        var card = h('div', { class: 'card' }, h('h2', { text: 'Photo storage' }), msg);
        if (st.cloud && st.inDatabase) card.appendChild(h('button', { onclick: function () {
          var b = this; b.disabled = true;
          (function step() {
            api('POST', '/api/storage/move', {}).then(function (r) {
              msg.textContent = r.remaining ? 'Moving photos... ' + r.remaining + ' left.' : 'Done. All photos are on the photo host.';
              if (r.remaining) step(); else { b.remove(); toast('Photos moved'); }
            }).catch(function (e) { b.disabled = false; fail(e); });
          })();
        } }, 'Move photos to the photo host'));
        main.appendChild(card);
      }).catch(function () {});
    }).catch(fail);
  }

  // ---------- import ----------
  function importer(main) {
    var out = h('p', { class: 'muted' });
    var file = h('input', { type: 'file', accept: '.xml,text/xml', 'aria-label': 'WordPress export file' });
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Import from WordPress' })));
    main.appendChild(h('div', { class: 'card' },
      h('p', null, 'In your WordPress dashboard open ', h('b', { text: 'Tools, Export' }), ', choose ', h('b', { text: 'Posts' }), ', and download the file. Then pick it here.'),
      h('p', { class: 'muted small', text: 'Stories keep their web address ending, so old links to them are redirected. Photos that live on your WordPress site are linked from there, so keep that site online until you have re-uploaded the important ones.' }),
      file, h('p', null, h('button', { onclick: function () {
        if (!file.files[0]) return toast('Choose the export file first.', true);
        out.textContent = 'Importing, please wait...';
        file.files[0].text().then(function (xml) { return api('POST', '/api/import', { xml: xml }); }).then(function (r) { out.textContent = r.added + ' stories imported, ' + r.skipped + ' skipped because they already exist.'; toast('Import finished'); }).catch(function (e) { out.textContent = ''; fail(e); });
      } }, 'Import stories')), out));
  }

  // ---------- my password ----------
  function password(main) {
    var f = h('form', { class: 'card', style: 'max-width:420px', onsubmit: function (e) {
      e.preventDefault();
      api('PUT', '/api/me/password', { current: f.c.value, password: f.n.value }).then(function () { f.reset(); toast('Password changed'); }).catch(fail);
    } }, h('label', { for: 'c' }, 'Current password'), h('input', { type: 'password', id: 'c', name: 'c', required: true, autocomplete: 'current-password' }),
      h('label', { for: 'n' }, 'New password (8+ characters)'), h('input', { type: 'password', id: 'n', name: 'n', required: true, autocomplete: 'new-password' }), h('p', null, h('button', { type: 'submit' }, 'Change password')));
    main.appendChild(h('div', { class: 'bar' }, h('h1', { text: 'Change password' }))); main.appendChild(f);
  }

  // ---------- start ----------
  api('GET', '/api/me').then(function (j) { me = j.user; render(); }).catch(function () { render(); });
})();
