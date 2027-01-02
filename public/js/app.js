/* مطبعة الشهيد — storefront behaviour. Everything still works without JS (forms post normally). */
(function () {
  'use strict';
  var SH = window.SH || { msg: {}, lang: 'ar' };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var body = document.body;
  var money = function (n) { var v = Math.round(n * 100) / 100; return (v % 1 ? v.toFixed(2) : String(v)) + ' ₪'; };

  /* ---------- drawer & filters ---------- */
  $$('[data-open-drawer]').forEach(function (b) { b.addEventListener('click', function () { body.classList.add('drawer-open'); }); });
  $$('[data-close-drawer]').forEach(function (b) { b.addEventListener('click', function () { body.classList.remove('drawer-open'); }); });
  $$('[data-open-filters]').forEach(function (b) { b.addEventListener('click', function () { body.classList.add('filters-open'); }); });
  $$('[data-close-filters]').forEach(function (b) { b.addEventListener('click', function () { body.classList.remove('filters-open'); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') body.classList.remove('drawer-open', 'filters-open'); });

  /* swipe the side menu back toward its edge to close it (right in Arabic, left in English) */
  (function () {
    var dr = $('.drawer'), scrim = $('.drawer-scrim'); if (!dr) return;
    var rtl = (document.documentElement.getAttribute('dir') || 'rtl') === 'rtl';
    var x0 = 0, y0 = 0, t0 = 0, dx = 0, mode = '', lx = 0, lt = 0, v = 0;
    var reset = function () { dr.style.transition = ''; dr.style.transform = ''; if (scrim) { scrim.style.transition = ''; scrim.style.opacity = ''; } };
    dr.addEventListener('touchstart', function (e) {
      if (!body.classList.contains('drawer-open') || e.touches.length !== 1) return;
      x0 = lx = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = lt = Date.now(); dx = 0; v = 0; mode = '?';
    }, { passive: true });
    dr.addEventListener('touchmove', function (e) {
      if (!mode) return;
      var mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (mode === '?') {
        if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
        mode = Math.abs(mx) > Math.abs(my) * 1.2 ? 'x' : ''; // mostly sideways = swipe, otherwise normal scrolling
        if (mode !== 'x') return;
        dr.style.transition = 'none'; if (scrim) scrim.style.transition = 'none';
      }
      var now = Date.now(), cx = e.touches[0].clientX; if (now > lt) { v = (cx - lx) / (now - lt); lx = cx; lt = now; }
      dx = rtl ? Math.max(0, mx) : Math.min(0, mx);
      dr.style.transform = 'translateX(' + dx + 'px)';
      if (scrim) scrim.style.opacity = String(Math.max(0, 1 - Math.abs(dx) / dr.offsetWidth));
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    var end = function () {
      if (mode !== 'x') { mode = ''; return; }
      mode = '';
      var fast = Math.abs(dx) > 30 && (rtl ? v : -v) > 0.3; // a quick flick toward the edge
      var close = fast || Math.abs(dx) > dr.offsetWidth * 0.33;
      dr.style.transition = ''; if (scrim) scrim.style.transition = '';
      if (close) { body.classList.remove('drawer-open'); dr.style.transform = ''; if (scrim) scrim.style.opacity = ''; }
      else reset();
    };
    dr.addEventListener('touchend', end); dr.addEventListener('touchcancel', end);
  })();

  /* ---------- toast ---------- */
  var toastEl = $('#toast'), toastTimer;
  function toast(text, href, linkText) {
    if (!toastEl) return;
    toastEl.textContent = '';
    var s = document.createElement('span'); s.textContent = text; toastEl.appendChild(s);
    if (href) { var a = document.createElement('a'); a.href = href; a.textContent = linkText; toastEl.appendChild(a); }
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  }
  function setCartCount(n) { $$('[data-cart-count]').forEach(function (el) { el.textContent = n > 0 ? n : ''; el.setAttribute('data-n', n); }); }

  /* ---------- wholesale cards: the price follows the chosen size ---------- */
  document.addEventListener('change', function (e) {
    var r = e.target;
    if (!r.matches || !r.matches('.card-sizes input')) return;
    var out = $('.price .now', r.closest('.card'));
    if (out) out.textContent = money(parseFloat(r.getAttribute('data-price')) || 0);
  });

  /* ---------- add to cart (ajax) ---------- */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f.matches || !f.matches('form[data-ajax]') || !window.fetch) return;
    e.preventDefault();
    var btn = f.querySelector('button[type=submit]');
    if (btn) btn.disabled = true;
    fetch(f.action, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'fetch', 'Accept': 'application/json' },
      body: new URLSearchParams(new FormData(f)).toString()
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.ok) { setCartCount(d.count); toast(SH.msg.added, SH.cartUrl, SH.msg.cart); }
      else toast(SH.msg.error);
    }).catch(function () { f.submit(); }).then(function () { if (btn) btn.disabled = false; });
  });

  /* ---------- qty steppers (respect min / step) ---------- */
  function clampQty(input) {
    var min = parseInt(input.min || '1', 10) || 1, step = parseInt(input.step || '1', 10) || 1, max = parseInt(input.max || '1000000', 10);
    var v = parseInt(input.value, 10); if (!(v > 0)) v = min;
    v = Math.max(min, Math.min(max, v));
    if (step > 1) v = min + Math.ceil((v - min) / step) * step;
    return Math.min(v, max);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-qty]');
    if (!b) return;
    var input = b.closest('.qty') && b.closest('.qty').querySelector('input');
    if (!input) return;
    var dir = parseInt(b.getAttribute('data-qty'), 10) || 0, step = parseInt(input.step || '1', 10) || 1;
    input.value = (parseInt(input.value, 10) || 0) + dir * step;
    input.value = clampQty(input);
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  $$('[data-autosubmit]').forEach(function (inp) {
    var t;
    inp.addEventListener('change', function () { clearTimeout(t); t = setTimeout(function () { inp.form.submit(); }, 500); });
  });

  /* ---------- product page: live price with quantity discounts ---------- */
  var buy = $('#buy-form');
  if (buy) {
    var tiers = []; try { tiers = JSON.parse(buy.getAttribute('data-tiers') || '[]'); } catch (e) {}
    var fee = parseFloat(buy.getAttribute('data-fee')) || 0;
    var qty = $('input[name=qty]', buy), unitEl = $('#unit'), totalEl = $('#total'), subEl = $('#total-sub');
    var current = function () {
      var r = $$('input[name=variant]', buy).filter(function (x) { return x.type === 'hidden' || x.checked; })[0];
      return r ? parseFloat(r.getAttribute('data-price')) || 0 : 0;
    };
    var apply = function () {
      var price = current(), q = clampQty(qty), pct = 0, hit = 0;
      tiers.forEach(function (t) { if (q >= t.qty) { pct = t.pct; hit = t.qty; } });
      var unit = Math.round(price * (1 - pct / 100) * 100) / 100;
      if (unitEl) unitEl.textContent = money(unit);
      totalEl.textContent = money(unit * q + fee);
      subEl.textContent = money(unit) + ' × ' + q + (fee ? ' + ' + money(fee) : '') + (pct ? ' · ' + (SH.msg.off || '').replace('{p}', pct) : '');
      $$('#tiers tr[data-t]').forEach(function (tr) { tr.classList.toggle('on', parseInt(tr.getAttribute('data-t'), 10) === hit); });
    };
    $$('input[name=variant]', buy).forEach(function (r) { r.addEventListener('change', apply); });
    qty.addEventListener('input', apply);
    qty.addEventListener('change', function () { qty.value = clampQty(qty); apply(); });
    apply();
  }

  /* ---------- file inputs: show the chosen file name ---------- */
  $$('.drop input[type=file]').forEach(function (inp) {
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0], span = inp.parentNode.querySelector('span');
      if (f && span) { span.textContent = f.name; inp.parentNode.classList.add('has-file'); }
    });
  });

  /* ---------- wishlist (localStorage) ---------- */
  var KEY = 'sh_wish';
  function getWish() { try { return JSON.parse(localStorage.getItem(KEY) || '[]').filter(Number); } catch (e) { return []; } }
  function setWish(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} }
  function paintWish() {
    var w = getWish();
    $$('[data-wish]').forEach(function (b) {
      var on = w.indexOf(parseInt(b.getAttribute('data-wish'), 10)) > -1;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', on ? SH.msg.wishRemove : SH.msg.wishAdd);
    });
    $$('[data-wish-count]').forEach(function (el) { el.textContent = w.length || ''; el.setAttribute('data-n', w.length); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-wish]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var id = parseInt(b.getAttribute('data-wish'), 10), w = getWish(), i = w.indexOf(id);
    if (i > -1) w.splice(i, 1); else w.push(id);
    setWish(w); paintWish();
    if ($('#wish-list')) loadWishlist();
  });
  function loadWishlist() {
    var box = $('#wish-list'); if (!box) return;
    var ids = getWish(), empty = $('#wish-empty');
    if (!ids.length) { box.innerHTML = ''; if (empty) empty.hidden = false; return; }
    if (empty) empty.hidden = true;
    fetch(box.getAttribute('data-url') + '?ids=' + ids.join(','), { credentials: 'same-origin' })
      .then(function (r) { return r.text(); }).then(function (h) { box.innerHTML = h; paintWish(); })
      .catch(function () { box.textContent = SH.msg.error; });
  }
  paintWish(); loadWishlist();

  /* ---------- checkout totals ---------- */
  var co = $('#checkout-form');
  if (co) {
    var sel = $('[data-zone]', co), sub = parseFloat(co.getAttribute('data-sub')) || 0, free = parseFloat(co.getAttribute('data-free')) || 0;
    var shipEl = $('#ship-val'), grandEl = $('#grand-val'), dfee = parseFloat(co.getAttribute('data-design')) || 0, drow = $('#design-row');
    var upd = function () {
      var d = $('input[name=art]:checked', co), wantD = !!(d && d.value === 'design');
      co.classList.toggle('want-design', wantD);
      if (drow) drow.hidden = !wantD;
      var extra = wantD ? dfee : 0;
      var o = sel.options[sel.selectedIndex], fee = o && o.getAttribute('data-fee') !== null ? parseFloat(o.getAttribute('data-fee')) : null;
      if (fee === null) { shipEl.textContent = '—'; grandEl.textContent = money(sub + extra); return; }
      var s = (free > 0 && sub >= free) ? 0 : fee;
      shipEl.textContent = s === 0 ? SH.msg.free : money(s);
      grandEl.textContent = money(sub + s + extra);
    };
    sel.addEventListener('change', upd);
    Array.prototype.forEach.call(co.querySelectorAll('input[name=art]'), function (r) { r.addEventListener('change', upd); });
    upd();
  }

  /* ---------- phones: sticky "add to cart" bar on product pages, compact header while scrolling down ---------- */
  var addBtn = $('#add-btn'), bar = $('#buy-sticky');
  if (addBtn && bar) {
    var totalEl = $('#total'), stickyTotal = $('[data-sticky-total]', bar), tabbar = $('.tabbar');
    var place = function () { if (tabbar && tabbar.offsetHeight) bar.style.bottom = (tabbar.offsetHeight + 14) + 'px'; };
    var check = function () {
      var off = addBtn.getBoundingClientRect().bottom < 0; // the real button scrolled away above
      if (off === bar.classList.contains('show')) return;
      bar.classList.toggle('show', off); bar.setAttribute('aria-hidden', off ? 'false' : 'true');
      if (off && totalEl && stickyTotal) stickyTotal.textContent = totalEl.textContent;
    };
    place(); check();
    window.addEventListener('resize', place); window.addEventListener('scroll', check, { passive: true });
    $('[data-sticky-add]', bar).addEventListener('click', function () { addBtn.click(); });
  }
  var top = $('.top'), lastY = window.scrollY, topNav = top && $('.nav', top);
  var setHide = function () { if (top && topNav) top.style.setProperty('--hide', (top.offsetHeight - topNav.offsetHeight) + 'px'); };
  setHide(); window.addEventListener('resize', setHide);
  if (top) window.addEventListener('scroll', function () {
    var y = window.scrollY;
    if (Math.abs(y - lastY) < 8) return;
    top.classList.toggle('compact', y > lastY && y > 260);
    lastY = y;
  }, { passive: true });

  /* ---------- footer link groups fold on phones ---------- */
  if (window.matchMedia('(max-width: 900px)').matches) $$('.foot .fgroup').forEach(function (d) { d.removeAttribute('open'); });

  /* ---------- عرض سعر عبر واتساب: الرسالة بتحمل المقاس والكمية اللي اختارهم الزبون ---------- */
  var qw = $('[data-wa-quote]');
  if (qw) qw.addEventListener('click', function () {
    var f = qw.closest('form'), o = f.querySelector('select[name=option]'), n = f.querySelector('[name=qty]'), d = f.querySelector('[name=details]');
    var ar = document.documentElement.lang === 'ar', parts = [qw.getAttribute('data-msg')];
    if (o && o.selectedOptions[0]) parts.push((ar ? 'المقاس / النوع: ' : 'Size / type: ') + o.selectedOptions[0].textContent.trim());
    if (n && n.value) parts.push((ar ? 'الكمية: ' : 'Quantity: ') + n.value);
    if (d && d.value.trim()) parts.push(d.value.trim());
    qw.href = qw.href.split('?')[0] + '?text=' + encodeURIComponent(parts.join('\n'));
  });

  /* ---------- confirm buttons ---------- */
  document.addEventListener('click', function (e) {
    var c = e.target.closest && e.target.closest('[data-confirm]');
    if (c && !window.confirm(c.getAttribute('data-confirm'))) e.preventDefault();
  });

  /* ---------- contact → whatsapp ---------- */
  var wa = $('#wa-form');
  if (wa) wa.addEventListener('submit', function (e) {
    e.preventDefault();
    var n = $('#w-n').value.trim(), m = $('#w-m').value.trim();
    window.open('https://wa.me/' + wa.getAttribute('data-wa') + '?text=' + encodeURIComponent(n + ': ' + m), '_blank', 'noopener');
  });

  /* ---------- عدّاد الزوار (مخفي): إشارة وحدة بس لما الزائر يتفاعل فعلاً (يحرّك الماوس، يلمس، يدوّر بعجلة الماوس، يكبس زر) ----------
     ما فيها كوكيز ولا بيانات شخصية، وما بتظهر إله أبداً. معها: منطقة الجهاز الزمنية وعرض الشاشة وإذا المتصفح آلي (عشان البوابة تفرز البرامج الآلية). */
  (function () {
    if (/^\/(admin|designer)(\/|$)/.test(location.pathname)) return;
    var sent = false, moves = 0, evs = ['pointerdown', 'touchstart', 'keydown', 'wheel', 'mousemove'];
    var hit = function (e) {
      if (sent || !e || e.isTrusted === false) return;
      if (e.type === 'mousemove') { if (!(e.movementX || e.movementY)) return; if (++moves < 3) return; } // حركة ماوس حقيقية (أكثر من نقطة)
      sent = true; evs.forEach(function (ev) { window.removeEventListener(ev, hit, true); });
      var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (x) { /* */ }
      var q = 'v=2&i=1&p=' + encodeURIComponent(location.pathname) + '&tz=' + encodeURIComponent(tz) + '&wd=' + (navigator.webdriver ? 1 : 0) + '&sw=' + ((window.screen && screen.width) || 0) + '&z=' + Date.now().toString(36);
      try { new Image().src = '/sa-hit.gif?' + q; } catch (x) { /* */ }
    };
    evs.forEach(function (ev) { window.addEventListener(ev, hit, { capture: true, passive: true }); });
  })();
  /* بحث وإنت بتكتب: أول 6 أصناف بتطلع تحت الخانة. Enter بيفتح صفحة البحث الكاملة زي قبل. */
  (function () {
    if (!window.fetch) return;
    $$('form.search').forEach(function (form) {
      var inp = form.querySelector('input[name=q]'); if (!inp) return;
      var box = document.createElement('div'); box.className = 'sg-box'; box.setAttribute('role', 'listbox'); box.hidden = true; document.body.appendChild(box);
      var timer = 0, ctrl = null, last = '';
      var place = function () { var r = form.getBoundingClientRect(); box.style.top = (r.bottom + 6) + 'px'; box.style.left = Math.max(8, r.left) + 'px'; box.style.width = Math.min(window.innerWidth - 16, Math.max(r.width, 320)) + 'px'; };
      var close = function () { box.hidden = true; };
      var run = function () {
        var q = inp.value.trim(); if (q === last) { if (box.innerHTML) { place(); box.hidden = false; } return; } last = q;
        if (q.length < 2) { close(); box.innerHTML = ''; return; }
        if (ctrl) ctrl.abort(); ctrl = window.AbortController ? new AbortController() : null;
        var dept = form.querySelector('input[name=dept]');
        fetch(form.getAttribute('action') + '/suggest?q=' + encodeURIComponent(q), { signal: ctrl && ctrl.signal, headers: { Accept: 'application/json' } })
          .then(function (r) { return r.json(); }).then(function (d) {
            if (inp.value.trim() !== q) return;
            var all = form.getAttribute('action') + '?q=' + encodeURIComponent(q) + (dept ? '&dept=' + encodeURIComponent(dept.value) : '');
            box.innerHTML = d.total ? d.html + '<a class="sg-all" href="' + all + '">' + SH.msg.sgAll + ' (' + d.total + ')</a>' : '<div class="sg-none">' + SH.msg.sgNone + '</div>';
            place(); box.hidden = false;
          }).catch(function () { /* الشبكة: بيضل البحث العادي */ });
      };
      inp.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 180); });
      inp.addEventListener('focus', function () { if (box.innerHTML && inp.value.trim().length >= 2) { place(); box.hidden = false; } });
      inp.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' && !box.hidden) { var a = box.querySelector('a'); if (a) { e.preventDefault(); a.focus(); } } else if (e.key === 'Escape') close(); });
      box.addEventListener('keydown', function (e) {
        var links = $$('a', box), i = links.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (i > 0) links[i - 1].focus(); else inp.focus(); }
        else if (e.key === 'Escape') { close(); inp.focus(); }
      });
      document.addEventListener('click', function (e) { if (!box.contains(e.target) && !form.contains(e.target)) close(); });
      window.addEventListener('resize', function () { if (!box.hidden) place(); });
      window.addEventListener('scroll', function () { if (!box.hidden) place(); }, { passive: true });
    });
  })();

  /* الصفحة بتتجهّز قبل الضغط للمتصفحات اللي ما بتدعم «speculationrules» (سفاري مثلاً): أول ما الإصبع يلمس الرابط
     أو الماوس يوقف عليه، بنطلب الصفحة بالخلفية، فلما ينضغط بيرجع «نفس الصفحة» (304) بسرعة. */
  (function () {
    if (!window.fetch || (HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'))) return;
    if (navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''))) return;
    var done = {}, lang = '/' + (SH.lang || 'ar'), skip = /\/(cart|checkout|track|design|invoice|order|wishlist)(\/|$|\?)/;
    var warm = function (a) {
      if (!a || !a.href || a.target === '_blank' || a.hasAttribute('hreflang') || a.hasAttribute('data-no-prefetch')) return;
      var u; try { u = new URL(a.href); } catch (x) { return; }
      if (u.origin !== location.origin || (u.pathname !== lang && u.pathname.indexOf(lang + '/') !== 0) || skip.test(u.pathname) || u.href === location.href) return;
      var k = u.pathname + u.search; if (done[k]) return; done[k] = 1;
      fetch(k, { credentials: 'same-origin', headers: { Purpose: 'prefetch' } }).catch(function () { /* */ });
    };
    var t = 0;
    document.addEventListener('touchstart', function (e) { warm(e.target.closest && e.target.closest('a')); }, { passive: true, capture: true });
    document.addEventListener('mouseover', function (e) { var a = e.target.closest && e.target.closest('a'); clearTimeout(t); if (a) t = setTimeout(function () { warm(a); }, 80); }, { passive: true });
  })();

  /* الزبون الراجع: التلفون بيتذكّر الاسم والرقم والمنطقة والعنوان من آخر طلب (على جهازه بس، مش على السيرفر)
     وبيعبّيهم بالطلب الجاي، ومعها زر «امسحها». */
  (function () {
    var f = document.getElementById('checkout-form'); if (!f || !window.localStorage) return;
    var KEY = 'sh_me', keys = ['name', 'phone', 'business', 'email', 'zone', 'city', 'address'];
    var saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (x) { saved = null; }
    var empty = keys.every(function (k) { var el = f.elements[k]; return !el || !el.value; });
    if (saved && empty) {
      keys.forEach(function (k) { var el = f.elements[k]; if (el && saved[k] != null && !el.value) { el.value = saved[k]; el.dispatchEvent(new Event('change', { bubbles: true })); } });
      var grid = f.querySelector('.form-grid');
      if (grid) {
        var note = document.createElement('p'); note.className = 'muted small sg-saved';
        note.appendChild(document.createTextNode(SH.msg.saved + ' '));
        var b = document.createElement('button'); b.type = 'button'; b.className = 'linkish'; b.textContent = SH.msg.forget; note.appendChild(b);
        b.addEventListener('click', function () {
          try { localStorage.setItem(KEY, 'null'); } catch (x) { /* */ }
          keys.forEach(function (k) { var el = f.elements[k]; if (el) { el.value = ''; el.dispatchEvent(new Event('change', { bubbles: true })); } });
          note.style.display = 'none';
        });
        grid.parentNode.insertBefore(note, grid);
      }
    }
    f.addEventListener('submit', function () {
      var o = {}; keys.forEach(function (k) { var el = f.elements[k]; if (el) o[k] = String(el.value || '').slice(0, 300); });
      if (o.name && o.phone) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (x) { /* */ } }
    });
  })();
})();
