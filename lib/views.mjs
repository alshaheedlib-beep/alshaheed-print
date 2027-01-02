import { html, raw, money, int, num } from './util.mjs';
import { layout, icon, productCard, productGrid, breadcrumbs, pager, productImg, productImgSrc, wishBtn, priceLine, noPhoto, WA_SVG } from './render.mjs';
import * as cat from './catalog.mjs';
import { parseTiers } from './pricing.mjs';
import { shippingFor } from './cart.mjs';
import { ORDER_STATUSES } from './i18n.mjs';
import { designQuote, designEnabled } from './design.mjs';
import { homeJsonLd, breadcrumbLd } from './seo.mjs';

const modeLabel = (ctx, mode) => ctx.t('mode.' + (mode || 'cart'));
const deptImg = (d) => d.image || '/img/mockups/paper.png';

/* ================= HOME ================= */
/** Partner workshop band shown inside a department page (e.g. القارمات بالتعاون مع الطليعة). */
const partner = (ctx, d) => d.partner_name ? html`<section class="wrap"><div class="partner-band">
  ${d.partner_logo ? html`<img src="${d.partner_logo}" alt="${d.partner_name}" loading="lazy">` : ''}
  <div><small>${ctx.lang === 'ar' ? 'شريك التنفيذ' : 'Production partner'}</small>
  <p>${ctx.lang === 'ar' ? html`تصنيع وتركيب ${ctx.pick(d, 'name')} بالتعاون مع <b>${d.partner_name}</b>` : html`Made and installed in partnership with <b>${d.partner_name}</b>`}</p></div></div></section>` : '';

let homeMemo = { at: 0, slug: '', items: [] };
function homeFeatured(main) {
  if (!main) return [];
  if (homeMemo.slug === main.slug && Date.now() - homeMemo.at < 60000) return homeMemo.items;
  const pool = cat.listProducts({ dept: main.slug, limit: 2000 }).items, seen = new Set();
  const ready = pool.filter((p) => !(p.pos > 0) && !cat.isQuote(p) && !noPhoto(p));
  const items = [...pool.filter((p) => p.pos > 0), ...ready.filter((p) => !seen.has(p.cslug) && seen.add(p.cslug))].slice(0, 12);
  homeMemo = { at: Date.now(), slug: main.slug, items };
  return items;
}
export function home(ctx) {
  const { t, L, lang } = ctx;
  const depts = cat.departments();
  const print = depts.find((d) => d.mode === 'cart') || depts[0];
  const main = depts.find((d) => d.slug === 'print') || depts[0]; // الرئيسية لأصناف المطبعة؛ باقي الأقسام من بلاطاتها
  // شريط واحد: اللي رتّبهم صاحب المحل أول، وبعدهم صنف من كل تصنيف — بس اللي إلهم سعر وصورة خاصة فيهم
  const featured = homeFeatured(main);
  const allCats = cat.categories(main?.id);
  const groups = cat.groupCats(allCats);

  const body = html`
  <section class="hero"><div class="wrap hero-inner">
    <div class="hero-txt">
      <h1><span class="eyebrow">${lang === 'ar' ? `${ctx.name} — مطبعة في الخليل` : `${ctx.name} — printing press in Hebron`}</span>${t('home.hero.title')}</h1>
      <p>${t('home.hero.text')}</p>
      <div class="row">
        <a class="btn btn-accent" href="${print ? L('/dept/' + print.slug) : L('/shop')}">${t('home.hero.cta1')}</a>
        <a class="btn btn-ghost" href="${L('/quote')}">${t('home.hero.cta2')}</a>
      </div>
    </div>
    <nav class="hero-art" id="sections" aria-label="${t('home.depts.title')}">
      ${depts.slice(0, 4).map((d) => html`<a class="hero-tile" href="${L('/dept/' + d.slug)}"><img src="${deptImg(d)}" alt="" width="220" height="220"><b>${ctx.pick(d, 'name')}</b></a>`)}
      <span class="crop c1" aria-hidden="true"></span><span class="crop c2" aria-hidden="true"></span>
    </nav>
  </div></section>

  <section class="sec wrap">
    <div class="sec-head"><h2>${lang === 'ar' ? 'تصفّح حسب نوع المنتج' : 'Browse by product'}</h2><a class="more" href="${L('/categories')}">${t('see.all')}</a></div>
    ${groups ? groupCards(ctx, groups) : catTiles(ctx, allCats, { limit: 11, more: L('/categories') })}
  </section>

  ${featured.length ? panel(ctx, { badge: lang === 'ar' ? 'مختارات المطبعة' : 'Our picks', title: lang === 'ar' ? 'من أصنافنا' : 'From our range', more: L('/shop'), items: featured }) : ''}

  <section class="sec wrap lazy-sec">
    <div class="sec-head"><h2>${t('home.how.title')}</h2></div>
    <ol class="steps">${[1, 2, 3].map((n) => html`<li><b>${t('home.how.' + n)}</b><span>${t('home.how.' + n + 'd')}</span></li>`)}</ol>
    ${designEnabled(ctx.S) ? html`<p class="steps-note">${icon('pen')} <span>${t('dz.home_note')}</span></p>` : ''}
  </section>

  <section class="wrap lazy-sec"><ul class="why">${[['grid', 1], ['tag', 2], ['eye', 3], ['truck', 4]].map(([ic, n]) => html`<li>${icon(ic)}<b>${t(`home.why.${n}t`)}</b></li>`)}</ul></section>


`
  return layout(ctx, { title: '', body, canonical: '', nav: 'home', jsonld: homeJsonLd(ctx) });
}

/** بطاقات المجموعات (الرئيسية): صورة، اسم المجموعة، وشو فيها. */
function groupCards(ctx, groups) {
  return html`<div class="gcards">${groups.map((g) => html`<a class="gcard" href="${ctx.L('/categories')}#g-${g.key}"><span class="gcard-img"><img src="${g.cats[0].image || '/img/mockups/paper.png'}" alt="" loading="lazy" width="200" height="200"></span>
    <span class="gcard-txt"><b>${ctx.lang === 'ar' ? g.ar : g.en}</b><small>${g.cats.map((c) => ctx.pick(c, 'name').replace(/\s*\(.*\)/, '')).join(' · ')}</small></span></a>`)}</div>`;
}
/** كل المجموعات مع تصنيفاتها، وفوقها روابط سريعة لكل مجموعة. */
function groupedTiles(ctx, groups) {
  const nm = (g) => (ctx.lang === 'ar' ? g.ar : g.en);
  return html`<nav class="quick-chips gjump" aria-label="${ctx.lang === 'ar' ? 'المجموعات' : 'Groups'}">${groups.map((g) => html`<a class="fchip" href="#g-${g.key}">${nm(g)}</a>`)}</nav>
    ${groups.map((g) => html`<section class="gsec" id="g-${g.key}"><h2>${nm(g)}</h2>${catTiles(ctx, g.cats)}</section>`)}`;
}
/** Square category tiles (like «تصفح حسب نوع المنتج»). */
function catTiles(ctx, cats, { limit = 0, more = '' } = {}) {
  const shown = limit ? cats.slice(0, limit) : cats;
  return html`<div class="tiles">${shown.map((c) => html`<a class="tile" href="${ctx.L('/category/' + c.slug)}"><span class="tile-img${String(c.image).includes('/cats-supplies/') ? ' fill' : ''}"><img src="${c.image || '/img/mockups/paper.png'}" alt="" loading="lazy" width="160" height="160"></span><span class="tile-nm">${ctx.pick(c, 'name')}</span></a>`)}
    ${more && limit && cats.length > limit ? html`<a class="tile tile-more" href="${more}"><span class="tile-img">${icon('grid')}</span><span class="tile-nm">${ctx.t('see.all')} <small class="num">(${cats.length})</small></span></a>` : ''}</div>`;
}
/** A section panel: badge, title, «عرض الكل», and a row of products you swipe on phones. */
function panel(ctx, { badge = '', title, more = '', items, img = '' }) {
  return html`<section class="wrap"><div class="panel-sec">
    <div class="panel-head">${img ? html`<img src="${img}" alt="" width="52" height="52" loading="lazy">` : ''}<div>${badge ? html`<span class="pbadge">${badge}</span>` : ''}<h2>${title}</h2></div>
      ${more ? html`<a class="btn btn-navy btn-sm" href="${more}">${ctx.t('see.all')}</a>` : ''}</div>
    <div class="row-scroll">${items.map((p) => productCard(ctx, p))}</div>
  </div></section>`;
}

