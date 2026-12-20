import { t, lang } from './i18n.js?v=b890d5f6';
// Pure helpers (no DOM) shared by the admin and signer pages.

export function formatIlPhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('972')) return d;
  if (d.startsWith('0')) d = d.slice(1);
  return '972' + d;
}

export function whatsappLink(phone, text) {
  return 'https://wa.me/' + formatIlPhone(phone) + '?text=' + encodeURIComponent(text);
}

export function isValidIsraeliId(raw) {
  const s = String(raw || '').trim();
  if (!/^\d{1,9}$/.test(s)) return false;
  const p = s.padStart(9, '0');
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(p[i]) * ((i % 2) + 1);
    if (d > 9) d -= 9;
    sum += d;
  }
  return sum % 10 === 0;
}

const DT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export function fmtDateTime(ms) {
  if (!ms) return '';
  const p = Object.fromEntries(DT.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const sep = lang === 'es' ? '-' : '/'; // Chile writes dates as 20-12-2026
  return `${p.day}${sep}${p.month}${sep}${p.year} ${p.hour}:${p.minute}`;
}

const ERRORS = {
  BAD_REQUEST: t("חלק מהפרטים חסרים או לא תקינים."),
  UNAUTHORIZED: t("המייל, הסיסמה או הקוד שגויים, או שההתחברות פגה."),
  FORBIDDEN: t("אין לך הרשאה לפעולה הזו."),
  LOCKED_OUT: t("היו יותר מדי ניסיונות כניסה שגויים. נסו שוב בעוד 15 דקות."),
  NOT_FOUND: t("ייתכן שהקישור הועתק חלקית, או שהבקשה נמחקה על ידי השולח."),
  CANCELLED: t("בקשת החתימה בוטלה על ידי השולח."),
  DECLINED: t("הבקשה נעצרה כי אחד הצדדים סירב לחתום."),
  ALREADY_SIGNED: t("כבר חתמת על המסמך הזה."),
  ALREADY_DONE: t("הבקשה כבר הסתיימה."),
  TOO_LARGE: t("הקובץ גדול מדי (עד 15MB)."),
  QUOTA: t("הגעתם למכסת המיילים היומית של Gmail. אפשר לשלוח את הקישור בוואטסאפ או להעתיק אותו."),
  NOT_SETUP: t("המערכת עדיין לא הוגדרה בצד השרת."),
  SERVER: t("אירעה תקלה בשרת. נסו שוב בעוד רגע."),
  NETWORK: t("אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב."),
};
export function errorText(code) { return ERRORS[code] || t("משהו השתבש. נסו שוב."); }
