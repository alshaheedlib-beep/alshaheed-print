/* أصناف دعائية مصوّرة بشعار المطبعة (26/12/2026): بتنزل «اطلب عرض سعر» وسعرها مش ظاهر،
   لحد ما صاحب المتجر يحط السعر والكمية من لوحة التحكم ← «تسعير سريع».
   [الفئة، الاسم، الصورة بمجلد printed، وصف قصير] */
const S = 'مطبوع بشعارك. اطلب عرض سعر بالكمية واللون المطلوب.';
export const PROMO_ITEMS = [
  ['promo', 'باور بانك مطبوع', 'promo-powerbank', S],
  ['promo', 'طقم هدية باور بانك وفلاشة', 'promo-powerbank-usb', S],
  ['promo', 'فلاشة USB مطبوعة', 'promo-usb', S],
  ['promo', 'ماوس باد مستطيل', 'promo-mousepad', S],
  ['promo', 'ماوس باد مربع', 'promo-mousepad-2', S],
  ['promo', 'ميدالية معدنية', 'promo-keychain-metal', S],
  ['promo', 'ميدالية بلاستيك', 'promo-keychain', S],
  ['promo', 'قلم حبر مطبوع', 'promo-pen', S],
  ['promo', 'أجندة بغلاف مقوى', 'promo-notebook', S],
  ['promo', 'كوستر دائري', 'promo-coaster', S],
  ['promo', 'كفر جوال مطبوع', 'promo-phone-case', S],
  ['promo', 'محفظة كروت لاصقة للجوال', 'promo-card-wallet', S],
  ['promo', 'كفر علبة سماعات', 'promo-earbuds-case', S],
  ['promo', 'تاغ شنطة سفر', 'promo-luggage-tag', S],
  ['promo', 'فريزبي مطبوع', 'promo-frisbee', S],
  ['promo', 'بادج دائري (دبوس)', 'promo-pin-badge', S],
  ['promo', 'مراية جيب دائرية', 'promo-pocket-mirror', S],
  ['promo', 'حافظة علب مشروبات', 'promo-can-cooler', S],
  ['promo', 'منشفة مطبوعة', 'promo-towel', S],
  ['promo', 'قماشة مطبوعة', 'promo-cloth', S],
  ['promo', 'شمسية كبيرة مطبوعة', 'promo-umbrella', S],
  ['promo', 'شمسية طي مطبوعة', 'promo-folding-umbrella', S],
  ['promo', 'شمسية عصا مطبوعة', 'promo-stick-umbrella', S],
  ['promo', 'كرسي رحلات قابل للطي', 'promo-chair', S],
  ['bags', 'شنطة ظهر برباط', 'promo-drawstring', S],
  ['bags', 'جزدان قماش بسحاب', 'promo-pouch', S],
  ['bags', 'شنطة رياضية', 'promo-duffel', S],
  ['bags', 'شنطة تبريد', 'promo-cooler-bag', S],
  ['uniforms', 'طاقية صوف مطبوعة', 'promo-beanie', S],
  ['uniforms', 'قبعة صياد مطبوعة', 'promo-bucket-hat', S],
];
/* صنف موجود بدون صورة بياخد صورة من نفس الدفعة (بتعبّي الفاضي بس) */
export const PROMO_PHOTOS = { 'مج ستانلس أبيض سادة': 'promo-tumbler' };