export function categoriesPage(ctx) {
  const { L, lang } = ctx;
  const depts = cat.departments(), cats = cat.categories();
  const cur = depts.find((d) => d.slug === ctx.query.dept) || depts.find((d) => d.slug === 'print') || depts[0];
  const curCats = cats.filter((c) => c.department_id === cur?.id);
  const body = html`${breadcrumbs(ctx, [[lang === 'ar' ? 'التصنيفات' : 'Categories']])}
  <div class="wrap">
    ${pageBanner(ctx, { title: lang === 'ar' ? 'كل التصنيفات' : 'All categories', count: curCats.length, countLabel: lang === 'ar' ? 'تصنيف' : 'categories', text: ctx.t('home.hero.text') })}
    <div class="quick-chips" style="margin-top:16px">${[cur, ...depts.filter((d) => d !== cur)].filter(Boolean).map((d) => html`<a class="fchip ${d === cur ? 'on' : ''}" href="${L('/categories?dept=' + d.slug)}" ${d === cur ? raw('aria-current="true"') : ''}>${ctx.pick(d, 'name')}</a>`)}</div>
    ${[cur].filter(Boolean).map((d) => { const list = curCats; return list.length ? html`<section class="sec" style="padding-top:12px">
      <div class="sec-head"><h2>${ctx.pick(d, 'name')}</h2><a class="more" href="${L('/dept/' + d.slug)}">${ctx.t('see.all')}</a></div>${cat.groupCats(list) ? groupedTiles(ctx, cat.groupCats(list)) : catTiles(ctx, list)}</section>` : ''; })}
  </div>`;
  return layout(ctx, { title: lang === 'ar' ? 'التصنيفات' : 'Categories', body, canonical: '/categories', nav: 'categories', dept: cur?.slug });
}

/** Navy page banner for sections / categories: title, count, short text, picture. */
function pageBanner(ctx, { title, count = null, countLabel = '', text = '', img = '', action = '' }) {
  return html`<section class="pbanner"><div class="pbanner-txt"><h1>${title}</h1>
    ${count != null ? html`<span class="pcount"><b class="num">${count}</b> ${countLabel || ctx.t('shop.results')}</span>` : ''}
    ${text ? html`<p>${text}</p>` : ''}${action}</div>
    ${img ? html`<span class="pbanner-img"><img src="${img}" alt="" width="200" height="200"></span>` : ''}</section>`;
}

function catCircles(ctx, cats, { more = '' } = {}) {
  return html`<div class="cats ${more ? 'cats-short' : ''}">${cats.map((c) => html`
    <a class="cat" href="${ctx.L('/category/' + c.slug)}"><span class="ic"><img src="${c.image || '/img/mockups/paper.png'}" alt="" loading="lazy" width="120" height="120"></span>
      <span class="nm">${ctx.pick(c, 'name')}</span></a>`)}
    ${more ? html`<a class="cat cat-more" href="${more}"><span class="ic">${icon('grid')}</span><span class="nm">${ctx.t('see.all')}</span></a>` : ''}</div>`;
}

/* ================= DEPARTMENT ================= */
export function department(ctx, slug) {
  const { t, L } = ctx;
  const d = cat.departmentBySlug(slug);
  if (!d) return null;
  const cats = cat.categories(d.id);
  const all = cat.listProducts({ dept: slug, limit: 2000 });
  // الجاهز للشراء (سعر + صورة) بالواجهة، والباقي من «عرض الكل»
  const ready = all.items.filter((p) => p.pos > 0 || (!cat.isQuote(p) && !noPhoto(p)));
  const seen = new Set(), firsts = ready.filter((p) => p.pos > 0 || (!seen.has(p.cslug) && seen.add(p.cslug)));
  const items = (ready.length >= 8 ? [...firsts, ...ready.filter((p) => !firsts.includes(p))] : all.items).slice(0, 24);
  const body = html`
  ${breadcrumbs(ctx, [[ctx.pick(d, 'name')]])}
  <div class="wrap">${pageBanner(ctx, { title: ctx.pick(d, 'name'), count: all.total, text: ctx.pick(d, 'blurb'), img: deptImg(d),
    action: d.mode === 'quote' ? html`<a class="btn btn-accent" href="${L('/quote?dept=' + d.slug)}">${t('nav.quote')}</a>` : '' })}</div>
  ${partner(ctx, d)}
  <div class="wrap">
    ${cats.length > 1 ? html`<section class="sec" style="padding-bottom:8px">${cat.groupCats(cats) ? groupedTiles(ctx, cat.groupCats(cats)) : catTiles(ctx, cats)}</section>` : ''}
    <section class="sec" style="padding-top:0">
      ${items.length ? html`<div class="sec-head"><h2>${t('home.featured.title')}</h2><a class="more" href="${L('/shop?dept=' + d.slug)}">${t('see.all')} (<span class="num">${all.total}</span>)</a></div>${productGrid(ctx, items)}
        ${all.total > items.length ? html`<div class="row center" style="margin-top:24px"><a class="btn btn-navy" href="${L('/shop?dept=' + d.slug)}">${t('see.all')} — <span class="num">${all.total}</span> ${t('shop.results')}</a></div>` : ''}`
        : html`<div class="empty"><p>${t('shop.empty')}</p></div>`}
    </section>
  </div>`;
  return layout(ctx, { title: ctx.pick(d, 'name'), description: ctx.pick(d, 'blurb'), body, canonical: '/dept/' + d.slug, image: d.image, nav: 'dept:' + d.slug,
    jsonld: breadcrumbLd(ctx, [[ctx.pick(d, 'name'), L('/dept/' + d.slug)]]) });
}

/* ================= LISTING (shop / category / search) ================= */
function qs(obj) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== '' && v != null && v !== 0 && v !== false) p.set(k, v);
  const s = p.toString();
  return s ? '?' + s : '';
}

const hasOwn = (q) => !!(q.cat || q.opt || q.mode || q.min || q.max || q.dept);

