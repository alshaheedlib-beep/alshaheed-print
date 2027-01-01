import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  html, raw, money, int, num, slugify, sign, unsign, safeEqual, parseCookies, cookieHeader, parseBody, saveImage, saveArtwork,
  sendHtml, redirect, send, rateLimit, clientIp, isHttps, SEC_HEADERS, DATA_DIR, SECRET,
} from './util.mjs';
import { all, get, run, tx, getSettings, setSetting } from './db.mjs';
import { ORDER_STATUSES, PAY_STATUSES, QUOTE_STATUSES, DEPT_MODES } from './i18n.mjs';
import { restock, orderItems } from './cart.mjs';
import { parseTiers, formatTiers } from './pricing.mjs';
import { fontsAdmin, fontsSave } from './fonts.mjs';
import { seoAdmin, SEO_KEYS, siteUrl } from './seo.mjs';
import { speedSummary } from './speed.mjs';
import { invoicePage } from './invoice.mjs';
import { mailConf, saveMailConf, mailReady, sendMail, emailOk } from './mailer.mjs';
import { DSTATUS_AR, DSTATUS_CLS, thread, addMessage, assignDesigner, approve, hashPassword, checkPassword, normPhone, designLink } from './design.mjs';

/* ---------- credentials ---------- */
function adminPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const file = path.join(DATA_DIR, '.admin-password');
  try { return fs.readFileSync(file, 'utf8').trim(); } catch {}
  const pw = crypto.randomBytes(9).toString('base64url');
  fs.writeFileSync(file, pw, { mode: 0o600 });
  console.log(`\n  ⚠ No ADMIN_PASSWORD set. Generated admin password: ${pw}\n    (saved in ${file})\n`);
  return pw;
}
const PASSWORD = adminPassword();
function passwordOk(pw) {
  const own = getSettings().admin_pass_hash;
  if (own) return checkPassword(pw, own);
  return safeEqual(pw, PASSWORD); // before a password is set from الإعدادات: the one in the server's data folder
}
const SESSION_MS = 12 * 60 * 60 * 1000;
const COOKIE = 'sh_admin';

const sessVer = () => getSettings().admin_sess_ver || '0';
const bumpSessions = () => setSetting('admin_sess_ver', String(Date.now())); // كل الجلسات القديمة بتطلع
function session(req) {
  const v = unsign(parseCookies(req)[COOKIE]);
  if (!v) return null;
  const [sid, exp, ver = '0'] = v.split('.');
  if (!sid || Number(exp) < Date.now() || ver !== sessVer()) return null;
  return { sid, csrf: crypto.createHmac('sha256', SECRET).update('csrf:' + sid).digest('base64url') };
}
const newSessionCookie = (req) =>
  cookieHeader(COOKIE, sign(`${crypto.randomBytes(12).toString('hex')}.${Date.now() + SESSION_MS}.${sessVer()}`), { maxAge: SESSION_MS / 1000, sameSite: 'Strict', secure: isHttps(req), path: '/admin' });

/* ---------- labels ---------- */
const STATUS_AR = { new: 'جديد', design: 'بالتصميم', approved: 'تم اعتماد التصميم', printing: 'بالطباعة', shipped: 'خرج للتوصيل', delivered: 'تم التسليم', cancelled: 'ملغي' };
const STATUS_CLS = { new: 'st-new', design: 'st-confirmed', approved: 'st-confirmed', printing: 'st-preparing', shipped: 'st-shipped', delivered: 'st-delivered', cancelled: 'st-cancelled' };
const PAY_AR = { pending: 'بانتظار الدفع', paid: 'مدفوع', refunded: 'مُسترد' };
const METHOD_AR = { cod: 'عند الاستلام', card: 'تحويل / بطاقة' };
const QSTATUS_AR = { new: 'جديد', contacted: 'تم التواصل', quoted: 'تم إرسال السعر', won: 'تم الاتفاق', lost: 'لم يتم' };
const QSTATUS_CLS = { new: 'st-new', contacted: 'st-confirmed', quoted: 'st-preparing', won: 'st-delivered', lost: 'st-cancelled' };
const MODE_AR = { cart: 'شراء مباشر (سلة)', quote: 'طلب عرض سعر', wholesale: 'جملة (سلة + أسعار كميات)' };
const str = (v, max = 500) => String(Array.isArray(v) ? v[0] : v ?? '').trim().slice(0, max);
const arr = (v) => (v == null ? [] : [].concat(v));
const time = (s) => html`<time data-utc="${s}">${s}</time>`;
const badge = (cls, text) => html`<span class="b ${cls}">${text}</span>`;
const stBadge = (s) => badge(STATUS_CLS[s] || 'st-new', STATUS_AR[s] || s);
const qBadge = (s) => badge(QSTATUS_CLS[s] || 'st-new', QSTATUS_AR[s] || s);
const toWa = (phone, cc) => {
  let d = String(phone).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = String(cc || '970') + d.slice(1);
  return d;
};
const fileLink = (p, name) => (p ? html`<a class="btn sm" href="${p}" target="_blank" rel="noopener">${/\.pdf$/i.test(p) ? 'تنزيل الملف (PDF)' : 'عرض الملف'}</a>${name ? html` <small class="ltr">${name}</small>` : ''}` : html`<span class="muted">لم يُرفع ملف</span>`);

/* ---------- layout ---------- */
function shell(sess, active, title, body, flash) {
  const newOrders = get(`SELECT COUNT(*) n FROM orders WHERE status = 'new'`).n;
  const newQuotes = get(`SELECT COUNT(*) n FROM quotes WHERE status = 'new'`).n;
  const designAlerts = get(`SELECT COUNT(*) n FROM orders WHERE design = 1 AND status != 'cancelled' AND (design_status = 'waiting' OR unread_admin > 0)`).n;
  const nav = [['', 'لوحة المعلومات', 'dash'], ['/orders', 'الطلبات', 'orders', newOrders], ['/quotes', 'طلبات عروض الأسعار', 'quotes', newQuotes], ['/designs', 'التصاميم والمصممين', 'designs', designAlerts], ['/products', 'المنتجات', 'products'], ['/pricing', 'تسعير سريع', 'pricing', pendingCount()], ['/sections', 'الأقسام والفئات', 'sections'], ['/zones', 'مناطق التوصيل', 'zones'], ['/fonts', 'الخطوط', 'fonts'], ['/seo', 'السيو وجوجل', 'seo'], ['/speed', 'سرعة الموقع', 'speed'], ['/settings', 'الإعدادات', 'settings']];
  return html`<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${title} · لوحة التحكم</title>
<link rel="icon" href="/img/favicon.png" type="image/png">
<link rel="stylesheet" href="/css/admin.css?v=5"></head><body>
<aside class="side"><a class="brand" href="/admin"><img src="/img/logo-light.png" alt="" width="34" height="42"> مطبعة الشهيد <small>لوحة التحكم</small></a>
<nav>${nav.map(([h, l, k, n]) => html`<a href="/admin${h}" ${active === k ? raw('class="on"') : ''}>${l}${n ? html` <i class="dot">${n}</i>` : ''}</a>`)}
<a href="/ar" target="_blank" rel="noopener" class="ext">عرض الموقع ↗</a>
<form method="post" action="/admin/logout"><input type="hidden" name="_csrf" value="${sess.csrf}"><button class="linkish">تسجيل الخروج</button></form></nav></aside>
<main class="main"><header class="top"><h1>${title}</h1></header>
${flash ? html`<div class="flash ${flash.type}" role="status">${flash.text}</div>` : ''}
${body}</main><script src="/js/admin.js?v=3" defer></script></body></html>`;
}
const csrf = (s) => html`<input type="hidden" name="_csrf" value="${s.csrf}">`;

function flashFrom(url) {
  const m = url.searchParams.get('m');
  if (!m) return null;
  const map = { saved: ['ok', 'تم الحفظ'], created: ['ok', 'تمت الإضافة'], deleted: ['ok', 'تم الحذف'], cancelled: ['ok', 'تم إلغاء الطلب'], locked: ['err', 'الطلب الملغي لا يمكن إعادة تفعيله. أنشئ طلباً جديداً.'], novariant: ['err', 'يجب أن يحتوي المنتج على خيار واحد على الأقل (المقاس والسعر).'], badimg: ['err', 'تعذّر رفع الصورة'] };
  const [type, text] = map[m] || (m.startsWith('!') ? ['err', m.slice(1)] : ['ok', m]);
  const extra = url.searchParams.get('e');
  return { type, text: extra ? `${text}: ${extra}` : text };
}

/* ---------- login ---------- */
function loginPage(error = '', notice = '') {
  return html`<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>تسجيل الدخول · مطبعة الشهيد</title>
<link rel="stylesheet" href="/css/admin.css?v=5"></head><body class="login"><form class="login-box" method="post" action="/admin/login">
<img src="/img/logo.png" alt="" width="80" height="99"><h1>مطبعة الشهيد</h1><p>لوحة التحكم</p>${error ? html`<div class="flash err">${error}</div>` : ''}${notice ? html`<div class="flash ok">${notice}</div>` : ''}
<label>كلمة المرور<input type="password" name="password" autofocus required autocomplete="current-password"></label>
<button class="btn primary" type="submit">دخول</button>
<p style="text-align:center;margin:14px 0 0"><a href="/admin/forgot" style="font-size:14px">نسيت كلمة السر؟</a></p></form></body></html>`;
}

/* ---------- forgot password (email link) ---------- */
const RESET_MS = 15 * 60 * 1000;
let resetTok = null; // { hash, exp } — بالذاكرة بس، ورابط واحد شغّال بأي وقت
const sha = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
function resetValid(t) {
  if (!resetTok || !t || Date.now() > resetTok.exp) return false;
  return safeEqual(sha(t), resetTok.hash);
}
function boxPage(title, inner) {
  return html`<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title} · مطبعة الشهيد</title>
<link rel="stylesheet" href="/css/admin.css?v=5"></head><body class="login"><div class="login-box">
<img src="/img/logo.png" alt="" width="80" height="99"><h1>مطبعة الشهيد</h1><p>${title}</p>${inner}</div></body></html>`;
}
const forgotForm = (msg = '') => boxPage('نسيت كلمة السر', html`${msg ? html`<div class="flash ok">${msg}</div>` : html`<p class="hint">بنبعت رابط لتغيير كلمة السر على إيميل الاسترجاع المحفوظ بالإعدادات. الرابط بيشتغل مرة وحدة، لمدة 15 دقيقة.</p>
<form method="post" action="/admin/forgot"><button class="btn primary" type="submit">ابعت الرابط</button></form>`}
<p style="text-align:center;margin:14px 0 0"><a href="/admin/login" style="font-size:14px">رجوع لتسجيل الدخول</a></p>`);
const resetForm = (t, error = '') => boxPage('كلمة سر جديدة', html`${error ? html`<div class="flash err">${error}</div>` : ''}
<form method="post" action="/admin/reset"><input type="hidden" name="t" value="${t}">
<label>كلمة السر الجديدة<input type="password" name="next" required minlength="8" autocomplete="new-password" autofocus></label>
<label>أعد كتابتها<input type="password" name="next2" required minlength="8" autocomplete="new-password"></label>
<button class="btn primary" type="submit">حفظ كلمة السر</button></form>`);
const expiredPage = () => boxPage('الرابط انتهى', html`<div class="flash err">الرابط انتهى أو انستعمل قبل. اطلب رابط جديد.</div>
<p style="text-align:center"><a class="btn" href="/admin/forgot">طلب رابط جديد</a></p>`);
const FORGOT_SENT = 'إذا كان إيميل الاسترجاع مجهّز بالإعدادات، رح يوصلك رابط خلال دقيقة. شوف كمان مجلد Spam.';
async function forgotSend(req) {
  const c = mailConf();
  if (!mailReady(c)) { console.log('[admin] forgot password: mail is not set up in settings'); return; }
  const t = crypto.randomBytes(32).toString('base64url');
  resetTok = { hash: sha(t), exp: Date.now() + RESET_MS };
  const base = siteUrl(getSettings(), '').replace(/\/+$/, '');
  const link = `${/^https:\/\//.test(base) ? base : 'https://alshaheed.ps'}/admin/reset?t=${t}`;
  try {
    await sendMail({ ...c, subject: 'رابط تغيير كلمة سر لوحة التحكم — مطبعة الشهيد', text:
      `طلب حدا تغيير كلمة سر لوحة تحكم مطبعة الشهيد.\n\nلتغييرها افتح هالرابط خلال 15 دقيقة (بيشتغل مرة وحدة):\n${link}\n\nإذا مش إنت اللي طلب، تجاهل هالإيميل وكلمة السر بتضل زي ما هي.\nالطلب من: ${clientIp(req)} — ${new Date().toISOString()}` });
    console.log('[admin] forgot password: reset link sent');
  } catch (e) { resetTok = null; console.error('[admin] forgot password: send failed:', e.message); }
}

