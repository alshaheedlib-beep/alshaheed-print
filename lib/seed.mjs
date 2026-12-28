import { get, all, run, tx, db } from './db.mjs';
import { slugify } from './util.mjs';
import { round2 } from './pricing.mjs';
import { DEPTS, CATS, PRODUCTS, ZONES, DESIGN_FEES, defaultsFor } from './catalog-data.mjs';
import { SUPPLIES } from './supplies-data.mjs';
import { WEDDING, TRANSPARENT_FEE } from './wedding-data.mjs';
import { PRINTED, printMargin } from './printed-data.mjs';
import { PRICES_V4 } from './supplies-prices.mjs';
import { PROMO_ITEMS, PROMO_PHOTOS } from './promo-data.mjs';

/** Turn a catalogue row's price spec into [{label, price}] and whether the prices need checking. */
function buildVariants(price, options) {
  const labels = options && options.length ? options : ['قياسي'];
  if (Array.isArray(price)) {
    const [lo, hi] = price;
    return { review: false, list: labels.map((l, i) => ({ label: l, price: labels.length > 1 ? round2(lo + ((hi - lo) * i) / (labels.length - 1)) : lo })) };
  }
  if (price && typeof price === 'object') return { review: true, list: labels.map((l) => ({ label: l, price: price.from })) };
  return { review: false, list: labels.map((l) => ({ label: l, price })) };
}

// Bump when the starter catalogue changes: a store with no orders or quotes yet is re-seeded automatically.
export const CATALOG_VERSION = '5';
/* Products added after launch reach stores that already have orders (no re-seed) once per version; images fill only empty ones. */
const ADDITIONS_V = 7;

export function seedIfEmpty({ reset = false } = {}) {
  const ver = get("SELECT value FROM settings WHERE key = 'catalog_version'")?.value;
  const untouched = get('SELECT (SELECT COUNT(*) FROM orders) + (SELECT COUNT(*) FROM quotes) AS n').n === 0;
  if (!reset && ver !== CATALOG_VERSION && untouched && get('SELECT COUNT(*) n FROM departments').n > 0) reset = true;
  if (reset) db.exec('DELETE FROM design_messages; DELETE FROM order_items; DELETE FROM orders; DELETE FROM quotes; DELETE FROM variants; DELETE FROM products; DELETE FROM categories; DELETE FROM departments; DELETE FROM zones;');
  if (get('SELECT COUNT(*) n FROM departments').n > 0) { defaultDesignFees(); catalogAdditions(); supplies(); weddingCards(); printedItems(); productPhotos(); pendingPrices(); listPrices(); listPrices2(); promoItems(); cupsList(); cupsDays(); cupLid(); shapeNames(); textFixes(); return false; }
  tx(() => {
    const deptId = {};
    DEPTS.forEach((d, i) => {
      deptId[d.slug] = Number(run('INSERT INTO departments(slug,name_ar,name_en,blurb_ar,blurb_en,image,mode,partner_name,partner_logo,sort) VALUES (?,?,?,?,?,?,?,?,?,?)',
        d.slug, d.ar[0], d.en[0], d.ar[1], d.en[1], d.image, d.mode, d.partner || '', d.partnerLogo || '', i).lastInsertRowid);
    });
    const catId = {};
    CATS.forEach(([dept, slug, ar, en, image], i) => {
      catId[slug] = Number(run('INSERT INTO categories(department_id,slug,name_ar,name_en,image,design_fee,sort) VALUES (?,?,?,?,?,?,?)', deptId[dept], slug, ar, en, image, DESIGN_FEES[slug] || 0, i).lastInsertRowid);
    });
    const used = new Set();
    PRODUCTS.forEach(([c, name, price, options, x = {}], i) => {
      if (!catId[c]) throw new Error('Unknown category in catalogue: ' + c);
      const { review, list } = buildVariants(price, options);
      const base = defaultsFor(Math.min(...list.map((v) => v.price || 999)));
      let slug = slugify(name) || 'p-' + i;
      while (used.has(slug)) slug += '-' + i;
      used.add(slug);
      const pid = Number(run(`INSERT INTO products(slug,category_id,name_ar,name_en,short_ar,desc_ar,image,unit_ar,unit_en,min_qty,step,tiers,days_ar,quote,featured,review,created_at)
        VALUES (?,?,?,'',?,?,?,?,?,?,?,?,?,?,?,?, datetime('now', ?))`,
        slug, catId[c], name, x.short || '', x.desc || '', x.image || '', x.unit || 'للقطعة', '', x.min ?? base.min, x.step ?? (x.min ? 1 : base.step), x.tiers ?? base.tiers,
        x.days || '', x.quote ? 1 : 0, x.featured ? 1 : 0, review || x.review ? 1 : 0, `-${PRODUCTS.length - i} minutes`).lastInsertRowid);
      list.forEach((v, j) => run('INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort) VALUES (?,?,?,?,?,?)', pid, v.label, '', v.price, `SH-${String(pid).padStart(3, '0')}-${j + 1}`, j));
    });
    ZONES.forEach(([ar, en, fee, ear, een], i) => run('INSERT INTO zones(name_ar,name_en,fee,eta_ar,eta_en,sort) VALUES (?,?,?,?,?,?)', ar, en, fee, ear, een, i));
    run("INSERT INTO settings(key, value) VALUES ('catalog_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", CATALOG_VERSION);
    run("INSERT INTO settings(key, value) VALUES ('design_fees_v', '1') ON CONFLICT(key) DO NOTHING");
    run("INSERT INTO settings(key, value) VALUES ('additions_v', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", String(ADDITIONS_V));
  });
  supplies();
  weddingCards();
  printedItems();
  productPhotos();
  pendingPrices();
  listPrices();
  listPrices2();
  promoItems(); cupsList(); cupsDays(); cupLid();
  return true;
}

