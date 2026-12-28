/*
  Starting catalogue for مطبعة الشهيد.
  Printing products and prices follow the shop's current market prices (same range as doprint.ps, Nov 2026);
  the five large-format categories (شوادر، فوم، ورق جدران، كارويندو، طباعة ديجيتال) were written for the shop.
  Every price is editable from /admin → المنتجات.

  Row: [category, name, price, options?, extra?]
    price   number          → one price for every option
            [min, max]      → spread across the options in order (smallest → largest)
            { from: n }     → only the starting price is known: every option gets n and the product is flagged "راجع الأسعار"
    options array of option labels (sizes / colours / types); omitted → one standard option
    extra   { unit, min, step, tiers, days, quote, featured, short }
*/

export const DEPTS = [
  { slug: 'print', mode: 'cart', image: '/img/depts/print.jpg', ar: ['المطبعة', 'كاسات، أكياس، علب، ليبلات، شوادر، فوم، ستيكر وكل مطبوعاتك بشعارك'], en: ['Printing', 'Cups, bags, boxes, labels, banners, foam boards, stickers — everything printed with your logo'] },
  { slug: 'signage', mode: 'quote', image: '/img/depts/signage.jpg', partner: 'الطليعة للدعاية والإعلان', partnerLogo: '/img/partners/taleea.png', ar: ['القارمات واللافتات', 'قارمات وواجهات محلات، لوحات مضيئة وحروف بارزة — قياس وتصميم وتركيب'], en: ['Shop signs & shopfronts', 'Shop signs, shopfronts, lightboxes and 3D letters — measured, designed and installed'] },
  { slug: 'marketing', mode: 'quote', image: '/img/depts/marketing.jpg', ar: ['التسويق والإعلان', 'إدارة صفحات السوشال ميديا، حملات ممولة، هوية بصرية وتصوير'], en: ['Marketing & ads', 'Social media management, paid campaigns, brand identity and photography'] },
  { slug: 'wholesale', mode: 'wholesale', image: '/img/depts/wholesale.jpg', ar: ['الجملة والمواد الخام', 'ستاندات، دروع وكؤوس، براويز، ورق، رولات، أحبار ومعدات'], en: ['Wholesale & supplies', 'Stands, awards, frames, paper, rolls, inks and equipment'] },
];

// [dept, slug, ar, en, image]
export const CATS = [
  ['signage', 'shopfronts', 'قارمات وواجهات محلات', 'Shop signs & shopfronts', '/img/cats-supplies/shopfronts.jpg'],
  ['signage', 'lightboxes', 'لوحات مضيئة وحروف بارزة', 'Lightboxes & 3D letters', '/img/cats-supplies/lightboxes.jpg'],
  ['print', 'packages', 'بكجات الطباعة', 'Print packages', '/img/cats-supplies/packages.jpg'],
  ['print', 'cups', 'كاسات', 'Cups', '/img/cats-supplies/cups.jpg'],
  ['print', 'bags', 'أكياس', 'Bags', '/img/cats-supplies/bags.jpg'],
  ['print', 'food-boxes', 'علب كرتونية للأطعمة والحلويات', 'Food & pastry boxes', '/img/cats-supplies/food-boxes.jpg'],
  ['print', 'food-wrap', 'تغليف الأطعمة', 'Food wrapping', '/img/cats-supplies/food-wrap.jpg'],
  ['print', 'packaging', 'بكجات وصناديق كرتون', 'Cartons & product boxes', '/img/cats-supplies/packaging.jpg'],
  ['print', 'banners', 'شوادر (بانر)', 'Banners', '/img/cats-supplies/banners.jpg'],
  ['print', 'foam', 'فوم (كابا)', 'Foam boards', '/img/cats-supplies/foam.jpg'],
  ['print', 'wallpaper', 'ورق جدران (ستيكر)', 'Wall stickers', '/img/cats-supplies/wallpaper.jpg'],
  ['print', 'perforated', 'كارويندو (ستيكر مخرم)', 'Perforated window film', '/img/cats-supplies/perforated.jpg'],
  ['print', 'digital', 'طباعة ديجيتال', 'Digital printing', '/img/cats-supplies/digital.jpg'],
  ['print', 'paper-prints', 'مطبوعات ورقية', 'Paper prints', '/img/cats-supplies/paper-prints.jpg'],
  ['print', 'labels', 'ليبل وستكرات', 'Labels & stickers', '/img/cats-supplies/labels.jpg'],
  ['print', 'fabric-labels', 'ليبل قماشي', 'Woven labels', '/img/cats-supplies/fabric-labels.jpg'],
  ['print', 'wedding-cards', 'كروت أعراس', 'Wedding cards', '/img/cats-supplies/wedding-cards.jpg'],
  ['print', 'uniforms', 'آلبسة مهنية وموحدة', 'Uniforms & workwear', '/img/cats-supplies/uniforms.jpg'],
  ['print', 'promo', 'مواد دعائية', 'Promotional items', '/img/cats-supplies/promo.jpg'],
  ['print', 'stands', 'ستاندات عرض', 'Display stands', '/img/cats-supplies/print-stands.jpg'],
  ['marketing', 'social-media', 'إدارة السوشال ميديا', 'Social media management', '/img/cats-supplies/social-media.jpg'],
  ['marketing', 'ads', 'حملات إعلانية', 'Ad campaigns', '/img/cats-supplies/ads.jpg'],
  ['marketing', 'branding', 'هوية بصرية وتصوير', 'Branding & photography', '/img/cats-supplies/branding.jpg'],
  ['wholesale', 'badges', 'باجات وحبال تعليق', 'Badges & lanyards', '/img/cats-supplies/badges.jpg'],
];

const M2 = { unit: 'للمتر المربع' };
const CARTON = { unit: 'كرتونة 1000 حبة', min: 1, days: 'أسبوعين' };
const COLORS = (...c) => c;