export function listing(ctx, { kind, slug }) {
  const { t, L, query } = ctx;
  const category = kind === 'category' ? cat.categoryBySlug(slug) : null;
  if (kind === 'category' && !category) return null;
  const depts = cat.departments();
  // بدون قسم محدّد: أصناف المطبعة. dept=all للكل، والبحث بيوسّع لحاله إذا ما في نتائج بالمطبعة
  const asked = kind === 'category' ? '' : query.dept === 'all' ? 'all' : depts.some((d) => d.slug === query.dept) ? query.dept : '';
  const f = {
    q: kind === 'search' ? String(query.q || '').trim().slice(0, 80) : '',
    min: num(query.min), max: num(query.max),
    sort: ['best', 'new', 'price_asc', 'price_desc'].includes(query.sort) ? query.sort : 'best',
    page: Math.max(1, int(query.page, 1)),
    dept: kind === 'category' || asked === 'all' ? '' : asked || (depts.some((d) => d.slug === 'print') ? 'print' : ''),
  };
  const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12);
  f.cats = kind === 'category' ? [] : list(query.cat);
  f.opts = list(query.opt);
  f.mode = ['buy', 'quote'].includes(query.mode) ? query.mode : '';
  let res = cat.browse({ ...f, cat: kind === 'category' ? slug : '' });
  if (kind === 'search' && !asked && !res.total && f.q) { f.dept = ''; res = cat.browse({ ...f, cat: '' }); }
  // ما في تطابق كامل: أقرب أصناف بأي كلمة من كلمات البحث
  let near = false;
  if (kind === 'search' && f.q && !res.total && !hasOwn(query)) {
    const alt = cat.browse({ ...f, cat: '', dept: '', loose: true });
    if (alt.total) { near = true; res = alt; }
  }
  const elsewhere = kind === 'search' && f.q && f.dept ? depts.filter((d) => d.slug !== f.dept).map((d) => ({ d, n: cat.listProducts({ q: f.q, dept: d.slug, limit: 1 }).total })).filter((x) => x.n) : [];
  const fc = res.facets;
  const base = kind === 'category' ? `/category/${slug}` : kind === 'search' ? '/search' : '/shop';
  const keep = { q: f.q, dept: asked, cat: f.cats.join(','), opt: f.opts.join(','), mode: f.mode, min: f.min || '', max: f.max || '', sort: f.sort === 'best' ? '' : f.sort };
  const href = (patch) => L(base) + qs({ ...keep, page: '', ...patch });
  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]).join(',');
  const hasFilters = f.min || f.max || asked || f.cats.length || f.opts.length || f.mode;

  let title, h1, sub = '', trail;
  if (kind === 'category') {
    title = h1 = ctx.pick(category, 'name'); sub = ctx.pick(category, 'blurb');
    trail = [[ctx.pick({ name_ar: category.dname_ar, name_en: category.dname_en }, 'name'), L('/dept/' + category.dslug)], ...(category.dslug === 'print' && cat.groupOf(slug) ? [[ctx.lang === 'ar' ? cat.groupOf(slug).ar : cat.groupOf(slug).en, L('/categories') + '#g-' + cat.groupOf(slug).key]] : []), [h1]];
  } else if (kind === 'search') { h1 = f.q ? `${t('search.results_for')} «${f.q}»` : t('search.btn'); title = h1; trail = [[h1]]; }
  else {
    const d = depts.find((x) => x.slug === f.dept);
    title = h1 = d ? ctx.pick(d, 'name') : t('shop.title'); trail = d ? [[h1, L('/dept/' + d.slug)], [t('shop.title')]] : [[h1]];
  }
  const sortOpts = fc.modes.buy > 1 ? ['best', 'new', 'price_asc', 'price_desc'] : ['best', 'new'];
  const askWa = ctx.wa((ctx.lang === 'ar' ? 'مرحباً، أبحث عن: ' : 'Hello, I’m looking for: ') + f.q);
  const chip = (on, url, label, n) => html`<a class="fchip ${on ? 'on' : ''}" href="${url}" rel="nofollow" ${on ? raw('aria-current="true"') : ''}>${label}${n != null ? html` <small class="num">${n}</small>` : ''}</a>`;
  const showCats = kind !== 'category' && fc.cats.length > 1;
  const showModes = fc.modes.buy > 0 && fc.modes.quote > 0;
  const optTitle = ctx.lang === 'ar' ? 'المقاس / الخيار' : 'Size / option';

  const filters = html`<aside class="filters" id="filters">
    <div class="filters-head"><h3>${t('shop.filters')}</h3><button type="button" class="icon-btn" data-close-filters aria-label="${t('nav.close')}">${icon('close')}</button></div>
    ${kind !== 'category' ? html`<h4>${t('filter.dept')}</h4><div class="fchips">
      ${chip(!f.dept, href({ dept: 'all', cat: '' }), t('filter.all'))}
      ${depts.map((d) => chip(f.dept === d.slug, href({ dept: d.slug, cat: '' }), ctx.pick(d, 'name')))}</div>` : ''}
    ${showCats ? html`<h4>${t('filter.category')}</h4><div class="fchips">${fc.cats.map((c) => chip(f.cats.includes(c.slug), href({ cat: toggle(f.cats, c.slug) }), ctx.pick(c, 'name'), c.n))}</div>` : ''}
    ${fc.opts.length ? html`<h4>${optTitle}</h4><div class="fchips">${fc.opts.map((o) => chip(f.opts.includes(o.label), href({ opt: toggle(f.opts, o.label) }), o.label, o.n))}</div>` : ''}
    ${showModes ? html`<h4>${ctx.lang === 'ar' ? 'طريقة الطلب' : 'How to order'}</h4><div class="fchips">
      ${chip(f.mode === 'buy', href({ mode: f.mode === 'buy' ? '' : 'buy' }), ctx.lang === 'ar' ? 'شراء مباشر' : 'Buy now', fc.modes.buy)}
      ${chip(f.mode === 'quote', href({ mode: f.mode === 'quote' ? '' : 'quote' }), ctx.lang === 'ar' ? 'عرض سعر' : 'Quote', fc.modes.quote)}</div>` : ''}
    <form method="get" action="${L(base)}">
      ${Object.entries(keep).filter(([k, v]) => v && k !== 'min' && k !== 'max').map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}
      <h4>${t('filter.price')} (₪)</h4>
      <div class="range"><input type="number" name="min" min="0" step="0.01" inputmode="decimal" placeholder="${t('filter.min')}" value="${f.min || ''}" aria-label="${t('filter.min')}">
        <input type="number" name="max" min="0" step="0.01" inputmode="decimal" placeholder="${t('filter.max')}" value="${f.max || ''}" aria-label="${t('filter.max')}"></div>
      <div class="stack"><button class="btn btn-navy" type="submit">${t('filter.apply')}</button>
        ${hasFilters ? html`<a class="btn btn-outline btn-sm" href="${L(base)}${qs({ q: f.q })}">${t('filter.clear')}</a>` : ''}</div>
    </form>
  </aside>`;

  // picked filters as removable chips + the most useful facet as a quick row above the grid
  const active = [
    ...(kind !== 'category' && asked && f.dept ? [[ctx.pick(depts.find((d) => d.slug === f.dept) || {}, 'name'), href({ dept: '', cat: '' })]] : []),
    ...f.cats.map((c) => [ctx.pick(fc.cats.find((x) => x.slug === c) || { name_ar: c, name_en: c }, 'name'), href({ cat: toggle(f.cats, c) })]),
    ...f.opts.map((o) => [o, href({ opt: toggle(f.opts, o) })]),
    ...(f.mode ? [[f.mode === 'buy' ? (ctx.lang === 'ar' ? 'شراء مباشر' : 'Buy now') : (ctx.lang === 'ar' ? 'عرض سعر' : 'Quote'), href({ mode: '' })]] : []),
    ...(f.min || f.max ? [[`${f.min || 0} – ${f.max || '∞'} ₪`, href({ min: '', max: '' })]] : []),
  ];
  const quick = showCats ? fc.cats.map((c) => chip(f.cats.includes(c.slug), href({ cat: toggle(f.cats, c.slug) }), ctx.pick(c, 'name')))
    : fc.opts.length ? fc.opts.map((o) => chip(f.opts.includes(o.label), href({ opt: toggle(f.opts, o.label) }), o.label)) : [];

  const body = html`
  ${breadcrumbs(ctx, trail)}
  <div class="wrap">
    ${kind === 'category' ? pageBanner(ctx, { title: h1, count: res.total, text: sub || (ctx.lang === 'ar' ? `${h1} بشعارك — اطلب إلكترونياً، وتطّلع على النموذج قبل الطباعة.` : ''), img: category.image })
      : html`<div class="page-head"><h1>${h1}</h1>${sub ? html`<p>${sub}</p>` : ''}</div>`}
    <div class="listing">
      ${filters}
      <div class="listing-main">
        <div class="toolbar">
          <button class="btn btn-outline btn-sm filter-toggle" type="button" data-open-filters>${icon('filter')} ${t('shop.filters')}${active.length ? html` <b class="fcount num">${active.length}</b>` : ''}</button>
          <span class="muted"><span class="num">${res.total}</span> ${t('shop.results')}</span>
          <div class="sorts" aria-label="${t('shop.sort')}">${sortOpts.map((k) => html`<a href="${href({ sort: k === 'best' ? '' : k, page: '' })}" ${f.sort === k ? raw('aria-current="true"') : ''}>${t('sort.' + k)}</a>`)}</div>
        </div>
        ${quick.length > 1 ? html`<div class="quick-chips" aria-label="${t('shop.filters')}">${quick}</div>` : ''}
        ${active.length ? html`<div class="active-chips">${active.map(([label, url]) => html`<a class="achip" href="${url}" rel="nofollow">${label} <span aria-hidden="true">✕</span></a>`)}
          <a class="achip clear" href="${L(base)}${qs({ q: f.q })}" rel="nofollow">${t('filter.clear')}</a></div>` : ''}
        ${near ? html`<div class="alert info">${ctx.lang === 'ar' ? 'لم نجد تطابقاً كاملاً، وهذه أقرب الأصناف.' : 'No exact match — these are the closest items.'} <a href="${askWa}" target="_blank" rel="noopener"><b>${ctx.lang === 'ar' ? 'اسألنا عبر واتساب' : 'Ask us on WhatsApp'}</b></a></div>` : ''}
        ${elsewhere.length && !near ? html`<div class="quick-chips"><span class="muted">${ctx.lang === 'ar' ? 'نتائج بأقسام أخرى:' : 'In other sections:'}</span>${elsewhere.map(({ d, n }) => chip(false, href({ dept: d.slug, cat: '', opt: '' }), ctx.pick(d, 'name'), n))}</div>` : ''}
        ${res.items.length
          ? html`${productGrid(ctx, res.items)}${pager(ctx, f.page, res.pages, (n) => href({ page: n > 1 ? n : '' }))}`
          : html`<div class="empty"><h2>${kind === 'search' ? (ctx.lang === 'ar' ? 'لم نجد هذا الصنف بالموقع' : 'We couldn’t find that item') : t('shop.empty')}</h2>
            ${kind === 'search' ? html`<p>${ctx.lang === 'ar' ? 'قد يكون متوفراً لدينا — اسألنا، أو تصفّح المجموعات.' : 'We may still have it — ask us, or browse the groups.'}</p><a class="btn btn-wa" href="${askWa}" target="_blank" rel="noopener">${raw(WA_SVG)} ${ctx.lang === 'ar' ? 'اسألنا عبر واتساب' : 'Ask on WhatsApp'}</a>` : html`<a class="btn btn-navy" href="${L('/shop')}">${t('nav.shop')}</a>`}</div>
            ${kind === 'search' ? groupCards(ctx, cat.groupCats(cat.categories(depts.find((d) => d.slug === 'print')?.id)) || []) : ''}`}
      </div>
    </div>
  </div>`;
  const noindex = kind === 'search' || f.page > 1 || hasFilters;
  const seoDesc = sub || (kind === 'category' ? (ctx.lang === 'ar' ? `${title} بشعارك من ${ctx.name} في الخليل — اطلب أونلاين، تصميم ومعاينة قبل الطباعة، وتوصيل لكل المناطق.` : `${title} with your logo from ${ctx.name}, Hebron — order online with delivery everywhere.`) : '');
  return layout(ctx, { title, description: seoDesc, body, canonical: kind === 'search' ? null : base, nav: kind === 'category' ? 'dept:' + category.dslug : 'shop', dept: f.dept, noindex,
    jsonld: kind === 'category' ? breadcrumbLd(ctx, [[ctx.pick({ name_ar: category.dname_ar, name_en: category.dname_en }, 'name'), L('/dept/' + category.dslug)], [title, L(base)]]) : null });
}