/* أقسام المواد الخام من الكاتلوجات (12/2026): مرة واحدة لكل متجر. الأقسام الأربعة القديمة بتختفي من الموقع
   (بدون حذف: بتضل بلوحة التحكم تحت «فئات بدون قسم» ومنتجاتها مخفية) والجديدة بتاخد روابطها. تعديلات لوحة التحكم بعدها ما بتتغيّر. */
// صور حقيقية للأقسام الرئيسية بدل الرسومات (إلا إذا الصورة تغيّرت من لوحة التحكم)
function deptCovers() {
  if (get("SELECT value FROM settings WHERE key = 'dept_covers_v'")) return;
  tx(() => {
    for (const s of ['print', 'signage', 'marketing', 'wholesale']) run('UPDATE departments SET image = ? WHERE slug = ? AND image = ?', `/img/depts/${s}.jpg`, s, `/img/depts/${s}.png`);
    run("INSERT INTO settings(key, value) VALUES ('dept_covers_v', '1')");
  });
}
// أغلفة مصوّرة للتصنيفات: بتبدّل الرسمة الأصلية بس، وأي صورة رفعها صاحب المتجر بتضل
function categoryPhotos() {
  for (const [, slug, , , image] of CATS) if (image.startsWith('/img/cats-supplies/')) run("UPDATE categories SET image = ? WHERE slug = ? AND (image LIKE '/img/mockups/%' OR image LIKE '/img/depts/%')", image, slug);
}
const OLD_SUPPLY = ['paper-stock', 'rolls', 'inks', 'blank-packaging'];
function supplies() {
  deptCovers();
  categoryPhotos();
  const done = get("SELECT value FROM settings WHERE key = 'supplies_v'")?.value;
  // v2: وحدة البيع للورق والأحبار (للبكيت / للرول / للعبوة) — بتعبّي الفاضي بس
  if (done === '1') tx(() => {
    for (const c of SUPPLIES) for (const [f, , , unit] of c.items) run("UPDATE products SET unit_ar = ? WHERE image = ? AND COALESCE(unit_ar, '') = ''", unit, `/img/products/supplies/${f}.jpg`);
    run("UPDATE settings SET value = '2' WHERE key = 'supplies_v'");
  });
  // v3: صور أغلفة خاصة بالمطبعة للأقسام (إلا إذا الصورة تغيّرت من لوحة التحكم)
  if (done && Number(done) < 3) tx(() => {
    for (const c of SUPPLIES) run('UPDATE categories SET image = ? WHERE slug = ? AND image = ?', `/img/cats-supplies/${c.slug}.jpg`, c.slug, `/img/products/supplies/${c.cover}.jpg`);
    run("UPDATE categories SET image = '/img/cats-supplies/badges.jpg' WHERE slug = 'badges' AND image = '/img/products/badges/b103.png'");
    run("UPDATE settings SET value = '3' WHERE key = 'supplies_v'");
  });
  // v4: أسعار جديدة؛ سعر غيّره صاحب المتجر من لوحة التحكم ما بينلمس
  if (done && Number(done) < 4) tx(() => {
    for (const [f, i, old, price] of PRICES_V4) run('UPDATE variants SET price = ? WHERE sort = ? AND ABS(price - ?) < 0.001 AND product_id IN (SELECT id FROM products WHERE image = ?)', price, i, old, `/img/products/supplies/${f}.jpg`);
    run("UPDATE settings SET value = '4' WHERE key = 'supplies_v'");
  });
  if (done) return;
  const d = get("SELECT id FROM departments WHERE slug = 'wholesale'");
  if (!d) return;
  tx(() => {
    for (const s of OLD_SUPPLY) {
      const c = get('SELECT id FROM categories WHERE slug = ?', s);
      if (!c) continue;
      run('UPDATE products SET active = 0 WHERE category_id = ?', c.id);
      run("UPDATE categories SET department_id = NULL, slug = ?, name_ar = name_ar || ' (قديم)' WHERE id = ?", 'old-' + s, c.id);
    }
    SUPPLIES.forEach((c, i) => {
      if (get('SELECT 1 FROM categories WHERE slug = ?', c.slug)) return;
      const cid = Number(run('INSERT INTO categories(department_id,slug,name_ar,name_en,image,design_fee,sort) VALUES (?,?,?,?,?,0,?)', d.id, c.slug, c.ar, c.en, `/img/cats-supplies/${c.slug}.jpg`, 60 + i).lastInsertRowid);
      c.items.forEach(([f, name, size, unit, opts]) => {
        let slug = slugify([name, size].filter(Boolean).join(' ')) || f.replace('_', '-');
        if (get('SELECT 1 FROM products WHERE slug = ?', slug)) slug += '-' + f.replace('_', '-');
        const pid = Number(run(`INSERT INTO products(slug,category_id,name_ar,name_en,short_ar,image,unit_ar,unit_en,min_qty,step,tiers) VALUES (?,?,?,'',?,?,?,'',1,1,'')`,
          slug, cid, name, size, `/img/products/supplies/${f}.jpg`, unit).lastInsertRowid);
        opts.forEach(([l, price], j) => run('INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort) VALUES (?,?,?,?,?,?)', pid, l || (size.length <= 24 && size) || 'قياسي', '', price, `SH-${String(pid).padStart(3, '0')}-${j + 1}`, j));
      });
    });
    run("UPDATE departments SET blurb_ar = ?, blurb_en = ? WHERE id = ? AND blurb_ar = 'ورق، رولات فينيل وفليكس، أحبار وتغليف سادة بالكرتونة'", 'ستاندات، دروع وكؤوس، براويز، ورق، رولات، أحبار ومعدات', 'Stands, awards, frames, paper, rolls, inks and equipment', d.id);
    run("INSERT INTO settings(key, value) VALUES ('supplies_v', '4')");
  });
}