/* ---------- router ---------- */
export async function handleAdmin(req, res, url, sub) {
  const S = (body, status = 200, headers = {}) => sendHtml(res, body.toString(), status, { ...SEC_HEADERS, 'Cache-Control': 'no-store', ...headers });
  const to = (loc, m, extra) => redirect(res, `/admin${loc}${m ? (loc.includes('?') ? '&' : '?') + 'm=' + encodeURIComponent(m) + (extra ? '&e=' + encodeURIComponent(extra) : '') : ''}`);

  if (sub === '/login') {
    if (req.method === 'GET') return S(loginPage());
    const { fields } = await parseBody(req, 8 * 1024);
    if (!rateLimit('adm:' + clientIp(req), 8, 10 * 60 * 1000)) return S(loginPage('محاولات كثيرة، حاول بعد قليل'), 429);
    if (passwordOk(str(fields.password, 200))) return redirect(res, '/admin', 303, { 'Set-Cookie': newSessionCookie(req) });
    return S(loginPage('كلمة المرور غير صحيحة'), 401);
  }

  if (sub === '/forgot') {
    if (req.method === 'GET') return S(forgotForm());
    await parseBody(req, 1024);
    const ip = clientIp(req);
    if (!rateLimit('fg:' + ip, 3, 60 * 60 * 1000) || !rateLimit('fg:all', 3, 60 * 60 * 1000)) return S(forgotForm('طلبت كذا رابط بآخر ساعة. استنى شوي وجرّب مرة ثانية.'), 429);
    await forgotSend(req);
    return S(forgotForm(FORGOT_SENT));
  }
  if (sub === '/reset') {
    if (req.method === 'GET') { const t = str(url.searchParams.get('t'), 100); return resetValid(t) ? S(resetForm(t)) : S(expiredPage(), 410); }
    const { fields: f } = await parseBody(req, 4 * 1024);
    if (!rateLimit('rs:' + clientIp(req), 10, 15 * 60 * 1000)) return S(expiredPage(), 429);
    const t = str(f.t, 100);
    if (!resetValid(t)) return S(expiredPage(), 410);
    const next = str(f.next, 200);
    if (next.length < 8) return S(resetForm(t, 'كلمة السر لازم تكون 8 أحرف أو أكثر'), 422);
    if (next !== str(f.next2, 200)) return S(resetForm(t, 'كلمتين السر مش متطابقات'), 422);
    setSetting('admin_pass_hash', hashPassword(next));
    resetTok = null; bumpSessions();
    console.log('[admin] password changed from an email reset link');
    return S(loginPage('', 'تم تغيير كلمة السر ✓ ادخل بالكلمة الجديدة.'));
  }

  const sess = session(req);
  if (!sess) return redirect(res, '/admin/login');

  let fields = {}, files = {};
  if (req.method === 'POST') {
    ({ fields, files } = await parseBody(req, 12 * 1024 * 1024));
    if (!safeEqual(str(fields._csrf, 100), sess.csrf)) return send(res, 403, 'Invalid CSRF token');
  }
  if (sub === '/logout' && req.method === 'POST') return redirect(res, '/admin/login', 303, { 'Set-Cookie': cookieHeader(COOKIE, '', { maxAge: 0, path: '/admin', sameSite: 'Strict' }) });

  const flash = flashFrom(url);
  let m;
  try {
    if (sub === '/' || sub === '') return S(dashboard(sess, flash));
    if (sub === '/orders') return S(ordersList(sess, url, flash));
    if ((m = /^\/orders\/(\d+)\/invoice$/.exec(sub))) {
      const o = get('SELECT * FROM orders WHERE id = ?', +m[1]);
      return o ? S(invoicePage(o, { admin: true, site: process.env.SITE_URL || `${isHttps(req) ? 'https' : 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}` })) : send(res, 404, 'Not found');
    }
    if ((m = /^\/orders\/(\d+)$/.exec(sub))) {
      if (req.method === 'POST') return orderUpdate(+m[1], fields, to, files);
      const v = orderDetail(sess, +m[1], flash, process.env.SITE_URL || `${isHttps(req) ? 'https' : 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`);
      return v ? S(v) : send(res, 404, 'Not found');
    }
    if (sub === '/designs') {
      if (req.method === 'POST') return designerSave(fields, to);
      return S(designsPage(sess, url, flash));
    }
    if (sub === '/quotes') return S(quotesList(sess, url, flash));
    if ((m = /^\/quotes\/(\d+)$/.exec(sub))) {
      if (req.method === 'POST') return quoteUpdate(+m[1], fields, to);
      const v = quoteDetail(sess, +m[1], flash);
      return v ? S(v) : send(res, 404, 'Not found');
    }
    if (sub === '/products') return S(productsList(sess, url, flash));
    if (sub === '/pricing') {
      if (req.method === 'POST') return pricingSave(fields, to, str(fields.view, 10));
      return S(pricingPage(sess, url, flash));
    }
    if (sub === '/products/order' && req.method === 'POST') {
      tx(() => { for (const [k, v] of Object.entries(fields)) { const mm = /^pos_(\d+)$/.exec(k); if (mm) run('UPDATE products SET pos = ? WHERE id = ?', Math.max(0, Math.min(999, int(v))), +mm[1]); } });
      let back = String(req.headers.referer || '').replace(/^https?:\/\/[^/]+/, '').replace(/[?&]m=[^&]*/g, '').replace(/\?&/, '?');
      if (!back.startsWith('/admin/products')) back = '/admin/products';
      return redirect(res, back + (back.includes('?') ? '&' : '?') + 'm=saved', 303);
    }
    if (sub === '/products/new') {
      if (req.method === 'POST') return productSave(null, fields, files, to);
      return S(productForm(sess, null, flash, url));
    }
    if ((m = /^\/products\/(\d+)\/delete$/.exec(sub)) && req.method === 'POST') { run('DELETE FROM products WHERE id = ?', +m[1]); return to('/products', 'deleted'); }
    if ((m = /^\/products\/(\d+)\/toggle$/.exec(sub)) && req.method === 'POST') { run('UPDATE products SET active = 1 - active WHERE id = ?', +m[1]); return to('/products', 'saved'); }
    if ((m = /^\/products\/(\d+)$/.exec(sub))) {
      if (req.method === 'POST') return productSave(+m[1], fields, files, to);
      const v = productForm(sess, +m[1], flash, url);
      return v ? S(v) : send(res, 404, 'Not found');
    }
    if (sub === '/sections') {
      if (req.method === 'POST') return sectionSave(fields, files, to);
      return S(sectionsPage(sess, flash));
    }
    if (sub === '/zones') {
      if (req.method === 'POST') return zoneSave(fields, to);
      return S(zonesPage(sess, flash));
    }
    if (sub === '/seo') {
      if (req.method === 'POST') { for (const k of SEO_KEYS) if (k in fields) setSetting(k, str(fields[k], 1000)); return to('/seo', 'saved'); }
      return S(shell(sess, 'seo', 'السيو وجوجل', seoAdmin({ S: getSettings(), csrf: csrf(sess), site: siteUrl(getSettings(), '') }), flash));
    }
    if (sub === '/speed') return S(shell(sess, 'speed', 'سرعة الموقع', speedPage(), flash));
    if (sub === '/fonts') {
      if (req.method === 'POST') { const [code, extra] = fontsSave(fields, files, getSettings(), setSetting); return to('/fonts', code, extra); }
      return S(shell(sess, 'fonts', 'خطوط الموقع', fontsAdmin({ S: getSettings(), csrf: csrf(sess) }), flash));
    }
    if (sub === '/password' && req.method === 'POST') {
      if (!passwordOk(str(fields.current, 200))) return to('/settings', '!كلمة السر الحالية غلط');
      const next = str(fields.next, 200);
      if (next.length < 8) return to('/settings', '!كلمة السر الجديدة لازم تكون 8 أحرف أو أكثر');
      if (next !== str(fields.next2, 200)) return to('/settings', '!كلمتين السر مش متطابقات');
      setSetting('admin_pass_hash', hashPassword(next));
      bumpSessions(); resetTok = null;
      return redirect(res, '/admin/settings?m=' + encodeURIComponent('تم تغيير كلمة السر ✓'), 303, { 'Set-Cookie': newSessionCookie(req) }); // هالجهاز بيضل داخل، والباقي بيطلعوا
    }
    if (sub === '/mail' && req.method === 'POST') {
      const c = mailConf();
      const to2 = str(fields.mail_to, 120).toLowerCase(), user = str(fields.mail_user, 120).toLowerCase(), pass = str(fields.mail_pass, 100).replace(/\s+/g, '');
      if (to2 && !emailOk(to2)) return to('/settings', '!إيميل الاسترجاع مش صحيح');
      if (user && !emailOk(user)) return to('/settings', '!إيميل Gmail المرسل مش صحيح');
      const next = { to: to2, user, pass: pass || (user === c.user ? c.pass : '') };
      saveMailConf(next);
      if (str(fields.act, 10) !== 'test') return to('/settings', 'تم حفظ إعدادات الإيميل');
      if (!mailReady(next)) return to('/settings', '!عبّي الخانات الثلاث قبل التجربة');
      if (!rateLimit('mtest', 5, 60 * 60 * 1000)) return to('/settings', '!جرّبت كثير بآخر ساعة، استنى شوي');
      try { await sendMail({ ...next, subject: 'تجربة إيميل الاسترجاع — مطبعة الشهيد', text: 'وصل ✓ هيك زر «نسيت كلمة السر» بلوحة تحكم مطبعة الشهيد جاهز.' }); return to('/settings', 'انبعت إيميل التجربة ✓ شوف إيميلك'); }
      catch (e) { return to('/settings', '!ما انبعت الإيميل', /535|534|Username and Password/i.test(e.message) ? 'Gmail رفض كلمة سر التطبيق' : e.message.slice(0, 80)); }
    }
    if (sub === '/settings') {
      if (req.method === 'POST') return settingsSave(fields, to);
      return S(settingsPage(sess, flash));
    }
  } catch (e) {
    console.error('[admin]', e);
    return S(shell(sess, '', 'خطأ', html`<div class="card"><p>حدث خطأ: ${e.message}</p><a class="btn" href="/admin">رجوع</a></div>`), 500);
  }
  return false;
}

/* ---------- dashboard ---------- */
function dashboard(sess, flash) {
  const today = get(`SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE date(created_at) = date('now') AND status != 'cancelled'`);
  const week = get(`SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE created_at >= datetime('now','-7 days') AND status != 'cancelled'`);
  const month = get(`SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE created_at >= datetime('now','-30 days') AND status != 'cancelled'`);
  const pending = get(`SELECT COUNT(*) n FROM orders WHERE status = 'new'`).n;
  const inWork = get(`SELECT COUNT(*) n FROM orders WHERE status IN ('design','approved','printing')`).n;
  const newQ = get(`SELECT COUNT(*) n FROM quotes WHERE status = 'new'`).n;
  const recent = all(`SELECT * FROM orders ORDER BY id DESC LIMIT 8`);
  const recentQ = all(`SELECT * FROM quotes ORDER BY id DESC LIMIT 6`);
  const top = all(`SELECT id, name_ar, sold FROM products WHERE sold > 0 ORDER BY sold DESC LIMIT 5`);
  const stat = (label, val, sub, cls = '', href = '') => html`<a class="stat ${cls}" ${href ? raw(`href="${href}"`) : ''}><span>${label}</span><b>${val}</b>${sub ? html`<small>${sub}</small>` : ''}</a>`;
  return shell(sess, 'dash', 'لوحة المعلومات', html`
    <div class="stats">
      ${stat('طلبات جديدة', pending, 'بانتظار التواصل وتأكيد التصميم', pending ? 'warn' : '', '/admin/orders?status=new')}
      ${stat('عروض أسعار جديدة', newQ, 'لافتات، تسويق وطلبات خاصة', newQ ? 'warn' : '', '/admin/quotes?status=new')}
      ${stat('قيد التنفيذ', inWork, 'تصميم / اعتماد / طباعة', '', '/admin/orders')}
      ${stat('طلبات اليوم', today.n, money(today.s))}
      ${stat('آخر 7 أيام', money(week.s), week.n + ' طلب')}
      ${stat('آخر 30 يوماً', money(month.s), month.n + ' طلب')}
    </div>
    <div class="cols">
      <section class="card"><h2>آخر الطلبات</h2>${ordersTable(recent, true)}<p><a href="/admin/orders">كل الطلبات ←</a></p></section>
      <div>
        <section class="card"><h2>آخر طلبات عروض الأسعار</h2>${quotesTable(recentQ, true)}<p><a href="/admin/quotes">كل الطلبات ←</a></p></section>
        <section class="card"><h2>الأكثر طلباً</h2>${top.length ? html`<table>${top.map((p) => html`<tr><td><a href="/admin/products/${p.id}">${p.name_ar}</a></td><td class="end">${p.sold}</td></tr>`)}</table>` : html`<p class="muted">لا توجد طلبات بعد.</p>`}</section>
      </div>
    </div>`, flash);
}