/* ================= PRODUCT ================= */
export function product(ctx, slug, { quoteValues, quoteErrors } = {}) {
  const { t, L, lang } = ctx;
  const p = cat.getProductBySlug(slug);
  if (!p || !p.active) return null;
  const quote = cat.isQuote(p);
  const variants = cat.variantsOf(p.id);
  const sel = variants.find((v) => v.stock > 0) || variants[0];
  const related = cat.listProducts({ cat: p.cslug, exclude: p.id, limit: 4 }).items;
  const name = ctx.pick(p, 'name');
  const paras = String(ctx.pick(p, 'desc')).split(/\n{2,}/).filter(Boolean);
  const tiers = parseTiers(p.tiers);
  const days = ctx.pick(p, 'days') || t('p.days_default');
  const catName = ctx.pick({ name_ar: p.cname_ar, name_en: p.cname_en }, 'name');
  const deptName = ctx.pick({ name_ar: p.dname_ar, name_en: p.dname_en }, 'name');

  const soldOut = sel.stock < p.min_qty;
  const maxQty = Math.min(1000000, p.min_qty + Math.floor(Math.max(0, sel.stock - p.min_qty) / (p.step || 1)) * (p.step || 1));
  const buy = soldOut ? html`<p class="lead"><b>${t('p.sold_out')}</b></p>` : html`
    <form method="post" action="${L('/cart/add')}" data-ajax id="buy-form" data-tiers="${JSON.stringify(tiers)}" data-min="${p.min_qty}" data-step="${p.step}" data-fee="${p.fixed_fee || 0}">
      ${variants.length > 1 ? html`<span class="field-label">${t('p.size')}</span>
      <div class="chips" role="radiogroup">${variants.map((v) => html`<label class="chip">
        <input type="radio" name="variant" value="${v.id}" ${v.id === sel.id ? raw('checked') : ''} ${v.stock <= 0 ? raw('disabled') : ''} data-price="${v.price}">
        <span>${ctx.pick(v, 'label')}</span></label>`)}</div>` : html`<input type="hidden" name="variant" value="${sel.id}" data-price="${sel.price}" checked>`}
      <span class="field-label">${t('p.qty')} ${p.min_qty > 1 ? html`<small class="muted">(${t('p.min')} <span class="num">${p.min_qty}</span>)</small>` : ''}</span>
      <div class="qty"><button type="button" data-qty="-1" aria-label="−">−</button>
        <input type="number" name="qty" value="${p.min_qty}" min="${p.min_qty}" step="${p.step}" max="${variants.length > 1 ? 1000000 : maxQty}" inputmode="numeric" aria-label="${t('p.qty')}">
        <button type="button" data-qty="1" aria-label="+">+</button></div>
      ${tiers.length ? html`<table class="tiers num" id="tiers"><caption>${t('p.tiers')}</caption>
        <tr data-t="0"><td>${t('p.tier_none', { q: tiers[0].qty })}</td><td>—</td></tr>
        ${tiers.map((x) => html`<tr data-t="${x.qty}"><td>${t('p.tier_row', { q: x.qty })}</td><td>-${x.pct}%</td></tr>`)}</table>` : ''}
      <div class="total-box"><span>${t('p.total')}</span><b class="num" id="total">${money(sel.price * p.min_qty + (p.fixed_fee || 0))}</b><small class="muted num" id="total-sub"></small></div>
      <button class="btn btn-accent btn-block" type="submit" id="add-btn">${t('p.add')}</button>
      <div class="buy-sticky" id="buy-sticky" aria-hidden="true"><div><small>${t('p.total')}</small><b class="num" data-sticky-total>${money(sel.price * p.min_qty + (p.fixed_fee || 0))}</b></div>
        <button class="btn btn-accent" type="button" data-sticky-add tabindex="-1">${t('p.add')}</button></div>
    </form>`;

  const body = html`
  ${breadcrumbs(ctx, [[deptName, L('/dept/' + p.dslug)], [catName, L('/category/' + p.cslug)], [name]])}
  <div class="wrap"><div class="pdp">
    <div class="pdp-media">${wishBtn(ctx, p.id)}${productImg(p, 'pdp-img')}</div>
    <div class="pdp-info">
      <a class="card-cat" href="${L('/category/' + p.cslug)}">${catName}</a>
      <h1>${name}</h1>
      ${quote ? html`<div class="price quote big">${p.minp > 0 ? html`<span class="from">${t('p.from')}</span> <span class="now num">${money(p.minp)}</span> <span class="muted">${ctx.pick(p, 'unit')}</span>` : t('p.quote_price')}</div>`
        : html`<div class="price big"><span class="now num" id="unit">${money(sel.price)}</span> <span class="muted">${ctx.pick(p, 'unit')}</span></div>`}
      ${!quote && p.fixed_fee > 0 ? html`<p class="muted">${t('p.fixed_fee', { p: money(p.fixed_fee) })}</p>` : ''}
      ${ctx.pick(p, 'short') ? html`<p class="lead">${ctx.pick(p, 'short')}</p>` : ''}
      <ul class="facts">
        ${quote ? '' : html`<li>${icon('layers')}<span>${t('p.min')}: <b class="num">${p.min_qty}</b>${p.unit_ar ? html` · ${ctx.pick(p, 'unit')}` : ''}</span></li>`}
        <li>${icon('clock')}<span>${t('p.days')}: <b>${days}</b></span></li>
        <li>${icon('eye')}<span>${t('p.logo_note')}</span></li>
        ${quote ? '' : html`<li>${icon('truck')}<span>${t('p.no_ship')}</span></li>`}
      </ul>
      ${quote ? quoteForm(ctx, { product: p, dept: { id: p.did, slug: p.dslug, mode: p.mode }, values: quoteValues, errors: quoteErrors }) : buy}
      ${!quote && p.dfee > 0 && designEnabled(ctx.S) ? html`<div class="design-cta">${icon('pen')}<div><b>${t('dz.cta_title')}</b><p>${t('dz.cta_text', { fee: money(p.dfee) })}</p></div></div>` : ''}
      ${quote ? '' : html`<a class="ask-wa" href="${ctx.wa(t('p.wa_msg') + ' ' + name)}" target="_blank" rel="noopener">${icon('chat')} ${t('p.ask_wa')}</a>`}
      ${paras.length ? html`<div class="desc"><h2>${t('p.desc')}</h2>${paras.map((x) => x.includes(' · ') ? html`<ul class="contents">${x.split(' · ').map((li) => html`<li>${li}</li>`)}</ul>` : html`<p>${x}</p>`)}</div>` : ''}
    </div>
  </div>
  ${related.length ? html`<section class="sec"><div class="sec-head"><h2>${t('p.related')}</h2></div>${productGrid(ctx, related)}</section>` : ''}
  </div>`;

  const jsonld = {
    '@context': 'https://schema.org', '@type': 'Product', name, description: paras[0] || name, image: ctx.site + productImgSrc(p), category: catName,
    brand: { '@type': 'Brand', name: ctx.name },
    ...(quote ? {} : { offers: { '@type': 'AggregateOffer', priceCurrency: 'ILS', lowPrice: p.minp, highPrice: p.maxp, offerCount: variants.length, availability: 'https://schema.org/InStock' } }),
  };
  const pdesc = [ctx.pick(p, 'short') || paras[0], ctx.lang === 'ar' ? `${catName} من ${ctx.name} – الخليل.` : `${catName} from ${ctx.name}, Hebron.`].filter(Boolean).join(' ');
  return layout(ctx, { title: name, description: pdesc, body, canonical: `/product/${p.slug}`, image: productImgSrc(p), nav: 'dept:' + p.dslug,
    jsonld: [jsonld, breadcrumbLd(ctx, [[deptName, L('/dept/' + p.dslug)], [catName, L('/category/' + p.cslug)], [name, L('/product/' + p.slug)]])] });
}