/* كروت الأعراس المصوّرة (12/2026)، مرة واحدة لكل متجر: بتحل محل الكروت القديمة اللي بدون صورة (بتنخفى، ما بتنحذف).
   كرت كميته أقل من 100 ما بيظهر بالموقع لحد ما تتعدّل الكمية من لوحة التحكم. */
function weddingCards() {
  const done = get("SELECT value FROM settings WHERE key = 'wedding_v'")?.value;
  // v2: مربح ثابت على الكرت بدل النسبة، بدون خصم كميات، ورسوم للشفاف. سعر غيّره صاحب المتجر ما بينلمس
  if (done === '1') tx(() => {
    for (const [code, name, price] of WEDDING) {
      const img = `/img/products/wedding/${code}.jpg`;
      run('UPDATE variants SET price = ? WHERE ABS(price - ?) < 0.001 AND product_id IN (SELECT id FROM products WHERE image = ?)', price, round2((price - 1) * 2), img);
      run("UPDATE products SET tiers = '' WHERE image = ? AND tiers = '200:10, 300:15'", img);
      if (name.includes('شفاف')) run('UPDATE products SET fixed_fee = ? WHERE image = ?', TRANSPARENT_FEE, img);
    }
    run("UPDATE settings SET value = '2' WHERE key = 'wedding_v'");
  });
  if (done) return;
  const c = get("SELECT id FROM categories WHERE slug = 'wedding-cards'");
  if (!c) return;
  tx(() => {
    run("UPDATE products SET active = 0 WHERE category_id = ? AND COALESCE(image, '') = ''", c.id);
    WEDDING.forEach(([code, name, price, stock], i) => {
      const full = `${code} - كرت عرس ${name}`;
      let slug = slugify(full);
      if (get('SELECT 1 FROM products WHERE slug = ?', slug)) slug += '-n';
      const pid = Number(run(`INSERT INTO products(slug,category_id,name_ar,name_en,image,unit_ar,unit_en,min_qty,step,tiers,days_ar,featured,fixed_fee) VALUES (?,?,?,'',?,'للكرت','per card',100,100,'','3–5 أيام عمل',?,?)`,
        slug, c.id, full, `/img/products/wedding/${code}.jpg`, ['5132', '9366'].includes(code) ? 1 : 0, name.includes('شفاف') ? TRANSPARENT_FEE : 0).lastInsertRowid);
      run("INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort,stock) VALUES (?,'قياسي','',?,?,0,?)", pid, price, code, stock ?? 1000000);
    });
    run("INSERT INTO settings(key, value) VALUES ('wedding_v', '2')");
  });
}

