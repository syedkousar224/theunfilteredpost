// Small bits of behaviour for the public pages: newsletter, comments, copy link.
(function () {
  'use strict';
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

  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var url = b.getAttribute('data-copy');
      var done = function () { b.textContent = 'Link copied'; setTimeout(function () { b.textContent = 'Copy link'; }, 2000); };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link', url); });
      else window.prompt('Copy this link', url);
    });
  });
})();