/* ================= QUOTE ================= */
export function quoteForm(ctx, { product = null, dept = null, values = {}, errors = {}, depts = null } = {}) {
  const { t, L } = ctx;
  const sized = !dept || !!depts || dept.slug === 'signage';
  const opts = product ? cat.variantsOf(product.id) : [];
  const fld = (name, label, extra = '', type = 'text', cls = '') => html`<div class="field ${errors[name] ? 'has-err' : ''} ${cls}">
    <label for="q-${name}">${label}</label><input class="input" id="q-${name}" name="${name}" type="${type}" value="${values[name] || ''}" ${raw(extra)}>
    ${errors[name] ? html`<div class="err" role="alert">${errors[name]}</div>` : ''}</div>`;
  const details = html`<div class="field full ${errors.details ? 'has-err' : ''}"><label for="q-details">${t('q.details')}</label>
        <textarea class="input" id="q-details" name="details" rows="${product ? 3 : 4}" placeholder="${t(product && !sized ? 'q.details_ph_print' : 'q.details_ph')}" ${product ? '' : raw('required')}>${values.details || ''}</textarea>
        ${errors.details ? html`<div class="err" role="alert">${errors.details}</div>` : ''}</div>`;
  const waMsg = product ? (ctx.lang === 'ar' ? `مرحباً، بدي سعر: ${ctx.pick(product, 'name')}` : `Hello, I’d like a price for: ${ctx.pick(product, 'name')}`) : '';
  return html`<form method="post" action="${L('/quote')}" enctype="multipart/form-data" class="panel quote-form" novalidate>
    <h2>${t('q.title')}</h2><p class="muted">${t('q.sub')}</p>
    ${product ? html`<input type="hidden" name="product" value="${product.id}">` : ''}
    ${dept && !depts ? html`<input type="hidden" name="dept" value="${dept.id}">` : ''}
    <div class="form-grid">
      ${depts ? html`<div class="field full"><label for="q-dept">${t('q.service')}</label><select class="input" id="q-dept" name="dept">
        ${depts.map((d) => html`<option value="${d.id}" ${String(values.dept || dept?.id) === String(d.id) ? raw('selected') : ''}>${ctx.pick(d, 'name')}</option>`)}</select></div>` : ''}
      ${opts.length > 1 ? html`<div class="field"><label for="q-option">${t('q.option')}</label><select class="input" id="q-option" name="option">
        ${opts.map((v) => html`<option value="${v.id}" ${String(values.option) === String(v.id) ? raw('selected') : ''}>${ctx.pick(v, 'label')}</option>`)}</select></div>` : ''}
      ${sized ? html`${fld('width', t('q.width'), 'inputmode="decimal" min="0" step="1"', 'number')}${fld('height', t('q.height'), 'inputmode="decimal" min="0" step="1"', 'number')}` : ''}
      ${fld('qty', t('q.qty'), 'inputmode="numeric" min="1" step="1"', 'number')}
      ${product ? '' : details}
      ${fld('name', t('co.name'), 'autocomplete="name" required')}
      ${fld('phone', t('co.phone'), 'autocomplete="tel" inputmode="tel" required dir="ltr" placeholder="05XXXXXXXX"', 'tel')}
    </div>
    <details class="q-more" ${errors.file || (product && values.details) || values.business || values.city || values.budget ? raw('open') : ''}><summary>${t('q.more')}</summary><div class="form-grid">
      ${product ? details : ''}
      <div class="field full ${errors.file ? 'has-err' : ''}"><label for="q-file">${t('q.file')}</label>
        <label class="drop">${icon('upload')}<span>${t('q.file_hint')}</span><input id="q-file" name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
        ${errors.file ? html`<div class="err" role="alert">${errors.file}</div>` : ''}</div>
      ${fld('business', t('q.business'), 'autocomplete="organization"')}
      ${fld('city', t('co.city'), 'autocomplete="address-level2"')}
      ${fld('budget', t('q.budget'), 'placeholder="₪"')}
    </div></details>
    <button class="btn btn-accent btn-block" type="submit">${t('q.send')}</button>
    ${product ? html`<a class="btn btn-wa btn-block q-wa" data-wa-quote data-msg="${waMsg}" href="${ctx.wa(waMsg)}" target="_blank" rel="noopener">${raw(WA_SVG)} ${t('q.wa')}</a>` : ''}
  </form>`;
}

export function quotePage(ctx, { values = {}, errors = {} } = {}) {
  const { t } = ctx;
  const depts = cat.departments();
  const pre = depts.find((d) => d.slug === ctx.query.dept) || depts.find((d) => d.mode === 'quote');
  const body = html`${breadcrumbs(ctx, [[t('q.title')]])}
  <div class="wrap narrow"><div class="page-head"><h1>${t('q.title')}</h1></div>
    ${quoteForm(ctx, { dept: pre, depts, values: { dept: pre?.id, ...values }, errors })}</div>`;
  return layout(ctx, { title: t('q.title'), body, canonical: '/quote', nav: 'quote' });
}

export function quoteSuccess(ctx, q) {
  const { t, L } = ctx;
  const body = html`<div class="wrap"><div class="success">
    <div class="tick">${icon('check')}</div><h1>${t('q.ok.title')}</h1>
    <p class="muted">${t('q.ok.text')}</p><div class="order-no num">${q.number}</div>
    <p>${t('q.ok.next')}</p>
    <div class="row center"><a class="btn btn-wa" href="${ctx.wa((ctx.lang === 'ar' ? 'مرحباً، رقم طلب عرض السعر: ' : 'Hello, my quote request number is ') + q.number)}" target="_blank" rel="noopener">WhatsApp</a>
    <a class="btn btn-outline" href="${L('')}">${t('back.home')}</a></div></div></div>`;
  return layout(ctx, { title: t('q.ok.title'), body, noindex: true });
}