/* أصناف المواد الخام مع الطباعة بقسم المطبعة (12/2026)، مرة واحدة لكل متجر: من الأصناف الخام الموجودة فعلاً بأسعارها الحالية */
function printedItems() {
  const done = get("SELECT value FROM settings WHERE key = 'printed_v'")?.value;
  // v2: مربح أعلى للأصناف الغالية (100 وفوق)؛ سعر عدّله صاحب المتجر ما بينلمس
  if (done === '1') tx(() => {
    for (const v of all('SELECT v.id, b.price FROM variants v JOIN variants b ON b.id = v.base_id WHERE b.price >= 100 AND ABS(v.price - b.price - 30) < 0.001')) run('UPDATE variants SET price = ? WHERE id = ?', round2(v.price + printMargin(v.price)), v.id);
    run("UPDATE settings SET value = '2' WHERE key = 'printed_v'");
  });
  if (done) return;
  const d = get("SELECT id FROM departments WHERE slug = 'print'");
  if (!d) return;
  tx(() => {
    PRINTED.forEach((g, i) => {
      let c = get('SELECT id FROM categories WHERE slug = ?', g.slug)?.id;
      if (!c) {
        if (!g.ar) return;
        c = Number(run('INSERT INTO categories(department_id,slug,name_ar,name_en,image,design_fee,sort) VALUES (?,?,?,?,?,0,?)', d.id, g.slug, g.ar, g.en, g.image, 40 + i).lastInsertRowid);
      }
      for (const f of g.items) {
        const raw = get('SELECT * FROM products WHERE image = ? AND active = 1', f[0] === 'b' ? `/img/products/badges/${f}.png` : `/img/products/supplies/${f}.jpg`);
        const vs = raw ? all('SELECT * FROM variants WHERE product_id = ? AND price > 0 ORDER BY sort, id', raw.id) : [];
        if (!vs.length) continue;
        const name = `${raw.name_ar} – مع الطباعة`;
        let slug = slugify([name, raw.short_ar].filter(Boolean).join(' ')) || 'printed-' + f;
        if (get('SELECT 1 FROM products WHERE slug = ?', slug)) slug += '-' + f.replace('_', '-');
        const pid = Number(run(`INSERT INTO products(slug,category_id,name_ar,name_en,short_ar,desc_ar,image,unit_ar,unit_en,min_qty,step,tiers,days_ar) VALUES (?,?,?,'',?,?,?,?,'',1,1,'','2–5 أيام عمل')`,
          slug, c, name, raw.short_ar || '', 'السعر شامل الصنف والطباعة عليه. اكتب الاسم والنص المطلوب في ملاحظات الطلب أو أرسله مع الشعار عبر واتساب، ونرسل لك النموذج قبل الطباعة.', `/img/products/printed/${f}.jpg`, raw.unit_ar || 'للقطعة').lastInsertRowid);
        vs.forEach((v, j) => run('INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort,base_id) VALUES (?,?,?,?,?,?,?)', pid, v.label_ar, v.label_en || '', round2(v.price + printMargin(v.price, g.slug)), `PR-${String(pid).padStart(3, '0')}-${j + 1}`, j, v.id));
      }
    });
    run("INSERT INTO settings(key, value) VALUES ('printed_v', '2')");
  });
}

/* صور من أصناف المورد (وصور صاحب المتجر) لمنتجات قديمة كانت بدون صورة: بتعبّي الفاضي بس، مرة واحدة */
const PHOTOS = {
  'رول أب ستاند مع الطباعة': 'rollup', 'إكس بانر مع الطباعة': 'xbanner', 'مج أبيض سادة مطبوع': 'mug', 'طاقية قطن عالية الجودة': 'cap',
  'شنطة قماش مطبوعة (توت باج)': 'tote', 'شنطة قماش (توت باج)': 'tote', 'ستاند اكرلك طولي': 'stands1_051', 'ستاند اكريلك دوّار': 'stands1_052',
  'ستاند عرض شفاف مع قاعدة سوداء': 'stands1_053', 'ستاند بروشورات أكريليك': 'stands1_056', 'ستاند جلد': 'stands1_043',
  'لوحة مضيئة لايت بوكس': 'stands1_020', 'لوحة إرشادية أكريليك للمكاتب': 'stands1_060',
};
function productPhotos() {
  if (get("SELECT value FROM settings WHERE key = 'photos_v'")) return;
  tx(() => {
    for (const [name, f] of Object.entries(PHOTOS)) run("UPDATE products SET image = ? WHERE name_ar = ? AND COALESCE(image, '') = ''", `/img/products/printed/${f}.jpg`, name);
    run("INSERT INTO settings(key, value) VALUES ('photos_v', '1')");
  });
}

/* أصناف المطبعة اللي لسا بدون صورة خاصة أسعارها تقديرية: عرض سعر لحد ما صاحب المتجر يأكد السعر (12/2026)، مرة واحدة */
function pendingPrices() {
  if (get("SELECT value FROM settings WHERE key = 'pending_v'")) return;
  tx(() => {
    run(`UPDATE products SET quote = 1, price_pending = 1 WHERE active = 1 AND (COALESCE(image, '') = '' OR image LIKE '/img/mockups/%')
      AND category_id IN (SELECT c.id FROM categories c JOIN departments d ON d.id = c.department_id WHERE d.slug = 'print')`);
    run("INSERT INTO settings(key, value) VALUES ('pending_v', '1')");
  });
}

