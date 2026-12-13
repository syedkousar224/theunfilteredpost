// Small bits of behaviour for the public pages: newsletter, comments, copy link.
(function () {
  'use strict';
  var tb = document.querySelector('[data-theme-toggle]');
  if (tb) tb.addEventListener('click', function () {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('up-theme', next); } catch (e) {}
  });
  function post(url, data) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }
  function say(form, text, ok) {
    var el = form.parentNode.querySelector('.form-msg') || form.querySelector('.form-msg');
    if (!el) return;
    el.textContent = text;
    el.className = 'form-msg ' + (ok ? 'ok' : 'err');
  }

  document.querySelectorAll('form[data-subscribe]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button');
      btn.disabled = true;
      post('/api/subscribe', { email: form.email.value, website: form.website.value })
        .then(function (j) { say(form, j.message, true); form.reset(); })
        .catch(function (err) { say(form, err.message, false); })
        .then(function () { btn.disabled = false; });
    });
  });

  document.querySelectorAll('form[data-comment]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button');
      btn.disabled = true;
      post('/api/comments', { articleId: form.getAttribute('data-comment'), name: form.name.value, text: form.text.value, website: form.website.value })
        .then(function (j) { say(form, j.message, true); form.text.value = ''; if (j.reload) setTimeout(function () { location.hash = 'comments'; location.reload(); }, 800); })
        .catch(function (err) { say(form, err.message, false); })
        .then(function () { btn.disabled = false; });
    });
  });

  document.querySelectorAll('[data-copy-text]').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = b.getAttribute('data-copy-text'), label = b.textContent;
      var done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = label; }, 2000); };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { window.prompt('Copy this', text); });
      else window.prompt('Copy this', text);
    });
  });

  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var url = b.getAttribute('data-copy');
      var done = function () { b.textContent = 'Link copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 2000); };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link', url); });
      else window.prompt('Copy this link', url);
    });
  });

  // Breaking news bar: repeat the headlines until they fill the width, then scroll them forever.
  (function () {
    var bar = document.querySelector('.ticker');
    if (!bar) return;
    var track = bar.querySelector('.ticker-track'), view = bar.querySelector('.ticker-viewport'), btn = bar.querySelector('.ticker-pause');
    var originals = Array.prototype.slice.call(track.children);
    function build() {
      bar.classList.remove('live');
      while (track.children.length > originals.length) track.removeChild(track.lastChild);
      var unit = track.scrollWidth;
      if (!unit) return;
      var copies = Math.max(1, Math.ceil(view.clientWidth / unit));
      // Make the whole track two identical halves; sliding by half a track loops without a jump.
      var halves = [];
      for (var h = 0; h < 2; h++) for (var c = 0; c < copies; c++) halves.push(h * copies + c);
      var first = true;
      halves.forEach(function (i) {
        if (first && i === 0) { first = false; return; }
        originals.forEach(function (n) {
          var x = n.cloneNode(true); x.setAttribute('aria-hidden', 'true'); x.setAttribute('tabindex', '-1'); track.appendChild(x);
        });
      });
      // about 70 pixels per second
      track.style.setProperty('--ticker-time', Math.max(12, Math.round((track.scrollWidth / 2) / 70)) + 's');
      bar.style.setProperty('--ticker-time', Math.max(12, Math.round((track.scrollWidth / 2) / 70)) + 's');
      bar.classList.add('live');
      if (btn) btn.hidden = false;
    }
    build();
    var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(build, 250); });
    if (btn) btn.addEventListener('click', function () {
      var p = bar.classList.toggle('paused');
      btn.textContent = p ? 'Play' : 'Pause';
      btn.setAttribute('aria-label', p ? 'Play the breaking news bar' : 'Pause the breaking news bar');
    });
  })();
})();