/* ================= CART ================= */
export function cartPage(ctx, cart, notice = '') {
  const { t, L } = ctx;
  let body;
  if (!cart.items.length) {
    body = html`${breadcrumbs(ctx, [[t('cart')]])}<div class="wrap"><div class="empty">
      ${notice ? html`<div class="alert info">${notice}</div>` : ''}
      <h1>${t('cart.empty')}</h1><p>${t('cart.empty_sub')}</p><a class="btn btn-navy" href="${L('/shop')}">${t('cart.continue')}</a></div></div>`;
  } else {
    body = html`${breadcrumbs(ctx, [[t('cart')]])}
    <div class="wrap"><div class="page-head"><h1>${t('cart.title')}</h1></div>
      ${notice ? html`<div class="alert info">${notice}</div>` : ''}
      <div class="cart-wrap">
        <form class="panel" method="post" action="${L('/cart/update')}" id="cart-form">
          ${cart.items.map((it) => html`<div class="cart-line">
            <a class="thumb" href="${L('/product/' + it.slug)}">${productImg(it)}</a>
            <div class="cl-main">
              <h3><a href="${L('/product/' + it.slug)}">${ctx.pick(it, 'name')}</a></h3>
              <small>${ctx.pick({ label_ar: it.label_ar, label_en: it.label_en }, 'label')} · <span class="num">${money(it.unit)}</span> ${ctx.pick(it, 'unit')}
                ${it.pct ? html` · <b class="ok">${t('cart.discount', { p: it.pct })}</b>` : ''}${it.fee ? html` · ${t('p.fee_short', { p: money(it.fee) })}` : ''}</small>
              <div class="ctrl">
                <div class="qty"><button type="button" data-qty="-1" aria-label="−">−</button>
                  <input type="number" name="qty_${it.vid}" value="${it.qty}" min="${it.min_qty}" step="${it.step}" max="1000000" data-autosubmit inputmode="numeric" aria-label="${t('p.qty')}">
                  <button type="button" data-qty="1" aria-label="+">+</button></div>
                <button class="link-btn" type="submit" name="remove" value="${it.vid}">${t('cart.remove')}</button>
              </div>
            </div>
            <div class="line-total num">${money(it.line)}</div>
          </div>`)}
          <div class="row"><button class="btn btn-outline btn-sm" type="submit">${t('cart.update')}</button>
            <a class="btn btn-sm link-btn" href="${L('/shop')}">${t('cart.continue')}</a></div>
        </form>
        <aside class="panel summary">
          <h2>${t('co.summary')}</h2>
          <div class="sum-row"><span>${t('cart.subtotal')}</span><b class="num">${money(cart.subtotal)}</b></div>
          <div class="sum-row"><span>${t('cart.shipping')}</span><span class="muted">${t('cart.shipping_calc')}</span></div>
          <a class="btn btn-accent btn-block" href="${L('/checkout')}">${t('cart.checkout')}</a>
          ${designEnabled(ctx.S) && designQuote(cart.items).fee > 0 ? html`<div class="design-cta">${icon('pen')}<div><b>${t('dz.cta_title')}</b><p>${t('dz.cta_cart', { fee: money(designQuote(cart.items).fee) })}</p></div></div>` : html`<p class="muted small center">${t('p.logo_note')}</p>`}
        </aside>
      </div></div>`;
  }
  return layout(ctx, { title: t('cart'), body, noindex: true, nav: 'cart' });
}

/* ================= CHECKOUT ================= */
export function checkoutPage(ctx, cart, { values = {}, errors = {}, banner = '' } = {}) {
  const { t, L, S } = ctx;
  const zones = cat.zones();
  const freeMin = Math.round(Number(S.free_shipping_min) || 0);
  const zone = zones.find((z) => String(z.id) === String(values.zone)) || null;
  const ship = shippingFor(cart.subtotal, zone, freeMin);
  const cardOn = S.card_enabled === '1', codOn = S.cod_enabled === '1';
  const pay = values.payment || (codOn ? 'cod' : 'card');
  const dq = designEnabled(S) ? designQuote(cart.items) : { fee: 0, parts: [] };
  const art = dq.fee > 0 && values.art === 'design' ? 'design' : 'own';
  const fld = (name, label, extra = '', type = 'text', cls = '') => html`<div class="field ${errors[name] ? 'has-err' : ''} ${cls}">
    <label for="f-${name}">${label}</label>
    <input class="input" id="f-${name}" name="${name}" type="${type}" value="${values[name] || ''}" ${raw(extra)}>
    ${errors[name] ? html`<div class="err" role="alert">${errors[name]}</div>` : ''}</div>`;
  const body = html`${breadcrumbs(ctx, [[t('cart'), L('/cart')], [t('co.title')]])}
  <div class="wrap"><div class="page-head"><h1>${t('co.title')}</h1></div>
    ${banner ? html`<div class="alert err" role="alert">${banner}</div>` : ''}
    <form method="post" action="${L('/checkout')}" enctype="multipart/form-data" class="cart-wrap ${art === 'design' ? 'want-design' : ''}" novalidate id="checkout-form" data-free="${freeMin}" data-sub="${cart.subtotal}" data-design="${dq.fee}">
      <div class="stack-lg">
        <section class="panel"><h2>${t('co.details')}</h2>
          <div class="form-grid">
            ${fld('name', t('co.name'), 'autocomplete="name" required')}
            ${fld('phone', t('co.phone'), 'autocomplete="tel" inputmode="tel" required dir="ltr" placeholder="05XXXXXXXX"', 'tel')}
            ${fld('business', t('co.business'), 'autocomplete="organization"')}
            ${fld('email', t('co.email'), 'autocomplete="email" dir="ltr"', 'email')}
            <div class="field ${errors.zone ? 'has-err' : ''}"><label for="f-zone">${t('co.zone')}</label>
              <select class="input" id="f-zone" name="zone" required data-zone>
                <option value="">${t('co.select')}</option>
                ${zones.map((z) => html`<option value="${z.id}" data-fee="${z.fee}" ${String(z.id) === String(values.zone) ? raw('selected') : ''}>${ctx.pick(z, 'name')} — ${money(z.fee)}</option>`)}
              </select>${errors.zone ? html`<div class="err" role="alert">${errors.zone}</div>` : ''}</div>
            ${fld('city', t('co.city'), 'autocomplete="address-level2"')}
            ${fld('address', t('co.address'), 'autocomplete="street-address" required', 'text', 'full')}
          </div>
        </section>
        <section class="panel"><h2>${t('co.logo')}</h2>
          ${dq.fee > 0 ? html`<div class="art-opts">
            <label class="pay-opt"><input type="radio" name="art" value="own" ${art === 'own' ? raw('checked') : ''}><div><b>${t('co.art_own')}</b><span>${t('co.art_own_d')}</span></div></label>
            <label class="pay-opt"><input type="radio" name="art" value="design" ${art === 'design' ? raw('checked') : ''}><div><b>${t('co.art_design')} <span class="num tag">+ ${money(dq.fee)}</span></b>
              <span>${t('co.art_design_d')}</span>${dq.parts.length > 1 ? html`<small class="muted">${dq.parts.map((p) => `${ctx.pick(p, 'name')} ${money(p.fee)}`).join(' · ')}</small>` : ''}</div></label></div>
          <div class="field brief-field ${errors.brief ? 'has-err' : ''}"><label for="f-brief">${t('co.brief')}</label>
            <textarea class="input" id="f-brief" name="brief" rows="4" placeholder="${t('co.brief_ph')}">${values.brief || ''}</textarea>
            ${errors.brief ? html`<div class="err" role="alert">${errors.brief}</div>` : ''}</div>` : ''}
          <div class="field ${errors.logo ? 'has-err' : ''}">
            <label class="drop">${icon('upload')}<span><span class="own-only">${t('co.logo_hint')}</span><span class="design-only">${t('co.ref_hint')}</span></span><input name="logo" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" aria-label="${t('co.logo')}"></label>
            ${errors.logo ? html`<div class="err" role="alert">${errors.logo}</div>` : ''}</div>
          <div class="field"><label for="f-notes">${t('co.notes')}</label><textarea class="input" id="f-notes" name="notes" rows="3" placeholder="${t('co.notes_ph')}">${values.notes || ''}</textarea></div>
        </section>
        <section class="panel"><h2>${t('co.payment')}</h2>
          ${errors.payment ? html`<div class="err" role="alert">${errors.payment}</div>` : ''}
          ${codOn ? html`<label class="pay-opt"><input type="radio" name="payment" value="cod" ${pay === 'cod' ? raw('checked') : ''}><div><b>${t('co.cod')}</b><span>${t('co.cod_d')}</span></div></label>` : ''}
          ${cardOn ? html`<label class="pay-opt"><input type="radio" name="payment" value="card" ${pay === 'card' ? raw('checked') : ''}><div><b>${t('co.card')}</b><span>${t('co.card_d')}</span></div></label>` : ''}
        </section>
      </div>
      <aside class="panel summary">
        <h2>${t('co.summary')}</h2>
        ${cart.items.map((it) => html`<div class="sum-item"><span class="qn num">${it.qty}</span>
          <div class="nm">${ctx.pick(it, 'name')}<small>${ctx.pick({ label_ar: it.label_ar, label_en: it.label_en }, 'label')}${it.pct ? ' · ' + t('cart.discount', { p: it.pct }) : ''}${it.fee ? ' · ' + t('p.fee_short', { p: money(it.fee) }) : ''}</small></div><span class="num">${money(it.line)}</span></div>`)}
        <div class="sum-rows">
          <div class="sum-row"><span>${t('cart.subtotal')}</span><b class="num">${money(cart.subtotal)}</b></div>
          ${dq.fee > 0 ? html`<div class="sum-row" id="design-row" ${art === 'design' ? '' : raw('hidden')}><span>${t('co.design_fee')}</span><b class="num">${money(dq.fee)}</b></div>` : ''}
          <div class="sum-row"><span>${t('cart.shipping')}</span><b class="num" id="ship-val">${ship == null ? '—' : ship === 0 ? t('cart.free') : money(ship)}</b></div>
          <div class="sum-row total"><span>${t('cart.grand')}</span><span class="num" id="grand-val">${money(cart.subtotal + (ship || 0) + (art === 'design' ? dq.fee : 0))}</span></div>
        </div>
        <button class="btn btn-accent btn-block" type="submit">${t('co.place')}</button>
      </aside>
    </form></div>`;
  return layout(ctx, { title: t('co.title'), body, noindex: true, noFloat: true, nav: 'cart' });
}