/* أسعار البيع المعروضة بقائمة أصناف برنامج المطبعة: [الاسم، الحد الأدنى، [[الخيار، السعر]…]]. مقاس مش بالقائمة ما بينعرض */
const LIST_PRICES = [
  ['رول أب ستاند مع الطباعة', 1, [['85×200 سم', 220]]],
  ['إكس بانر مع الطباعة', 1, [['80×180 سم', 120]]],
  ['شادر فليكس مطبوع مع عيون', 1, [['قياسي', 35]]],
  ['ورق جدران مطبوع حسب التصميم', 1, [['مطفي', 45], ['لامع', 45]]],
  ['فوم بورد 5 مم مطبوع', 1, [['50×70 سم', 70], ['100×70 سم', 100]]],
  ['بروشور A4 مطوي', 500, [['قياسي', 1]]],
  ['ليبل دائري', 1, [['قطر 3.5 سم', 130], ['قطر 5.5 سم', 170]]],
  ['دفتر ملاحظات ملون - غراء', 100, [['A6', 4], ['A5', 5]]],
  ['مغلفات مطبوعة ملون', 500, [['23×11 سم', 0.3]]],
  ['كيس ورقي طباعة ملونة', 300, [['صغير', 2], ['وسط', 2.2]]],
];
function listPrices() {
  if (get("SELECT value FROM settings WHERE key = 'list_v'")) return;
  tx(() => {
    // أغلفة أقسام المطبعة بصور مطبوع عليها بدل صور الخام الفاضية (إلا إذا الصورة تغيّرت من لوحة التحكم)
    for (const [slug, raw] of [['print-shields', 'shields'], ['print-crystal', 'crystal-awards'], ['print-trophies', 'trophies'], ['print-certificates', 'certificates'], ['print-badges', 'badges'], ['print-frames', 'frames'], ['stands', 'display-stands']]) {
      run('UPDATE categories SET image = ? WHERE slug = ? AND image = ?', `/img/cats-supplies/${slug === 'stands' ? 'print-stands' : slug}.jpg`, slug, `/img/cats-supplies/${raw}.jpg`);
    }
    run("UPDATE products SET image = '/img/products/printed/tote.jpg' WHERE image = '/img/products/printed/tote-plain.jpg'");
    // أصناف قديمة أخذت صورة وضل سعرها تقديري
    for (const name of Object.keys(PHOTOS)) run("UPDATE products SET quote = 1, price_pending = 1 WHERE name_ar = ? AND quote = 0 AND category_id IN (SELECT c.id FROM categories c JOIN departments d ON d.id = c.department_id WHERE d.slug = 'print')", name);
    for (const [name, min, list] of LIST_PRICES) {
      const p = get('SELECT id FROM products WHERE name_ar = ? AND price_pending = 1', name); // سعر أكّده صاحب المتجر ما بينلمس
      if (!p) continue;
      run('DELETE FROM variants WHERE product_id = ?', p.id);
      list.forEach(([label, price], j) => run("INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort) VALUES (?,?,'',?,?,?)", p.id, label, price, `SH-${String(p.id).padStart(3, '0')}-${j + 1}`, j));
      run("UPDATE products SET quote = 0, price_pending = 0, review = 0, tiers = '', min_qty = ?, step = ? WHERE id = ?", min, min, p.id);
    }
    run("INSERT INTO settings(key, value) VALUES ('list_v', '1')");
  });
}

/* دفعة ثانية من قائمة البرنامج بعد توضيح الكميات (25/12/2026). null = نفس خيارات الصنف (ألوان/مقاسات) بسعر واحد */
function listPrices2() {
  if (get("SELECT value FROM settings WHERE key = 'list2_v'")) return;
  tx(() => {
    for (const [name, unit, price, list] of [
      ['كاسات كرتون طباعة عادية', 'كرتونة 1000 حبة', 0, [['فناجين 2 أونصة', 100], ['4 أونصة', 120], ['7 أونصة', 160], ['9 أونصة', 170]]],
      ['كروت شخصية (بزنس كارد) طباعة وجهين', 'لكل 1000 كرت', 0, [['8.4×4.8 سم', 100]]],
      ['دفتر مكربن ملون نسختين', 'للدفتر', 0, [['A5', 19]]],
      ['بلوزة دراي فت نص كم', 'للقطعة', 30, null],
    ]) {
      const p = get('SELECT id FROM products WHERE name_ar = ? AND price_pending = 1', name);
      if (!p) continue;
      if (list) {
        run('DELETE FROM variants WHERE product_id = ?', p.id);
        list.forEach(([label, v], j) => run("INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort) VALUES (?,?,'',?,?,?)", p.id, label, v, `SH-${String(p.id).padStart(3, '0')}-${j + 1}`, j));
      } else run('UPDATE variants SET price = ?, old_price = 0 WHERE product_id = ?', price, p.id);
      run("UPDATE products SET quote = 0, price_pending = 0, review = 0, tiers = '', min_qty = 1, step = 1, unit_ar = ? WHERE id = ?", unit, p.id);
    }
    run("INSERT INTO settings(key, value) VALUES ('list2_v', '1')");
  });
}

