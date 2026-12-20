import { zodResolver } from '@hookform/resolvers/zod';
import { MapPin } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useSession } from '@/features/auth/use-session';
import { errorMessage } from '@/shared/api/problem';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { mapsLink, useBusiness, useUpdateBusiness, type Business } from './business-api';

const v = t.business.validation;
const phonePattern = /^\+?[0-9]{6,15}$/;
/** "@panny.barber" or a profile link → "panny.barber" (the API does the same). */
const instagramHandle = (value: string) =>
  value
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@/, '');

const schema = z.object({
  name: z.string().trim().min(1, v.nameRequired).max(120, v.nameTooLong),
  whatsAppPhone: z
    .string()
    .trim()
    .refine((p) => p === '' || phonePattern.test(p.replace(/[\s\-.()]/g, '')), v.phoneInvalid),
  address: z.string().trim().max(200, v.addressTooLong),
  instagram: z
    .string()
    .refine((i) => i.trim() === '' || /^[A-Za-z0-9._]{1,30}$/.test(instagramHandle(i)), v.instagramInvalid),
});

type Values = z.infer<typeof schema>;

/** "Mi negocio": the name and contact details customers see when they book. */
export function BusinessPage() {
  const business = useBusiness();

  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{t.business.title}</h1>
        <p className="text-muted-foreground">{t.business.description}</p>
      </div>
      {business.isPending && <p className="text-muted-foreground">{t.app.loading}</p>}
      {business.isError && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(business.error)}
        </p>
      )}
      {business.data && <BusinessForm key={business.data.id} business={business.data} />}
    </section>
  );
}

function BusinessForm({ business }: { business: Business }) {
  const session = useSession();
  const isOwner = session.status === 'authenticated' && session.user.role === 'Owner';
  const update = useUpdateBusiness();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: business.name,
      whatsAppPhone: business.whatsAppPhone ?? '',
      address: business.address ?? '',
      instagram: business.instagram ? `@${business.instagram}` : '',
    },
  });
  const { errors, isDirty } = form.formState;
  const address = useWatch({ control: form.control, name: 'address' }).trim();

  const submit = (values: Values) =>
    update.mutate(
      {
        name: values.name,
        whatsAppPhone: values.whatsAppPhone || null,
        address: values.address || null,
        instagram: instagramHandle(values.instagram) || null,
      },
      {
        onSuccess: (saved) =>
          form.reset({ ...values, instagram: saved.instagram ? `@${saved.instagram}` : '' }),
      },
    );

  return (
    <form
      noValidate
      aria-label={t.business.title}
      className="bg-card flex flex-col gap-4 rounded-xl border p-4 shadow-sm"
      onSubmit={form.handleSubmit(submit)}
    >
      {!isOwner && <p className="text-muted-foreground text-sm">{t.business.ownerOnly}</p>}
      <fieldset disabled={!isOwner || update.isPending} className="flex flex-col gap-4">
        <Field id="business-name" label={t.business.name} error={errors.name?.message}>
          <Input id="business-name" aria-invalid={!!errors.name} {...form.register('name')} />
        </Field>
        <Field
          id="business-whatsapp"
          label={t.business.whatsapp}
          hint={t.business.whatsappHint}
          error={errors.whatsAppPhone?.message}
        >
          <Input
            id="business-whatsapp"
            type="tel"
            inputMode="tel"
            placeholder={t.business.whatsappPlaceholder}
            aria-invalid={!!errors.whatsAppPhone}
            {...form.register('whatsAppPhone')}
          />
        </Field>
        <Field
          id="business-address"
          label={t.business.address}
          hint={t.business.addressHint}
          error={errors.address?.message}
        >
          <Input
            id="business-address"
            placeholder={t.business.addressPlaceholder}
            aria-invalid={!!errors.address}
            {...form.register('address')}
          />
        </Field>
        {address && !errors.address && (
          <a
            href={mapsLink(address)}
            target="_blank"
            rel="noreferrer"
            className="text-primary -mt-2 flex items-center gap-1 self-start text-sm underline-offset-4 hover:underline"
          >
            <MapPin className="size-4" />
            {t.business.openMaps}
          </a>
        )}
        <Field id="business-instagram" label={t.business.instagram} error={errors.instagram?.message}>
          <Input
            id="business-instagram"
            placeholder={t.business.instagramPlaceholder}
            aria-invalid={!!errors.instagram}
            {...form.register('instagram')}
          />
        </Field>
      </fieldset>

      {update.isError && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(update.error)}
        </p>
      )}
      {update.isSuccess && !isDirty && (
        <p role="status" className="text-sm">
          {t.business.saved}
        </p>
      )}
      {isOwner && (
        <Button type="submit" className="self-start" disabled={update.isPending}>
          {update.isPending ? t.business.saving : t.business.save}
        </Button>
      )}
    </form>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p className="text-muted-foreground text-sm">{hint}</p>}
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
