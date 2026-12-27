/*
  كتالوجات برابط خاص — /c/<key>
  - الصفحة ما بتظهر بالموقع ولا بخريطته ولا بجوجل؛ بفتحها بس اللي معه الرابط.
  - المستودع عام، فالبيانات والصور محفوظة بمجلد private/ مشفّرة (AES-256-GCM) والمفتاح هو الرابط نفسه.
    الرابط مش مكتوب بأي مكان بالكود. حذف مجلد private/ بوقف الرابط فوراً.
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, DATA_DIR, SEC_HEADERS, send, sendJson, parseBody, rateLimit, clientIp } from './util.mjs';
import { db, get, run } from './db.mjs';
import { lighten } from './thumbs.mjs';

// طلبات الكتالوجات: الزبون بيحدد وبيكتب اسمه، والرابط اللي بيوصل عالواتساب بيفتح الطلب بصوره
db.exec("CREATE TABLE IF NOT EXISTS catalog_orders (id TEXT PRIMARY KEY, name TEXT NOT NULL, items TEXT NOT NULL, created_at TEXT NOT NULL)");
try { db.exec('ALTER TABLE catalog_orders ADD COLUMN fwd TEXT'); } catch { /* موجود */ } // وقت تحويل الطلب للمورد (من البوابة)

const WA = '972597323130'; // طلبات الكتالوجات بتوصل على هالرقم
const DIR = path.join(ROOT, 'private');
export const KEY_RE = /^[A-Za-z0-9]{16,40}$/;
const mac = (key, label) => crypto.createHmac('sha256', key).update(label).digest();
const fileFor = (key, name) => path.join(DIR, mac(key, 'file:' + name).toString('hex').slice(0, 40));

export { open as openPrivate };
function open(key, name) {
  let b;
  try { b = fs.readFileSync(fileFor(key, name)); } catch { return null; }
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', mac(key, 'data'), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]);
  } catch { return null; }
}
const manifests = new Map();
function manifest(key) {
  if (manifests.has(key)) return manifests.get(key);
  const b = open(key, 'manifest');
  if (!b) return null; // unknown keys are never cached
  const m = JSON.parse(b.toString('utf8'));
  manifests.set(key, m);
  return m;
}

export const HEAD = { ...SEC_HEADERS, 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer' };
export const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n) => (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2)) + ' ₪';