/* الأصناف الدعائية المصوّرة (26/12/2026)، مرة واحدة لكل متجر: عرض سعر وسعرها مش ظاهر لحد ما ينحط من «تسعير سريع».
   صنف بنفس الاسم موجود ما بيتكرر، وصنف انحذف من لوحة التحكم ما بيرجع. */
function promoItems() {
  if (get("SELECT value FROM settings WHERE key = 'promo_v'")) return;
  tx(() => {
    PROMO_ITEMS.forEach(([c, name, img, short], i) => {
      const cat = get('SELECT id FROM categories WHERE slug = ?', c);
      if (!cat || get('SELECT 1 FROM products WHERE name_ar = ?', name)) return;
      let slug = slugify(name) || img;
      if (get('SELECT 1 FROM products WHERE slug = ?', slug)) slug += '-' + img;
      const pid = Number(run(`INSERT INTO products(slug,category_id,name_ar,name_en,short_ar,image,unit_ar,unit_en,min_qty,step,tiers,days_ar,quote,price_pending,badge)
        VALUES (?,?,?,'',?,?,'للقطعة','each',1,1,'','3–7 أيام عمل',1,1,'new')`, slug, cat.id, name, short, `/img/products/printed/${img}.jpg`).lastInsertRowid);
      run("INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort) VALUES (?,'قياسي','Standard',0,?,0)", pid, `PM-${String(pid).padStart(3, '0')}-1`);
    });
    for (const [name, img] of Object.entries(PROMO_PHOTOS)) run("UPDATE products SET image = ? WHERE name_ar = ? AND COALESCE(image, '') = ''", `/img/products/printed/${img}.jpg`, name);
    run("INSERT INTO settings(key, value) VALUES ('promo_v', '1')");
  });
}

/* كاسات المتجر بالتسعيرة والصور الجديدة (27/12/2026)، مرة واحدة: [الاسم القديم، الاسم الجديد، الصورة، وصف قصير، المدة، المقاسات]. بعدها أي تعديل من لوحة التحكم بيضل. */
const CUPS = [
  ['كاسات كرتون دبل معرج', 'كاسات كرتون دبل معرج', 'cup-double-ripple', 'طبقتان من الكرتون بسطح معرج. عند طلب 5 كراتين فأكثر: 250 ₪ للكرتونة.', '7–10 أيام', [['8 اوز', 290]]],
  ['كاسات كرتون دبل', 'كاسات كرتون دبل', 'cup-double', 'طبقتان من الكرتون تحافظان على حرارة المشروب. عند طلب 5 كراتين فأكثر للكرتونة: 350 ₪ لمقاس 9 اوز، و430 ₪ لمقاس 12 اوز.', '7–10 أيام', [['9 اوز', 390], ['12 اوز', 480]]],
  ['كاسات كرتون طباعة عالية الجودة', 'كاسات كرتون طباعة ديجيتال', 'cup-digital', 'طباعة ملونة عالية الدقة.', '7–10 أيام', [['2 اوز', 200], ['4 اوز', 220], ['7 اوز', 240], ['9 اوز', 270], ['12 اوز', 290]]],
  ['كاسات كرتون طباعة عادية', 'كاسات كرتون طباعة عادية', 'cup-regular', '', '3–4 أيام', [['2 اوز', 125], ['4 اوز', 130], ['7 اوز', 160], ['9 اوز', 170], ['12 اوز', 190]]],
  ['كاسات بلاستيك Flat', 'كاسات كريستال', 'cup-crystal', 'كاسة شفافة بقاعدة مستوية. لا تشمل الأغطية.', '7–10 أيام', [['10 اوز (330 مل)', 560], ['12 اوز (380 مل)', 630], ['14 اوز (420 مل)', 660], ['16 اوز (530 مل)', 700]]],
  ['كاسات بلاستيك U', 'كاسات كريستال U', 'cup-crystal-u', 'كاسة شفافة بقاعدة دائرية على شكل U. لا تشمل الأغطية.', '7–10 أيام', [['10 اوز (330 مل)', 560], ['12 اوز (380 مل)', 630], ['14 اوز (420 مل)', 660], ['16 اوز (530 مل)', 700]]],
  ['كاسات بلاستيك PP بدون أغطية', 'كاسات PP شفاف', 'cup-pp', 'لا تشمل الأغطية.', '7–10 أيام', [['12 اوز', 750], ['17 اوز', 800], ['24 اوز', 880]]],
  ['', 'كاسات PP ضبابي', 'cup-pp-frosted', 'لا تشمل الأغطية.', '7–10 أيام', [['12 اوز', 750], ['17 اوز', 800], ['24 اوز', 880]]],
];
function cupsList() {
  if (get("SELECT value FROM settings WHERE key = 'cups2_v'")) return;
  const cat = get("SELECT id FROM categories WHERE slug = 'cups'");
  if (!cat) return;
  tx(() => {
    CUPS.forEach(([old, name, img, short, days, list]) => {
      let id = get('SELECT id FROM products WHERE category_id = ? AND name_ar IN (?, ?)', cat.id, old || name, name)?.id;
      if (!id) {
        let slug = slugify(name) || img;
        if (get('SELECT 1 FROM products WHERE slug = ?', slug)) slug += '-' + img;
        id = Number(run("INSERT INTO products(slug,category_id,name_ar,name_en,days_ar) VALUES (?,?,?,'','أسبوعين')", slug, cat.id, name).lastInsertRowid);
      }
      run(`UPDATE products SET name_ar = ?, image = ?, short_ar = ?, days_ar = CASE WHEN ? <> '' THEN ? ELSE days_ar END, unit_ar = 'كرتونة 1000 حبة', unit_en = 'carton of 1000',
        min_qty = 1, step = 1, tiers = '', quote = 0, price_pending = 0, review = 0, active = 1 WHERE id = ?`, name, `/img/products/printed/${img}.jpg`, short, days, days, id);
      run('DELETE FROM variants WHERE product_id = ?', id);
      list.forEach(([label, price], j) => run("INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort) VALUES (?,?,'',?,?,?)", id, label, price, `SH-${String(id).padStart(3, '0')}-${j + 1}`, j));
    });
    run("INSERT INTO settings(key, value) VALUES ('cups2_v', '1')");
  });
}

