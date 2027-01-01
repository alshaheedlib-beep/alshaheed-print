/* فاتورة الطلب (بشكل فاتورة Masterpiece، بألوان المطبعة): الزبون بيشوفها ويطبعها مباشرة بعد الطلب، وصاحب المطبعة من اللوحة.
   - رقم فاتورة متسلسل لكل سنة: INV/2027/00001 (بينعطى مع الطلب، والطلبات القديمة بياخدوا رقم أول ما تنفتح فاتورتهم).
   - الرابط فيه نفس الرمز السري تبع الطلب (?k=…)، فما حدا بيقدر يفتح فاتورة غيره برقم الطلب لحاله.
   - صفحة مستقلة جاهزة للطباعة A4، بدون قوائم الموقع. رصيد الزبون مش هون: الموقع ما بيعرفه، بيطلع بالمحاسب بعد الترحيل. */
import crypto from 'node:crypto';
import { html, raw } from './util.mjs';
import { db, get, all, getSettings } from './db.mjs';
import { qrSvg } from './qr.mjs';
import { amountWords } from './tafqeet.mjs';
import { siteUrl } from './seo.mjs';

const hasCol = (t, c) => db.prepare(`PRAGMA table_info(${t})`).all().some((r) => r.name === c);
if (!hasCol('orders', 'invoice_no')) db.exec("ALTER TABLE orders ADD COLUMN invoice_no TEXT DEFAULT ''");
db.exec("CREATE INDEX IF NOT EXISTS idx_orders_invoice ON orders(invoice_no)");

