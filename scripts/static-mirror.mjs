#!/usr/bin/env node
/* Static backup copy of the live site, for a free host (Cloudflare Pages) to show if the server goes down.
   node scripts/static-mirror.mjs OUT_DIR            (MIRROR_BASE=https://alshaheed.ps by default)
   - Every page in sitemap.xml (ar + en) plus the pages they link to, saved as plain .html files.
   - The light pictures (?w=s / ?w=m) are saved as their own .webp files, so phones stay fast.
   - Ordering does not work without the server, so a small script sends any order, quote or search to WhatsApp,
     and a bar at the top says this is a temporary copy.
   - Exits with an error (and the old copy stays online) if the live site did not answer well enough. */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] || 'static-out');
const BASE = (process.env.MIRROR_BASE || 'https://alshaheed.ps').replace(/\/+$/, '');
const ORIGIN = new URL(BASE).origin;
const MIN_PAGES = Number(process.env.MIRROR_MIN_PAGES || 100);
const MAX_PAGES = Number(process.env.MIRROR_MAX_PAGES || 12000);
const CONC = Number(process.env.MIRROR_CONC || 4);
const UA = 'alshaheed-fallback-mirror (static backup copy)';
const SKIP_PAGE = /^\/(admin|designer|api|__)|^\/[a-z]{2}\/(cart|checkout|track|wishlist|design|account|login|logout|order)(\/|$)/;
const ASSET_EXT = /\.(css|js|mjs|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|json|webmanifest|txt|pdf|mp4|webm)$/i;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const stats = { pages: 0, pageFail: [], assets: 0, assetFail: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(u, accept, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: accept }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
      if (r.status >= 500 || r.status === 429) throw new Error('HTTP ' + r.status);
      return r;
    } catch (e) { if (i === tries - 1) throw e; await sleep(1500 * (i + 1)); }
  }
}
const safeRel = (p) => p.split('/').filter(Boolean).map((s) => { let d = s; try { d = decodeURIComponent(s); } catch { /* keep */ } return d.replace(/[\\:*?"<>|]/g, '_'); }).filter((s) => s !== '..' && s !== '.').join('/');
function writeOut(rel, buf) { const f = path.join(OUT, rel); if (!f.startsWith(OUT + path.sep)) return; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); }
const pageFile = (p) => (p === '/' || p === '' ? 'index.html' : safeRel(p) + '.html');

/* ---------- assets ---------- */
const assets = new Map(); // key (path+query) -> Promise<local path or null>
function isAsset(p) { return ASSET_EXT.test(p) || /^\/(img|css|js|fonts|uploads)\//.test(p); }
function localAsset(u) { // u: URL object on our origin
  const w = u.searchParams.get('w');
  if ((w === 's' || w === 'm') && /\.(jpe?g|png|webp)$/i.test(u.pathname)) return { fetch: u.pathname + '?w=' + w + '&v=' + (u.searchParams.get('v') || ''), local: u.pathname.replace(/\.[a-z]+$/i, '') + '.' + w + '.webp', webp: true };
  return { fetch: u.pathname, local: u.pathname };
}
function asset(u) {
  const a = localAsset(u); const key = a.fetch;
  if (!assets.has(key)) assets.set(key, (async () => {
    try {
      const r = await get(ORIGIN + a.fetch, a.webp ? 'image/webp,image/*;q=0.8' : '*/*');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      let local = a.local; const ct = r.headers.get('content-type') || '';
      if (a.webp && !/webp/.test(ct)) local = u.pathname; // server had no light copy: keep the original
      let buf = Buffer.from(await r.arrayBuffer());
      if (/text\/css/.test(ct) || /\.css$/i.test(u.pathname)) buf = Buffer.from(await rewriteCss(buf.toString('utf8'), u.pathname));
      writeOut(safeRel(local), buf); stats.assets++;
      return local;
    } catch (e) { stats.assetFail.push(a.fetch + ' ' + e.message); return null; }
  })());
  return assets.get(key);
}
async function rewriteCss(css, from) {
  const found = new Map();
  css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, v) => { found.set(v, null); return m; });
  for (const v of found.keys()) {
    if (/^(data:|https?:|#)/i.test(v) && !v.startsWith(ORIGIN)) continue;
    let u; try { u = new URL(v, ORIGIN + from); } catch { continue; }
    if (u.origin !== ORIGIN) continue;
    const l = await asset(u); if (l) found.set(v, l);
  }
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, v) => (found.get(v) ? `url(${q}${encodeURI(found.get(v))}${q})` : m));
}

/* ---------- pages ---------- */
const seen = new Set(); const queue = [];
function addPage(p) { if (!p || seen.has(p) || seen.size >= MAX_PAGES || SKIP_PAGE.test(p) || isAsset(p)) return; seen.add(p); queue.push(p); }

async function rewriteUrl(v, from, pagesFound) {
  if (!v || /^(data:|mailto:|tel:|javascript:|#|\/\/)/i.test(v.trim())) return v;
  let u; try { u = new URL(v.trim(), ORIGIN + from); } catch { return v; }
  if (u.origin !== ORIGIN) return v;
  if (isAsset(u.pathname)) { const l = await asset(u); return l ? encodeURI(l) : v; }
  if (u.pathname.startsWith('/ar') || u.pathname.startsWith('/en') || u.pathname === '/') {
    if (!SKIP_PAGE.test(u.pathname)) pagesFound.add(u.pathname);
    return u.pathname + u.hash; // a static host has no ?filters: the page without them
  }
  return v;
}
async function rewriteHtml(html, from) {
  const pagesFound = new Set(); const jobs = [];
  html.replace(/\s(src|href|poster|data-src|action)=(["'])(.*?)\2/gi, (m, a, q, v) => { jobs.push([m, a, q, v]); return m; });
  html.replace(/\ssrcset=(["'])(.*?)\1/gi, (m, q, v) => { jobs.push([m, 'srcset', q, v]); return m; });
  html.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, v) => { jobs.push([m, 'url', q, v]); return m; });
  const rep = new Map();
  for (const [m, a, q, v] of jobs) {
    if (rep.has(m)) continue;
    if (a === 'srcset') { const parts = await Promise.all(v.split(',').map(async (s) => { const [u, ...d] = s.trim().split(/\s+/); return [await rewriteUrl(u, from, pagesFound), ...d].join(' '); })); rep.set(m, ` srcset=${q}${parts.join(', ')}${q}`); }
    else if (a === 'url') rep.set(m, `url(${q}${await rewriteUrl(v.replace(/&amp;/g, '&'), from, pagesFound)}${q})`);
    else { const raw = v.replace(/&amp;/g, '&'); const nv = await rewriteUrl(raw, from, pagesFound); rep.set(m, ` ${a}=${q}${nv === raw ? v : nv}${q}`); }
  }
  let out = html;
  for (const [m, r] of rep) out = out.split(m).join(r);
  for (const p of pagesFound) addPage(p);
  return out;
}

const BAR = `<style>#fb-bar{position:sticky;top:0;z-index:9999;background:#b45309;color:#fff;font:600 14px/1.5 Cairo,Tahoma,sans-serif;padding:8px 12px;text-align:center}#fb-bar a{color:#fff;text-decoration:underline;margin-inline-start:8px}</style>
<script>(function(){
  var ar = (document.documentElement.lang || 'ar').indexOf('en') !== 0;
  var waA = document.querySelector('a[href^="https://wa.me/"]'); var wa = waA ? waA.getAttribute('href').split('?')[0] : '';
  var live = ${JSON.stringify(BASE)} + location.pathname;
  function send(t){ if (!wa) { alert(ar ? 'تواصل معنا عبر واتساب' : 'Please contact us on WhatsApp'); return; } window.open(wa + '?text=' + encodeURIComponent(t), '_blank', 'noopener'); }
  function bar(){ var b = document.createElement('div'); b.id = 'fb-bar';
    b.innerHTML = ar ? 'الموقع شغّال الآن بنسخة مؤقتة. للطلب أو السؤال راسلنا على واتساب' : 'This is a temporary copy of our site. To order or ask, message us on WhatsApp';
    var a = document.createElement('a'); a.href = '#'; a.textContent = ar ? 'واتساب' : 'WhatsApp'; a.onclick = function(e){ e.preventDefault(); send(ar ? 'مرحبا' : 'Hello'); }; b.appendChild(a);
    document.body.insertBefore(b, document.body.firstChild); }
  function nameOf(el){ var c = el.closest && (el.closest('article') || el.closest('.card')); var h = c && c.querySelector('h1,h2,h3'); if (!h) h = document.querySelector('main h1') || document.querySelector('h1'); return h ? h.textContent.trim() : document.title; }
  document.addEventListener('submit', function(e){ var f = e.target; if (f.id === 'wa-form') return; e.preventDefault(); e.stopImmediatePropagation();
    var lines = []; var fd = new FormData(f); var q = fd.get('q');
    if (q && f.matches('[role=search], .search, form[action*="search"], form[action*="shop"]')) { send((ar ? 'مرحبا، بدي أسأل عن: ' : 'Hello, I am looking for: ') + q); return; }
    Array.prototype.forEach.call(f.querySelectorAll('input:not([type=hidden]):not([type=submit]),select,textarea'), function(i){ if ((i.type === 'radio' || i.type === 'checkbox') && !i.checked) return; if (!i.value || i.type === 'file' || i.type === 'password') return; var l = (i.closest('label') && i.closest('label').textContent.trim()) || i.getAttribute('aria-label') || i.name; lines.push((l || '').slice(0, 40) + ': ' + i.value); });
    send((ar ? 'مرحبا، بدي أطلب: ' : 'Hello, I would like to order: ') + nameOf(f) + (lines.length ? '\\n' + lines.join('\\n') : '') + '\\n' + live);
  }, true);
  document.addEventListener('click', function(e){ var a = e.target.closest && e.target.closest('a[href]'); if (!a) return; var h = a.getAttribute('href') || '';
    if (/^\\/([a-z]{2}\\/)?(cart|checkout|track|wishlist|design)/.test(h)) { e.preventDefault(); send(ar ? 'مرحبا، بدي أكمل طلب' : 'Hello, I would like to place an order'); } }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bar); else bar();
})();</script>`;

async function doPage(p) {
  try {
    const r = await get(ORIGIN + p, 'text/html');
    if (!r.ok) { if (r.status !== 404) stats.pageFail.push(p + ' HTTP ' + r.status); return; }
    if (!/text\/html/.test(r.headers.get('content-type') || '')) return;
    let html = await r.text();
    html = await rewriteHtml(html, p);
    html = html.replace(/<meta name="robots"[^>]*>/gi, '').replace('</head>', '<meta name="robots" content="noindex">\n</head>');
    html = html.includes('</body>') ? html.replace('</body>', BAR + '\n</body>') : html + BAR;
    writeOut(pageFile(p), html); stats.pages++;
  } catch (e) { stats.pageFail.push(p + ' ' + e.message); }
}

async function main() {
  const t0 = Date.now();
  let sm = '';
  try { const r = await get(ORIGIN + '/sitemap.xml', 'application/xml'); if (r.ok) sm = await r.text(); } catch (e) { stats.pageFail.push('/sitemap.xml ' + e.message); }
  for (const m of sm.matchAll(/<loc>([^<]+)<\/loc>/g)) { try { const u = new URL(m[1].replace(/&amp;/g, '&')); addPage(decodeURI(u.pathname) === u.pathname ? u.pathname : u.pathname); } catch { /* */ } }
  for (const p of ['/', '/ar', '/en', '/ar/categories', '/en/categories', '/ar/shop', '/en/shop']) addPage(p);
  let i = 0;
  const worker = async () => { while (i < queue.length) { const p = queue[i++]; await doPage(p); } };
  // pages discovered while crawling are appended to the queue, so run rounds until it stops growing
  while (i < queue.length) await Promise.all(Array.from({ length: CONC }, worker));
  await Promise.all(assets.values());
  writeOut('_headers', Buffer.from(['/*', '  X-Robots-Tag: noindex', '/img/*', '  Cache-Control: public, max-age=2592000', '/fonts/*', '  Cache-Control: public, max-age=31536000', '/uploads/*', '  Cache-Control: public, max-age=2592000', ''].join('\n')));
  if (!fs.existsSync(path.join(OUT, '404.html'))) writeOut('404.html', Buffer.from('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>404</title><p style="font:16px Tahoma;text-align:center;margin-top:20vh">الصفحة غير موجودة · <a href="/ar">الرئيسية</a></p>'));
  const home = fs.existsSync(path.join(OUT, 'ar.html')) && fs.existsSync(path.join(OUT, 'index.html'));
  const info = { at: new Date().toISOString(), base: BASE, pages: stats.pages, pageFail: stats.pageFail.length, assets: stats.assets, assetFail: stats.assetFail.length, seconds: Math.round((Date.now() - t0) / 1000) };
  writeOut('mirror.json', Buffer.from(JSON.stringify(info, null, 1)));
  console.log(JSON.stringify(info));
  if (stats.pageFail.length) console.log('page failures (first 20):\n' + stats.pageFail.slice(0, 20).join('\n'));
  if (stats.assetFail.length) console.log('asset failures (first 20):\n' + stats.assetFail.slice(0, 20).join('\n'));
  const bad = !home || stats.pages < MIN_PAGES || stats.pageFail.length > Math.max(5, stats.pages * 0.03) || stats.assetFail.length > Math.max(20, stats.assets * 0.05);
  if (bad) { console.error('Mirror is not good enough; the previous copy stays online.'); process.exit(2); }
}
main().catch((e) => { console.error(e); process.exit(1); });
