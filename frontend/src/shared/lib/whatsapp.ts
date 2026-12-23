/**
 * WhatsApp click-to-chat links (https://wa.me): open WhatsApp (app or web) on a chat with the message already
 * written; the person only taps Send. No account or API needed.
 */

const ARGENTINA = '54';

/**
 * Phone as WhatsApp expects it: country code + number, digits only. "11 5555-1234", "011 15 5555-1234" and
 * "+54 9 11 5555 1234" → "5491155551234". Same rules as the API (WhatsAppPhone.Normalize): local numbers are
 * Argentine mobiles. Null when it cannot be a phone.
 */
export function whatsAppNumber(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (!phone.trim().startsWith('+')) {
    digits = ARGENTINA + digits.replace(/^0+/, '');
  }

  if (digits.startsWith(ARGENTINA)) {
    let national = digits.slice(ARGENTINA.length);
    if (national.startsWith('9')) national = national.slice(1);
    // Area code (2 to 4 digits) + "15" + number is the local way to write a mobile: the 15 goes away.
    if (national.length === 12) {
      const area = [2, 3, 4].find((length) => national.slice(length, length + 2) === '15');
      if (area !== undefined) national = national.slice(0, area) + national.slice(area + 2);
    }
    digits = `${ARGENTINA}9${national}`;
  }

  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/** Link to a chat with `phone` (or to choose a chat, when there is no valid phone) with `text` written. */
export function whatsAppLink(phone: string | null | undefined, text: string): string {
  const number = phone ? whatsAppNumber(phone) : null;
  return `https://wa.me/${number ?? ''}?text=${encodeURIComponent(text)}`;
}
