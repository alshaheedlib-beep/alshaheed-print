/*
  تسعيرة برابط خاص — /k/<key>
  نفس نظام الكتالوجات (بيانات وصور مشفّرة بمجلد private/ والمفتاح هو الرابط)، بس صفحة وحدة للعرض: بدون تحديد أصناف ولا طلب.
  العنوان /k/ مش /c/ عن قصد: البوابة بتعرف رابط الكتالوجات من آخر /c/<key> بالسجل، فلازم التسعيرة تضل لحالها.
*/
import { send } from './util.mjs';
import { openPrivate, KEY_RE, HEAD, e, logo, shell } from './private-catalogs.mjs';

const lists = new Map();
function list(key) {
  if (lists.has(key)) return lists.get(key);
  const b = openPrivate(key, 'pricelist');
  if (!b) return null;
  const m = JSON.parse(b.toString('utf8'));
  lists.set(key, m);
  return m;
}
const cell = (v) => (typeof v === 'number' ? `<td><b>${v.toLocaleString('en-US')}</b></td>` : `<td>${e(v)}</td>`);

export function handlePriceList(req, res, rest) {
  const [key = '', a = '', b = '', x] = rest.split('/').filter(Boolean);
  const m = KEY_RE.test(key) ? list(key) : null;
  if (!m || x || (a && a !== 'i')) return send(res, 404, 'Not found', { ...HEAD, 'Content-Type': 'text/plain; charset=utf-8' });
  const base = '/k/' + key;
  if (a) {
    const data = /^[a-z0-9_-]+\.jpg$/.test(b) ? openPrivate(key, b) : null;
    if (!data) return send(res, 404, 'Not found', HEAD);
    return send(res, 200, req.method === 'HEAD' ? '' : data, { ...HEAD, 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' });
  }
  const v = m.v || 1;
  const card = (s) => `<section class="pl${s.img ? '' : ' noimg'}"><h2>${e(s.name)}${s.note ? ` <small>${e(s.note)}</small>` : ''}</h2>${s.img ? `<div class="pim"><img src="${base}/i/${s.img}.jpg?v=${v}" alt="${e(s.name)}" decoding="async"></div>` : ''}<table><thead><tr>${s.cols.map((c) => `<th scope="col">${e(c)}</th>`).join('')}</tr></thead><tbody>${s.rows.map((r) => `<tr><th scope="row">${e(r[0])}</th>${r.slice(1).map(cell).join('')}</tr>`).join('')}</tbody></table>${s.foot ? `<p>${e(s.foot)}</p>` : ''}</section>`;
  const body = shell(`${m.title} – مطبعة الشهيد`, `<header class="top"><div class="in">${logo}</div></header>
<main class="in"><div class="plh"><h1>${e(m.title)}</h1><p>${e(m.sub)}</p></div><div class="pls">${m.sections.map(card).join('')}</div></main>`, { base, bar: false, desc: m.sub, image: m.cover ? `https://${req.headers.host || 'alshaheed.ps'}${base}/i/${m.cover}.jpg?v=${v}` : '' });
  return send(res, 200, req.method === 'HEAD' ? '' : '<!doctype html>' + body, { ...HEAD, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' });
}