export function handlePrivateCatalogs(req, res, rest) {
  const [key = '', a = '', b = ''] = rest.split('/').filter(Boolean);
  const m = KEY_RE.test(key) ? manifest(key) : null;
  if (!m) return send(res, 404, 'Not found', { ...HEAD, 'Content-Type': 'text/plain; charset=utf-8' });
  const base = '/c/' + key;
  if (a === 'i' || a === 'f') {
    const ok = a === 'i' ? /^[a-z0-9_-]+\.jpg$/.test(b) : /^[a-z]+\.pdf$/.test(b);
    const data = ok ? open(key, b) : null;
    if (!data) return send(res, 404, 'Not found', HEAD);
    const c = a === 'f' && m.catalogs.find((x) => x.slug + '.pdf' === b);
    return send(res, 200, req.method === 'HEAD' ? '' : data, {
      ...HEAD, 'Content-Type': a === 'i' ? 'image/jpeg' : 'application/pdf', 'Cache-Control': 'private, max-age=86400',
      ...(c ? { 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent('كاتلوج ' + c.name + '.pdf')}` } : {}),
    });
  }
  if (a === 'o') {
    const o = /^[A-Za-z0-9_-]{10,20}$/.test(b) ? get('SELECT * FROM catalog_orders WHERE id=?', b) : null;
    if (!o) return send(res, 404, 'Not found', { ...HEAD, 'Content-Type': 'text/plain; charset=utf-8' });
    return send(res, 200, '<!doctype html>' + orderPage(o, base, 'https://' + (req.headers.host || 'alshaheed.ps')), { ...HEAD, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' });
  }
  const cat = a ? m.catalogs.find((x) => x.slug === a) : null;
  if (a && !cat) return send(res, 404, 'Not found', HEAD);
  const body = cat ? catalogPage(m, cat, base) : homePage(m, base);
  return send(res, 200, '<!doctype html>' + lighten(body), { ...HEAD, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' });
}

/* الأسعار والأسماء بتنقرا من الكاتلوج نفسه مش من المتصفح، وبتنحفظ مع الطلب زي ما كانت وقت الإرسال */
export async function postCatalogOrder(req, res, rest) {
  const [key = '', a = '', b] = rest.split('/').filter(Boolean);
  const m = KEY_RE.test(key) ? manifest(key) : null;
  if (!m || a !== 'o' || b) return send(res, 404, 'Not found', HEAD);
  if (!rateLimit('cato:' + clientIp(req), 40, 15 * 60 * 1000)) return sendJson(res, { error: 'محاولات كثيرة. جرّب بعد ربع ساعة.' }, 429);
  const { fields } = await parseBody(req, 64 * 1024);
  const name = String(fields.name ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (name.length < 2) return sendJson(res, { error: 'اكتب اسمك' }, 400);
  const items = [];
  for (const x of (Array.isArray(fields.items) ? fields.items : []).slice(0, MAX_ITEMS)) {
    const c = m.catalogs.find((y) => y.slug === x?.c), it = c && c.items.find((y) => y.f === x.f), o = it && it.o.find((y) => (y[0] || '') === String(x.o || ''));
    if (o) items.push({ f: it.f, n: it.n, s: it.s || '', o: o[0] || '', p: o[1], u: it.u || '', q: Math.min(9999, Math.max(1, Math.trunc(Number(x.q)) || 1)), c: c.name });
  }
  if (!items.length) return sendJson(res, { error: 'ما في أصناف محددة' }, 400);
  const id = crypto.randomBytes(9).toString('base64url');
  run('INSERT INTO catalog_orders (id,name,items,created_at) VALUES (?,?,?,?)', id, name, JSON.stringify(items), new Date().toISOString());
  return sendJson(res, { id, name, n: items.length });
}
const MAX_ITEMS = 100;
const countAr = (n) => (n === 1 ? 'صنف واحد' : n === 2 ? 'صنفان' : n < 11 ? n + ' أصناف' : n + ' صنف');

function orderPage(o, base, origin) {
  const its = JSON.parse(o.items), sum = Math.round(its.reduce((t, x) => t + x.p * x.q, 0) * 100) / 100;
  const when = new Date(o.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Hebron', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  return shell(`طلب ${o.name}`, `<header class="top"><div class="in">${logo}</div></header>
<main class="in"><div class="ohead"><h1>طلب ${e(o.name)}</h1><p>${countAr(its.length)} · <span dir="ltr">${when}</span></p></div>
<div class="grid items">${its.map((x) => `<div class="tile"><span class="tin"><span class="ph"><img src="${base}/i/${x.f}.jpg?v=2" alt="" decoding="async"><em>الكمية ${x.q}</em></span><span class="tx"><b>${e(x.n)}</b><small>${e([x.s, x.o].filter(Boolean).join(' – '))}</small><strong>${money(x.p)}${x.u ? ` <i>${e(x.u)}</i>` : ''}</strong></span></span></div>`).join('')}</div>
<p class="sum">المجموع حسب أسعار الكاتلوج <b>${money(sum)}</b></p></main>`, { base, bar: false, desc: countAr(its.length) + ' من الكاتلوج', image: `${origin}${base}/i/${its[0].f}.jpg?v=2` });
}

export const shell = (title, inner, { base, script = '', bar = true, desc = 'الجملة والمواد الخام', image = '' }) => `<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title><meta name="robots" content="noindex,nofollow"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}">${image ? `<meta property="og:image" content="${e(image)}">` : ''}<link rel="icon" href="/img/favicon.png"><meta name="theme-color" content="#1a3a63">
<link rel="preload" href="/fonts/cairo.woff2?v=1" as="font" type="font/woff2" crossorigin><style>@font-face{font-family:'Cairo';src:url('/fonts/cairo.woff2?v=1') format('woff2');font-weight:300 800;font-display:swap}</style><link rel="stylesheet" href="/css/catalogs.css?v=8"></head><body>${inner}
<footer><span>الخليل – دائرة السير</span><a href="tel:0597323130" dir="ltr">0597323130</a></footer>
${bar ? selBar(base) : ''}
<script>(function(){var sent=false,moves=0,evs=['pointerdown','touchstart','keydown','wheel','mousemove'];function hit(e){if(sent||!e||e.isTrusted===false)return;if(e.type==='mousemove'){if(!(e.movementX||e.movementY))return;if(++moves<3)return}
sent=true;evs.forEach(function(v){removeEventListener(v,hit,true)});var tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(x){}new Image().src='/sa-hit.gif?v=2&i=1&p=%2Fc&tz='+encodeURIComponent(tz)+'&wd='+(navigator.webdriver?1:0)+'&sw='+((window.screen&&screen.width)||0)+'&z='+Date.now().toString(36)}
evs.forEach(function(v){addEventListener(v,hit,{capture:true,passive:true})})})()</script>${script}${bar ? '<script>SEL.draw()</script>' : ''}</body></html>`;
/* شريط التحديد ونافذة الطلب. */
const selBar = (base) => `<div id="sel" role="region" aria-label="الأصناف المحددة" hidden><div class="in"><b id="sn" aria-live="polite"></b><button type="button" id="sc">إلغاء التحديد</button><button type="button" id="sw" class="wa">إرسال الطلب</button></div></div>
<div id="ord" role="dialog" aria-modal="true" aria-labelledby="oh" tabindex="-1" hidden><form class="obox" id="of" novalidate><div class="ot"><h2 id="oh">طلبك</h2><button type="button" id="ox">إغلاق</button></div><ul id="ol"></ul>
<div class="ob"><label for="on">الاسم</label><input id="on" type="text" maxlength="60" autocomplete="name" placeholder="اسمك أو اسم المحل"><p id="oe" role="alert" hidden></p><button type="submit" class="wa" id="os">إرسال عبر واتساب</button></div>
<div class="od" id="od" hidden><p>طلبك جاهز. اكبس إرسال جوا واتساب عشان يوصلنا.</p><a class="wa" id="oa">فتح واتساب</a></div></form></div>
<script>window.SEL=(function(){var K='cat_sel2',MAX=${MAX_ITEMS},B=${JSON.stringify(base)},L=[],F=[],last=null,busy=false,g=function(i){return document.getElementById(i)},P=g('ord');
function read(){try{L=JSON.parse(sessionStorage.getItem(K))||[]}catch(x){}}
function el(t,c,x){var n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n}
function draw(){var n=L.length;g('sel').hidden=!n;document.body.classList.toggle('has-sel',!!n);g('sn').textContent=n===1?'صنف واحد محدد':n===2?'صنفان محددان':n<11?n+' أصناف محددة':n+' صنف محدد';F.forEach(function(f){f()})}
function save(){try{sessionStorage.setItem(K,JSON.stringify(L))}catch(x){}draw()}
function rows(){var U=g('ol');U.textContent='';L.forEach(function(x){var li=el('li'),im=el('img'),t=el('div','ox1'),q=el('div','qty'),a=el('button','', '+'),i=el('input'),b=el('button','','−'),d=el('button','rm','حذف');
im.src=B+'/i/'+x.f+'.jpg?v=2';im.alt='';t.appendChild(el('b','',x.n));if(x.s||x.o)t.appendChild(el('small','',[x.s,x.o].filter(Boolean).join(' – ')));t.appendChild(el('strong','',x.p));
a.type=b.type=d.type='button';a.setAttribute('aria-label','زيادة كمية '+x.n);b.setAttribute('aria-label','تقليل كمية '+x.n);d.setAttribute('aria-label','حذف '+x.n);i.type='text';i.inputMode='numeric';i.maxLength=4;i.value=x.q;i.setAttribute('aria-label','كمية '+x.n);
function set(v){v=parseInt(String(v).replace(/[٠-٩]/g,function(c){return c.charCodeAt(0)-1632}),10);x.q=Math.min(9999,Math.max(1,v||1));i.value=x.q;save()}
a.onclick=function(){set(x.q+1)};b.onclick=function(){set(x.q-1)};i.onfocus=function(){i.select()};i.onchange=function(){set(i.value)};i.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();i.blur()}};d.onclick=function(){L=L.filter(function(y){return y!==x});save();if(L.length)rows();else close()};
q.appendChild(a);q.appendChild(i);q.appendChild(b);q.appendChild(d);t.appendChild(q);li.appendChild(im);li.appendChild(t);U.appendChild(li)})}
function done(on){g('od').hidden=!on;g('ol').hidden=on;P.querySelector('.ob').hidden=on;g('oh').textContent=on?'تم تجهيز الطلب':'طلبك'}
function err(t){g('oe').textContent=t||'';g('oe').hidden=!t}
function openP(){if(!L.length)return;done(false);err();rows();if(!g('on').value)try{g('on').value=localStorage.getItem('cat_name')||''}catch(x){}
if(P.hidden){last=document.activeElement;P.hidden=false;document.body.style.overflow='hidden';if(!(history.state&&history.state.d))history.pushState({d:1},'');P.focus()}}
function hide(){P.hidden=true;document.body.style.overflow='';if(last&&last.offsetParent)last.focus()}
function close(){if(history.state&&history.state.d)history.back();else hide()}
addEventListener('popstate',function(){if(!P.hidden)hide()});g('ox').onclick=close;P.addEventListener('click',function(e){if(e.target===P)close()});
P.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();close()}if(e.key==='Tab'){var f=[].filter.call(P.querySelectorAll('button,input,a'),function(x){return x.offsetParent}),a=document.activeElement;if(e.shiftKey?(a===f[0]||a===P):a===f[f.length-1]){e.preventDefault();f[e.shiftKey?f.length-1:0].focus()}}});
g('of').onsubmit=function(e){e.preventDefault();if(busy)return;var n=g('on').value.trim();if(n.length<2){err('اكتب اسمك عشان نعرف الطلب لمين.');g('on').focus();return}
busy=true;err();g('os').textContent='جاري الإرسال…';try{localStorage.setItem('cat_name',n)}catch(x){}
fetch(B+'/o',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:n,items:L.map(function(x){return{c:x.c,f:x.f,o:x.o,q:x.q}})})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw{m:j.error};return j})}).then(function(j){
var u='https://wa.me/${WA}?text='+encodeURIComponent('مرحبا، معكم '+j.name+'\\nهاد طلبي من الكاتلوج ('+(j.n===1?'صنف واحد':j.n===2?'صنفان':j.n<11?j.n+' أصناف':j.n+' صنف')+'):\\n'+location.origin+B+'/o/'+j.id);
g('oa').href=u;L=[];save();done(true);reset();location.href=u}).catch(function(x){reset();err(x&&x.m||'ما انبعت الطلب. تأكد من الإنترنت وجرّب مرة ثانية.')})};
function reset(){busy=false;g('os').textContent='إرسال عبر واتساب'}
g('sw').onclick=openP;g('sc').onclick=function(){L=[];save()};addEventListener('pageshow',function(e){if(e.persisted){read();draw()}});read();
return{draw:draw,open:openP,on:function(f){F.push(f)},list:function(){return L},has:function(k){return L.some(function(x){return x.k===k})},
toggle:function(x){var n=L.length;L=L.filter(function(y){return y.k!==x.k});if(L.length===n){if(n>=MAX){alert('الطلب الواحد بوسع '+MAX+' صنف. ابعت المحدد، وبعدها كمّل بالباقي.');return}x.q=1;L.push(x)}save()}}})();</script>`;
export const logo = '<img class="logo" src="/img/catalog-logo.svg" alt="مطبعة الشهيد" width="150" height="43">';

const COVER = { stands: 'display-stands', crystal: 'crystal-awards', cups: 'trophies', paper: 'paper-stock' }; // أغلفة الكاتلوجات = أغلفة أقسام الموقع
function homePage(m, base) {
  return shell('كتالوجات مطبعة الشهيد', `<header class="top"><div class="in">${logo}</div></header>
