/* المبلغ بالكلمات للفاتورة: 125.5 ← «فقط مئة وخمسة وعشرون شيكلاً وخمسون أغورة لا غير». */
const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDREDS = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];

function under1000(n) {
  const h = Math.floor(n / 100), r = n % 100, parts = [];
  if (h) parts.push(HUNDREDS[h]);
  if (r) {
    if (r < 10) parts.push(ONES[r]);
    else if (r < 20) parts.push(TEENS[r - 10]);
    else parts.push(r % 10 ? `${ONES[r % 10]} و${TENS[Math.floor(r / 10)]}` : TENS[Math.floor(r / 10)]);
  }
  return parts.join(' و');
}

// ألف/ألفان/آلاف/ألفاً — نفس القاعدة للمليون
function scale(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  if (n >= 3 && n <= 10) return `${under1000(n)} ${few}`;
  if (r >= 11 && r <= 99) return `${under1000(n)} ${many}`;
  return `${under1000(n)} ${one}`;
}

export function numberWords(n) {
  n = Math.floor(Math.abs(Number(n) || 0));
  if (n === 0) return 'صفر';
  const m = Math.floor(n / 1e6), th = Math.floor((n % 1e6) / 1000), rest = n % 1000, parts = [];
  if (m) parts.push(scale(m, 'مليون', 'مليونان', 'ملايين', 'مليوناً'));
  if (th) parts.push(scale(th, 'ألف', 'ألفان', 'آلاف', 'ألفاً'));
  if (rest) parts.push(under1000(rest));
  return parts.join(' و');
}

// تمييز العملة حسب العدد: 1 مفرد، 2 مثنى، 3–10 جمع، 11–99 مفرد منصوب، غير هيك مفرد
function counted(n, w) {
  const r = n % 100;
  if (n === 1) return w === AGORA ? 'أغورة واحدة' : `${w.one} واحد`;
  if (n === 2) return w.two;
  if (r >= 3 && r <= 10) return `${numberWords(n)} ${w.few}`;
  if (r >= 11 && r <= 99) return `${numberWords(n)} ${w.many}`;
  return `${numberWords(n)} ${w.one}`;
}
const SHEKEL = { one: 'شيكل', two: 'شيكلان', few: 'شواقل', many: 'شيكلاً' };
const AGORA = { one: 'أغورة', two: 'أغورتان', few: 'أغورات', many: 'أغورة' };

export function amountWords(amount) {
  const cents = Math.round(Math.abs(Number(amount) || 0) * 100);
  const sh = Math.floor(cents / 100), ag = cents % 100;
  const parts = [];
  if (sh || !ag) parts.push(sh ? counted(sh, SHEKEL) : 'صفر شيكل');
  if (ag) parts.push(counted(ag, AGORA));
  return `فقط ${parts.join(' و')} لا غير`;
}
