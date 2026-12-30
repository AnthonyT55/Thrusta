/* Thrustra /federal: free bid scan funnel.
   Hero and exit-intent "start" forms feed a 4-step scan form. The draft is kept in localStorage,
   first-touch attribution (UTM, click ids, referrer) in sessionStorage. Posts to Formspree with the
   subject [FEDERAL · SCAN] <company>. GA4 events: scan_start, scan_step, generate_lead, book_call, cta_click, exit_offer. */
(function () {
  'use strict';

  var ENDPOINT = 'https://formspree.io/f/mdayqzrd';
  var DRAFT = 'thrustra-fed-scan-draft', ATTR = 'thrustra-fed-attr', EXIT = 'thrustra-fed-exit';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var ga = function (name, params) { try { if (window.gtag) window.gtag('event', name, params || {}); } catch (e) {} };
  var store = function (kind) { try { return window[kind]; } catch (e) { return null; } };
  var LS = store('localStorage'), SS = store('sessionStorage');
  var get = function (s, k) { try { return s ? JSON.parse(s.getItem(k)) : null; } catch (e) { return null; } };
  var put = function (s, k, v) { try { if (s) s.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var del = function (s, k) { try { if (s) s.removeItem(k); } catch (e) {} };
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- attribution: kept for the session; a tagged visit (UTM or click id) replaces an untagged one ---------- */
  var attr = get(SS, ATTR), fresh = {};
  var q = new URLSearchParams(location.search);
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'li_fat_id'].forEach(function (k) {
    var v = q.get(k); if (v) fresh[k] = v.slice(0, 120);
  });
  if (!attr || Object.keys(fresh).length) {
    attr = fresh;
    if (document.referrer && document.referrer.indexOf(location.host) < 0) attr.referrer = document.referrer.slice(0, 200);
    attr.landing = location.pathname;
    put(SS, ATTR, attr);
  }

  /* ---------- NAICS helpers ---------- */
  var codesOf = function (s) { return String(s || '').match(/\d+/g) || []; };
  var codesOk = function (s) { var c = codesOf(s); return c.length > 0 && c.every(function (x) { return x.length === 6; }); };
  var tidy = function (s) { var seen = {}; return codesOf(s).filter(function (c) { return !seen[c] && (seen[c] = 1); }).join(', '); };

  /* ---------- the step form ---------- */
  var form = $('#scanForm');
  var started = false;
  var start = function (where) { if (!started) { started = true; ga('scan_start', { source: where }); } };
  var closeExit = function () {};

  if (form) {
    var steps = $$('.step', form), err = $('.form-err', form);
    var back = $('#backBtn'), next = $('#nextBtn'), label = $('#stepLabel'), bar = $('#progBar');
    var naics = $('#f-naics'), msg = $('#f-msg'), uei = $('#f-uei');
    var fields = $$('input:not([name=_gotcha]), textarea', form);
    var cur = 0;

    var save = function () {
      var d = { step: cur, v: {} };
      fields.forEach(function (el) { d.v[el.id || el.value] = el.type === 'checkbox' ? el.checked : el.value; });
      put(LS, DRAFT, d);
    };
    var mark = function (el, bad) { if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); };
    var fail = function (el, text) { err.textContent = text; if (el) { mark(el, true); el.focus(); } return false; };
    var firstField = function (i) { return $('input:not([type=checkbox]), textarea', steps[i]) || $('input', steps[i]); };

    var show = function (i, focus) {
      cur = Math.max(0, Math.min(steps.length - 1, i));
      steps.forEach(function (s, n) { s.hidden = n !== cur; });
      back.hidden = cur === 0;
      next.textContent = cur === steps.length - 1 ? 'Send my free scan' : 'Next';
      label.textContent = 'Step ' + (cur + 1) + ' of ' + steps.length + ' · ' + steps[cur].getAttribute('data-name');
      bar.style.width = ((cur + 1) / steps.length * 100) + '%';
      err.textContent = '';
      if (focus) { var f = firstField(cur); if (f) f.focus({ preventScroll: true }); }
      save();
    };

    var check = function (i) {
      $$('.inp', steps[i]).forEach(function (el) { mark(el, false); });
      if (i === 0) {
        var has = naics.value.trim(), desc = msg.value.trim();
        if (has && !codesOk(has)) return fail(naics, 'NAICS codes are six digits each, for example 561720.');
        if (!has && desc.length < 8) return fail(naics, 'Add at least one NAICS code, or describe the work you do.');
        if (has) naics.value = tidy(has);
      }
      if (i === 2) {
        if (!$('#f-states').value.trim()) return fail($('#f-states'), 'Add the states you can perform in.');
        var u = uei.value.trim();
        if (u && !/^[A-Za-z0-9]{12}$/.test(u)) return fail(uei, 'A UEI is 12 letters and numbers. Leave it blank if you don’t have it handy.');
      }
      if (i === 3) {
        if (!$('#f-name').value.trim()) return fail($('#f-name'), 'Add your name.');
        if (!$('#f-co').value.trim()) return fail($('#f-co'), 'Add your company name.');
        var em = $('#f-email');
        if (!em.value.trim() || !em.checkValidity()) return fail(em, 'Add a work email we can send the scan to.');
      }
      return true;
    };

    var syncPicks = function () {
      var list = codesOf(naics.value);
      $$('.picks button', form).forEach(function (b) { b.setAttribute('aria-pressed', list.indexOf(b.getAttribute('data-code')) >= 0 ? 'true' : 'false'); });
    };

    /* restore a saved draft */
    var draft = get(LS, DRAFT);
    if (draft && draft.v) {
      fields.forEach(function (el) {
        var k = el.id || el.value;
        if (!(k in draft.v)) return;
        if (el.type === 'checkbox') el.checked = !!draft.v[k]; else el.value = draft.v[k];
      });
    }
    show(draft && draft.step ? draft.step : 0, false);
    syncPicks();

    form.addEventListener('input', function (e) { mark(e.target, false); start('form'); save(); });
    naics.addEventListener('input', syncPicks);

    $$('.picks button', form).forEach(function (b) {
      b.addEventListener('click', function () {
        var c = b.getAttribute('data-code'), list = codesOf(naics.value);
        if (list.indexOf(c) < 0) list.push(c); else list = list.filter(function (x) { return x !== c; });
        naics.value = list.join(', ');
        syncPicks(); mark(naics, false); err.textContent = ''; start('form'); save();
      });
    });

    back.addEventListener('click', function () { show(cur - 1, true); });

    var send = function () {
      next.disabled = true; next.textContent = 'Sending…';
      var fd = new FormData(form);
      var sa = fd.getAll('Set-asides');
      fd.delete('Set-asides');
      fd.append('Set-asides', sa.length ? sa.join(', ') : 'None selected');
      fd.set('NAICS', tidy(naics.value) || 'Not sure, see message');
      if (uei.value.trim()) fd.set('UEI', uei.value.trim().toUpperCase());
      Object.keys(attr || {}).forEach(function (k) { fd.append(k, attr[k]); });
      fd.append('_subject', '[FEDERAL · SCAN] ' + (fd.get('Company') || ''));
      fd.append('Source', 'federal');

      fetch(ENDPOINT, { method: 'POST', body: fd, headers: { Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) throw new Error('bad'); })
        .then(function () {
          var first = $('#f-name').value.trim().split(/\s+/)[0] || '';
          var n = codesOf(naics.value).length;
          $('#doneName').textContent = first ? ', ' + first : '';
          $('.form-body', form).hidden = true;
          var done = $('.done', form); done.classList.add('on'); done.focus();
          ga('generate_lead', { form: 'federal_scan', naics_count: n, source: attr.utm_source || '(direct)' });
          del(LS, DRAFT);
          form.reset();
        })
        .catch(function () {
          err.innerHTML = 'That didn’t send. Call or text Karim at <a href="tel:+17034777408">703-477-7408</a>.';
          next.disabled = false; next.textContent = 'Send my free scan';
        });
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      start('form');
      if (!check(cur)) return;
      if (cur < steps.length - 1) { ga('scan_step', { step: cur + 1 }); show(cur + 1, true); return; }
      send();
    });

    var book = $('#bookCall');
    if (book) book.addEventListener('click', function () { ga('book_call', { from: 'scan_done' }); });

    /* start forms (hero, exit offer): prefill step 1 and jump into the flow */
    var jump = function (input, where) {
      start(where);
      var v = input.value.trim();
      if (v) naics.value = tidy(v) || v;
      syncPicks();
      $('#scan').scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
      if (v && codesOk(v)) { ga('scan_step', { step: 1 }); show(1, false); }
      else { show(0, false); if (v) { err.textContent = 'NAICS codes are six digits each, for example 561720.'; mark(naics, true); } }
      setTimeout(function () { var f = firstField(cur); if (f) f.focus({ preventScroll: true }); }, still ? 0 : 600);
    };
    [['#heroStart', '#h-naics', 'hero'], ['#exitStart', '#x-naics', 'exit']].forEach(function (s) {
      var f = $(s[0]); if (!f) return;
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        if (s[2] === 'exit') { closeExit(); ga('exit_offer', { action: 'start' }); }
        jump($(s[1]), s[2]);
      });
    });
  }

  /* ---------- CTA clicks ---------- */
  $$('[data-cta]').forEach(function (a) { a.addEventListener('click', function () { ga('cta_click', { cta: a.getAttribute('data-cta') }); }); });

  /* ---------- exit intent: desktop, once per session, never after the visitor has started ---------- */
  var dlg = $('#exitOffer');
  if (dlg && typeof dlg.showModal === 'function' && matchMedia('(pointer: fine)').matches) {
    closeExit = function () { if (dlg.open) dlg.close(); };
    var armedAt = Date.now() + 12000;
    document.addEventListener('mouseout', function (e) {
      if (e.relatedTarget || e.clientY > 0 || Date.now() < armedAt || started || get(SS, EXIT)) return;
      var r = $('#scan').getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) return;
      put(SS, EXIT, 1);
      dlg.showModal(); ga('exit_offer', { action: 'shown' });
    });
    $('#exitClose').addEventListener('click', closeExit);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeExit(); });
  }

  /* ---------- flow counters ---------- */
  var flow = $('.flow'), nums = $$('.flow .n');
  if (flow && nums.length && 'IntersectionObserver' in window && !still) {
    var flowObs = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return;
      flowObs.disconnect();
      flow.classList.add('run');
      nums.forEach(function (el, i) {
        var to = +el.getAttribute('data-n'), t0 = performance.now() + i * 220, dur = 900;
        el.textContent = '0';
        var tick = function (now) {
          var p = Math.min(1, Math.max(0, (now - t0) / dur));
          el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('en-US');
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.35 });
    flowObs.observe(flow);
  } else if (flow) { flow.classList.add('run'); }

  var y = $('#yr'); if (y) y.textContent = new Date().getFullYear();
})();