<main class="in"><h1>كتالوجات الجملة والمواد الخام</h1>
<div class="grid cats">${m.catalogs.map((c, i) => `<a class="tile" href="${base}/${c.slug}"><span class="ph"><img src="/img/cats-supplies/${COVER[c.slug] || c.slug}.jpg" alt="" ${i > 5 ? 'loading="lazy"' : ''} decoding="async"></span><span class="tx"><b>${e(c.name)}</b><small>${c.items.length} صنف</small></span></a>`).join('')}</div></main>`, { base });
}

function catalogPage(m, c, base) {
  const data = JSON.stringify(c.items).replace(/</g, '\\u003c');
  return shell(`${c.name} – مطبعة الشهيد`, `<header class="top"><div class="in"><a href="${base}" aria-label="كل الكتالوجات">${logo}</a><a class="back" href="${base}">كل الكتالوجات</a></div></header>
<nav class="chips" aria-label="الكتالوجات"><div class="in">${m.catalogs.map((x) => `<a href="${base}/${x.slug}"${x === c ? ' aria-current="page"' : ''}>${e(x.name)}</a>`).join('')}</div></nav>
<main class="in"><div class="bar"><h1>${e(c.name)}</h1><input id="q" type="search" placeholder="ابحث في ${e(c.name)}" aria-label="بحث"></div>
<div class="grid items">${c.items.map((it, i) => {
    const ps = it.o.map((o) => o[1]), lo = Math.min(...ps), many = Math.max(...ps) !== lo;
    return `<div class="cell"><button class="tile" type="button" data-i="${i}"><span class="tin"><span class="ph"><img src="${base}/i/${it.f}.jpg?v=2" alt="" ${i > 7 ? 'loading="lazy"' : ''} decoding="async"></span><span class="tx"><b>${e(it.n)}</b><small>${e(it.s || (it.o.length > 1 && !many ? it.o.map((o) => o[0]).join('، ') : ''))}</small>${many ? `<span class="opts">${it.o.map((o) => `<span><span>${e(o[0])}</span><strong>${money(o[1])}</strong></span>`).join('')}</span>` : `<strong>${money(lo)}${it.u ? ` <i>${e(it.u)}</i>` : ''}</strong>`}</span></span></button><button class="pick" type="button" aria-label="تحديد ${e(it.n)}"><i aria-hidden="true"></i><span>تحديد</span></button></div>`;
  }).join('')}</div><p id="none" hidden>ما في صنف بهذا الاسم.</p></main>