/* Fixed design fee (₪) per category when the customer chooses "صمّملي". 0 = design service not offered. Editable per category in admin. */
export const DESIGN_FEES = {
  packages: 100, cups: 40, bags: 40, 'food-boxes': 50, 'food-wrap': 40, packaging: 50, banners: 50, foam: 40, wallpaper: 60,
  perforated: 50, digital: 30, 'paper-prints': 30, labels: 30, 'fabric-labels': 30, 'wedding-cards': 40, uniforms: 40, promo: 30, stands: 50,
};

export const PRODUCTS = [
  /* ===== اللافتات والواجهات ===== */
  ['shopfronts', 'واجهة محل ألمنيوم مركّب (كلادينج)', 180, null, { ...M2, quote: 1, featured: 1, days: 'حسب حجم الواجهة', short: 'قياس، تصميم، تصنيع وتركيب واجهة كاملة بلون وهوية محلك.' }],
  ['shopfronts', 'يافطة فليكس مع إطار حديد', 45, null, { ...M2, quote: 1, days: '3–5 أيام عمل', short: 'يافطة اقتصادية مضيئة أو عادية، طباعة مقاومة للشمس.' }],
  ['shopfronts', 'ستيكر واجهات زجاج مقصوص', 40, null, { ...M2, quote: 1, days: '2–3 أيام عمل', short: 'كتابة وشعار مقصوص للزجاج والأبواب، مع التركيب.' }],
  ['lightboxes', 'لوحة مضيئة لايت بوكس', 350, null, { ...M2, quote: 1, featured: 1, days: '7–10 أيام عمل', short: 'إضاءة LED موفرة، وجه أو وجهين.' }],
  ['lightboxes', 'حروف بارزة مضيئة 3D', [120, 180], ['ارتفاع 30 سم', 'ارتفاع 50 سم'], { unit: 'للحرف', quote: 1, days: '7–14 يوم عمل', short: 'حروف ستانلس أو أكريليك بإضاءة أمامية أو خلفية.' }],
  ['lightboxes', 'لوحة إرشادية أكريليك للمكاتب', 40, ['20×30 سم'], { days: '3–5 أيام عمل' }],

  /* ===== كاسات ===== */
  // بكجات الطباعة — أسعار تقديرية، راجعها من لوحة التحكم
  ['packages', 'بكج شركات', [450, 1200], ['أساسي', 'متكامل', 'بريميوم'], { image: '/img/mockups/pkg-companies.png', unit: 'للبكج', min: 1, step: 1, tiers: '', featured: 1, review: 1, days: '5–7 أيام عمل', short: 'هوية مطبوعة كاملة لشركتك بتصميم موحّد.', desc: 'كروت شخصية 1000 كرت · ورق رسمي A4 بشعارك 500 ورقة · مغلفات رسمية 500 · ملفات (فولدرات) 100 · ختم شركة · ستيكر شعار 500 · (المتكامل والبريميوم: رول أب + أكياس ورقية + دفاتر فواتير)' }],
  ['packages', 'بكج أطباء', [400, 1000], ['أساسي', 'متكامل'], { image: '/img/mockups/pkg-doctors.png', unit: 'للبكج', min: 1, step: 1, tiers: '', review: 1, days: '5–7 أيام عمل', short: 'كل مطبوعات العيادة بتصميم واحد.', desc: 'كروت مواعيد 1000 · دفاتر وصفات طبية 10 دفاتر · ورق تقارير A4 بشعار العيادة 500 · مغلفات أشعة وتحاليل 200 · ستيكر للباب والزجاج · (المتكامل: يافطة عيادة فوم + رول أب)' }],
  ['packages', 'بكج مولود', [180, 450], ['50 ضيف', '100 ضيف', '200 ضيف'], { image: '/img/mockups/pkg-newborn.png', unit: 'للبكج', min: 1, step: 1, tiers: '', featured: 1, review: 1, days: '3–5 أيام عمل', short: 'توزيعات وتزيين استقبال المولود باسم البيبي.', desc: 'ستيكرات توزيعات باسم المولود · كروت شكر صغيرة · علب أو أكياس توزيعات مطبوعة · بانر ترحيب (شادر) · كاسات مطبوعة · ستيكر لباب البيت' }],
  ['packages', 'بكج حفلة خطوبة', [250, 650], ['100 ضيف', '200 ضيف', '300 ضيف'], { image: '/img/mockups/pkg-engagement.png', unit: 'للبكج', min: 1, step: 1, tiers: '', review: 1, days: '3–5 أيام عمل', short: 'دعوات وتزيين وتوزيعات الخطوبة بتصميم موحّد.', desc: 'كروت دعوة خطوبة · ستيكرات شوكولاتة وتوزيعات بالأسماء · بانر خلفية للصور (شادر) · لوحة ترحيب فوم بالأسماء · كاسات مطبوعة · مناديل مطبوعة' }],
  ['packages', 'بكج حناء', [200, 550], ['100 ضيف', '200 ضيف', '300 ضيف'], { image: '/img/mockups/pkg-henna.png', unit: 'للبكج', min: 1, step: 1, tiers: '', review: 1, days: '3–5 أيام عمل', short: 'كل مطبوعات ليلة الحناء بالأسماء.', desc: 'كروت دعوة حناء · ستيكرات لعلب الحناء والتوزيعات · أكياس توزيعات مطبوعة · بانر خلفية (شادر) · لوحة ترحيب فوم · كاسات مطبوعة' }],
  ['packages', 'بكج عرس', [600, 1800], ['200 ضيف', '400 ضيف', '600 ضيف'], { image: '/img/mockups/pkg-wedding.png', unit: 'للبكج', min: 1, step: 1, tiers: '', featured: 1, review: 1, days: '7–10 أيام عمل', short: 'بكج العرس الكامل: من كرت العرس للتوزيعات.', desc: 'كروت أعراس فاخرة مع مغلفات · ستيكرات توزيعات بالأسماء · علب حلو مطبوعة · بانر خلفية للمنصة (شادر كبير) · لوحة ترحيب فوم · كاسات ومناديل مطبوعة · ستيكر لسيارة العرس' }],
  ['cups', 'كاسات كرتون طباعة عادية', { from: 100 }, null, { ...CARTON, short: 'طباعة لون أو لونين. لا تشمل الأغطية.' }],
  ['cups', 'كاسات كرتون طباعة عالية الجودة', { from: 200 }, null, { ...CARTON, featured: 1, short: 'طباعة فل كلر عالية الدقة.' }],
  ['cups', 'كاسات كرتون دبل', [340, 460], ['8 Oz', '9 Oz', '12 Oz'], { ...CARTON, featured: 1, short: 'طبقتان من الكرتون تحافظان على حرارة المشروب.' }],
  ['cups', 'كاسات كرتون دبل معرج', { from: 400 }, null, { ...CARTON }],
  ['cups', 'كاسات بلاستيك Flat', { from: 340 }, null, { ...CARTON }],
  ['cups', 'كاسات بلاستيك U', { from: 360 }, null, { ...CARTON }],
  ['cups', 'كاسات بلاستيك PP بدون أغطية', { from: 660 }, null, { ...CARTON }],
  ['cups', 'أغطية كاسات كرتون', 140, ['9 اوز'], { unit: 'كرتونة 1000 غطاء', days: '2–3 أيام عمل', short: 'غطاء بلاستيك لكاسات الكرتون مقاس 9 اوز.' }],
  ['cups', 'أغطية كاسات بلاستيك 90', 140, null, { unit: 'كرتونة 1000 غطاء', days: '2–3 أيام عمل' }],

  /* ===== أكياس ===== */
  ['bags', 'كيس ورقي طباعة ملونة', { from: 0.95 }, null, { featured: 1 }],
  ['bags', 'كيس ورقي عالي الجودة - طباعة ملونة كل الجهات', { from: 1.0 }, null, {}],
  ['bags', 'أكياس دلفري مطبوع ملون', { from: 1.3 }, null, { featured: 1 }],
  ['bags', 'أكياس كرتون مطبوع - قاعدة عريضة', { from: 4 }, null, {}],
  ['bags', 'كيس كرتون مطبوع', { from: 1.5 }, null, {}],
  ['bags', 'كيس كرتون يد حبل غير مطبوع', 3.5, ['S (25×18×10)', 'M (32×25×10)', 'L (40×30×12)', 'XXL (40×54×14)'], { review: 1 }],
  ['bags', 'اكياس قماش يد داخلية', { from: 1.3 }, ['40×30 طولي', '50×60×12 عرضي'], {}],
  ['bags', 'كيس قماش يد خارجية', { from: 1.4 }, ['24×18×8 طولي', '30×25×12 طولي', '40×30×12 عرضي', '45×45×12 مربع', '50×60×12 عرضي'], {}],
  ['bags', 'شنطة قماش مطبوعة (توت باج)', 15, null, {}],
  ['bags', 'شنطة قماش (توت باج)', 10, null, {}],
  ['bags', 'كيس نايلون يد حفر طولي', 0.5, null, {}],
  ['bags', 'كيس نايلون شنط يد خارجية', 0.13, null, {}],
  ['bags', 'كيس نايلون ليّن', 13, null, {}],
  ['bags', 'كيس نايلون للملابس', 14, null, {}],
  ['bags', 'كيس بلاستيكي للمحلات', { from: 8 }, null, {}],
  ['bags', 'كيس بريد - دلفري مع لاصق - مطبوع', { from: 1 }, null, {}],
  ['bags', 'كيس بريد - دلفري مع لاصق غير مطبوع', { from: 0.6 }, null, {}],
  ['bags', 'كيس دلفري بدون إيد غير مطبوع', 0.55, null, {}],
  ['bags', 'أكياس دلفري غير مطبوع', { from: 0.65 }, null, {}],
  ['bags', 'كيس ورقي للمخبوزات طباعة 2 لون', { from: 72 }, null, { unit: 'للرزمة' }],
  ['bags', 'كيس ورقي للمخبوزات طباعة فل + ارضية', { from: 72 }, null, { unit: 'للرزمة' }],
  ['bags', 'كيس ورقي للساندويش طباعة 2 لون', { from: 75 }, null, { unit: 'للرزمة' }],
  ['bags', 'كيس ورقي للساندويش طباعة فل', { from: 75 }, null, { unit: 'للرزمة' }],

  /* ===== علب كرتونية للأطعمة والحلويات ===== */
  ['food-boxes', 'علب بيتزا - طباعة ديجيتال', 1.4, ['23×23 سم', '25×25 سم', '30×30 سم', '36×36 سم', '40×40 سم'], { featured: 1, review: 1 }],
  ['food-boxes', 'علب بيتزا مطبوع كل الجهات - دوبلكس', { from: 1.75 }, null, {}],
  ['food-boxes', 'علب بيتزا كرافت مطبوع', { from: 1 }, null, {}],
  ['food-boxes', 'علب بيتزا كرافت غير مطبوع', { from: 1 }, null, {}],
  ['food-boxes', 'علبة برجر', 0.7, null, {}],
  ['food-boxes', 'علب وجبات الشاورما مطبوعة', { from: 1.8 }, null, {}],
  ['food-boxes', 'علب وجبات متنوعة', { from: 0.85 }, null, {}],
  ['food-boxes', 'علبة وجبات عائلية', { from: 2.9 }, null, {}],
  ['food-boxes', 'علبة بطاطا', { from: 0.6 }, null, {}],
  ['food-boxes', 'علبة كريب', 0.5, null, {}],
  ['food-boxes', 'علبة كريب مثلثة', 0.45, null, {}],
  ['food-boxes', 'علبة حلويات شنطة', { from: 0.7 }, null, {}],
  ['food-boxes', 'علبة حلويات شنطة مطبوعة فل', { from: 1.2 }, null, {}],
  ['food-boxes', 'علبة كيك وردة', { from: 2.5 }, null, {}],
  ['food-boxes', 'علب كرتونية مع شباك بلاستيكي', 0.8, ['10×10×5', '15×15×5', '20×20×5', '25×25×5', '25×35×5'], { review: 1 }],
  ['food-boxes', 'حمالة كاسات مع يد', { from: 0.6 }, null, {}],
  ['food-boxes', 'حمالة كاسات بدون علاقة', { from: 0.6 }, null, {}],

  /* ===== تغليف الأطعمة ===== */
  ['food-wrap', 'ورق زبدة مطبوع', 20, null, { unit: 'للرزمة' }],
  ['food-wrap', 'ورق زبدة مطبوع مع طبقة المنيوم', 30, null, { unit: 'للرزمة' }],
  ['food-wrap', 'ورق تغليف مطبوع', 17, null, { unit: 'للرزمة' }],
  ['food-wrap', 'مصاص (شلمونات) مطبوع', { from: 40 }, ['أسود', 'ملون'], { unit: 'للرزمة' }],
  ['food-wrap', 'أدوات طعام (كاتلري) مطبوعة', { from: 0.55 }, null, {}],
  ['food-wrap', 'صحن وجبات كرتون مع غطاء بلاستيكي', 1.1, null, {}],

  /* ===== بكجات وصناديق كرتون ===== */
  ['packaging', 'علب كرتونية متعددة الاستخدام', { from: 2.1 }, ['22×28×10', '30×40×7', '33×28×10', '30×40×10', '30×40×12'], {}],
  ['packaging', 'علبة كرتونية للعطور', 0.85, ['6×3×2', '9×3×3', '12×2.5×2.5', '12×7×4', '12×7×7'], { review: 1 }],
  ['packaging', 'علبة كرتونية للكريمات والكوزماتكس', 1.9, ['3.5×6×6', '5×6×5', '7×7×7'], { review: 1 }],
  ['packaging', 'صناديق كرتون كرافت مطبوع', { from: 2.5 }, null, {}],
  ['packaging', 'كراتين كرتون كرافت غير مطبوع', { from: 3 }, null, {}],

  /* ===== شوادر (بانر) ===== */
  ['banners', 'شادر فليكس مطبوع مع عيون', [25, 35], ['فليكس عادي 440 جم', 'فليكس مقوّى 510 جم'], { ...M2, tiers: '10:5, 30:10', days: '1–2 يوم عمل', featured: 1, short: 'للمحلات والمعارض والمناسبات، مع حلقات معدنية للتعليق كل 50 سم.' }],
  ['banners', 'شادر شبك (ميش) للواجهات والسقالات', 30, null, { ...M2, tiers: '20:5, 50:10', days: '2–3 أيام عمل', short: 'يسمح بمرور الهواء، مناسب للمساحات الكبيرة والأماكن المرتفعة.' }],
  ['banners', 'شادر بلاك آوت طباعة وجهين', 45, null, { ...M2, tiers: '10:5', days: '2–3 أيام عمل', short: 'معتم لا ينفذ منه الضوء، مناسب للتعليق في المنتصف مع طباعة على الوجهين.' }],
  ['banners', 'شادر قماش (تكستايل) مطبوع', 55, null, { ...M2, days: '3–4 أيام عمل', short: 'لون غني وملمس قماش للمعارض والخلفيات.' }],
  ['banners', 'رول أب ستاند مع الطباعة', [120, 150], ['85×200 سم', '100×200 سم'], { tiers: '3:5, 10:10', days: '2–3 أيام عمل', featured: 1, short: 'ستاند ألمنيوم مع شنطة حمل وطباعة عالية الجودة.' }],
  ['banners', 'إكس بانر مع الطباعة', 70, ['60×160 سم'], { tiers: '5:5', days: '2–3 أيام عمل' }],

  /* ===== فوم (كابا) ===== */
  ['foam', 'فوم بورد 5 مم مطبوع', [15, 70], ['A3 (30×42)', 'A2 (42×60)', 'A1 (60×84)', 'A0 (84×119)'], { tiers: '10:5, 30:10', days: '1–2 يوم عمل', featured: 1, short: 'لوحة خفيفة ومتينة للعروض والإعلانات الداخلية.' }],
  ['foam', 'فوم بورد 10 مم مطبوع', [25, 90], ['A3 (30×42)', 'A2 (42×60)', 'A1 (60×84)', 'A0 (84×119)'], { tiers: '10:5', days: '1–2 يوم عمل' }],
  ['foam', 'لوحة فوم مع ستاند خلفي للطاولة', [12, 18], ['A4', 'A3'], { tiers: '10:5', days: '1–2 يوم عمل' }],
  ['foam', 'لوحة فوركس (PVC) 3 مم مطبوعة', 70, null, { ...M2, days: '2–3 أيام عمل', short: 'أقسى من الفوم ومقاومة للرطوبة، للاستخدام الداخلي والخارجي.' }],
  ['foam', 'حروف ومجسّمات فوم مقصوصة', 0, null, { unit: 'حسب التصميم', quote: 1, days: '3–5 أيام عمل', short: 'قص CNC لحروف وأشكال بأي حجم للديكور والمناسبات.' }],

  /* ===== ورق جدران (ستيكر) ===== */
  ['wallpaper', 'ورق جدران مطبوع حسب التصميم', 45, ['مطفي', 'لامع'], { ...M2, min: 2, tiers: '10:5, 30:10', days: '2–4 أيام عمل', featured: 1, short: 'ستيكر جدران عالي الدقة بأي تصميم، مع إمكانية التركيب.' }],
  ['wallpaper', 'ستيكر جدران فينيل ملون', 40, ['مطفي', 'لامع'], { ...M2, tiers: '10:5', days: '2–3 أيام عمل' }],
  ['wallpaper', 'ستيكر كتابة وشعار مقصوص للجدران', 35, null, { ...M2, days: '2–3 أيام عمل', short: 'قص بلوتر لأحرف وشعارات بلون واحد، شكل أنظف من الطباعة.' }],
  ['wallpaper', 'ستيكر أرضيات مقاوم للاحتكاك', 60, null, { ...M2, days: '3–4 أيام عمل', short: 'مع طبقة حماية مانعة للانزلاق للمحلات والمعارض.' }],
  ['wallpaper', 'خلفية جدار كاملة (ميورال) مع التركيب', 55, null, { ...M2, quote: 1, days: 'حسب المساحة', short: 'نصمم ونطبع ونركّب جدار كامل للمطاعم والمكاتب.' }],

  /* ===== كارويندو (ستيكر مخرم) ===== */
  ['perforated', 'ستيكر مخرم (كارويندو) للواجهات', 55, null, { ...M2, tiers: '10:5, 30:10', days: '2–3 أيام عمل', featured: 1, short: 'يظهر التصميم من الخارج، وتبقى الرؤية من الداخل واضحة.' }],
  ['perforated', 'ستيكر مخرم للزجاج الخلفي للسيارة', [120, 220], ['سيارة صغيرة', 'سيارة عائلية', 'فان / باص'], { unit: 'للسيارة', days: '2–3 أيام عمل' }],
  ['perforated', 'ستيكر مخرم مع التركيب للمحلات', 65, null, { ...M2, quote: 1, days: 'حسب المساحة' }],

  /* ===== طباعة ديجيتال ===== */
  ['digital', 'طباعة ديجيتال ملونة على ورق 300 جم', [1.5, 3], ['A4', 'A3'], { unit: 'للورقة', min: 10, step: 10, tiers: '100:10, 500:20', days: 'نفس اليوم', featured: 1 }],
  ['digital', 'بوستر عالي الدقة (فوتو)', [8, 45], ['A3', 'A2', 'A1', 'A0'], { tiers: '10:10', days: '1 يوم عمل' }],
  ['digital', 'طباعة على كانفاس مع إطار خشب', [85, 140], ['40×60 سم', '60×90 سم'], { days: '3–4 أيام عمل' }],
  ['digital', 'طباعة ستيكر ورقي أو فينيل مع القص', [4, 6], ['ستيكر ورقي A3', 'ستيكر فينيل A3'], { unit: 'للفرخ', min: 5, tiers: '50:10', days: '1–2 يوم عمل' }],
  ['digital', 'طباعة مخططات هندسية', [5, 8], ['A1', 'A0'], { unit: 'للورقة', tiers: '20:10', days: 'نفس اليوم' }],

  /* ===== مطبوعات ورقية ===== */
  // كروت شخصية — أضيفت لاحقاً (added: 6). أسعار تقديرية للمراجعة
  ['paper-prints', 'كروت شخصية (بزنس كارد) طباعة وجهين', [70, 140], ['ورق 350 جم عادي', 'سولفان مطفي', 'سولفان لامع', 'سبوت UV'], { added: 6, image: '/img/mockups/bizcards.png', unit: 'لكل 1000 كرت', min: 1, step: 1, tiers: '2:5, 5:10', featured: 1, review: 1, days: '3–5 أيام عمل', short: 'كرت 9×5 سم بشعارك ومعلوماتك، طباعة ملونة على الوجهين.' }],
  ['paper-prints', 'كروت شخصية بزوايا دائرية', [90, 160], ['وجه واحد', 'وجهين'], { added: 6, image: '/img/mockups/bizcards.png', unit: 'لكل 1000 كرت', min: 1, step: 1, tiers: '2:5, 5:10', review: 1, days: '3–5 أيام عمل', short: 'كرت فخم بزوايا مدوّرة، ورق 350 جم.' }],
  ['paper-prints', 'كروت مواعيد للعيادات والصالونات', [80, 120], ['وجه واحد', 'وجهين'], { added: 6, image: '/img/mockups/bizcards.png', unit: 'لكل 1000 كرت', min: 1, step: 1, tiers: '2:5, 5:10', review: 1, days: '3–5 أيام عمل', short: 'كرت بمكان لكتابة الموعد، مع اسم العيادة أو الصالون ورقمها.' }],
  ['paper-prints', 'كروت شكر وإهداء للمحلات', [60, 110], ['5×5 سم', '9×5 سم'], { added: 6, image: '/img/mockups/bizcards.png', unit: 'لكل 1000 كرت', min: 1, step: 1, tiers: '2:5, 5:10', review: 1, days: '3–5 أيام عمل', short: 'كرت صغير يُرفق مع طلبات العملاء: شكر، أو خصم على الطلب القادم، أو حساباتك على مواقع التواصل.' }],
  ['paper-prints', 'فلاير ملون طباعة وجهين', 0.3, null, { featured: 1 }],
  ['paper-prints', 'فلاير ملون طباعة وجهين خرومو 135 جم', 0.8, null, {}],
  ['paper-prints', 'فلاير لونين طباعة جهة وحدة', { from: 0.09 }, ['A5 (20×14)', 'A4 (20×29)'], {}],
  ['paper-prints', 'بروشور A4 مطوي', 0.9, null, {}],
  ['paper-prints', 'بطاقات كرتونية بأشكال مخصصة متنوعة', 0.15, ['7×7 سم', '10×10 سم', '15×10 سم', '15×15 سم', '30×20 سم', '45×30 سم'], { review: 1 }],
  ['paper-prints', 'ورق ملاحظات ملون 10×10 سم', 0.04, null, {}],
  ['paper-prints', 'ورق ترويسة ملون A4', { from: 0.09 }, null, {}],
  ['paper-prints', 'مغلفات مطبوعة ملون', 0.24, ['11×16', '23×11', '23×18', '33×23'], { review: 1 }],
  ['paper-prints', 'دفتر طلبيات غير مكربن ملون', [4, 10], ['A6 (14×10)', 'A5 (20×14)', 'A4 (29×20)'], {}],
  ['paper-prints', 'دفتر مكربن ملون نسختين', { from: 5 }, ['A6 (14.5×10)', 'A5 (20×14.5)', 'A4 (29×20)'], {}],
  ['paper-prints', 'دفتر مكربن 3 نسخ ملون', [8, 18], ['A6 (14×10)', 'A5 (20×14)', 'A4 (29×20)'], {}],
  ['paper-prints', 'دفاتر روشيتات', 6, null, {}],
  ['paper-prints', 'دفتر مدرسي 68 صفحة مع غلاف مخصص', 3.5, null, {}],
  ['paper-prints', 'دفتر ملاحظات ملون - غراء', { from: 3 }, null, {}],
  ['paper-prints', 'دفتر ملاحظات سلك ملون', { from: 5 }, null, {}],

  /* ===== ليبل وستكرات ===== */
  ['labels', 'ستكرات بلاستيكية منوعة (طبق)', 7, ['3.5 سم (100 لاصق)', '5 سم (50 لاصق)', '7 سم (24 لاصق)', '10 سم (12 لاصق)', '15 سم (6 لاصق)'], { unit: 'للطبق' }],
  ['labels', 'ستكر لاصق دائري بلاستيكي شفاف', 7, ['3.5 سم (100 لاصق)', '5 سم (50 لاصق)', '7 سم (24 لاصق)', '10 سم (12 لاصق)', '15 سم (6 لاصق)'], { unit: 'للطبق' }],
  ['labels', 'ستكر لاصق دائري بلاستيكي', 7, ['3.5 سم (100 لاصق)', '5 سم (50 لاصق)', '7 سم (24 لاصق)', '10 سم (12 لاصق)', '15 سم (6 لاصق)'], { unit: 'للطبق' }],
  ['labels', 'ستكر لاصق ورقي دائري', 4, ['3.5 سم (100 لاصق)', '5 سم (50 لاصق)', '7 سم (24 لاصق)', '10 سم (12 لاصق)', '15 سم (6 لاصق)'], { unit: 'للطبق', featured: 1 }],
  ['labels', 'ليبل دائري', { from: 120 }, null, { unit: 'رول', review: 1 }],
  ['labels', 'ليبل مستطيل', 300, null, { unit: 'رول' }],
  ['labels', 'ليبل بلاستيكي دائري', 300, null, { unit: 'رول' }],
  ['labels', 'ليبل دائري بلاستيكي شفاف', 300, null, { unit: 'رول' }],

  /* ===== ليبل قماشي ===== */
  ['fabric-labels', 'ليبل قماشي مطبوع', 0.15, null, {}],
  ['fabric-labels', 'ليبل قماشي منسوج براند', 4, null, {}],
  ['fabric-labels', 'ليبل قماشي منسوج براندات (لاصق)', 400, null, { unit: 'للطلبية' }],
  ['fabric-labels', 'شبر قماشي منسوج', 4, null, {}],
  ['fabric-labels', 'رول قماشي نمر', 0.7, null, {}],
  ['fabric-labels', 'تاج قماشي مدروز للمفروشات والملابس', { from: 450 }, ['4×2 سم', '6×3 سم'], { unit: 'للطلبية' }],

  /* كروت الأعراس: من wedding-data.mjs (seed.mjs → weddingCards) */

  /* ===== آلبسة مهنية وموحدة ===== */
  ['uniforms', 'بلوزة بولو قطن', 28, COLORS('أبيض', 'أسود', 'كحلي', 'خمري', 'رمادي'), { featured: 1, short: 'طباعة أو تطريز الشعار. المقاسات S–XXL — اكتب المقاسات بالملاحظات.' }],
  ['uniforms', 'بلوزة - تيشيرت اوفر سايز', 30, COLORS('أسود', 'كحلي', 'رمادي', 'خمري', 'اخضر غامق', 'فوشي', 'رويال'), {}],
  ['uniforms', 'بلوزة نص كم - تي شيرت قطن', 25, COLORS('أسود', 'أبيض', 'كحلي'), {}],
  ['uniforms', 'بلوزة دراي فت نص كم', { from: 20 }, COLORS('أسود', 'أبيض', 'كحلي', 'رمادي'), {}],
  ['uniforms', 'بلوزة دراي فت كم', 23, COLORS('أسود', 'أبيض', 'خمري'), {}],
  ['uniforms', 'بلوزة قطن كم طويل', 28, null, {}],
  ['uniforms', 'بلوزة كم طويل قبة دائرية', 30, null, {}],
  ['uniforms', 'بلوزة بولو كم طويل', 35, null, {}],
  ['uniforms', 'بلوزة فوتر كم قبة دائرية', 35, null, {}],
  ['uniforms', 'بلوزة كم مع طربوش (كبتشون)', 35, null, {}],
  ['uniforms', 'بلوزة هودي', 40, null, {}],
  ['uniforms', 'تي شيرت عاكس', 30, null, {}],
  ['uniforms', 'دراي فت ولادي نص كم', 18, null, {}],
  ['uniforms', 'تيشرت قطن ولادي', 20, null, {}],
  ['uniforms', 'بلوزة بولو نص كم ولادي', 30, null, {}],
  ['uniforms', 'مريول - حرجاي قطن اسود', 30, null, { featured: 1 }],
  ['uniforms', 'مريول - حرجاي باريستا', 45, null, {}],
  ['uniforms', 'مريول - حرجاي خصر - نص', { from: 20 }, COLORS('أسود', 'أحمر', 'أخضر'), {}],
  ['uniforms', 'حرجاي نص ضد الماء', 25, COLORS('أخضر', 'أسود', 'بيج'), {}],
  ['uniforms', 'مريول (حرجاي) ضد الماء - كتف', { from: 30 }, null, {}],
  ['uniforms', 'مريول (حرجاي) ضد الماء - رقبة', { from: 30 }, null, {}],
  ['uniforms', 'مريول (حرجاي) جينز', { from: 45 }, null, {}],
  ['uniforms', 'مريول (حرجاي) جيب - رقبة كبسات', { from: 25 }, COLORS('خمري', 'كحلي'), {}],
  ['uniforms', 'مريول (حرجاي) جلد مع أجياب', 45, null, {}],
  ['uniforms', 'مريول اعراس', { from: 22 }, COLORS('أبيض'), {}],
  ['uniforms', 'مريول - حرجاي مطاط', 30, COLORS('بني', 'أحمر'), {}],
  ['uniforms', 'حرجاي - مريول - رمضاني', 35, null, {}],
  ['uniforms', 'فزت مع جيب', 45, COLORS('بيج', 'أسود', 'أزرق', 'أحمر'), {}],
  ['uniforms', 'فزت باريستا', 30, null, {}],
  ['uniforms', 'فزت بارلنتن', 30, COLORS('أسود', 'أحمر', 'أزرق'), {}],
  ['uniforms', 'فزت عاكس مع أجياب', 38, null, {}],
  ['uniforms', 'فزت ريشت مع جيب', 65, COLORS('أحمر', 'أزرق'), {}],
  ['uniforms', 'فزت نفخ', 95, null, {}],
  ['uniforms', 'جاكيت فوتر مع سحاب', 35, null, {}],
  ['uniforms', 'جاكيت فوتر', 85, null, {}],
  ['uniforms', 'جاكيت سوفت شيل', 95, null, {}],
  ['uniforms', 'سترة قطن', 100, null, {}],
  ['uniforms', 'سترة نفخ', 110, null, {}],
  ['uniforms', 'افرهول قطن شتوي مبطن', 240, null, {}],
  ['uniforms', 'بنطلون مع جيب rider', 50, null, {}],
  ['uniforms', 'بنطلون مع جيب jack', 55, null, {}],
  ['uniforms', 'بنطلون كارجو', 50, COLORS('أسود', 'رمادي', 'بيج'), {}],
  ['uniforms', 'بنطلون tactical', 90, COLORS('أخضر'), {}],
  ['uniforms', 'قميص شيف كم أزرار', 60, null, {}],
  ['uniforms', 'قميص شيف كبسات', 60, null, {}],
  ['uniforms', 'قميص شيف نص كم', 45, null, {}],
  ['uniforms', 'لاب كوت', { from: 40 }, null, {}],
  ['uniforms', 'بدلة طبيب نص كم', 120, null, {}],
  ['uniforms', 'طاقية طبيب', 30, COLORS('أسود', 'أزرق'), {}],
  ['uniforms', 'طاقية شرشور - عمال', 20, COLORS('كحلي', 'أسود', 'بيج'), {}],
  ['uniforms', 'طاقية دائرة', 20, COLORS('زيتي', 'كحلي', 'رمادي', 'بيج'), {}],
  ['uniforms', 'طاقية visor', 20, COLORS('أحمر', 'خمري'), {}],
  ['uniforms', 'طاقية قطن عالية الجودة', { from: 15 }, COLORS('برتقالي', 'بني', 'أصفر', 'رمادي'), {}],
  ['uniforms', 'طاقية - خوذة حماية سيفتي CLIMEX', 30, null, {}],

  /* ===== مواد دعائية ===== */
  ['promo', 'بلون مطبوع', 1.5, null, {}],
  ['promo', 'علاقة ريحة للسيارة', { from: 0.85 }, null, {}],
  ['promo', 'مج أبيض سادة مطبوع', { from: 5 }, null, { featured: 1 }],
  ['promo', 'مج ستانلس أبيض سادة', { from: 19 }, null, {}],

  /* ===== ستاندات عرض ===== */
  ['stands', 'ستاند اكرلك طولي', [8, 23], ['A7 (7.5×10.5)', 'A5 (21×15)', 'A4 (29×21)'], {}],
  ['stands', 'ستاند اكريلك أبيض', [9, 18], ['A7 (10.5×7.5)', 'A6 (15×10)', 'A5 (21×15)'], {}],
  ['stands', 'ستاند اكريلك دوّار', { from: 21 }, ['A6 (15×10)', 'A5 (21×15)', 'A4 (29×21)'], {}],
  ['stands', 'ستاند عرض شفاف مع قاعدة سوداء', [19, 23], ['عرضي (6×9)', 'طولي (9×6)'], {}],
  ['stands', 'ستاند بروشورات أكريليك', 16, null, {}],
  ['stands', 'ستاند جلد', 25, COLORS('رمادي', 'بني'), {}],
  ['stands', 'رقم طاولة معدني', 9, COLORS('فضي', 'ذهبي'), {}],
  ['stands', 'رقم طاولة بلاستيك طولي', [9, 12], ['عادي', 'مع قاعدة'], {}],

  /* ===== التسويق والإعلان ===== */
  ['social-media', 'باقة إدارة صفحة أساسية', 600, ['12 منشور + ستوري أسبوعي'], { unit: 'شهرياً', quote: 1, featured: 1, days: 'تبدأ خلال أسبوع', short: 'تصميم وكتابة ونشر، وتقرير شهري.' }],
  ['social-media', 'باقة إدارة صفحة متقدمة', 1200, ['20 منشور + 8 ريلز + الرد على الرسائل'], { unit: 'شهرياً', quote: 1, days: 'تبدأ خلال أسبوع' }],
  ['ads', 'حملة إعلانية ممولة (فيسبوك وإنستغرام)', 400, ['إدارة + تصميم'], { unit: 'للحملة', quote: 1, featured: 1, days: '2–3 أيام', short: 'الميزانية الإعلانية منفصلة ويحددها العميل.' }],
  ['ads', 'إعلان جوجل وخرائط جوجل', 350, ['إعداد وتحسين'], { unit: 'إعداد', quote: 1, days: '3–5 أيام' }],
  ['branding', 'تصميم شعار وهوية بصرية', 500, ['شعار + ألوان + خطوط + نماذج'], { unit: 'للمشروع', quote: 1, featured: 1, days: '7–14 يوم' }],
  ['branding', 'تصوير منتجات احترافي', 300, ['حتى 20 منتج'], { unit: 'للجلسة', quote: 1, days: 'حسب الموعد' }],
  ['branding', 'تصميم منيو للمطاعم', 150, ['تصميم + ملف للطباعة'], { unit: 'للتصميم', quote: 1, days: '3–5 أيام' }],

  /* ===== الجملة والمواد الخام ===== */

  /* باجات وحبال — سعر واحد للقطعة، من كاتلوج الباجات والحبال (12/2026) */
  ['badges', 'باجة مع حبل – شكل طولي', 5.0, ['7.4 × 10.5 سم'], { image: '/img/products/badges/b101.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 7.4 × 10.5 سم. الألوان في الصورة: رمادي، أزرق، أسود.' }],
  ['badges', 'باجة مع حبل – شكل عرضي', 3.0, ['9 × 5.4 سم'], { image: '/img/products/badges/b102.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 9 × 5.4 سم. الألوان في الصورة: رمادي، أسود.' }],
  ['badges', 'باجة مع حبل – 4 ألوان', 5.0, null, { image: '/img/products/badges/b103.png', min: 1, step: 1, tiers: '', added: 7, featured: 1, short: 'الألوان في الصورة: أسود، أزرق، أبيض، رمادي.' }],
  ['badges', 'باجة مع حبل – لون أبيض', 5.0, ['9 × 5.4 سم'], { image: '/img/products/badges/b104.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 9 × 5.4 سم.' }],
  ['badges', 'باجة ألمنيوم مع حبل', 5.0, ['9 × 6.3 سم'], { image: '/img/products/badges/b105.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 9 × 6.3 سم. الألوان في الصورة: بني، رمادي.' }],
  ['badges', 'باجة سكني مع حبل – شكل طولي', 3.0, ['9 × 5.4 سم'], { image: '/img/products/badges/b106.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 9 × 5.4 سم.' }],
  ['badges', 'باجة بلاستيك كريستال', 2, ['5.4 × 8.5 سم'], { image: '/img/products/badges/b107.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 5.4 × 8.5 سم.' }],
  ['badges', 'باجة بلاستيك كريستال A7', 2.4, ['7.4 × 10.5 سم'], { image: '/img/products/badges/b108.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 7.4 × 10.5 سم.' }],
  ['badges', 'باجة بلاستيك كريستال A2', 2, null, { image: '/img/products/badges/b109.png', min: 1, step: 1, tiers: '', added: 7 }],
  ['badges', 'بطاقة ممغنط', 2, ['9 × 6.3 سم'], { image: '/img/products/badges/b114.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 9 × 6.3 سم.' }],
  ['badges', 'باجة بلاستيك A2', 0.9, ['10.6 × 8.2 سم'], { image: '/img/products/badges/b110.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 10.6 × 8.2 سم.' }],
  ['badges', 'باجة بلاستيك B2', 0.9, ['12.6 × 7.9 سم'], { image: '/img/products/badges/b111.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 12.6 × 7.9 سم.' }],
  ['badges', 'باجة بلاستيك B3', 0.9, ['12.6 × 9.5 سم'], { image: '/img/products/badges/b112.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 12.6 × 9.5 سم.' }],
  ['badges', 'باجة بلاستيك B4', 1.0, ['15.5 × 10.6 سم'], { image: '/img/products/badges/b113.png', min: 1, step: 1, tiers: '', added: 7, short: 'المقاس: 15.5 × 10.6 سم.' }],
  ['badges', 'حبل باجة ألوان', 2.4, ['عرض 2 سم'], { image: '/img/products/badges/b115.png', min: 1, step: 1, tiers: '', added: 7, short: 'عرض الحبل: 2 سم. الألوان في الصورة: أسود، أزرق، أبيض.' }],
  ['badges', 'حبل باجة 3 ألوان', 2.4, ['عرض 1.5 سم'], { image: '/img/products/badges/b116.png', min: 1, step: 1, tiers: '', added: 7, short: 'عرض الحبل: 1.5 سم. الألوان في الصورة: أسود، أزرق، أبيض.' }],
  ['badges', 'حبل باجة مع كبسة – 3 ألوان', 3.0, ['عرض 2 سم'], { image: '/img/products/badges/b117.png', min: 1, step: 1, tiers: '', added: 7, short: 'عرض الحبل: 2 سم. الألوان في الصورة: أسود، أزرق، أبيض.' }],
  ['badges', 'يويو مع حبل', 3.0, null, { image: '/img/products/badges/b118.png', min: 1, step: 1, tiers: '', added: 7, short: 'الألوان في الصورة: أزرق، شفاف، أسود.' }],
  ['badges', 'حبل باجة رفيع', 1.0, ['عرض 0.5 سم'], { image: '/img/products/badges/b119.png', min: 1, step: 1, tiers: '', added: 7, short: 'عرض الحبل: 0.5 سم. الألوان في الصورة: أخضر، أحمر، زهري، أزرق فاتح، بني، أصفر، بنفسجي.' }],
];

/* Sensible defaults for minimums and quantity discounts when a row doesn't set them. */
export function defaultsFor(price) {
  if (price < 1) return { min: 500, step: 100, tiers: '1000:5, 3000:10' };
  if (price < 5) return { min: 100, step: 50, tiers: '500:5, 1000:10' };
  return { min: 1, step: 1, tiers: '' };
}

export const ZONES = [
  ['الخليل', 'Hebron', 10, 'نفس اليوم أو اليوم التالي', 'Same or next day'],
  ['بيت لحم وجنوب الضفة', 'Bethlehem & south', 15, '1–2 يوم', '1–2 days'],
  ['باقي محافظات الضفة', 'Rest of the West Bank', 20, '2–3 أيام', '2–3 days'],
  ['القدس', 'Jerusalem', 30, '2–3 أيام', '2–3 days'],
  ['الداخل', 'Inside (48)', 50, '3–4 أيام', '3–4 days'],
  ['استلام من المطبعة', 'Pick up from the shop', 0, 'بنبلغك لما يجهز', 'We’ll tell you when ready'],
];