function cupLid() {
  if (get("SELECT value FROM settings WHERE key = 'cuplid_v'")) return;
  const cat = get("SELECT id FROM categories WHERE slug = 'cups'");
  if (!cat) return;
  tx(() => {
    const p = get('SELECT id FROM products WHERE category_id = ? AND name_ar = ?', cat.id, 'أغطية كاسات كرتون');
    if (p) {
      run(`UPDATE products SET image = ?, short_ar = ?, unit_ar = 'كرتونة 1000 غطاء', unit_en = 'carton of 1000',
        days_ar = '2–3 أيام عمل', min_qty = 1, step = 1, tiers = '', quote = 0, price_pending = 0, review = 0, active = 1 WHERE id = ?`,
        '/img/products/printed/cup-lid.jpg', 'غطاء بلاستيك لكاسات الكرتون مقاس 9 اوز.', p.id);
      run('DELETE FROM variants WHERE product_id = ?', p.id);
      run("INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort) VALUES (?,?,'',?,?,0)", p.id, '9 اوز', 140, `SH-${String(p.id).padStart(3, '0')}-1`);
    }
    for (const n of ['كاسات كرتون دبل معرج', 'كاسات كرتون دبل', 'كاسات كرتون طباعة ديجيتال', 'كاسات كرتون طباعة عادية']) {
      run("UPDATE products SET short_ar = TRIM(REPLACE(short_ar, ' لا تشمل الأغطية.', '')) WHERE name_ar = ? AND category_id = ?", n, cat.id);
      run("UPDATE products SET short_ar = TRIM(REPLACE(short_ar, 'لا تشمل الأغطية.', '')) WHERE name_ar = ? AND category_id = ?", n, cat.id);
    }
    run("INSERT INTO settings(key, value) VALUES ('cuplid_v', '1')");
  });
}

/* مدة تسليم الكاسات (28/12/2026): 7–10 أيام، والطباعة العادية 3–4 أيام. مرة واحدة، وما بتلمس الأسعار */
function cupsDays() {
  if (get("SELECT value FROM settings WHERE key = 'cups_days_v'")) return;
  tx(() => {
    for (const [, name, , , days] of CUPS) run("UPDATE products SET days_ar = ? WHERE name_ar = ? AND category_id IN (SELECT id FROM categories WHERE slug = 'cups')", days, name);
    run("INSERT INTO settings(key, value) VALUES ('cups_days_v', '1')");
  });
}

/** Stores created before the design service get the default design fees once (admin edits are never overwritten). */
function defaultDesignFees() {
  if (get("SELECT value FROM settings WHERE key = 'design_fees_v'")) return;
  tx(() => {
    if (!get('SELECT 1 FROM categories WHERE design_fee > 0')) {
      for (const [slug, fee] of Object.entries(DESIGN_FEES)) run('UPDATE categories SET design_fee = ? WHERE slug = ?', fee, slug);
    }
    run("INSERT INTO settings(key, value) VALUES ('design_fees_v', '1') ON CONFLICT(key) DO NOTHING");
  });
}