<div id="dlg" role="dialog" aria-modal="true" aria-labelledby="dn" tabindex="-1" hidden><div class="dbox"><div class="dph"><img id="di" alt=""></div><div class="dtx"><h2 id="dn"></h2><p id="ds"></p><ul id="do"></ul><button type="button" id="dw" class="wa"></button><div class="nav"><button type="button" id="prev">السابق</button><button type="button" id="next">التالي</button><button type="button" id="cl">إغلاق</button></div></div></div></div>`, { base, script: `<script>(()=>{const D=${data},B=${JSON.stringify(base)},C=${JSON.stringify(c.slug)};const $=(i)=>document.getElementById(i),d=$('dlg'),T=[...document.querySelectorAll('.items .cell')];let cur=0,last=null;
const m=(n)=>(Number.isInteger(n)?n.toLocaleString('en-US'):n.toFixed(2))+' ₪';
const key=(x,l)=>[C,x.f,l||''].join('|'),pick=(x,o)=>SEL.toggle({k:key(x,o[0]),c:C,f:x.f,o:o[0]||'',n:x.n,s:x.s||'',p:m(o[1])+(x.u?' '+x.u:'')});
const mark=(b,on)=>{b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.lastChild.textContent=on?'محدد':'تحديد'};
const vis=()=>T.map((t,i)=>t.hidden?-1:i).filter(i=>i>=0);
function show(i){cur=i;const x=D[i];$('di').src=B+'/i/'+x.f+'.jpg?v=2';$('di').alt=x.n;$('dn').textContent=x.n;$('ds').textContent=x.s||'';$('ds').hidden=!x.s;
$('do').textContent='';x.o.forEach(([l,p])=>{const li=document.createElement('li'),a=document.createElement('span'),b=document.createElement('b'),k=document.createElement('button');k.type='button';k.className='pick';k.innerHTML='<i aria-hidden="true"></i><span></span>';k.setAttribute('aria-label','تحديد '+x.n+' '+(l||''));k.dataset.k=key(x,l);k.onclick=()=>pick(x,[l,p]);a.textContent=l||(x.u?'السعر '+x.u:'السعر');b.textContent=m(p);li.append(a,b,k);$('do').append(li)});
sync();if(d.hidden){last=document.activeElement;d.hidden=false;document.body.style.overflow='hidden';d.focus();history.pushState({d:1},'')}}
function sync(){T.forEach((t,i)=>mark(t.lastChild,D[i].o.some(o=>SEL.has(key(D[i],o[0])))));[...$('do').querySelectorAll('.pick')].forEach(b=>mark(b,SEL.has(b.dataset.k)));
const n=SEL.list().length,w=$('dw');w.disabled=!n&&D[cur].o.length>1;w.textContent=n?'إرسال الطلب ('+n+')':w.disabled?'حدّد اللي بدك إياه أولاً':'اطلب هذا الصنف'}
$('dw').onclick=()=>{if(!SEL.list().length)pick(D[cur],D[cur].o[0]);hide();SEL.open()};
SEL.on(sync);
const hide=()=>{d.hidden=true;document.body.style.overflow='';if(last)last.focus()};
const step=(k)=>{const v=vis(),j=v.indexOf(cur);show(v[(j+k+v.length)%v.length])};
T.forEach((t,i)=>{t.firstChild.onclick=()=>show(i);t.lastChild.onclick=()=>{const x=D[i];if(x.o.length>1)show(i);else pick(x,x.o[0])}});$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
const close=()=>{if(history.state&&history.state.d)history.back();else hide()};$('cl').onclick=close;d.addEventListener('click',(e)=>{if(e.target===d)close()});addEventListener('popstate',()=>{if(!d.hidden)hide()});
document.addEventListener('keydown',(e)=>{if(d.hidden)return;if(e.key==='Escape')close();if(e.key==='Tab'){const f=[...d.querySelectorAll('a,button:not(:disabled)')],a=document.activeElement;if(e.shiftKey?(a===f[0]||a===d):a===f[f.length-1]){e.preventDefault();f[e.shiftKey?f.length-1:0].focus()}}if(e.key==='ArrowLeft')step(1);if(e.key==='ArrowRight')step(-1)});
const N=(s)=>s.toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْ]/g,'');
$('q').addEventListener('input',(e)=>{const w=N(e.target.value).split(/\\s+/).filter(Boolean);let n=0;T.forEach((t,i)=>{const x=N(D[i].n+' '+(D[i].s||'')+' '+D[i].o.map(o=>o[0]).join(' '));t.hidden=!w.every(k=>x.includes(k));n+=!t.hidden});$('none').hidden=n>0});
const on=document.querySelector('.chips [aria-current]');if(on)on.parentElement.scrollLeft=on.offsetLeft-on.parentElement.clientWidth/2+on.offsetWidth/2;})()</script>` });
}

/* طلبات الكتالوج لبوابة صاحب الموقع (برنامج المحاسب الذكي على نفس الخادم): بس بالرمز السري
   اللي سكربت التحديث بيولّده بمجلد البيانات (/data/portal-token.txt) — مش موجود بالكود ولا بالمستودع. */
let tokCache = { at: 0, v: '' };
function portalToken() {
  if (Date.now() - tokCache.at < 60000) return tokCache.v;
  let v = ''; try { v = fs.readFileSync(path.join(path.dirname(DATA_DIR), 'portal-token.txt'), 'utf8').trim(); } catch { /* */ }
  tokCache = { at: Date.now(), v: v.length >= 24 ? v : '' }; return tokCache.v;
}
export function portalCatalogOrders(req, res, url) {
  const t = portalToken(); const got = String(req.headers['x-portal-token'] || '');
  const ok = t && got.length === t.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(t));
  if (!ok) return send(res, 404, 'Not found', HEAD);
  const fwd = url.searchParams.get('fwd'); const un = url.searchParams.get('unfwd');
  if (fwd && /^[A-Za-z0-9_-]{10,20}$/.test(fwd)) run('UPDATE catalog_orders SET fwd=? WHERE id=?', new Date().toISOString(), fwd);
  if (un && /^[A-Za-z0-9_-]{10,20}$/.test(un)) run('UPDATE catalog_orders SET fwd=NULL WHERE id=?', un);
  const rows = db.prepare('SELECT id,name,items,created_at,fwd FROM catalog_orders ORDER BY created_at DESC LIMIT 200').all();
  return sendJson(res, { orders: rows.map((r) => ({ id: r.id, name: r.name, at: r.created_at, fwd: r.fwd || null, items: JSON.parse(r.items) })) });
}