const NAVY = '#1a3a63', SKY = '#85b1ce';
const TZ = 'Asia/Hebron';
const utc = (s) => new Date(String(s || '').replace(' ', 'T') + (/[zZ+]/.test(String(s).slice(10)) ? '' : 'Z'));
const ymd = (s) => { const d = utc(s); return isNaN(d) ? '' : new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d); };
const year = (s) => { const d = utc(s); return isNaN(d) ? new Date().getFullYear() : Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric' }).format(d)); };
const n2 = (v) => (Math.round((Number(v) + Number.EPSILON) * 100) / 100).toFixed(2);

/** رقم الفاتورة التالي لسنة الطلب. */
export function nextInvoiceNo(createdAt) {
  const y = year(createdAt || new Date().toISOString());
  const last = get(`SELECT invoice_no FROM orders WHERE invoice_no LIKE ? ORDER BY invoice_no DESC LIMIT 1`, `INV/${y}/%`);
  const seq = last ? parseInt(String(last.invoice_no).split('/')[2], 10) + 1 : 1;
  return `INV/${y}/${String(seq).padStart(5, '0')}`;
}
/** بيتأكد إن للطلب رقم فاتورة، وبيرجّعه. */
export function ensureInvoiceNo(order) {
  if (order.invoice_no) return order.invoice_no;
  const no = nextInvoiceNo(order.created_at);
  db.prepare("UPDATE orders SET invoice_no = ? WHERE id = ? AND (invoice_no IS NULL OR invoice_no = '')").run(no, order.id);
  return (order.invoice_no = get('SELECT invoice_no FROM orders WHERE id = ?', order.id).invoice_no);
}

export const invoicePath = (o, lang = 'ar') => `/${lang}/invoice/${encodeURIComponent(o.number)}?k=${encodeURIComponent(o.token || '')}`;

const PAY_TERMS = { cod: 'الدفع عند الاستلام', card: 'تحويل بنكي / بطاقة' };
const PAY_STATE = { pending: 'بانتظار الدفع', paid: 'مدفوع', refunded: 'مُسترد' };

function lines(order) {
  return all(`SELECT oi.*, p.image AS pimage, c.image AS cimage FROM order_items oi
    LEFT JOIN products p ON p.id = oi.product_id LEFT JOIN categories c ON c.id = p.category_id
    WHERE oi.order_id = ? ORDER BY oi.id`, order.id);
}

/** صفحة الفاتورة كاملة (HTML). admin = فتحها صاحب المطبعة من اللوحة. */
export function invoicePage(order, { site = '', admin = false } = {}) {
  const S = getSettings();
  const base = siteUrl(S, site);
  const no = ensureInvoiceNo(order);
  const items = lines(order);
  const store = S.store_name_ar || 'مطبعة الشهيد';
  const date = ymd(order.created_at);
  const paid = order.payment_status === 'paid' ? Number(order.total) : 0;
  const due = Math.max(0, Number(order.total) - paid);
  const link = base + invoicePath(order, 'ar');
  const webDomain = base.replace(/^https?:\/\//, '');
  const shipTo = [order.business, order.address, [order.zone_name, order.city].filter(Boolean).join(' – ')].filter(Boolean);
  const title = `فاتورة ${no} · ${store}`;
  const info = [
    ['الرقم', no], ['التاريخ', date], ['تاريخ الاستحقاق', date], ['المصدر', order.number],
    ['المرجع', 'WEB-' + String(order.id).padStart(6, '0')], ['مندوب المبيعات', 'المتجر الإلكتروني'], ['شروط الدفع', PAY_TERMS[order.payment_method] || order.payment_method], ['حالة الدفع', PAY_STATE[order.payment_status] || order.payment_status],
  ];
  const foot = [S.phone && `هاتف / واتساب: ${S.phone}`, S.email, webDomain, S.address_ar].filter(Boolean).join('  ·  ');

  const body = html`<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${title}</title><link rel="icon" href="/img/favicon.png" type="image/png">
<style>
@font-face{font-family:Cairo;src:url(/fonts/cairo.woff2?v=1) format('woff2');font-weight:300 800;font-display:swap}
:root{--navy:${NAVY};--sky:${SKY};--ink:#1d2433;--muted:#667085;--line:#e3e8ef;--soft:#f6f8fb}
*{box-sizing:border-box}html{background:#e9edf3}body{margin:0;font-family:Cairo,Tahoma,Arial,sans-serif;color:var(--ink);font-size:13.5px;line-height:1.55}
.bar{position:sticky;top:0;z-index:2;display:flex;gap:10px;justify-content:center;padding:10px;background:var(--navy)}
.bar button,.bar a{font:inherit;font-weight:700;border:0;border-radius:8px;padding:9px 18px;cursor:pointer;text-decoration:none;background:#fff;color:var(--navy)}
.bar .wa{background:#25d366;color:#fff}
.sheet{width:210mm;min-height:297mm;margin:18px auto;background:#fff;padding:14mm 13mm 12mm;box-shadow:0 2px 18px rgba(16,24,40,.12)}
.head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding-bottom:12px;border-bottom:3px solid var(--sky)}
.brand{display:flex;align-items:center;gap:12px}.brand img{width:62px;height:auto}
.brand b{display:block;font-size:24px;color:var(--navy);line-height:1.2}.brand small{color:var(--muted);font-size:12px}
.ttl{text-align:left}.ttl h1{margin:0;font-size:30px;color:var(--navy);line-height:1.1}.ttl span{display:block;color:var(--muted);font-size:13px}
.ttl b{display:block;color:var(--sky);font-size:17px;direction:ltr;margin-top:2px;filter:brightness(.8)}
.info{display:grid;grid-template-columns:repeat(4,1fr);margin-top:16px;border:1px solid var(--line);border-radius:10px;background:var(--soft);overflow:hidden}
.info div{padding:9px 12px;border-inline-start:1px solid var(--line)}.info div:nth-child(4n+1){border-inline-start:0}
.info div:nth-child(n+5){border-top:1px solid var(--line)}
.info span{display:block;color:var(--muted);font-size:11.5px}.info b{font-size:13.5px;word-break:break-word}
.parties{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}
.box{border:1px solid var(--line);border-radius:10px;padding:10px 12px}.box h3{margin:0 0 2px;color:var(--sky);filter:brightness(.8);font-size:12.5px}
.box b{display:block;font-size:14.5px;color:var(--navy)}.box p{margin:0;color:#344054;font-size:12.5px}
table{width:100%;border-collapse:collapse;margin-top:14px}
thead th{background:var(--navy);color:#fff;font-weight:700;font-size:12.5px;padding:9px 8px;text-align:start}
thead th:first-child{border-start-start-radius:8px}thead th:last-child{border-start-end-radius:8px}
tbody td{padding:8px;border-bottom:1px solid var(--line);vertical-align:middle}
tbody tr{break-inside:avoid}
.c{text-align:center}.e{text-align:left;direction:ltr;white-space:nowrap}.num{font-variant-numeric:tabular-nums}
.it{display:flex;align-items:center;gap:10px}.it img{width:46px;height:46px;object-fit:cover;border-radius:6px;border:1px solid var(--line);background:var(--soft);flex:none}
.it b{display:block;font-weight:600}.it small{color:var(--muted);display:block;font-size:11.5px}
.sum{display:grid;grid-template-columns:1fr 250px;gap:16px;margin-top:14px;break-inside:avoid}
.words{border:1px dashed ${SKY};border-radius:10px;padding:10px 12px;align-self:start}.words span{color:var(--muted);font-size:11.5px;display:block}
.tot div{display:flex;justify-content:space-between;padding:6px 10px;border-bottom:1px solid var(--line)}
.tot .big{background:var(--navy);color:#fff;border-radius:8px;border:0;font-weight:800;font-size:15px;margin-top:4px}
.tot .due{font-weight:800;color:var(--navy)}
.lower{display:grid;grid-template-columns:1fr 150px;gap:14px;margin-top:14px;break-inside:avoid}
.notes dl{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:0}.notes dt{color:var(--muted)}.notes dd{margin:0}
.qr{text-align:center;border:1px solid var(--line);border-radius:10px;padding:8px}.qr svg{width:118px;height:118px}.qr small{display:block;color:var(--muted);font-size:11px;line-height:1.35}
.sign{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px;break-inside:avoid}
.sign div{border:1px solid var(--line);border-radius:10px;height:78px;padding:8px 10px;color:var(--muted);font-size:12px}
.foot{margin-top:14px;padding-top:8px;border-top:3px solid var(--sky);color:var(--muted);font-size:11.5px;text-align:center}
.thanks{text-align:center;color:var(--navy);font-weight:700;margin-top:10px}
@page{size:A4;margin:10mm 0 12mm;@bottom-center{content:"صفحة " counter(page) " من " counter(pages);font-family:Cairo,Arial,sans-serif;font-size:9pt;color:#667085}}
@media print{html,body{background:#fff}.bar{display:none}.sheet{margin:0;box-shadow:none;width:auto;min-height:0;padding:0 12mm}
  thead{display:table-header-group}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media (max-width:820px){.sheet{width:auto;margin:0;padding:16px;min-height:0}.info{grid-template-columns:repeat(2,1fr)}
  .info div:nth-child(n){border-inline-start:0;border-top:1px solid var(--line)}.parties,.sum,.lower,.sign{grid-template-columns:1fr}
  .head{flex-direction:column;align-items:flex-start}.ttl{text-align:right}.hide-sm{display:none}}
</style></head><body>
<div class="bar"><button type="button" onclick="print()">طباعة / حفظ PDF</button>
${admin ? html`<a href="/admin/orders/${order.id}">رجوع للطلب</a>` : html`<a class="wa" href="https://wa.me/${String(S.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(`مرحباً، بخصوص فاتورتي ${no} (طلب ${order.number})`)}" target="_blank" rel="noopener">واتساب المطبعة</a><a href="/ar">الموقع</a>`}</div>
<main class="sheet">
  <header class="head">
    <div class="brand"><img src="/img/logo.png" alt="" width="62" height="76"><div><b>${store}</b><small>طباعة · لافتات وواجهات · تسويق · مواد خام</small></div></div>
    <div class="ttl"><h1>فاتورة</h1><span>Invoice</span><b>${no}</b></div>
  </header>
  <section class="info">${info.map(([k, v]) => html`<div><span>${k}</span><b class="num">${v}</b></div>`)}</section>
  <section class="parties">
    <div class="box"><h3>من</h3><b>${store}</b><p>${S.address_ar || ''}</p><p class="num" dir="ltr" style="text-align:right">${S.phone || ''}</p><p>${S.email || ''}</p></div>
    <div class="box"><h3>فاتورة إلى</h3><b>${order.business || order.name}</b>${order.business ? html`<p>${order.name}</p>` : ''}<p>${[order.zone_name, order.city].filter(Boolean).join(' – ')}</p><p class="num" dir="ltr" style="text-align:right">${order.phone}</p>${order.email ? html`<p>${order.email}</p>` : ''}</div>
    <div class="box"><h3>التوصيل إلى</h3><b>${order.name}</b>${shipTo.map((l) => html`<p>${l}</p>`)}<p class="num" dir="ltr" style="text-align:right">${order.phone}</p></div>
  </section>
  <table><thead><tr><th class="c" style="width:30px">#</th><th>الوصف</th><th class="c" style="width:64px">الكمية</th><th class="c hide-sm" style="width:90px">سعر الوحدة</th><th class="e" style="width:96px">المبلغ</th></tr></thead><tbody>
    ${items.map((it, i) => {
      const img = it.pimage || it.cimage || '/img/mockups/paper.png';
      const code = 'P' + String(it.product_id || 0).padStart(5, '0');
      const sub = [it.variant_label, code, it.discount ? `خصم ${it.discount}%` : '', it.fee ? `+ ${n2(it.fee)} ₪ رسوم ثابتة` : ''].filter(Boolean).join(' · ');
      return html`<tr><td class="c num">${i + 1}</td><td><div class="it"><img src="${img}" alt="" width="46" height="46"><div><b>${it.name}</b><small class="num">${sub}</small></div></div></td>
        <td class="c num">${it.qty}</td><td class="c num hide-sm">${n2(it.price)}</td><td class="e num"><b>${n2(it.price * it.qty + (it.fee || 0))}</b></td></tr>`;
    })}
  </tbody></table>
  <section class="sum">
    <div class="words"><span>المبلغ بالكلمات</span><b>${amountWords(order.total)}</b></div>
    <div class="tot">
      <div><span>المجموع</span><span class="num">${n2(order.subtotal)} ₪</span></div>
      ${order.design_fee ? html`<div><span>رسوم التصميم</span><span class="num">${n2(order.design_fee)} ₪</span></div>` : ''}
      <div><span>التوصيل${order.zone_name ? ` (${order.zone_name})` : ''}</span><span class="num">${order.shipping ? n2(order.shipping) + ' ₪' : 'مجاني'}</span></div>
      <div class="big"><span>الإجمالي</span><span class="num">${n2(order.total)} ₪</span></div>
      ${paid ? html`<div><span>المدفوع</span><span class="num">${n2(paid)} ₪</span></div>` : ''}
      <div class="due"><span>المبلغ المستحق</span><span class="num">${n2(due)} ₪</span></div>
    </div>
  </section>
  <section class="lower">
    <div class="box notes"><h3>ملاحظات</h3><dl>
      <dt>الاسم</dt><dd>${order.name}</dd><dt>الهاتف</dt><dd class="num" dir="ltr" style="text-align:right">${order.phone}</dd>
      <dt>منطقة التوصيل</dt><dd>${order.zone_name || '—'}</dd><dt>طريقة الدفع</dt><dd>${PAY_TERMS[order.payment_method] || order.payment_method}</dd>
      <dt>العنوان</dt><dd>${[order.address, order.city].filter(Boolean).join(' – ') || '—'}</dd>
      ${order.notes ? html`<dt>ملاحظة الزبون</dt><dd style="white-space:pre-wrap">${order.notes}</dd>` : ''}</dl></div>
    <div class="qr">${raw(qrSvg(link, { color: NAVY }))}<small>امسح لعرض الفاتورة أونلاين</small></div>
  </section>
  <section class="sign"><div>صادرة عن</div><div>ختم المطبعة</div><div>المستلم</div></section>
  <p class="thanks">شكراً لتعاملكم مع ${store}</p>
  <footer class="foot">${foot}</footer>
</main></body></html>`;
  return body;
}

/** للزبون: الفاتورة بتنفتح بس مع الرمز الصحيح. */
export function customerInvoice(number, key) {
  const o = get('SELECT * FROM orders WHERE number = ?', String(number || '').slice(0, 40));
  if (!o || !o.token || !key || o.status === 'cancelled') return null;
  const a = Buffer.from(String(key)), b = Buffer.from(String(o.token));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? o : null;
}