export function successPage(ctx, order, { owner = false } = {}) {
  // رابط صفحة التصميم فيه رمز سري: بيظهر بس لنفس المتصفح اللي عمل الطلب (رقم الطلب لحاله سهل التخمين)
  const { t, L } = ctx;
  const waText = (ctx.lang === 'ar' ? 'مرحباً، رقم طلبي: ' : 'Hello, my order number is ') + order.number + (order.logo || order.design ? '' : (ctx.lang === 'ar' ? ' — هذا الشعار:' : ' — here is the logo:'));
  const body = html`<div class="wrap"><div class="success">
    <div class="tick">${icon('check')}</div>
    <h1>${t('ok.title')}</h1>
    <p class="muted">${t('ok.number')}</p>
    <div class="order-no num">${order.number}</div>
    ${order.design && owner ? html`<p>${t('ok.design_msg')}</p>
    <div class="row center"><a class="btn btn-accent btn-lg" href="${`/${ctx.lang}/design/${encodeURIComponent(order.number)}?k=${order.token}`}">${t('ok.design_btn')}</a></div>
    <p class="muted small">${t('ok.design_save')}</p>` : html`<p>${t('ok.msg')}</p>
    <p class="muted small">${t('ok.save_number')}</p>`}
    ${owner && order.token ? html`<div class="row center"><a class="btn btn-navy btn-lg" href="${`/${ctx.lang}/invoice/${encodeURIComponent(order.number)}?k=${encodeURIComponent(order.token)}`}" target="_blank" rel="noopener">${t('ok.invoice')}</a></div>
    <p class="muted small">${t('ok.invoice_note')}</p>` : ''}
    <div class="row center">
      <a class="btn btn-wa" href="${ctx.wa(waText)}" target="_blank" rel="noopener">${order.logo || order.design ? 'WhatsApp' : t('ok.send_logo')}</a>
      <a class="btn btn-navy" href="${L('/track')}">${t('ok.track')}</a>
      <a class="btn btn-outline" href="${L('/shop')}">${t('cart.continue')}</a>
    </div></div></div>`;
  return layout(ctx, { title: t('ok.title'), body, noindex: true });
}

/* ================= TRACK ================= */
export function trackPage(ctx, { order, items, values = {}, notFound = false, error = '', designUrl = '', invoiceUrl = '' } = {}) {
  const { t, L } = ctx;
  const flow = ORDER_STATUSES.filter((s) => s !== 'cancelled');
  let result = '';
  if (order) {
    const idx = flow.indexOf(order.status);
    result = html`<div class="panel" style="margin-top:22px">
      <div class="sum-row"><b class="num">${order.number}</b><span class="muted num">${order.created_at}</span></div>
      ${order.status === 'cancelled'
        ? html`<div class="alert err">${t('status.cancelled')}</div>`
        : html`<ol class="timeline">${flow.map((s, i) => html`<li class="${i <= idx ? 'done' : ''}">${t('status.' + s)}</li>`)}</ol>`}
      ${designUrl ? html`<div class="row center"><a class="btn btn-accent" href="${designUrl}">${t('ok.design_btn')}</a></div>` : ''}
      ${invoiceUrl ? html`<div class="row center"><a class="btn btn-outline" href="${invoiceUrl}" target="_blank" rel="noopener">${t('ok.invoice')}</a></div>` : ''}
      <div class="sum-row"><span>${t('co.payment')}</span><b>${order.payment_method === 'cod' ? t('co.cod') : t('co.card')} · ${order.payment_status === 'paid' ? t('pay.paid') : order.payment_method === 'cod' ? t('pay.cod') : t('pay.pending')}</b></div>
      ${items.map((it) => html`<div class="sum-item"><span class="qn num">${it.qty}</span><div class="nm">${it.name}<small>${it.variant_label}${it.fee ? ' · ' + t('p.fee_short', { p: money(it.fee) }) : ''}</small></div><span class="num">${money(it.price * it.qty + (it.fee || 0))}</span></div>`)}
      ${order.design_fee ? html`<div class="sum-row"><span>${t('co.design_fee')}</span><span class="num">${money(order.design_fee)}</span></div>` : ''}
      <div class="sum-row"><span>${t('cart.shipping')}</span><span class="num">${order.shipping ? money(order.shipping) : t('cart.free')}</span></div>
      <div class="sum-row total"><span>${t('cart.grand')}</span><span class="num">${money(order.total)}</span></div></div>`;
  }
  const body = html`${breadcrumbs(ctx, [[t('track.title')]])}
  <div class="wrap narrow"><div class="page-head"><h1>${t('track.title')}</h1><p>${t('track.sub')}</p></div>
    ${notFound ? html`<div class="alert err" role="alert">${t('track.notfound')}</div>` : ''}${error ? html`<div class="alert err" role="alert">${error}</div>` : ''}
    <form method="post" action="${L('/track')}" class="panel"><div class="form-grid">
      <div class="field"><label for="t-n">${t('track.number')}</label><input class="input" id="t-n" name="number" dir="ltr" placeholder="SH-250101-1234" value="${values.number || ''}" required></div>
      <div class="field"><label for="t-p">${t('co.phone')}</label><input class="input" id="t-p" name="phone" dir="ltr" type="tel" value="${values.phone || ''}" required></div>
      <div class="field full"><button class="btn btn-navy" type="submit">${t('track.btn')}</button></div></div></form>
    ${result}</div>`;
  return layout(ctx, { title: t('track.title'), body, noindex: true });
}

/* ================= WISHLIST ================= */
export function wishlistPage(ctx) {
  const { t, L } = ctx;
  const body = html`${breadcrumbs(ctx, [[t('wishlist')]])}
  <div class="wrap"><div class="page-head"><h1>${t('wishlist')}</h1></div>
    <div id="wish-list" data-url="${L('/wishlist/items')}"></div>
    <div class="empty" id="wish-empty" hidden><h2>${t('wish.empty')}</h2><p>${t('wish.empty_sub')}</p><a class="btn btn-navy" href="${L('/shop')}">${t('nav.shop')}</a></div>
  </div>`;
  return layout(ctx, { title: t('wishlist'), body, noindex: true });
}

