/*
  كتالوجات برابط خاص — /c/<key>
  - الصفحة ما بتظهر بالموقع ولا بخريطته ولا بجوجل؛ بفتحها بس اللي معه الرابط.
  - المستودع عام، فالبيانات والصور محفوظة بمجلد private/ مشفّرة (AES-256-GCM) والمفتاح هو الرابط نفسه.
    الرابط مش مكتوب بأي مكان بالكود. حذف مجلد private/ بوقف الرابط فوراً.
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, SEC_HEADERS, send } from './util.mjs';

const WA = '972597323130'; // طلبات الكتالوجات بتوصل على هالرقم
const DIR = path.join(ROOT, 'private');
const KEY_RE = /^[A-Za-z0-9]{16,40}$/;
const mac = (key, label) => crypto.createHmac('sha256', key).update(label).digest();
const fileFor = (key, name) => path.join(DIR, mac(key, 'file:' + name).toString('hex').slice(0, 40));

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

const HEAD = { ...SEC_HEADERS, 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer' };
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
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
      ...HEAD, 'Content-Type': a === 'i' ? 'image/jpeg' : 'application/pdf', 'Cache-Control': 'private, max-age=604800',
      ...(c ? { 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent('كاتلوج ' + c.name + '.pdf')}` } : {}),
    });
  }
  const cat = a ? m.catalogs.find((x) => x.slug === a) : null;
  if (a && !cat) return send(res, 404, 'Not found', HEAD);
  const body = cat ? catalogPage(m, cat, base) : homePage(m, base);
  return send(res, 200, '<!doctype html>' + body, { ...HEAD, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' });
}

const shell = (title, inner, script = '') => `<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title><meta name="robots" content="noindex,nofollow"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="الجملة والمواد الخام"><link rel="icon" href="/img/favicon.png"><meta name="theme-color" content="#1a3a63">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap"><link rel="stylesheet" href="/css/catalogs.css?v=3"></head><body>${inner}
<footer><span>الخليل – دائرة السير</span><a href="tel:0597323130" dir="ltr">0597323130</a></footer>
<div id="sel" role="region" aria-label="الأصناف المحددة" hidden><div class="in"><b id="sn" aria-live="polite"></b><button type="button" id="sc">إلغاء التحديد</button><a id="sw" class="wa" target="_blank" rel="noopener">إرسال عبر واتساب</a></div></div>
<script>window.SEL=(function(){var K='cat_sel',MAX=30,L=[],F=[],g=function(i){return document.getElementById(i)};
function read(){try{L=JSON.parse(sessionStorage.getItem(K))||[]}catch(x){}}
function url(a){return 'https://wa.me/${WA}?text='+encodeURIComponent('مرحبا، بدي أطلب من الكاتلوج:\\n'+a.map(function(x){return '• '+x.t}).join('\\n'))}
function draw(){var n=L.length;g('sel').hidden=!n;document.body.classList.toggle('has-sel',!!n);g('sn').textContent=n===1?'صنف واحد محدد':n===2?'صنفان محددان':n<11?n+' أصناف محددة':n+' صنف محدد';g('sw').href=url(L);F.forEach(function(f){f()})}
function save(){try{sessionStorage.setItem(K,JSON.stringify(L))}catch(x){}draw()}
g('sc').onclick=function(){L=[];save()};addEventListener('pageshow',function(e){if(e.persisted){read();draw()}});read();
return{url:url,draw:draw,on:function(f){F.push(f)},list:function(){return L},has:function(k){return L.some(function(x){return x.k===k})},
toggle:function(k,t){var n=L.length;L=L.filter(function(x){return x.k!==k});if(L.length===n){if(n>=MAX){alert('الرسالة الواحدة بتوسع '+MAX+' صنف. ابعت المحدد، وبعدها كمّل بالباقي.');return}L.push({k:k,t:t})}save()}}})();</script>
<script>(function(){var sent=false,moves=0,evs=['pointerdown','touchstart','keydown','wheel','mousemove'];function hit(e){if(sent||!e||e.isTrusted===false)return;if(e.type==='mousemove'){if(!(e.movementX||e.movementY))return;if(++moves<3)return}
sent=true;evs.forEach(function(v){removeEventListener(v,hit,true)});var tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(x){}new Image().src='/sa-hit.gif?v=2&i=1&p=%2Fc&tz='+encodeURIComponent(tz)+'&wd='+(navigator.webdriver?1:0)+'&sw='+((window.screen&&screen.width)||0)+'&z='+Date.now().toString(36)}
evs.forEach(function(v){addEventListener(v,hit,{capture:true,passive:true})})})()</script>${script}<script>SEL.draw()</script></body></html>`;
const logo = '<img class="logo" src="/img/catalog-logo.svg" alt="مطبعة الشهيد" width="150" height="43">';

function homePage(m, base) {
  return shell('كتالوجات مطبعة الشهيد', `<header class="top"><div class="in">${logo}</div></header>
<main class="in"><h1>كتالوجات الجملة والمواد الخام</h1>
<div class="grid cats">${m.catalogs.map((c, i) => `<a class="tile" href="${base}/${c.slug}"><span class="ph"><img src="${base}/i/${c.cover}.jpg" alt="" ${i > 5 ? 'loading="lazy"' : ''} decoding="async"></span><span class="tx"><b>${e(c.name)}</b><small>${c.items.length} صنف</small></span></a>`).join('')}</div></main>`);
}

function catalogPage(m, c, base) {
  const data = JSON.stringify(c.items).replace(/</g, '\\u003c');
  return shell(`${c.name} – مطبعة الشهيد`, `<header class="top"><div class="in"><a href="${base}" aria-label="كل الكتالوجات">${logo}</a><a class="back" href="${base}">كل الكتالوجات</a></div></header>
<nav class="chips" aria-label="الكتالوجات"><div class="in">${m.catalogs.map((x) => `<a href="${base}/${x.slug}"${x === c ? ' aria-current="page"' : ''}>${e(x.name)}</a>`).join('')}</div></nav>
<main class="in"><div class="bar"><h1>${e(c.name)}</h1><input id="q" type="search" placeholder="ابحث في ${e(c.name)}" aria-label="بحث"></div>
<div class="grid items">${c.items.map((it, i) => {
    const ps = it.o.map((o) => o[1]), lo = Math.min(...ps), many = Math.max(...ps) !== lo;
    return `<div class="cell"><button class="tile" type="button" data-i="${i}"><span class="tin"><span class="ph"><img src="${base}/i/${it.f}.jpg" alt="" ${i > 7 ? 'loading="lazy"' : ''} decoding="async"></span><span class="tx"><b>${e(it.n)}</b><small>${e(it.s || (it.o.length > 1 ? it.o.map((o) => o[0]).join('، ') : ''))}</small><strong>${many ? '<i>من</i> ' : ''}${money(lo)}${it.u ? ` <i>${e(it.u)}</i>` : ''}</strong></span></span></button><button class="pick" type="button" aria-label="تحديد ${e(it.n)}"><i aria-hidden="true"></i><span>تحديد</span></button></div>`;
  }).join('')}</div><p id="none" hidden>ما في صنف بهذا الاسم.</p></main>
<div id="dlg" role="dialog" aria-modal="true" aria-labelledby="dn" tabindex="-1" hidden><div class="dbox"><div class="dph"><img id="di" alt=""></div><div class="dtx"><h2 id="dn"></h2><p id="ds"></p><ul id="do"></ul><a id="dw" class="wa" target="_blank" rel="noopener">اطلب عبر واتساب</a><div class="nav"><button type="button" id="prev">السابق</button><button type="button" id="next">التالي</button><button type="button" id="cl">إغلاق</button></div></div></div></div>`, `<script>(()=>{const D=${data},B=${JSON.stringify(base)},C=${JSON.stringify(c.slug)};const $=(i)=>document.getElementById(i),d=$('dlg'),T=[...document.querySelectorAll('.items .cell')];let cur=0,last=null;
const m=(n)=>(Number.isInteger(n)?n.toLocaleString('en-US'):n.toFixed(2))+' ₪';
const key=(x,l)=>[C,x.f,x.n,x.s||'',l||''].join('|'),line=(x,o)=>x.n+(x.s?' ('+x.s+')':'')+(o[0]?' – '+o[0]:'')+' – '+m(o[1])+(x.u?' '+x.u:'');
const mark=(b,on)=>{b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.lastChild.textContent=on?'محدد':'تحديد'};
const vis=()=>T.map((t,i)=>t.hidden?-1:i).filter(i=>i>=0);
function show(i){cur=i;const x=D[i];$('di').src=B+'/i/'+x.f+'.jpg';$('di').alt=x.n;$('dn').textContent=x.n;$('ds').textContent=x.s||'';$('ds').hidden=!x.s;
$('do').textContent='';x.o.forEach(([l,p])=>{const li=document.createElement('li'),a=document.createElement('span'),b=document.createElement('b'),k=document.createElement('button');k.type='button';k.className='pick';k.innerHTML='<i aria-hidden="true"></i><span></span>';k.setAttribute('aria-label','تحديد '+x.n+' '+(l||''));k.dataset.k=key(x,l);k.onclick=()=>SEL.toggle(key(x,l),line(x,[l,p]));a.textContent=l||(x.u?'السعر '+x.u:'السعر');b.textContent=m(p);li.append(a,b,k);$('do').append(li)});
sync();if(d.hidden){last=document.activeElement;d.hidden=false;document.body.style.overflow='hidden';d.focus();history.pushState({d:1},'')}}
function sync(){T.forEach((t,i)=>mark(t.lastChild,D[i].o.some(o=>SEL.has(key(D[i],o[0])))));[...$('do').querySelectorAll('.pick')].forEach(b=>mark(b,SEL.has(b.dataset.k)));
const n=SEL.list().length,x=D[cur];$('dw').textContent=n?'إرسال المحدد ('+n+') عبر واتساب':'اطلبه عبر واتساب';$('dw').href=SEL.url(n?SEL.list():[{t:x.o.length>1?x.n+(x.s?' ('+x.s+')':''):line(x,x.o[0])}])}
SEL.on(sync);
const hide=()=>{d.hidden=true;document.body.style.overflow='';if(last)last.focus()};
const step=(k)=>{const v=vis(),j=v.indexOf(cur);show(v[(j+k+v.length)%v.length])};
T.forEach((t,i)=>{t.firstChild.onclick=()=>show(i);t.lastChild.onclick=()=>{const x=D[i];if(x.o.length>1)show(i);else SEL.toggle(key(x,x.o[0][0]),line(x,x.o[0]))}});$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
const close=()=>{if(history.state&&history.state.d)history.back();else hide()};$('cl').onclick=close;d.addEventListener('click',(e)=>{if(e.target===d)close()});addEventListener('popstate',()=>{if(!d.hidden)hide()});
document.addEventListener('keydown',(e)=>{if(d.hidden)return;if(e.key==='Escape')close();if(e.key==='Tab'){const f=[...d.querySelectorAll('a,button')],a=document.activeElement;if(e.shiftKey?(a===f[0]||a===d):a===f[f.length-1]){e.preventDefault();f[e.shiftKey?f.length-1:0].focus()}}if(e.key==='ArrowLeft')step(1);if(e.key==='ArrowRight')step(-1)});
const N=(s)=>s.toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْ]/g,'');
$('q').addEventListener('input',(e)=>{const w=N(e.target.value).split(/\\s+/).filter(Boolean);let n=0;T.forEach((t,i)=>{const x=N(D[i].n+' '+(D[i].s||'')+' '+D[i].o.map(o=>o[0]).join(' '));t.hidden=!w.every(k=>x.includes(k));n+=!t.hidden});$('none').hidden=n>0});
const on=document.querySelector('.chips [aria-current]');if(on)on.parentElement.scrollLeft=on.offsetLeft-on.parentElement.clientWidth/2+on.offsetWidth/2;})()</script>`);
}
