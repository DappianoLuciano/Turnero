import { AtSign, MapPin, MessageCircle } from 'lucide-react';
import { instagramLink, mapsLink } from '@/features/business/business-api';
import { t } from '@/shared/i18n';
import { whatsAppLink, whatsAppNumber } from '@/shared/lib/whatsapp';
import type { PublicCatalog } from './booking-api';

type Business = PublicCatalog['business'];

/** Address (with "how to get there"), WhatsApp and Instagram of the business, when it loaded them. */
export function BusinessContact({ business, message = '' }: { business: Business; message?: string }) {
  const phone =
    business.whatsAppPhone && whatsAppNumber(business.whatsAppPhone) ? business.whatsAppPhone : null;
  if (!business.address && !phone && !business.instagram) return null;

  const link = 'text-primary flex items-center gap-2 self-start underline-offset-4 hover:underline';
  return (
    <section aria-label={t.booking.contact.label} className="flex flex-col gap-3 border-t pt-5 text-sm">
      <span className="eyebrow">{t.booking.contact.label}</span>
      {business.address && (
        <div className="flex flex-col gap-1">
          <span>{business.address}</span>
          <a href={mapsLink(business.address)} target="_blank" rel="noreferrer" className={link}>
            <MapPin className="size-4" />
            {t.booking.contact.maps}
          </a>
        </div>
      )}
      {phone && (
        <a href={whatsAppLink(phone, message)} target="_blank" rel="noreferrer" className={link}>
          <MessageCircle className="size-4" />
          {t.booking.contact.whatsapp}
        </a>
      )}
      {business.instagram && (
        <a
          href={instagramLink(business.instagram)}
          target="_blank"
          rel="noreferrer"
          aria-label={t.booking.contact.instagramLabel}
          className={link}
        >
          <AtSign className="size-4" />
          {t.booking.contact.instagram(business.instagram)}
        </a>
      )}
    </section>
  );
}