/* ================= INFO PAGES ================= */
export function aboutPage(ctx) {
  const { t, L, lang } = ctx;
  const depts = cat.departments();
  const ar = lang === 'ar';
  const body = html`${breadcrumbs(ctx, [[t('about.title')]])}
  <div class="wrap narrow prose">
    <h1>${ctx.name}</h1>
    <p class="lead">${ar ? 'مطبعة في الخليل عند دائرة السير، نخدم المحلات والشركات والمطاعم والمناسبات: من لافتة المحل وواجهته، إلى جميع المطبوعات بشعارك، وإدارة صفحات التواصل الاجتماعي والحملات الإعلانية، وصولاً إلى المواد الخام بالجملة.' : 'A Hebron print shop by the Traffic Department roundabout, working with shops, companies, restaurants and events — from your shop sign and frontage, to everything printed with your logo, to running your social pages and ad campaigns, to wholesale supplies.'}</p>
    <h2>${t('home.depts.title')}</h2>
    <ul>${depts.map((d) => html`<li><a href="${L('/dept/' + d.slug)}"><b>${ctx.pick(d, 'name')}</b></a> — ${ctx.pick(d, 'blurb')}</li>`)}</ul>
    <h2>${t('home.how.title')}</h2>
    <ol>${[1, 2, 3].map((n) => html`<li><b>${t('home.how.' + n)}:</b> ${t('home.how.' + n + 'd')}</li>`)}</ol>
    <div class="row"><a class="btn btn-accent" href="${L('/shop')}">${t('nav.shop')}</a><a class="btn btn-outline" href="${L('/contact')}">${t('nav.contact')}</a></div>
  </div>`;
  return layout(ctx, { title: t('about.title'), body, canonical: '/about', nav: 'about' });
}

export function contactPage(ctx) {
  const { t, lang, S } = ctx;
  const body = html`${breadcrumbs(ctx, [[t('contact.title')]])}
  <div class="wrap"><div class="page-head"><h1>${t('contact.title')}</h1><p>${t('contact.sub')}</p></div>
    <div class="contact">
      <div class="info">
        <div>${icon('phone')}<span><small>WhatsApp</small><b class="num sel" dir="ltr">${S.phone}</b></span></div>
        <div>${icon('mail')}<span><small>Email</small><b class="sel" dir="ltr">${S.email}</b></span></div>
        <div>${icon('pin')}<span><small>${lang === 'ar' ? 'العنوان' : 'Address'}</small><b>${lang === 'ar' ? S.address_ar : S.address_en}</b></span></div>
        <div>${icon('clock')}<span><small>${lang === 'ar' ? 'ساعات العمل' : 'Hours'}</small><b>${lang === 'ar' ? S.hours_ar : S.hours_en}</b></span></div>
      </div>
      <form class="panel" id="wa-form" data-wa="${String(S.whatsapp).replace(/\D/g, '')}">
        <div class="field"><label for="w-n">${t('contact.name')}</label><input class="input" id="w-n" required></div>
        <div class="field"><label for="w-m">${t('contact.msg')}</label><textarea class="input" id="w-m" rows="5" required></textarea></div>
        <button class="btn btn-wa" type="submit">${t('contact.send')}</button>
      </form>
    </div>
    ${S.map_query ? html`<section class="map-box" id="map"><div class="sec-head"><h2>${lang === 'ar' ? 'موقعنا على الخريطة' : 'Find us on the map'}</h2>
      <a class="btn btn-navy" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(S.map_query)}" target="_blank" rel="noopener">${icon('pin')} ${lang === 'ar' ? 'افتح في خرائط جوجل' : 'Open in Google Maps'}</a></div>
      <iframe src="https://maps.google.com/maps?q=${encodeURIComponent(S.map_query)}&z=16&output=embed&hl=${lang}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="map"></iframe></section>` : ''}
  </div>`;
  return layout(ctx, { title: t('contact.title'), body, canonical: '/contact', nav: 'contact' });
}

const POLICIES = {
  shipping: {
    ar: ['التوصيل والتنفيذ', ['تستغرق مدة التنفيذ عادةً من 2 إلى 5 أيام عمل حسب المنتج والكمية، وتحتاج بعض المنتجات (مثل الكاسات المطبوعة) إلى أسبوعين. نُبلغك بالمدة عند تأكيد الطلب.', 'نوصل إلى جميع المناطق، وتظهر رسوم التوصيل حسب المنطقة في صفحة إتمام الطلب.', 'يتولّى فريقنا تركيب اللافتات والواجهات في موعد نتفق عليه معك.']],
    en: ['Delivery & production', ['Production usually takes 2–5 working days depending on the product and quantity; some items (such as printed cups) take two weeks. We confirm timing when we confirm your order.', 'We deliver everywhere; the delivery fee for your area is shown at checkout.', 'Signs and shopfronts are installed by our team at a time we agree with you.']],
  },
  terms: {
    ar: ['الشروط والأحكام', ['يُعتمد الطلب بعد الاتفاق معك على المنتج والكمية والتصميم والسعر ومدة التنفيذ.', 'أنت مسؤول عن صحة النصوص والتصاميم التي ترسلها، وعن حقك في استخدام الشعارات والصور الواردة فيها.', 'الأسعار بالشيكل ولا تشمل التوصيل ما لم يُذكر خلاف ذلك.', 'قد تختلف الألوان المطبوعة قليلاً عمّا يظهر على الشاشة بحسب الخامة، ولا يُعدّ ذلك عيباً في التنفيذ.', 'لأن المنتجات تُطبع حسب طلبك، لا يمكن إرجاعها أو استبدالها إلا في حال وجود خطأ من طرفنا. يرجى إبلاغنا خلال 3 أيام من الاستلام، وسنعيد الطباعة.']],
    en: ['Terms', ['An order is confirmed once we agree on the product, quantity, design, price and timing.', 'You are responsible for the text and artwork you send and for your right to use any logos and images in it.', 'Prices are in shekels and exclude delivery unless stated.', 'Printed colours may differ slightly from your screen depending on the material; this is not a defect.', 'Because products are printed to order, they can’t be returned or exchanged unless we made a mistake. Tell us within 3 days of delivery and we will reprint.']],
  },
  privacy: {
    ar: ['سياسة الخصوصية', ['نستخدم اسمك ورقمك وعنوانك فقط لتنفيذ طلبك وتوصيله والتواصل معك بشأنه.', 'تبقى الشعارات والتصاميم التي ترفعها ملكاً لك، ولا نستخدمها لأي غرض آخر دون إذنك.', 'لا نبيع بياناتك ولا نشاركها مع أي جهة سوى شركة التوصيل.']],
    en: ['Privacy', ['We use your name, number and address only to produce and deliver your order and to contact you about it.', 'Logos and designs you upload remain yours and are not used for anything else without your permission.', 'We never sell your data or share it with anyone other than the courier.']],
  },
};
export function policyPage(ctx, key) {
  const pol = POLICIES[key];
  if (!pol) return null;
  const [title, paras] = pol[ctx.lang];
  const body = html`${breadcrumbs(ctx, [[title]])}<div class="wrap narrow prose"><h1>${title}</h1>${paras.map((p) => html`<p>${p}</p>`)}</div>`;
  return layout(ctx, { title, body, canonical: '/policy/' + key });
}

export function notFoundPage(ctx) {
  const { t, L } = ctx;
  return layout(ctx, { title: t('nf.title'), noindex: true, body: html`<div class="wrap"><div class="empty"><h1>${t('nf.title')}</h1><p>${t('nf.text')}</p><a class="btn btn-navy" href="${L('')}">${t('back.home')}</a></div></div>` });
}
export function errorPage(ctx) {
  const { t, L } = ctx;
  return layout(ctx, { title: t('error.title'), noindex: true, body: html`<div class="wrap"><div class="empty"><h1>${t('error.title')}</h1><p>${t('error.text')}</p><a class="btn btn-navy" href="${L('')}">${t('back.home')}</a></div></div>` });
}