function catalogAdditions() {
  const done = Number(get("SELECT value FROM settings WHERE key = 'additions_v'")?.value || 0);
  if (done >= ADDITIONS_V) return;
  tx(() => {
    // v7: the badges category is new, so existing stores need it before its products
    if (done < 7 && !get("SELECT 1 FROM categories WHERE slug = 'badges'")) {
      const i = CATS.findIndex((c) => c[1] === 'badges');
      const [dept, slug, ar, en, image] = CATS[i];
      const d = get('SELECT id FROM departments WHERE slug = ?', dept);
      if (d) run('INSERT INTO categories(department_id,slug,name_ar,name_en,image,design_fee,sort) VALUES (?,?,?,?,?,?,?)', d.id, slug, ar, en, image, DESIGN_FEES[slug] || 0, i);
    }
    PRODUCTS.forEach(([c, name, price, options, x = {}], i) => {
      if (x.image) run("UPDATE products SET image = ? WHERE name_ar = ? AND COALESCE(image, '') = ''", x.image, name);
      if (!x.added || x.added <= done || get('SELECT 1 FROM products WHERE name_ar = ?', name)) return;
      const cat = get('SELECT id FROM categories WHERE slug = ?', c);
      if (!cat) return;
      const { review, list } = buildVariants(price, options);
      const base = defaultsFor(Math.min(...list.map((v) => v.price || 999)));
      let slug = slugify(name) || 'p-' + i;
      while (get('SELECT 1 FROM products WHERE slug = ?', slug)) slug += '-' + i;
      const pid = Number(run(`INSERT INTO products(slug,category_id,name_ar,name_en,short_ar,desc_ar,image,unit_ar,unit_en,min_qty,step,tiers,days_ar,quote,featured,review)
        VALUES (?,?,?,'',?,?,?,?,'',?,?,?,?,?,?,?)`, slug, cat.id, name, x.short || '', x.desc || '', x.image || '', x.unit || 'للقطعة',
        x.min ?? base.min, x.step ?? (x.min ? 1 : base.step), x.tiers ?? base.tiers, x.days || '', x.quote ? 1 : 0, x.featured ? 1 : 0, review || x.review ? 1 : 0).lastInsertRowid);
      list.forEach((v, j) => run('INSERT INTO variants(product_id,label_ar,label_en,price,sku,sort) VALUES (?,?,?,?,?,?)', pid, v.label, '', v.price, `SH-${String(pid).padStart(3, '0')}-${j + 1}`, j));
    });
    run("INSERT INTO settings(key, value) VALUES ('additions_v', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", String(ADDITIONS_V));
  });
}

/* Starter texts rewritten in formal Arabic: rows still holding the old seed wording get the new one (owner edits are kept). */
const TEXT_FIXES = {
  "الميزانية الإعلانية منفصلة وبتحددها انت.": "الميزانية الإعلانية منفصلة ويحددها العميل.",
  "بيمرر الهوا، مناسب للمساحات الكبيرة والأماكن العالية.": "يسمح بمرور الهواء، مناسب للمساحات الكبيرة والأماكن المرتفعة.",
  "طبقتين كرتون، بتحافظ على حرارة المشروب. لا تشمل الأغطية.": "طبقتان من الكرتون تحافظان على حرارة المشروب. لا تشمل الأغطية.",
  "كرت صغير بيدخل مع طلبات الزباين: شكر، خصم للطلب الجاي، أو حساباتك.": "كرت صغير يُرفق مع طلبات العملاء: شكر، أو خصم على الطلب القادم، أو حساباتك على مواقع التواصل.",
  "ما بيشف الضو، للتعليق بالنص والجهتين مطبوعات.": "معتم لا ينفذ منه الضوء، مناسب للتعليق في المنتصف مع طباعة على الوجهين.",
  "من برّا بيبين التصميم، ومن جوّا بتشوف الشارع بوضوح.": "يظهر التصميم من الخارج، وتبقى الرؤية من الداخل واضحة."
};
/** أصناف مطبعة بنفس الاسم ونفس المقاس بس شكلها مختلف: بنميّزها «شكل 1، شكل 2» (مرة وحدة). */
function shapeNames() {
  if (get("SELECT value FROM settings WHERE key = 'names_v'")) return;
  const rows = all(`SELECT p.id, p.name_ar, p.short_ar FROM products p JOIN categories c ON c.id = p.category_id JOIN departments d ON d.id = c.department_id
    WHERE d.slug = 'print' AND p.active = 1 AND p.name_ar LIKE '% – مع الطباعة' ORDER BY p.id`);
  const by = new Map();
  for (const p of rows) { const k = p.name_ar + '|' + p.short_ar; by.set(k, [...(by.get(k) || []), p]); }
  for (const g of by.values()) if (g.length > 1) g.forEach((p, i) => run('UPDATE products SET name_ar = ? WHERE id = ?', p.name_ar.replace(' – مع الطباعة', ` – شكل ${i + 1} – مع الطباعة`), p.id));
  run("INSERT INTO settings(key, value) VALUES ('names_v', '1')");
}
function textFixes() {
  for (const [from, to] of Object.entries(TEXT_FIXES)) run('UPDATE products SET short_ar = ? WHERE short_ar = ?', to, from);
}
