import { AtSign, MapPin, MessageCircle } from 'lucide-react';
import { instagramLink, mapsLink } from '@/features/business/business-api';
import { t } from '@/shared/i18n';
import { whatsAppLink, whatsAppNumber } from '@/shared/lib/whatsapp';
import { Button } from '@/shared/ui/button';
import { bigButton } from './big-button';
import type { PublicCatalog } from './booking-api';

type Business = PublicCatalog['business'];

/** Address (with "how to get there"), WhatsApp and Instagram of the business, when it loaded them. */
export function BusinessContact({ business, message = '' }: { business: Business; message?: string }) {
  const phone =
    business.whatsAppPhone && whatsAppNumber(business.whatsAppPhone) ? business.whatsAppPhone : null;
  if (!business.address && !phone && !business.instagram) return null;

  return (
    <section aria-label={t.booking.contact.label} className="flex flex-col gap-3 border-t pt-5 text-sm">
      <span className="eyebrow">{t.booking.contact.label}</span>
      {business.address && <span>{business.address}</span>}
      {business.address && (
        <Button asChild size="lg" variant="outline" className={bigButton}>
          <a href={mapsLink(business.address)} target="_blank" rel="noreferrer">
            <MapPin className="size-5" />
            {t.booking.contact.maps}
          </a>
        </Button>
      )}
      {phone && (
        <Button asChild size="lg" variant="outline" className={bigButton}>
          <a href={whatsAppLink(phone, message)} target="_blank" rel="noreferrer">
            <MessageCircle className="size-5" />
            {t.booking.contact.whatsapp}
          </a>
        </Button>
      )}
      {business.instagram && (
        <Button asChild size="lg" variant="outline" className={bigButton}>
          <a
            href={instagramLink(business.instagram)}
            target="_blank"
            rel="noreferrer"
            aria-label={t.booking.contact.instagramLabel}
          >
            <AtSign className="size-5" />
            {t.booking.contact.instagram(business.instagram)}
          </a>
        </Button>
      )}
    </section>
  );
}