/* ---------- orders ---------- */
function ordersTable(rows, compact = false) {
  if (!rows.length) return html`<p class="muted">لا توجد طلبات.</p>`;
  if (compact) return html`<div class="tw"><table><tbody>${rows.map((o) => html`<tr><td><a href="/admin/orders/${o.id}"><b class="ltr">${o.number}</b></a><br><small>${time(o.created_at)}</small></td><td>${o.name}${o.business ? html`<br><small>${o.business}</small>` : ''}</td><td><b>${money(o.total)}</b></td><td>${stBadge(o.status)}</td></tr>`)}</tbody></table></div>`;
  return html`<div class="tw"><table><thead><tr><th>الطلب</th><th>التاريخ</th><th>العميل</th><th>المنطقة</th><th>المجموع</th><th>الشعار / التصميم</th><th>الدفع</th><th>الحالة</th></tr></thead><tbody>
    ${rows.map((o) => html`<tr><td><a href="/admin/orders/${o.id}"><b class="ltr">${o.number}</b></a></td><td>${time(o.created_at)}</td><td>${o.name}<br><small class="ltr">${o.phone}</small></td><td>${o.zone_name}</td><td><b>${money(o.total)}</b></td>
    <td>${o.design ? badge(DSTATUS_CLS[o.design_status] || 'st-new', 'تصميم: ' + (DSTATUS_AR[o.design_status] || '')) : o.logo ? badge('st-delivered', 'مرفوع') : badge('st-new', 'بانتظار')}</td>
    <td>${METHOD_AR[o.payment_method]}<br>${badge(o.payment_status === 'paid' ? 'st-delivered' : 'st-new', PAY_AR[o.payment_status])}</td><td>${stBadge(o.status)}</td></tr>`)}</tbody></table></div>`;
}
function ordersList(sess, url, flash) {
  const status = ORDER_STATUSES.includes(url.searchParams.get('status')) ? url.searchParams.get('status') : '';
  const q = str(url.searchParams.get('q'), 60);
  const page = Math.max(1, int(url.searchParams.get('page'), 1)), per = 30;
  const where = [], p = [];
  if (status) { where.push('status = ?'); p.push(status); }
  if (q) { where.push('(number LIKE ? OR phone LIKE ? OR name LIKE ? OR business LIKE ?)'); p.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`); }
  const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const total = get(`SELECT COUNT(*) n FROM orders ${W}`, ...p).n;
  const rows = all(`SELECT * FROM orders ${W} ORDER BY id DESC LIMIT ${per} OFFSET ${(page - 1) * per}`, ...p);
  const pages = Math.max(1, Math.ceil(total / per));
  const link = (o) => '/admin/orders?' + new URLSearchParams({ ...(status && { status }), ...(q && { q }), ...o }).toString();
  return shell(sess, 'orders', 'الطلبات', html`
    <form class="filters" method="get"><input name="q" value="${q}" placeholder="رقم الطلب / الهاتف / الاسم / المحل">
      <select name="status"><option value="">كل الحالات</option>${ORDER_STATUSES.map((s) => html`<option value="${s}" ${s === status ? raw('selected') : ''}>${STATUS_AR[s]}</option>`)}</select>
      <button class="btn">بحث</button></form>
    <section class="card">${ordersTable(rows)}
    ${pages > 1 ? html`<div class="pager">${page > 1 ? html`<a href="${link({ page: page - 1 })}">السابق</a>` : ''}<span>${page} / ${pages}</span>${page < pages ? html`<a href="${link({ page: page + 1 })}">التالي</a>` : ''}</div>` : ''}</section>`, flash);
}
function orderDetail(sess, id, flash, site = '') {
  const o = get('SELECT * FROM orders WHERE id = ?', id);
  if (!o) return null;
  const items = orderItems(id);
  const cc = getSettings().phone_cc;
  const wa = `https://wa.me/${toWa(o.phone, cc)}?text=${encodeURIComponent(`مرحباً ${o.name}، معك مطبعة الشهيد بخصوص طلبك ${o.number}`)}`;
  const locked = o.status === 'cancelled';
  return shell(sess, 'orders', `طلب ${o.number}`, html`
    <div class="cols">
      <div>
        <section class="card"><h2>المنتجات</h2><div class="tw"><table><tbody>
          ${items.map((i) => html`<tr><td>${i.name}<br><small>${i.variant_label}${i.discount ? ` · خصم ${i.discount}%` : ''}${i.fee ? ` · + ${money(i.fee)} ثابتة` : ''}</small></td><td class="ltr">× ${i.qty}</td><td>${money(i.price)}</td><td class="end">${money(i.price * i.qty + (i.fee || 0))}</td></tr>`)}
          <tr><td colspan="3">مجموع المنتجات</td><td class="end">${money(o.subtotal)}</td></tr>
          ${o.design ? html`<tr><td colspan="3">رسوم التصميم</td><td class="end">${money(o.design_fee)}</td></tr>` : ''}
          <tr><td colspan="3">التوصيل (${o.zone_name})</td><td class="end">${o.shipping ? money(o.shipping) : 'مجاني'}</td></tr>
          <tr class="tot"><td colspan="3">الإجمالي</td><td class="end">${money(o.total)}</td></tr></tbody></table></div></section>
        ${o.design ? designCard(sess, o, site) : ''}
        <section class="card"><h2>${o.design ? 'ملف مرجعي من العميل' : 'الشعار / التصميم'}</h2>
          ${o.logo && !/\.pdf$/i.test(o.logo) ? html`<p><img src="${o.logo}" alt="" style="max-width:220px;max-height:220px;background:#f4f6fa;border-radius:8px;padding:8px"></p>` : ''}
          <p>${fileLink(o.logo, o.logo_name)}</p>
          ${o.notes ? html`<h3>ملاحظات الطباعة</h3><p style="white-space:pre-wrap">${o.notes}</p>` : ''}</section>
      </div>
      <div>
        <section class="card"><h2>العميل</h2>
          <dl><dt>الاسم</dt><dd>${o.name}</dd>${o.business ? html`<dt>المحل / الشركة</dt><dd>${o.business}</dd>` : ''}<dt>الهاتف</dt><dd class="ltr">${o.phone}</dd>${o.email ? html`<dt>البريد</dt><dd class="ltr">${o.email}</dd>` : ''}
          <dt>المنطقة</dt><dd>${o.zone_name}${o.city ? ' — ' + o.city : ''}</dd><dt>العنوان</dt><dd>${o.address}</dd>
          <dt>التاريخ</dt><dd>${time(o.created_at)}</dd></dl>
          <a class="btn wa" href="${wa}" target="_blank" rel="noopener">مراسلة العميل على واتساب</a>
          <a class="btn" href="/admin/orders/${o.id}/invoice" target="_blank" rel="noopener">الفاتورة${o.invoice_no ? ` ${o.invoice_no}` : ''} — عرض وطباعة</a></section>
        <section class="card"><h2>إدارة الطلب</h2>
          <form method="post" class="stack">${csrf(sess)}
            <label>حالة الطلب<select name="status" ${locked ? raw('disabled') : ''}>${ORDER_STATUSES.map((s) => html`<option value="${s}" ${s === o.status ? raw('selected') : ''}>${STATUS_AR[s]}</option>`)}</select></label>
            <label>حالة الدفع (${METHOD_AR[o.payment_method]})<select name="payment_status">${PAY_STATUSES.map((s) => html`<option value="${s}" ${s === o.payment_status ? raw('selected') : ''}>${PAY_AR[s]}</option>`)}</select></label>
            <p class="hint">المسار: جديد ← بالتصميم ← تم اعتماد التصميم ← بالطباعة ← خرج للتوصيل ← تم التسليم. العميل بيشوف الحالة من صفحة «تتبع طلبك».</p>
            <button class="btn primary">حفظ</button></form></section>
      </div></div>`, flash);
}
function orderUpdate(id, f, to, files = {}) {
  const o = get('SELECT * FROM orders WHERE id = ?', id);
  if (!o) return to('/orders');
  const act = str(f.act);
  if (act === 'assign') { assignDesigner(o, int(f.designer_id) || null); return to(`/orders/${id}`, 'saved'); }
  if (act === 'approve') return to(`/orders/${id}`, approve(o) ? 'saved' : '!ما في نموذج للاعتماد');
  if (act === 'dmsg') {
    let file = null;
    try { file = saveArtwork(files.file); } catch (e) { return to(`/orders/${id}`, 'badimg', e.message); }
    const body = str(f.body, 3000);
    if (!body && !file) return to(`/orders/${id}`);
    addMessage(o, 'admin', { body, file, proof: f.proof === '1' && !!file });
    return to(`/orders/${id}`, 'saved');
  }
  const status = ORDER_STATUSES.includes(str(f.status)) ? str(f.status) : o.status;
  const pay = PAY_STATUSES.includes(str(f.payment_status)) ? str(f.payment_status) : o.payment_status;
  if (o.status === 'cancelled' && status !== 'cancelled') return to(`/orders/${id}`, 'locked');
  tx(() => {
    run('UPDATE orders SET status = ?, payment_status = ? WHERE id = ?', status, pay, id);
    if (status === 'cancelled' && o.status !== 'cancelled') restock(id);
  });
  return to(`/orders/${id}`, status === 'cancelled' && o.status !== 'cancelled' ? 'cancelled' : 'saved');
}

/* ---------- quotes ---------- */
function quotesTable(rows, compact = false) {
  if (!rows.length) return html`<p class="muted">لا توجد طلبات عروض أسعار.</p>`;
  if (compact) return html`<div class="tw"><table><tbody>${rows.map((q) => html`<tr><td><a href="/admin/quotes/${q.id}"><b class="ltr">${q.number}</b></a><br><small>${q.product_name || q.department_name}</small></td><td>${q.name}</td><td>${qBadge(q.status)}</td></tr>`)}</tbody></table></div>`;
  return html`<div class="tw"><table><thead><tr><th>الرقم</th><th>التاريخ</th><th>القسم / المنتج</th><th>العميل</th><th>المقاس</th><th>ملف</th><th>الحالة</th></tr></thead><tbody>
    ${rows.map((q) => html`<tr><td><a href="/admin/quotes/${q.id}"><b class="ltr">${q.number}</b></a></td><td>${time(q.created_at)}</td><td>${q.department_name}${q.product_name ? html`<br><small>${q.product_name}</small>` : ''}</td>
      <td>${q.name}${q.business ? html`<br><small>${q.business}</small>` : ''}<br><small class="ltr">${q.phone}</small></td><td class="ltr">${q.width && q.height ? `${q.width}×${q.height}` : '—'}</td>
      <td>${q.file ? badge('st-delivered', 'نعم') : '—'}</td><td>${qBadge(q.status)}</td></tr>`)}</tbody></table></div>`;
}
function quotesList(sess, url, flash) {
  const status = QUOTE_STATUSES.includes(url.searchParams.get('status')) ? url.searchParams.get('status') : '';
  const q = str(url.searchParams.get('q'), 60);
  const where = [], p = [];
  if (status) { where.push('status = ?'); p.push(status); }
  if (q) { where.push('(number LIKE ? OR phone LIKE ? OR name LIKE ? OR business LIKE ? OR details LIKE ?)'); p.push(...Array(5).fill(`%${q}%`)); }
  const rows = all(`SELECT * FROM quotes ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 200`, ...p);
  return shell(sess, 'quotes', 'طلبات عروض الأسعار', html`
    <form class="filters" method="get"><input name="q" value="${q}" placeholder="الرقم / الهاتف / الاسم / التفاصيل">
      <select name="status"><option value="">كل الحالات</option>${QUOTE_STATUSES.map((s) => html`<option value="${s}" ${s === status ? raw('selected') : ''}>${QSTATUS_AR[s]}</option>`)}</select>
      <button class="btn">بحث</button></form>
    <section class="card">${quotesTable(rows)}</section>`, flash);
}
function quoteDetail(sess, id, flash) {
  const q = get('SELECT * FROM quotes WHERE id = ?', id);
  if (!q) return null;
  const wa = `https://wa.me/${toWa(q.phone, getSettings().phone_cc)}?text=${encodeURIComponent(`مرحباً ${q.name}، معك مطبعة الشهيد بخصوص طلب عرض السعر ${q.number}${q.product_name ? ' (' + q.product_name + ')' : ''}`)}`;
  return shell(sess, 'quotes', `عرض سعر ${q.number}`, html`
    <div class="cols">
      <section class="card"><h2>تفاصيل الطلب</h2>
        <dl><dt>القسم</dt><dd>${q.department_name || '—'}</dd>${q.product_name ? html`<dt>المنتج / الخدمة</dt><dd>${q.product_name}</dd>` : ''}
        ${q.width || q.height ? html`<dt>المقاس</dt><dd class="ltr">${q.width} × ${q.height} سم${q.width && q.height ? ` (${Math.round(q.width * q.height / 100) / 100} م²)` : ''}</dd>` : ''}
        ${q.qty ? html`<dt>الكمية</dt><dd>${q.qty}</dd>` : ''}${q.budget ? html`<dt>الميزانية</dt><dd>${q.budget}</dd>` : ''}
        <dt>التاريخ</dt><dd>${time(q.created_at)}</dd></dl>
        <h3>الوصف</h3><p style="white-space:pre-wrap">${q.details || '—'}</p>
        ${q.file && !/\.pdf$/i.test(q.file) ? html`<p><img src="${q.file}" alt="" style="max-width:100%;max-height:320px;border-radius:8px"></p>` : ''}
        <p>${fileLink(q.file, q.file_name)}</p></section>
      <div>
        <section class="card"><h2>العميل</h2>
          <dl><dt>الاسم</dt><dd>${q.name}</dd>${q.business ? html`<dt>المحل / الشركة</dt><dd>${q.business}</dd>` : ''}<dt>الهاتف</dt><dd class="ltr">${q.phone}</dd>${q.city ? html`<dt>المدينة</dt><dd>${q.city}</dd>` : ''}</dl>
          <a class="btn wa" href="${wa}" target="_blank" rel="noopener">مراسلة العميل على واتساب</a></section>
        <section class="card"><h2>المتابعة</h2>
          <form method="post" class="stack">${csrf(sess)}
            <label>الحالة<select name="status">${QUOTE_STATUSES.map((s) => html`<option value="${s}" ${s === q.status ? raw('selected') : ''}>${QSTATUS_AR[s]}</option>`)}</select></label>
            <label>ملاحظات داخلية (السعر المرسل، موعد القياس…)<textarea name="admin_note" rows="4">${q.admin_note}</textarea></label>
            <button class="btn primary">حفظ</button></form></section>
      </div></div>`, flash);
}
function quoteUpdate(id, f, to) {
  const q = get('SELECT id, status FROM quotes WHERE id = ?', id);
  if (!q) return to('/quotes');
  run('UPDATE quotes SET status = ?, admin_note = ? WHERE id = ?', QUOTE_STATUSES.includes(str(f.status)) ? str(f.status) : q.status, str(f.admin_note, 2000), id);
  return to(`/quotes/${id}`, 'saved');
}

/* ---------- products ---------- */
function productsList(sess, url, flash) {
  const q = str(url.searchParams.get('q'), 60);
  const catId = int(url.searchParams.get('cat'));
  const where = [], p = [];
  if (q) { where.push('(p.name_ar LIKE ? OR p.name_en LIKE ? OR p.slug LIKE ?)'); p.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (catId) { where.push('p.category_id = ?'); p.push(catId); }
  const review = url.searchParams.get('review') === '1';
  if (review) where.push('p.review = 1');
  const nReview = get('SELECT COUNT(*) n FROM products WHERE review = 1').n;
  const rows = all(`SELECT p.*, c.name_ar cname, c.image cimage, d.name_ar dname,
    (SELECT MIN(price) FROM variants WHERE product_id = p.id) minp, (SELECT COUNT(*) FROM variants WHERE product_id = p.id) nv, (SELECT COALESCE(SUM(stock), 0) FROM variants WHERE product_id = p.id) stock
    FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN departments d ON d.id = c.department_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY d.sort, c.sort, CASE WHEN p.pos > 0 THEN 0 ELSE 1 END, p.pos, p.featured DESC, p.sold DESC, p.id LIMIT 3000`, ...p);
  return shell(sess, 'products', 'المنتجات', html`
    <div class="bar-actions"><form class="filters" method="get"><input name="q" value="${q}" placeholder="بحث بالاسم">
      ${catSelect('cat', catId, 'كل الفئات')}<label class="chk" style="margin:0;align-self:center"><input type="checkbox" name="review" value="1" ${review ? raw('checked') : ''}> راجع الأسعار (${nReview})</label><button class="btn">بحث</button></form>
      <a class="btn primary" href="/admin/products/new${catId ? '?cat=' + catId : ''}">+ منتج جديد</a></div>
    ${nReview && !review ? html`<p class="hint"><a href="/admin/products?review=1">${nReview} منتج</a> معروف لها السعر الأول بس — كل المقاسات حاطّة نفس السعر. راجعها وحط سعر كل مقاس، وبعد الحفظ بتنشال العلامة.</p>` : ''}
    <p class="hint"><b>ترتيب الظهور:</b> اكتب رقم بخانة «الترتيب» — 1 بيطلع أول المنتجات بفئته وقسمه، بعده 2، وهكذا. اللي رقمه 0 بيترتّب تلقائياً بعدهم (الأكثر طلباً أول). وبالرئيسية، «الأكثر طلباً» بيبلش بالمنتجات المرقّمة من اللي معلّم عليها «يظهر في الأكثر طلباً». ${catId ? '' : html`اختار فئة من فوق عشان تشوف ترتيبها لحالها.`}</p>
    <form id="order-form" method="post" action="/admin/products/order">${csrf(sess)}</form>
    <section class="card"><div class="tw"><table><thead><tr><th>الترتيب</th><th></th><th>المنتج</th><th>القسم / الفئة</th><th>السعر من</th><th>الحد الأدنى</th><th>الطلب</th><th>الحالة</th><th></th></tr></thead><tbody>
    ${rows.map((r) => html`<tr class="${r.active ? '' : 'off'}"><td><input form="order-form" name="pos_${r.id}" type="number" min="0" max="999" value="${r.pos || 0}" class="ltr pos-in" aria-label="ترتيب ${r.name_ar}"></td><td class="thumb"><img src="${r.image || r.cimage || '/img/favicon.png'}" alt="" width="44" height="44"></td>
      <td><a href="/admin/products/${r.id}"><b>${r.name_ar}</b></a><br><small>${r.nv} خيار · ${r.unit_ar}</small></td><td>${r.dname || '—'}<br><small>${r.cname || ''}</small></td><td>${r.minp ? money(r.minp) : '—'}${r.review ? html`<br>${badge('st-new', 'راجع السعر')}` : ''}</td>
      <td>${r.min_qty}</td><td>${r.quote ? badge('st-preparing', r.price_pending ? 'عرض سعر – السعر مش مؤكد' : 'عرض سعر') : badge('st-confirmed', 'سلة')}</td><td>${r.active && r.stock < r.min_qty ? badge('st-new', 'نفدت الكمية') : r.active ? badge('st-delivered', 'ظاهر') : badge('st-cancelled', 'مخفي')}</td>
      <td class="end"><form method="post" action="/admin/products/${r.id}/toggle" class="inline">${csrf(sess)}<button class="btn sm">${r.active ? 'إخفاء' : 'إظهار'}</button></form></td></tr>`)}
    </tbody></table></div>${rows.length ? html`<div class="row-actions" style="margin-top:12px"><button class="btn primary" form="order-form">حفظ الترتيب</button></div>` : html`<p class="muted">لا توجد منتجات.</p>`}</section>`, flash);
}

/* ---------- تسعير سريع: سعر وكميات بس لأصناف المطبعة اللي سعرها مش مؤكد ---------- */
const PENDING_SQL = `p.price_pending = 1 AND p.active = 1 AND c.department_id IN (SELECT id FROM departments WHERE slug = 'print')`;
const PROMO_SQL = "p.image LIKE '/img/products/printed/promo-%'";
function pendingCount() {
  return get(`SELECT COUNT(*) n FROM products p JOIN categories c ON c.id = p.category_id WHERE ${PENDING_SQL}`).n;
}
function pricingPage(sess, url, flash) {
  const view = url.searchParams.get('view') === 'all' ? 'all' : 'promo';
  const where = view === 'promo' ? PROMO_SQL : PENDING_SQL;
  const rows = all(`SELECT p.*, c.name_ar cname, c.image cimage FROM products p JOIN categories c ON c.id = p.category_id
    WHERE ${where} ORDER BY p.price_pending DESC, c.sort, p.id LIMIT 500`);
  const vs = new Map();
  for (const v of all(`SELECT * FROM variants WHERE product_id IN (${rows.map((r) => r.id).join(',') || 0}) ORDER BY sort, id`)) vs.set(v.product_id, [...(vs.get(v.product_id) || []), v]);
  const nPromo = get(`SELECT COUNT(*) n FROM products p WHERE ${PROMO_SQL} AND p.price_pending = 1`).n, nAll = pendingCount();
  const tab = (k, label, n) => html`<a class="btn ${view === k ? 'primary' : ''}" href="/admin/pricing${k === 'all' ? '?view=all' : ''}">${label} (${n} بدون سعر)</a>`;
  const vin = (v, r) => html`<label class="pr-v">${(vs.get(r.id) || []).length > 1 ? html`<small>${v.label_ar}</small>` : ''}<input name="price_${v.id}" type="number" step="0.01" min="0" value="${r.price_pending || !v.price ? '' : v.price}" class="ltr" placeholder="₪" aria-label="سعر ${r.name_ar} ${v.label_ar}"></label>`;
  return shell(sess, 'pricing', 'تسعير سريع', html`
    <div class="bar-actions" style="gap:8px;flex-wrap:wrap">${tab('promo', 'الأصناف الدعائية الجديدة', nPromo)}${tab('all', 'كل أصناف المطبعة بدون سعر', nAll)}</div>
    <p class="hint">اكتب <b>سعر القطعة</b> و<b>أقل كمية</b> للطلب، و<b>خصم الكميات</b> إذا بدك (كمية:نسبة، مثال <span class="ltr">100:5, 500:10</span>). أي صنف بتحط سعره بيصير شراء مباشر بالموقع لما تحفظ، والصنف اللي بتتركه فاضي بيضل «اطلب عرض سعر». لتعديل الاسم أو الصورة افتح الصنف.</p>
    <form method="post" action="/admin/pricing">${csrf(sess)}<input type="hidden" name="view" value="${view}">
    <section class="card"><div class="tw"><table class="vt pricing"><thead><tr><th></th><th>الصنف</th><th>السعر ₪</th><th>الوحدة</th><th>أقل كمية</th><th>خصم الكميات</th><th>الحالة</th></tr></thead><tbody>
    ${rows.map((r) => html`<tr><td class="thumb"><img src="${r.image || r.cimage || '/img/favicon.png'}" alt="" width="56" height="56" loading="lazy"></td>
      <td><a href="/admin/products/${r.id}"><b>${r.name_ar}</b></a><br><small>${r.cname}</small><input type="hidden" name="pid" value="${r.id}"></td>
      <td>${(vs.get(r.id) || []).map((v) => vin(v, r))}</td>
      <td><input name="unit_${r.id}" value="${r.unit_ar || ''}" placeholder="للقطعة" style="min-width:90px"></td>
      <td><input name="min_${r.id}" type="number" min="1" step="1" value="${r.min_qty || 1}" class="ltr" style="min-width:70px"></td>
      <td><input name="tiers_${r.id}" value="${formatTiers(parseTiers(r.tiers))}" class="ltr" placeholder="100:5, 500:10" style="min-width:120px"></td>
      <td>${r.price_pending ? badge('st-new', 'بدون سعر') : r.quote ? badge('st-preparing', 'عرض سعر') : badge('st-delivered', 'بالموقع بسعره')}</td></tr>`)}
    </tbody></table></div>${rows.length ? html`<div class="sticky-actions" style="margin-top:12px"><button class="btn primary lg">حفظ الأسعار</button></div>` : html`<p class="muted">ما في أصناف هون.</p>`}</section></form>`, flash);
}
function pricingSave(f, to, view) {
  let priced = 0;
  tx(() => {
    for (const pid of arr(f.pid).map((x) => int(x)).filter(Boolean)) {
      const p = get('SELECT * FROM products WHERE id = ?', pid);
      if (!p) continue;
      const vars = all('SELECT * FROM variants WHERE product_id = ? ORDER BY sort, id', pid);
      const prices = vars.map((v) => ({ v, raw: str(f['price_' + v.id], 20) }));
      const min = Math.max(1, int(f['min_' + pid], p.min_qty || 1));
      const tiers = formatTiers(parseTiers(str(f['tiers_' + pid], 300)));
      const unit = str(f['unit_' + pid], 60) || p.unit_ar || 'للقطعة';
      const filled = prices.filter((x) => x.raw !== '' && num(x.raw) > 0);
      if (!filled.length) { // بدون سعر: الكمية والوحدة بس، وبيضل عرض سعر
        run('UPDATE products SET min_qty = ?, step = MIN(step, ?), tiers = ?, unit_ar = ? WHERE id = ?', min, min, tiers, unit, pid);
        continue;
      }
      if (filled.length < prices.length && p.price_pending) continue; // خيار بدون سعر بصنف جديد: ما بنفتحه للبيع ناقص
      for (const { v, raw } of prices) if (raw !== '' && num(raw) > 0) run('UPDATE variants SET price = ? WHERE id = ?', Math.round(num(raw) * 100) / 100, v.id);
      run("UPDATE products SET quote = 0, price_pending = 0, review = 0, min_qty = ?, step = MIN(step, ?), tiers = ?, unit_ar = ? WHERE id = ?", min, min, tiers, unit, pid);
      priced++;
    }
  });
  return to('/pricing' + (view === 'all' ? '?view=all' : ''), priced ? `تم تسعير ${priced} صنف، وصاروا بالموقع بسعرهم ✓` : 'saved');
}

function catSelect(name, selected, empty) {
  const depts = all('SELECT * FROM departments ORDER BY sort, id');
  const cats = all('SELECT id, name_ar, department_id FROM categories ORDER BY sort, id');
  return html`<select name="${name}">${empty ? html`<option value="">${empty}</option>` : ''}${depts.map((d) => html`<optgroup label="${d.name_ar}">${cats.filter((c) => c.department_id === d.id).map((c) => html`<option value="${c.id}" ${c.id === selected ? raw('selected') : ''}>${c.name_ar}</option>`)}</optgroup>`)}
    ${cats.filter((c) => !c.department_id).map((c) => html`<option value="${c.id}" ${c.id === selected ? raw('selected') : ''}>${c.name_ar}</option>`)}</select>`;
}

function variantRow(v = {}) {
  return html`<tr class="vrow"><td><input type="hidden" name="v_id" value="${v.id || ''}"><input name="v_label_ar" value="${v.label_ar || ''}" placeholder="مثال: 8 Oz أو A5" required></td>
    <td><input name="v_label_en" value="${v.label_en || ''}" placeholder="e.g. 8 Oz" class="ltr"></td>
    <td><input name="v_price" type="number" step="0.01" min="0" value="${v.price ?? ''}" required class="ltr"></td>
    <td><input name="v_old" type="number" step="0.01" min="0" value="${v.old_price || ''}" class="ltr" placeholder="اختياري"></td>
    <td><input name="v_stock" type="number" step="1" min="0" value="${v.stock == null || v.stock >= 500000 ? '' : v.stock}" class="ltr" placeholder="مفتوحة"></td>
    <td><input name="v_sku" value="${v.sku || ''}" class="ltr"></td>
    <td><button type="button" class="btn sm danger" data-del-row aria-label="حذف">✕</button></td></tr>`;
}

function productForm(sess, id, flash, url) {
  const p = id ? get('SELECT * FROM products WHERE id = ?', id)
    : { active: 1, quote: 0, min_qty: 1, step: 1, unit_ar: 'للقطعة', unit_en: 'each', category_id: int(url.searchParams.get('cat')) || null };
  if (id && !p) return null;
  const variants = id ? all('SELECT * FROM variants WHERE product_id = ? ORDER BY sort, id', id) : [{}];
  const catImg = p.category_id ? get('SELECT image FROM categories WHERE id = ?', p.category_id)?.image : '';
  return shell(sess, 'products', id ? 'تعديل منتج' : 'منتج جديد', html`
  <form method="post" enctype="multipart/form-data" class="pform">${csrf(sess)}
    <div class="cols">
      <div>
        <section class="card"><h2>المعلومات الأساسية</h2><div class="grid2">
          <label>الاسم (عربي)<input name="name_ar" value="${p.name_ar || ''}" required></label>
          <label>الاسم (إنجليزي)<input name="name_en" value="${p.name_en || ''}" class="ltr"></label>
          <label>وصف قصير (عربي)<input name="short_ar" value="${p.short_ar || ''}" maxlength="200"></label>
          <label>وصف قصير (إنجليزي)<input name="short_en" value="${p.short_en || ''}" class="ltr" maxlength="200"></label>
          <label class="full">التفاصيل (عربي) <small>— افصل الفقرات بسطر فارغ</small><textarea name="desc_ar" rows="5">${p.desc_ar || ''}</textarea></label>
          <label class="full">التفاصيل (إنجليزي)<textarea name="desc_en" rows="4" class="ltr">${p.desc_en || ''}</textarea></label></div></section>
        <section class="card"><h2>المقاسات والأسعار</h2>${p.review ? html`<div class="flash err">أسعار المقاسات مؤقتة (كلها نفس السعر الأول). عدّلها واحفظ.</div>` : ''}
          <p class="hint">كل سطر خيار (مقاس، لون، نوع) بسعره <b>للوحدة</b> المكتوبة تحت. لمنتجات عرض السعر، السعر هنا بيظهر كـ «يبدأ من» (اكتب 0 لإخفائه). <b>الكمية المتوفرة</b>: اتركها فاضية إذا مفتوحة، وإذا صارت أقل من الحد الأدنى بيختفي المنتج من الموقع لحاله.</p>
          <div class="tw"><table class="vt"><thead><tr><th>الخيار (عربي)</th><th>الخيار (EN)</th><th>السعر ₪</th><th>قبل الخصم</th><th>الكمية المتوفرة</th><th>SKU</th><th></th></tr></thead>
          <tbody id="vbody">${variants.map((v) => variantRow(v))}</tbody></table></div>
          <button type="button" class="btn sm" id="add-variant">+ إضافة خيار</button>
          <template id="vtpl">${variantRow({})}</template></section>
        <section class="card"><h2>الكميات وطريقة البيع</h2><div class="grid2">
          <label>الوحدة (عربي)<input name="unit_ar" value="${p.unit_ar || ''}" placeholder="للقطعة / كرتونة 1000 / للمتر المربع"></label>
          <label>الوحدة (إنجليزي)<input name="unit_en" value="${p.unit_en || ''}" class="ltr" placeholder="each / carton of 1000 / per m²"></label>
          <label>الحد الأدنى للطلب<input name="min_qty" type="number" min="1" step="1" value="${p.min_qty}" class="ltr"></label>
          <label>الزيادة بمضاعفات <small>(مثلاً 100)</small><input name="step" type="number" min="1" step="1" value="${p.step}" class="ltr"></label>
          <label class="full">خصم الكميات <small>— كمية:نسبة، مفصولة بفاصلة. مثال: <span class="ltr">1000:5, 3000:10</span></small><input name="tiers" value="${formatTiers(parseTiers(p.tiers))}" class="ltr" placeholder="1000:5, 3000:10"></label>
          <label>رسوم ثابتة على الطلب ₪ <small>(مرة وحدة مهما كانت الكمية)</small><input name="fixed_fee" type="number" min="0" step="0.01" value="${p.fixed_fee || 0}" class="ltr"></label>
          <label>مدة التنفيذ (عربي)<input name="days_ar" value="${p.days_ar || ''}" placeholder="2–5 أيام عمل"></label>
          <label>مدة التنفيذ (إنجليزي)<input name="days_en" value="${p.days_en || ''}" class="ltr"></label></div>
          <label class="chk"><input type="checkbox" name="quote" value="1" ${p.quote ? raw('checked') : ''}> <b>طلب عرض سعر</b> بدل الشراء المباشر (للافتات والخدمات والطلبات الخاصة)</label>${p.price_pending ? html`<p class="hint">سعر هالمنتج مش مؤكد، فالزبون ما بيشوفه. حط السعر الصحيح وشيل إشارة «طلب عرض سعر» واحفظ، وبيرجع للبيع المباشر.</p>` : ''}</section>
      </div>
      <div>
        <section class="card"><h2>النشر</h2>
          <label class="chk"><input type="checkbox" name="active" value="1" ${p.active ? raw('checked') : ''}> ظاهر في الموقع</label>
          <label class="chk"><input type="checkbox" name="featured" value="1" ${p.featured ? raw('checked') : ''}> يظهر في «الأكثر طلباً» بالرئيسية</label>
          <label>ترتيب الظهور <small>— 1 = أول منتج، 0 = تلقائي</small><input name="pos" type="number" min="0" max="999" value="${p.pos || 0}" class="ltr"></label>
          <label>الشارة<select name="badge"><option value="">بدون</option><option value="new" ${p.badge === 'new' ? raw('selected') : ''}>جديد</option></select></label>
          <label>القسم / الفئة${catSelect('category_id', p.category_id, '—')}</label>
          <label>الرابط (slug) <small>— يُولَّد تلقائياً</small><input name="slug" value="${p.slug || ''}" class="ltr"></label></section>
        <section class="card"><h2>الصورة</h2>
          <div class="preview"><img id="img-prev" src="${p.image || catImg || '/img/favicon.png'}" alt="" width="180" height="180"></div>
          <label>رفع صورة (PNG / JPG / WEBP — حتى 10MB)<input type="file" name="image" accept="image/jpeg,image/png,image/webp" id="img-in"></label>
          ${p.image ? html`<label class="chk"><input type="checkbox" name="remove_image" value="1"> حذف الصورة واستخدام صورة الفئة</label>` : html`<p class="hint">بدون صورة، بتظهر صورة الفئة.</p>`}</section>
        <div class="sticky-actions"><button class="btn primary lg">${id ? 'حفظ التعديلات' : 'إضافة المنتج'}</button>
          ${id ? html`<a class="btn" href="/ar/product/${p.slug}" target="_blank" rel="noopener">عرض في الموقع ↗</a>` : ''}</div>
      </div></div></form>
  ${id ? html`<form method="post" action="/admin/products/${id}/delete" data-confirm="هل أنت متأكد من حذف هذا المنتج نهائياً؟"><div class="danger-zone">${csrf(sess)}<button class="btn danger">حذف المنتج</button></div></form>` : ''}`, flash);
}

function uniqueSlug(table, base, ignoreId, fallback) {
  const b = slugify(base) || fallback;
  let slug = b, n = 1;
  while (get(`SELECT 1 FROM ${table} WHERE slug = ? AND id != ?`, slug, ignoreId || 0)) slug = `${b}-${++n}`;
  return slug;
}

function productSave(id, f, files, to) {
  const ids = arr(f.v_id), lar = arr(f.v_label_ar), len = arr(f.v_label_en), price = arr(f.v_price), old = arr(f.v_old), sku = arr(f.v_sku), stk = arr(f.v_stock);
  const rows = lar.map((_, i) => ({ id: int(ids[i]), label_ar: str(lar[i], 80), label_en: str(len[i], 80), price: Math.max(0, num(price[i])), old: Math.max(0, num(old[i])), sku: str(sku[i], 40), stock: String(stk[i] ?? '').trim() === '' ? 1000000 : Math.max(0, int(stk[i])) }))
    .filter((r) => r.label_ar);
  const back = id ? `/products/${id}` : '/products/new';
  if (!rows.length) return to(back, 'novariant');

  let imagePath = null, imgError = '';
  try { imagePath = saveImage(files.image); } catch (e) { imgError = e.message; }

  const d = {
    name_ar: str(f.name_ar, 160), name_en: str(f.name_en, 160) || str(f.name_ar, 160), short_ar: str(f.short_ar, 200), short_en: str(f.short_en, 200),
    desc_ar: str(f.desc_ar, 6000), desc_en: str(f.desc_en, 6000), unit_ar: str(f.unit_ar, 60) || 'للقطعة', unit_en: str(f.unit_en, 60) || 'each',
    min_qty: Math.max(1, int(f.min_qty, 1)), step: Math.max(1, int(f.step, 1)), tiers: formatTiers(parseTiers(str(f.tiers, 300))),
    days_ar: str(f.days_ar, 80), days_en: str(f.days_en, 80), quote: f.quote ? 1 : 0, review: 0, fixed_fee: Math.max(0, num(f.fixed_fee)),
    category_id: int(f.category_id) || null, badge: str(f.badge) === 'new' ? 'new' : '', featured: f.featured ? 1 : 0, active: f.active ? 1 : 0, pos: Math.max(0, Math.min(999, int(f.pos))),
  };
  if (!d.name_ar) return to(back, 'الاسم العربي مطلوب');
  const cols = Object.keys(d);
  const pid = tx(() => {
    let pid = id;
    const slug = uniqueSlug('products', str(f.slug, 80) || d.name_en || d.name_ar, id, 'product');
    if (id) run(`UPDATE products SET slug=?, ${cols.map((c) => c + '=?').join(', ')} WHERE id=?`, slug, ...cols.map((c) => d[c]), id);
    else pid = Number(run(`INSERT INTO products(slug, ${cols.join(',')}) VALUES (?, ${cols.map(() => '?').join(',')})`, slug, ...cols.map((c) => d[c])).lastInsertRowid);
    if (!d.quote) run('UPDATE products SET price_pending = 0 WHERE id = ?', pid);
    if (imagePath) run('UPDATE products SET image = ? WHERE id = ?', imagePath, pid);
    else if (f.remove_image) run("UPDATE products SET image = '' WHERE id = ?", pid);
    const keep = new Set();
    rows.forEach((r, i) => {
      const exists = r.id && get('SELECT 1 FROM variants WHERE id = ? AND product_id = ?', r.id, pid);
      if (exists) {
        run('UPDATE variants SET label_ar=?, label_en=?, price=?, old_price=?, sku=?, stock=?, sort=? WHERE id=?', r.label_ar, r.label_en || r.label_ar, r.price, r.old, r.sku, r.stock, i, r.id);
        keep.add(r.id);
      } else {
        keep.add(Number(run('INSERT INTO variants(product_id,label_ar,label_en,price,old_price,stock,sku,sort) VALUES (?,?,?,?,?,?,?,?)', pid, r.label_ar, r.label_en || r.label_ar, r.price, r.old, r.stock, r.sku || `SH-${String(pid).padStart(3, '0')}-${i + 1}`, i).lastInsertRowid));
      }
    });
    for (const v of all('SELECT id FROM variants WHERE product_id = ?', pid)) if (!keep.has(v.id)) run('DELETE FROM variants WHERE id = ?', v.id);
    return pid;
  });
  return to(`/products/${pid}`, imgError ? 'badimg' : id ? 'saved' : 'created', imgError);
}

/* ---------- sections (departments + categories) ---------- */
function sectionsPage(sess, flash) {
  const depts = all('SELECT d.*, (SELECT COUNT(*) FROM categories WHERE department_id = d.id) nc FROM departments d ORDER BY sort, id');
  const cats = all('SELECT c.*, (SELECT COUNT(*) FROM products WHERE category_id = c.id) n FROM categories c ORDER BY sort, id');
  const imgField = (img, label) => html`<div class="imgfield"><img src="${img || '/img/favicon.png'}" alt="" width="64" height="64"><label>${label}<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label></div>`;
  const deptForm = (d = {}) => html`<form method="post" enctype="multipart/form-data" class="catform">${csrf(sess)}<input type="hidden" name="kind" value="dept"><input type="hidden" name="id" value="${d.id || ''}">
    <div class="grid3"><label>اسم القسم (عربي)<input name="name_ar" value="${d.name_ar || ''}" required></label>
    <label>اسم القسم (إنجليزي)<input name="name_en" value="${d.name_en || ''}" class="ltr"></label>
    <label>طريقة الطلب<select name="mode">${DEPT_MODES.map((k) => html`<option value="${k}" ${d.mode === k ? raw('selected') : ''}>${MODE_AR[k]}</option>`)}</select></label>
    <label class="span2">وصف (عربي)<input name="blurb_ar" value="${d.blurb_ar || ''}"></label><label>الترتيب<input name="sort" type="number" value="${d.sort ?? 0}" class="ltr"></label>
    <label class="span2">وصف (إنجليزي)<input name="blurb_en" value="${d.blurb_en || ''}" class="ltr"></label><label>الرابط<input name="slug" value="${d.slug || ''}" class="ltr" placeholder="تلقائي"></label></div>
    ${imgField(d.image, 'صورة القسم (PNG بخلفية شفافة)')}
    <div class="grid3"><label class="span2">المشغل / الشريك (اختياري — بيظهر "بالتعاون مع …")<input name="partner_name" value="${d.partner_name || ''}" placeholder="مثلاً: الطليعة"></label></div>
    <div class="imgfield"><img src="${d.partner_logo || '/img/favicon.png'}" alt="" width="64" height="64"><label>شعار الشريك (PNG)<input type="file" name="partner_logo" accept="image/png,image/jpeg,image/webp"></label>${d.partner_logo ? html`<label class="chk"><input type="checkbox" name="partner_logo_clear" value="1"> إزالة الشعار</label>` : ''}</div>
    <div class="row-actions"><button class="btn primary sm" name="act" value="save">${d.id ? 'حفظ القسم' : 'إضافة قسم'}</button>
      ${d.id ? html`<button class="btn danger sm" name="act" value="delete" data-confirm="حذف القسم؟ ستبقى فئاته بدون قسم.">حذف</button><small>${d.nc} فئة</small>` : ''}</div></form>`;
  const catForm = (c = {}, deptId) => html`<form method="post" enctype="multipart/form-data" class="catform sub">${csrf(sess)}<input type="hidden" name="kind" value="cat"><input type="hidden" name="id" value="${c.id || ''}">
    <div class="grid3"><label>اسم الفئة (عربي)<input name="name_ar" value="${c.name_ar || ''}" required></label>
    <label>اسم الفئة (إنجليزي)<input name="name_en" value="${c.name_en || ''}" class="ltr"></label>
    <label>القسم<select name="department_id">${depts.map((d) => html`<option value="${d.id}" ${(c.department_id ?? deptId) === d.id ? raw('selected') : ''}>${d.name_ar}</option>`)}</select></label>
    <label>وصف (عربي)<input name="blurb_ar" value="${c.blurb_ar || ''}"></label><label>الرابط<input name="slug" value="${c.slug || ''}" class="ltr" placeholder="تلقائي"></label><label>الترتيب<input name="sort" type="number" value="${c.sort ?? 0}" class="ltr"></label>
    <label>رسوم التصميم ₪ <small>(0 = بدون خدمة «صمّملي»)</small><input name="design_fee" type="number" min="0" step="1" value="${c.design_fee ?? 0}" class="ltr"></label></div>
    ${imgField(c.image, 'أيقونة / صورة الفئة (PNG)')}
    <div class="row-actions"><button class="btn primary sm" name="act" value="save">${c.id ? 'حفظ' : 'إضافة فئة'}</button>
      ${c.id ? html`<button class="btn danger sm" name="act" value="delete" data-confirm="حذف الفئة؟ ستبقى منتجاتها بدون فئة.">حذف</button><a class="btn sm" href="/admin/products?cat=${c.id}">${c.n} منتج</a>` : ''}</div></form>`;
  return shell(sess, 'sections', 'الأقسام والفئات', html`
    <p class="hint">الموقع مقسوم لـ ${depts.length} أقسام رئيسية، وكل قسم فيه فئات. صورة الفئة بتظهر بدائرة بالموقع وبتنستخدم لمنتجات الفئة اللي ما إلها صورة. الأفضل PNG مربّع بخلفية شفافة (512×512).</p>
    ${depts.map((d) => html`<section class="card dept-card"><h2>${d.name_ar} <small class="ltr">/${d.slug}</small></h2>${deptForm(d)}
      <h3>الفئات</h3>${cats.filter((c) => c.department_id === d.id).map((c) => catForm(c))}
      <details><summary class="btn sm">+ فئة جديدة في ${d.name_ar}</summary>${catForm({}, d.id)}</details></section>`)}
    ${cats.some((c) => !c.department_id) ? html`<section class="card"><h2>فئات بدون قسم</h2>${cats.filter((c) => !c.department_id).map((c) => catForm(c))}</section>` : ''}
    <section class="card"><h2>قسم رئيسي جديد</h2>${deptForm()}</section>`, flash);
}
function sectionSave(f, files, to) {
  const id = int(f.id), isDept = str(f.kind) === 'dept', table = isDept ? 'departments' : 'categories';
  if (str(f.act) === 'delete' && id) { run(`DELETE FROM ${table} WHERE id = ?`, id); return to('/sections', 'deleted'); }
  const name_ar = str(f.name_ar, 80), name_en = str(f.name_en, 80) || name_ar;
  if (!name_ar) return to('/sections', 'الاسم مطلوب');
  let image = null, imgError = '';
  try { image = saveImage(files.image); } catch (e) { imgError = e.message; }
  let partnerLogo = null;
  if (isDept) try { partnerLogo = saveImage(files.partner_logo); } catch (e) { imgError = e.message; }
  const slug = uniqueSlug(table, str(f.slug, 60) || name_en, id, isDept ? 'section' : 'category');
  if (isDept) {
    const mode = DEPT_MODES.includes(str(f.mode)) ? str(f.mode) : 'cart';
    const v = [slug, name_ar, name_en, str(f.blurb_ar, 200), str(f.blurb_en, 200), mode, int(f.sort)];
    if (id) run('UPDATE departments SET slug=?, name_ar=?, name_en=?, blurb_ar=?, blurb_en=?, mode=?, sort=? WHERE id=?', ...v, id);
    else run('INSERT INTO departments(slug,name_ar,name_en,blurb_ar,blurb_en,mode,sort) VALUES (?,?,?,?,?,?,?)', ...v);
  } else {
    const v = [slug, name_ar, name_en, str(f.blurb_ar, 200), int(f.department_id) || null, int(f.sort), Math.max(0, num(f.design_fee))];
    if (id) run('UPDATE categories SET slug=?, name_ar=?, name_en=?, blurb_ar=?, department_id=?, sort=?, design_fee=? WHERE id=?', ...v, id);
    else run('INSERT INTO categories(slug,name_ar,name_en,blurb_ar,department_id,sort,design_fee) VALUES (?,?,?,?,?,?,?)', ...v);
  }
  if (image) run(`UPDATE ${table} SET image = ? WHERE slug = ?`, image, slug);
  if (isDept) {
    run('UPDATE departments SET partner_name = ? WHERE slug = ?', str(f.partner_name, 80), slug);
    if (partnerLogo) run('UPDATE departments SET partner_logo = ? WHERE slug = ?', partnerLogo, slug);
    else if (str(f.partner_logo_clear) === '1') run("UPDATE departments SET partner_logo = '' WHERE slug = ?", slug);
  }
  return to('/sections', imgError ? 'badimg' : id ? 'saved' : 'created', imgError);
}

/* ---------- design service ---------- */
function designCard(sess, o, site) {
  if (o.unread_admin) run('UPDATE orders SET unread_admin = 0 WHERE id = ?', o.id);
  const designers = all('SELECT id, name FROM designers WHERE active = 1 ORDER BY name');
  const msgs = thread(o.id);
  const S = getSettings();
  const link = designLink(o);
  const waLink = `https://wa.me/${toWa(o.phone, S.phone_cc)}?text=${encodeURIComponent(`مرحباً ${o.name}، هاي صفحة تصميم طلبك ${o.number} — منها بتشوف النماذج وبتحكي مع المصمم:\n${site}${link}`)}`;
  const who = { customer: 'العميل', designer: 'المصمم', admin: 'المطبعة (إنت)' };
  return html`<section class="card"><h2>التصميم ${badge(DSTATUS_CLS[o.design_status] || 'st-new', DSTATUS_AR[o.design_status] || '')}</h2>
    <dl><dt>رسوم التصميم</dt><dd>${money(o.design_fee)}</dd><dt>التعديلات</dt><dd>${o.design_rounds} من ${S.design_free_rounds} مجاناً</dd>
      ${o.design_status === 'approved' ? html`<dt>نصيب المصمم</dt><dd>${money(o.designer_share)} · ${o.designer_paid ? 'مدفوع' : 'مستحق'}</dd>` : ''}</dl>
    <h3>طلب العميل</h3><p style="white-space:pre-wrap">${o.brief}</p>
    <form method="post" class="row-actions">${csrf(sess)}<input type="hidden" name="act" value="assign">
      <select name="designer_id" style="width:auto;margin:0"><option value="">— بدون مصمم (متاح للكل) —</option>${designers.map((d) => html`<option value="${d.id}" ${d.id === o.designer_id ? raw('selected') : ''}>${d.name}</option>`)}</select>
      <button class="btn sm">تعيين المصمم</button></form>
    <p class="row-actions"><a class="btn sm" href="${link}" target="_blank" rel="noopener">صفحة العميل ↗</a><a class="btn sm wa" style="margin:0" href="${waLink}" target="_blank" rel="noopener">ابعت رابط التصميم للعميل</a></p>
    <h3>المحادثة</h3><div class="msgs">${msgs.length ? msgs.map((m) => m.sender === 'system' ? html`<div class="msg sys">${m.body}</div>` : html`<div class="msg from-${m.sender} ${m.proof ? 'is-proof' : ''}">
      <b>${who[m.sender] || m.sender}${m.sender === 'designer' && m.dname ? ' — ' + m.dname : ''}${m.proof ? ' · نموذج' : ''}</b>${m.body ? html`<p>${m.body}</p>` : ''}
      ${m.file ? (/\.(png|jpe?g|webp|gif)$/i.test(m.file) ? html`<a class="msg-img" href="${m.file}" target="_blank" rel="noopener"><img src="${m.file}" alt="" loading="lazy"></a>` : html`<a class="msg-file" href="${m.file}" target="_blank" rel="noopener">📎 ${m.file_name || 'ملف'}</a>`) : ''}
      <time data-utc="${m.created_at}">${m.created_at}</time></div>`) : html`<p class="muted">لسا ما في رسائل.</p>`}</div>
    <form method="post" enctype="multipart/form-data" class="stack">${csrf(sess)}<input type="hidden" name="act" value="dmsg">
      <label>رسالة من المطبعة (بتوصل للعميل والمصمم)<textarea name="body" rows="2"></textarea></label>
      <label>ملف<input type="file" name="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
      <label class="chk"><input type="checkbox" name="proof" value="1"> نموذج للاعتماد</label>
      <div class="row-actions"><button class="btn primary sm">إرسال</button></div></form>
    ${o.design_status === 'proof' ? html`<form method="post" style="margin-top:10px">${csrf(sess)}<input type="hidden" name="act" value="approve"><button class="btn sm" data-confirm="اعتماد آخر نموذج نيابة عن العميل (مثلاً وافق على واتساب)؟">اعتماد نيابة عن العميل</button></form>` : ''}
  </section>`;
}

function designsPage(sess, url, flash) {
  const S = getSettings();
  const filter = str(url.searchParams.get('s'), 20);
  const where = filter && DSTATUS_AR[filter] ? `AND o.design_status = '${filter}'` : `AND o.design_status != 'approved'`;
  const jobs = all(`SELECT o.*, d.name AS dname FROM orders o LEFT JOIN designers d ON d.id = o.designer_id WHERE o.design = 1 AND o.status != 'cancelled' ${where} ORDER BY o.unread_admin DESC, o.id DESC LIMIT 100`);
  const ds = all(`SELECT d.*,
      (SELECT COUNT(*) FROM orders WHERE designer_id = d.id AND design = 1 AND design_status != 'approved' AND status != 'cancelled') AS active_n,
      (SELECT COUNT(*) FROM orders WHERE designer_id = d.id AND design_status = 'approved') AS done_n,
      (SELECT COALESCE(SUM(designer_share), 0) FROM orders WHERE designer_id = d.id AND design_status = 'approved' AND designer_paid = 0) AS owed
    FROM designers d ORDER BY d.active DESC, d.name`);
  const form = (d = {}) => html`<form method="post" class="catform sub">${csrf(sess)}<input type="hidden" name="act" value="save"><input type="hidden" name="id" value="${d.id || ''}">
    <div class="grid3"><label>الاسم<input name="name" value="${d.name || ''}" required></label>
      <label>رقم الجوال (للدخول)<input name="phone" value="${d.phone || ''}" class="ltr" required></label>
      <label>${d.id ? 'كلمة مرور جديدة (اتركها فاضية)' : 'كلمة المرور'}<input name="password" type="text" class="ltr" ${d.id ? '' : raw('required minlength="6"')} autocomplete="off"></label>
      <label>نسبة المصمم %<input name="share_pct" type="number" min="0" max="100" value="${d.share_pct ?? S.design_share_pct}" class="ltr"></label>
      <label class="span2">نبذة / ملاحظات<input name="bio" value="${d.bio || ''}"></label></div>
    <label class="chk"><input type="checkbox" name="active" value="1" ${d.id && !d.active ? '' : raw('checked')}> فعّال</label>
    <div class="row-actions"><button class="btn primary sm">${d.id ? 'حفظ' : 'إضافة مصمم'}</button></div></form>`;
  const tabs = [['', 'الشغّال'], ['waiting', 'بانتظار مصمم'], ['proof', 'بانتظار العميل'], ['changes', 'طلب تعديل'], ['approved', 'معتمد']];
  return shell(sess, 'designs', 'التصاميم والمصممين', html`
    <p class="hint">العميل اللي ما عنده تصميم بيدفع رسوم ثابتة حسب الفئة. المصمم بيستلم الطلب من <a href="/designer" target="_blank">بوابة المصممين</a> (أو إنت بتعيّنه)، بيحكي مع العميل من الموقع وبيرفع النماذج، والعميل بيعتمد. أرقام العميل ما بتبين للمصمم.</p>
    <section class="card"><h2>طلبات التصميم</h2>
      <div class="filters">${tabs.map(([k, l]) => html`<a class="btn sm ${filter === k ? 'primary' : ''}" href="/admin/designs${k ? '?s=' + k : ''}">${l}</a>`)}</div>
      ${jobs.length ? html`<div class="tw"><table><thead><tr><th>الطلب</th><th>العميل</th><th>المصمم</th><th>الرسوم</th><th>الحالة</th></tr></thead><tbody>
        ${jobs.map((o) => html`<tr><td><a href="/admin/orders/${o.id}"><b class="ltr">${o.number}</b></a><br><small>${time(o.created_at)}</small></td><td>${o.name}${o.business ? html`<br><small>${o.business}</small>` : ''}</td>
          <td>${o.dname || html`<span class="muted">—</span>`}</td><td>${money(o.design_fee)}</td><td>${badge(DSTATUS_CLS[o.design_status], DSTATUS_AR[o.design_status] || '')}${o.unread_admin ? html` <i class="dot">${o.unread_admin}</i>` : ''}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">ما في طلبات هون.</p>`}</section>
    <section class="card"><h2>المصممين</h2>
      ${ds.length ? html`<div class="tw"><table><thead><tr><th>المصمم</th><th>النسبة</th><th>شغل حالي</th><th>معتمد</th><th>مستحق له</th><th></th></tr></thead><tbody>
        ${ds.map((d) => html`<tr class="${d.active ? '' : 'off'}"><td><b>${d.name}</b><br><small class="ltr">${d.phone}</small></td><td>${d.share_pct}%</td><td>${d.active_n}</td><td>${d.done_n}</td><td><b>${money(d.owed)}</b></td>
          <td class="end">${d.owed > 0 ? html`<form method="post" class="inline">${csrf(sess)}<input type="hidden" name="act" value="settle"><input type="hidden" name="id" value="${d.id}"><button class="btn sm" data-confirm="تسجيل إنك دفعت ${money(d.owed)} لـ ${d.name}؟">تم الدفع</button></form>` : ''}</td></tr>
          <tr><td colspan="6"><details><summary class="btn sm">تعديل ${d.name}</summary>${form(d)}</details></td></tr>`)}</tbody></table></div>` : html`<p class="muted">لسا ما ضفت مصممين.</p>`}
      <h3>مصمم جديد</h3>${form()}
      <p class="hint">ابعت للمصمم رابط <b class="ltr">/designer</b> مع رقمه وكلمة المرور.</p></section>`, flash);
}
function designerSave(f, to) {
  const act = str(f.act), id = int(f.id);
  if (act === 'settle' && id) { run(`UPDATE orders SET designer_paid = 1 WHERE designer_id = ? AND design_status = 'approved' AND designer_paid = 0`, id); return to('/designs', 'saved'); }
  const name = str(f.name, 80), phone = normPhone(str(f.phone, 30)), pw = str(f.password, 100);
  if (name.length < 2 || phone.length < 9) return to('/designs', '!الاسم ورقم الجوال مطلوبين');
  if (!id && pw.length < 6) return to('/designs', '!كلمة المرور لازم تكون 6 أحرف أو أكثر');
  const dup = get('SELECT id FROM designers WHERE phone = ? AND id != ?', phone, id || 0);
  if (dup) return to('/designs', '!هالرقم مستخدم لمصمم ثاني');
  const share = Math.min(100, Math.max(0, num(f.share_pct, 70))), active = f.active ? 1 : 0, bio = str(f.bio, 300);
  if (id) {
    run('UPDATE designers SET name=?, phone=?, share_pct=?, bio=?, active=? WHERE id=?', name, phone, share, bio, active, id);
    if (pw) { if (pw.length < 6) return to('/designs', '!كلمة المرور قصيرة'); run('UPDATE designers SET pass_hash=? WHERE id=?', hashPassword(pw), id); }
    return to('/designs', 'saved');
  }
  run('INSERT INTO designers(name, phone, pass_hash, share_pct, bio, active) VALUES (?,?,?,?,?,?)', name, phone, hashPassword(pw), share, bio, active);
  return to('/designs', 'created');
}

/* ---------- zones ---------- */
function zonesPage(sess, flash) {
  const zs = all('SELECT * FROM zones ORDER BY sort, id');
  const form = (z = {}) => html`<form method="post" class="catform">${csrf(sess)}<input type="hidden" name="id" value="${z.id || ''}">
    <div class="grid3"><label>المنطقة (عربي)<input name="name_ar" value="${z.name_ar || ''}" required></label><label>المنطقة (إنجليزي)<input name="name_en" value="${z.name_en || ''}" class="ltr"></label>
    <label>رسوم التوصيل ₪<input name="fee" type="number" step="0.5" min="0" value="${z.fee ?? ''}" class="ltr" required></label>
    <label>مدة التوصيل (عربي)<input name="eta_ar" value="${z.eta_ar || ''}"></label><label>مدة التوصيل (إنجليزي)<input name="eta_en" value="${z.eta_en || ''}" class="ltr"></label>
    <label>الترتيب<input name="sort" type="number" value="${z.sort ?? 0}" class="ltr"></label></div>
    <div class="row-actions"><button class="btn primary sm" name="act" value="save">${z.id ? 'حفظ' : 'إضافة'}</button>${z.id ? html`<button class="btn danger sm" name="act" value="delete" data-confirm="حذف المنطقة؟">حذف</button>` : ''}</div></form>`;
  return shell(sess, 'zones', 'مناطق التوصيل', html`<section class="card"><h2>منطقة جديدة</h2>${form()}</section>${zs.map((z) => html`<section class="card"><h3>${z.name_ar}</h3>${form(z)}</section>`)}`, flash);
}
function zoneSave(f, to) {
  const id = int(f.id);
  if (str(f.act) === 'delete' && id) { run('DELETE FROM zones WHERE id = ?', id); return to('/zones', 'deleted'); }
  const name_ar = str(f.name_ar, 80);
  if (!name_ar) return to('/zones', 'الاسم مطلوب');
  const vals = [name_ar, str(f.name_en, 80) || name_ar, Math.max(0, num(f.fee)), str(f.eta_ar, 120), str(f.eta_en, 120), int(f.sort)];
  if (id) run('UPDATE zones SET name_ar=?, name_en=?, fee=?, eta_ar=?, eta_en=?, sort=? WHERE id=?', ...vals, id);
  else run('INSERT INTO zones(name_ar,name_en,fee,eta_ar,eta_en,sort) VALUES (?,?,?,?,?,?)', ...vals);
  return to('/zones', id ? 'saved' : 'created');
}

/* ---------- settings ---------- */
const SETTING_GROUPS = [
  ['هوية الموقع', [['store_name_ar', 'الاسم (عربي)'], ['store_name_en', 'الاسم (إنجليزي)'], ['tagline_ar', 'الوصف المختصر (عربي)'], ['tagline_en', 'الوصف المختصر (إنجليزي)'], ['announce_ar', 'الشريط العلوي (عربي) — اتركه فارغاً لإخفائه'], ['announce_en', 'الشريط العلوي (إنجليزي)']]],
  ['التواصل', [['whatsapp', 'رقم واتساب (بصيغة دولية بدون + مثل 972597323130)', 'ltr'], ['phone_cc', 'رمز الدولة لأرقام الزبائن (970 أو 972)', 'ltr'], ['phone', 'رقم الهاتف المعروض', 'ltr'], ['email', 'البريد الإلكتروني', 'ltr'], ['address_ar', 'العنوان (عربي)'], ['address_en', 'العنوان (إنجليزي)'], ['map_query', 'الموقع على الخريطة — اسم المحل كما على خرائط جوجل أو إحداثيات مثل 31.5326,35.0998 (فارغ = إخفاء الخريطة)'], ['hours_ar', 'ساعات العمل (عربي)'], ['hours_en', 'ساعات العمل (إنجليزي)'], ['instagram', 'رابط إنستغرام', 'ltr'], ['facebook', 'رابط فيسبوك', 'ltr'], ['tiktok', 'رابط تيك توك', 'ltr']]],
  ['التوصيل', [['free_shipping_min', 'توصيل مجاني للطلبات فوق ₪ (0 = بدون)', 'ltr']]],
  ['خدمة التصميم', [['design_free_rounds', 'عدد التعديلات المجانية لكل تصميم', 'ltr'], ['design_share_pct', 'نسبة المصمم الافتراضية % (للمصممين الجدد)', 'ltr']]],
];
function settingsPage(sess, flash) {
  const S = getSettings();
  return shell(sess, 'settings', 'الإعدادات', html`<form method="post" class="pform">${csrf(sess)}
    ${SETTING_GROUPS.map(([title, list]) => html`<section class="card"><h2>${title}</h2><div class="grid2">${list.map(([k, label, cls]) => html`<label>${label}<input name="${k}" value="${S[k] ?? ''}" class="${cls || ''}"></label>`)}</div></section>`)}
    <section class="card"><h2>طرق الدفع</h2>
      <label class="chk"><input type="checkbox" name="cod_enabled" value="1" ${S.cod_enabled === '1' ? raw('checked') : ''}> الدفع عند الاستلام</label>
      <label class="chk"><input type="checkbox" name="card_enabled" value="1" ${S.card_enabled === '1' ? raw('checked') : ''}> تحويل أو بطاقة <small>(بتبعت للعميل تفاصيل الدفع على واتساب بعد اعتماد التصميم)</small></label></section>
    <section class="card"><h2>تشغيل خدمة «صمّملي»</h2><label class="chk"><input type="checkbox" name="design_enabled" value="1" ${S.design_enabled === '1' ? raw('checked') : ''}> العميل اللي ما عنده تصميم بيقدر يطلب تصميم من المصممين عند الدفع</label>
      <p class="hint">رسوم التصميم بتنحدد لكل فئة من «الأقسام والفئات».</p></section>
    <div class="sticky-actions"><button class="btn primary lg">حفظ الإعدادات</button></div></form>
  <form method="post" action="/admin/password" class="card" style="margin-top:18px">${csrf(sess)}<h2>تغيير كلمة سر لوحة التحكم</h2>
    <div class="grid3"><label>كلمة السر الحالية<input type="password" name="current" required autocomplete="current-password"></label>
      <label>كلمة السر الجديدة<input type="password" name="next" required minlength="8" autocomplete="new-password"></label>
      <label>أعد كتابتها<input type="password" name="next2" required minlength="8" autocomplete="new-password"></label></div>
    <p class="hint">8 أحرف أو أكثر. بعد التغيير، كلمات السر القديمة كلها بتوقف.</p>
    <button class="btn primary">تغيير كلمة السر</button></form>
  ${mailCard(sess)}`, flash);
}
function mailCard(sess) {
  const c = mailConf();
  return html`<form method="post" action="/admin/mail" class="card" style="margin-top:18px">${csrf(sess)}<h2>إيميل «نسيت كلمة السر»</h2>
    <p class="hint">لما تكبس «نسيت كلمة السر» بصفحة الدخول، بيوصل رابط تغيير كلمة السر على إيميل الاسترجاع بس. الإرسال من حساب Gmail بكلمة سر تطبيق (16 حرف من إعدادات حساب جوجل ← الأمان ← كلمات مرور التطبيقات)، وبتنحفظ على السيرفر بس.</p>
    <div class="grid3"><label>إيميل الاسترجاع (بيوصله الرابط)<input name="mail_to" type="email" class="ltr" value="${c.to}" placeholder="name@gmail.com"></label>
      <label>إيميل Gmail المرسل<input name="mail_user" type="email" class="ltr" value="${c.user}" placeholder="name@gmail.com"></label>
      <label>كلمة سر التطبيق<input name="mail_pass" type="password" class="ltr" autocomplete="new-password" placeholder="${c.pass ? 'محفوظة — اتركها فاضية' : 'xxxx xxxx xxxx xxxx'}"></label></div>
    <p class="hint">الحالة: ${mailReady(c) ? 'جاهز ✓' : 'مش مجهّز لسا'}</p>
    <div class="row-actions"><button class="btn primary" name="act" value="save">حفظ</button> <button class="btn" name="act" value="test">حفظ وابعت إيميل تجربة</button></div></form>`;
}
function settingsSave(f, to) {
  for (const group of SETTING_GROUPS) for (const [k] of group[1]) setSetting(k, str(f[k], 300));
  setSetting('cod_enabled', f.cod_enabled ? '1' : '0');
  setSetting('card_enabled', f.card_enabled ? '1' : '0');
  setSetting('design_enabled', f.design_enabled ? '1' : '0');
  if (!f.cod_enabled && !f.card_enabled) setSetting('cod_enabled', '1');
  return to('/settings', 'saved');
}

/* ---------- سرعة الموقع ---------- */
const hebron = (ts, opt) => new Intl.DateTimeFormat('ar-PS-u-nu-latn', { timeZone: 'Asia/Hebron', ...opt }).format(new Date(ts * 1000));
const ms = (v) => (v == null ? '—' : v >= 1000 ? (v / 1000).toFixed(1) + ' ث' : Math.round(v) + ' م.ث');
// الصفحة بتجهز بأقل من ربع ثانية = ممتاز، لحد ثانية = مقبول، أكثر = بطيء
const msCls = (v) => (v == null ? '' : v < 250 ? 'ok' : v < 1000 ? 'mid' : 'bad');
// ضغط السيرفر بالنسبة لعدد المعالجات: تحت 0.7 مرتاح، لحد 1.2 مشغول، فوق هيك مخنوق
const loadCls = (l, c) => (l == null ? '' : l / (c || 1) < 0.7 ? 'ok' : l / (c || 1) < 1.2 ? 'mid' : 'bad');
const loadTxt = (l, c) => (l == null ? '—' : `${Math.round((l / (c || 1)) * 100)}%`);
function speedPage() {
  const x = speedSummary();
  const cell = (v) => html`<b class="sp ${msCls(v)}">${ms(v)}</b>`;
  const lcell = (l, c) => html`<b class="sp ${loadCls(l, c)}">${loadTxt(l, c)}</b>`;
  if (!x.since) return html`<section class="card"><p>السجل بلّش هلأ. بعد كم دقيقة بتبيّن هون أوقات الصفحات وضغط السيرفر.</p></section>`;
  return html`<style>.sp{font-weight:700}.sp.ok{color:#1f7a3d}.sp.mid{color:#a86b00}.sp.bad{color:#b42318}.spt td,.spt th{white-space:nowrap}</style>
  <div class="stats">
    <div class="stat"><span>متوسط تجهيز الصفحة (آخر ساعة)</span><b>${cell(x.hour.avg)}</b></div>
    <div class="stat"><span>أبطأ 5% من الصفحات (آخر 24 ساعة)</span><b>${cell(x.day.p95)}</b></div>
    <div class="stat"><span>ضغط السيرفر كله (متوسط 24 ساعة)</span><b>${lcell(x.day.load, x.day.cpus)}</b></div>
    <div class="stat"><span>صفحات انفتحت (آخر 24 ساعة)</span><b>${x.day.n || 0}</b></div>
  </div>
  <section class="card"><h2>كيف تقرأ الأرقام</h2>
    <p class="hint">«تجهيز الصفحة» هو الوقت جوّا السيرفر بس، من وصول الطلب لحد ما الصفحة تطلع. تحت ربع ثانية <b class="sp ok">ممتاز</b>، لحد ثانية <b class="sp mid">مقبول</b>، وأكثر <b class="sp bad">بطيء</b>.
    «ضغط السيرفر» هو الجهاز كله مع كل البرامج اللي عليه (المحاسب وغيره): لما يطلع فوق 100% يعني في برنامج ماخذ المعالج، والموقع بيستنى دوره. لما الموقع يبطّأ والضغط عالي، السبب برنامج ثاني مش الموقع.</p></section>
  <section class="card"><h2>كل ساعة (آخر 48 ساعة)</h2><div class="tw"><table class="spt"><thead><tr><th>الساعة</th><th>صفحات</th><th>المتوسط</th><th>أبطأ 5%</th><th>أبطأ صفحة</th><th>ضغط السيرفر</th><th>أعلى ضغط</th></tr></thead><tbody>
    ${x.hours.map((h) => html`<tr><td>${hebron(h.h, { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</td><td>${h.n || 0}</td><td>${cell(h.avg)}</td><td>${cell(h.p95)}</td><td>${cell(h.mx)}</td><td>${lcell(h.load, h.cpus)}</td><td>${lcell(h.lmax, h.cpus)}</td></tr>`)}
  </tbody></table></div></section>
  <section class="card"><h2>أبطأ الصفحات (آخر 24 ساعة)</h2><div class="tw"><table class="spt"><thead><tr><th>الوقت</th><th>الصفحة</th><th>أخذت</th><th>ضغط السيرفر وقتها</th></tr></thead><tbody>
    ${x.slow.map((r) => html`<tr><td>${hebron(r.ts, { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}</td><td class="ltr">${r.slow_path}</td><td>${cell(r.max_ms)}</td><td>${lcell(r.load1, x.day.cpus)}</td></tr>`)}
  </tbody></table></div></section>
  <section class="card"><h2>كل يوم (آخر 14 يوم)</h2><div class="tw"><table class="spt"><thead><tr><th>اليوم</th><th>صفحات</th><th>المتوسط</th><th>أبطأ 5%</th><th>ضغط السيرفر</th><th>أعلى ضغط</th></tr></thead><tbody>
    ${x.days.map((d) => html`<tr><td>${hebron(d.d, { weekday: 'short', day: 'numeric', month: 'numeric' })}</td><td>${d.n || 0}</td><td>${cell(d.avg)}</td><td>${cell(d.p95)}</td><td>${lcell(d.load, x.day.cpus)}</td><td>${lcell(d.lmax, x.day.cpus)}</td></tr>`)}
  </tbody></table></div></section>`;
}
