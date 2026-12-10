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

  function editor(main, id) {
    var art = { title: '', summary: '', body: '', author: me.name, category: '', cover: '', coverCaption: '', status: 'draft', featured: false, breaking: false, slug: '', publishedAt: null };
    var cats = [];
    Promise.all([api('GET', '/api/categories'), id ? api('GET', '/api/articles/' + id) : Promise.resolve(null)]).then(function (r) {
      cats = r[0].items; if (r[1]) art = r[1].article;
      build();
    }).catch(fail);

    function build() {
      clear(main);
      var title = h('input', { type: 'text', id: 'title', class: 'headline', maxlength: 200, value: art.title, placeholder: 'Headline' });
      var summary = h('textarea', { id: 'summary', rows: 2, maxlength: 300, placeholder: 'One or two sentences that sum up the story' }); summary.value = art.summary;
      var body = h('textarea', { id: 'body' }); body.value = art.body;
      var preview = h('div', { class: 'preview', hidden: true });
      var category = h('select', { id: 'category' }, h('option', { value: '' }, 'Choose a section'), cats.map(function (c) { return h('option', { value: c._id }, c.name); })); category.value = art.category || '';
      var author = h('input', { type: 'text', id: 'author', maxlength: 80, value: art.author });
      var status = h('select', { id: 'status' }, h('option', { value: 'draft' }, 'Draft (not public)'), h('option', { value: 'published' }, 'Published')); status.value = art.status;
      var date = h('input', { type: 'datetime-local', id: 'date', value: localInput(art.publishedAt) });
      var slug = h('input', { type: 'text', id: 'slug', value: art.slug || '', placeholder: 'made from the headline' });
      var featured = h('input', { type: 'checkbox', id: 'featured' }); featured.checked = !!art.featured;
      var breaking = h('input', { type: 'checkbox', id: 'breaking' }); breaking.checked = !!art.breaking;
      var caption = h('input', { type: 'text', id: 'caption', maxlength: 200, value: art.coverCaption || '', placeholder: 'Photo caption and credit' });
      var coverBox = h('div', { class: 'cover-box' });
      function drawCover() {
        clear(coverBox);
        if (art.cover) coverBox.appendChild(h('img', { src: '/img/' + art.cover, alt: '' }));
        coverBox.appendChild(h('button', { type: 'button', class: 'ghost', onclick: function () { pickFile(function (f) { toast('Uploading...'); upload(f).then(function (r) { art.cover = r.id; drawCover(); toast('Photo added'); }).catch(fail); }); } }, art.cover ? 'Replace photo' : 'Add cover photo'));
        if (art.cover) coverBox.appendChild(h('button', { type: 'button', class: 'ghost', style: 'margin-left:6px', onclick: function () { art.cover = ''; drawCover(); } }, 'Remove'));
      }
      drawCover();

      function wrap(before, after) {
        var s = body.selectionStart, e = body.selectionEnd, v = body.value, sel = v.slice(s, e) || 'text';
        body.value = v.slice(0, s) + before + sel + after + v.slice(e);
        body.focus(); body.selectionStart = s + before.length; body.selectionEnd = s + before.length + sel.length; refresh();
      }
      function lineStart(prefix) {
        var s = body.selectionStart, v = body.value, ls = v.lastIndexOf('\n', s - 1) + 1;
        body.value = v.slice(0, ls) + prefix + v.slice(ls); body.focus(); body.selectionStart = body.selectionEnd = s + prefix.length; refresh();
      }
      function insertBlock(text) {
        var s = body.selectionStart, v = body.value;
        var pre = s > 0 && v.slice(s - 2, s) !== '\n\n' ? (v[s - 1] === '\n' ? '\n' : '\n\n') : '';
        body.value = v.slice(0, s) + pre + text + '\n\n' + v.slice(s); body.focus(); refresh();
      }
      var tools = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Formatting' },
        h('button', { type: 'button', onclick: function () { lineStart('## '); } }, 'Heading'),
        h('button', { type: 'button', onclick: function () { lineStart('### '); } }, 'Subheading'),
        h('button', { type: 'button', onclick: function () { wrap('**', '**'); } }, 'Bold'),
        h('button', { type: 'button', onclick: function () { wrap('*', '*'); } }, 'Italic'),
        h('button', { type: 'button', onclick: function () { lineStart('> '); } }, 'Quote'),
        h('button', { type: 'button', onclick: function () { lineStart('- '); } }, 'List'),
        h('button', { type: 'button', onclick: function () { var u = window.prompt('Link address (https://...)'); if (u) wrap('[', '](' + u.trim() + ')'); } }, 'Link'),
        h('button', { type: 'button', onclick: function () { pickFile(function (f) { toast('Uploading...'); upload(f).then(function (r) { var c = (window.prompt('Photo caption (optional)') || '').replace(/[\]\n]/g, ' '); insertBlock('![' + c + '](' + r.url + ')'); toast('Photo added'); }).catch(fail); }); } }, 'Photo'),
        h('button', { type: 'button', onclick: function () { var u = window.prompt('YouTube or Vimeo link'); if (u) insertBlock('@[video](' + u.trim() + ')'); } }, 'Video'),
        h('button', { type: 'button', onclick: function () { preview.hidden = !preview.hidden; body.hidden = !preview.hidden; this.textContent = preview.hidden ? 'Preview' : 'Edit'; refresh(); } }, 'Preview'));
      function refresh() { if (!preview.hidden) preview.innerHTML = window.Markup.render(body.value); }

      function save(forceStatus) {
        var data = { title: title.value, summary: summary.value, body: body.value, author: author.value, category: category.value, cover: art.cover, coverCaption: caption.value, status: forceStatus || status.value, featured: featured.checked, breaking: breaking.checked, slug: slug.value, publishedAt: (forceStatus || status.value) === 'published' && date.value ? new Date(date.value).toISOString() : null };
        var req = art._id ? api('PUT', '/api/articles/' + art._id, data) : api('POST', '/api/articles', data);
        return req.then(function (j) {
          var wasNew = !art._id; art = j.article; toast(art.status === 'published' ? 'Published' : 'Draft saved');
          if (wasNew) history.replaceState(null, '', '#edit/' + art._id);
          page = 'edit/' + art._id; build();
        }).catch(fail);
      }
      main.appendChild(h('div', { class: 'bar' }, h('h1', { text: art._id ? 'Edit story' : 'New story' }),
        h('div', null,
          art._id ? h('a', { class: 'btn ghost', href: '/article/' + art.slug, target: '_blank', rel: 'noopener', style: 'margin-right:6px' }, art.status === 'published' ? 'View' : 'Preview') : null,
          h('button', { class: 'ghost', style: 'margin-right:6px', onclick: function () { save('draft'); } }, 'Save draft'),
          h('button', { onclick: function () { save('published'); } }, art.status === 'published' ? 'Update story' : 'Publish'))));
      main.appendChild(h('div', { class: 'editor' },
        h('div', null, h('div', { class: 'card' },
          h('label', { for: 'title' }, 'Headline'), title,
          h('label', { for: 'summary' }, 'Summary'), summary,
          h('label', { for: 'body' }, 'Story'), tools, body, preview)),
        h('div', null,
          h('div', { class: 'card' }, h('h3', { text: 'Publishing' }), h('label', { for: 'status' }, 'Status'), status, h('label', { for: 'date' }, 'Publish date and time'), date, h('p', { class: 'muted small', text: 'Pick a future time to schedule the story.' }),
            h('label', { class: 'check' }, featured, 'Top story on the front page'), h('label', { class: 'check' }, breaking, 'Show in breaking news bar')),
          h('div', { class: 'card' }, h('h3', { text: 'Details' }), h('label', { for: 'category' }, 'Section'), category, h('label', { for: 'author' }, 'Byline'), author, h('label', { for: 'slug' }, 'Web address ending'), slug),
          h('div', { class: 'card' }, h('h3', { text: 'Cover photo' }), coverBox, h('label', { for: 'caption' }, 'Caption'), caption),
          h('div', { class: 'help' }, h('b', { text: 'Writing tips' }), h('br'), 'Leave a blank line between paragraphs. ', h('code', { text: '## Heading' }), ' ', h('code', { text: '> quote' }), ' ', h('code', { text: '- list' }), '. Use the Photo and Video buttons to add pictures and YouTube or Vimeo clips.'))));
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
      var f = h('form', { class: 'card', onsubmit: function (e) {
        e.preventDefault();
        api('PUT', '/api/settings', { siteName: f.siteName.value, tagline: f.tagline.value, about: f.about.value, contact: f.contact.value, privacy: f.privacy.value, moderateComments: f.mod.checked }).then(function () { toast('Settings saved'); }).catch(fail);
      } },
        h('label', { for: 'siteName' }, 'Site name'), h('input', { type: 'text', id: 'siteName', name: 'siteName', value: s.siteName }),
        h('label', { for: 'tagline' }, 'Tagline'), h('input', { type: 'text', id: 'tagline', name: 'tagline', value: s.tagline }),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'mod', checked: !!s.moderateComments }), 'Hold new comments until an editor approves them'),
        h('label', { for: 'about' }, 'About us page'), h('textarea', { id: 'about', name: 'about', rows: 6 }),
        h('label', { for: 'contact' }, 'Contact page'), h('textarea', { id: 'contact', name: 'contact', rows: 5 }),
        h('label', { for: 'privacy' }, 'Privacy page'), h('textarea', { id: 'privacy', name: 'privacy', rows: 7 }),
        h('p', { class: 'muted small', text: 'These pages use the same writing style as stories: blank lines between paragraphs, ## for headings.' }),
        h('p', null, h('button', { type: 'submit' }, 'Save settings')));
      f.about.value = s.about; f.contact.value = s.contact; f.privacy.value = s.privacy;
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
