import {
  ErrorCode,
  RESTAURANT_TIME_ZONE,
  isReservationCancellableByGuest,
  orderLookupSchema,
  reservationLookupSchema,
  type Order,
  type OrderStatus,
  type Reservation,
} from '@krokos/shared';
import { useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { Alert, Badge, Button, PageHeader, TextArea, TextField } from '../components/ui';
import { cn } from '../components/classes';
import { publicApi } from '../lib/api';
import { isApiError } from '../lib/api-client';
import { describeError, zodToFieldErrors, type FieldErrors } from '../lib/errors';
import { formatDate, formatDateTime, formatMoney } from '../lib/format';
import { useLocale } from '../lib/use-locale';

function LookupForm({
  codeLabel,
  submitLabel,
  onSubmit,
  busy,
  errors,
  initialCode = '',
  placeholder,
}: {
  readonly codeLabel: string;
  readonly submitLabel: string;
  readonly onSubmit: (code: string, email: string) => void;
  readonly busy: boolean;
  readonly errors: FieldErrors;
  readonly initialCode?: string;
  readonly placeholder: string;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState(initialCode);
  const [email, setEmail] = useState('');
  return (
    <form
      noValidate
      className="border-line bg-surface grid gap-4 rounded-2xl border p-5 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end sm:p-6"
      onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSubmit(code, email);
      }}
    >
      <TextField
        label={codeLabel}
        value={code}
        autoCapitalize="characters"
        spellCheck={false}
        placeholder={placeholder}
        onChange={(event) => setCode(event.target.value)}
        error={errors['code']}
        className="uppercase"
      />
      <TextField
        label={t('contact.email')}
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors['email']}
      />
      <Button type="submit" busy={busy}>
        {submitLabel}
      </Button>
    </form>
  );
}

/* ---------------------------------------------------- reservation */

export function ReservationManagePage() {
  const { t } = useTranslation();
  const { tag } = useLocale();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [credentials, setCredentials] = useState<{ code: string; email: string } | null>(null);
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);

  const lookup = useMutation({
    mutationFn: publicApi.lookupReservation,
    onSuccess: setReservation,
  });
  const cancel = useMutation({
    mutationFn: publicApi.cancelReservation,
    onSuccess: (updated) => {
      setReservation(updated);
      setConfirming(false);
    },
  });

  return (
    <>
      <PageHeader title={t('manage.title')} lead={t('manage.lead')} />
      <div className="container-page max-w-3xl space-y-6">
        <LookupForm
          codeLabel={t('manage.code')}
          submitLabel={t('manage.find')}
          placeholder="KR-XXXXXX"
          busy={lookup.isPending}
          errors={errors}
          onSubmit={(code, email) => {
            const parsed = reservationLookupSchema.safeParse({ code, email });
            if (!parsed.success) {
              setErrors(zodToFieldErrors(t, parsed.error));
              return;
            }
            setErrors({});
            setCredentials(parsed.data);
            lookup.mutate(parsed.data);
          }}
        />
        {lookup.isError ? <Alert tone="error">{describeError(t, lookup.error)}</Alert> : null}

        {reservation && credentials ? (
          <article className="border-line rounded-2xl border p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-display text-2xl tracking-[0.1em]">{reservation.code}</p>
              <Badge tone={reservation.status === 'CANCELLED' ? 'fresco' : 'saffron'}>
                {t(`reservationStatus.${reservation.status}`)}
              </Badge>
            </div>
            <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted">{t('reservation.date')}</dt>
                <dd className="mt-1 font-medium capitalize">{formatDate(reservation.date, tag)}</dd>
              </div>
              <div>
                <dt className="text-muted">{t('reservation.step2')}</dt>
                <dd className="mt-1 font-medium tabular-nums">{reservation.time}</dd>
              </div>
              <div>
                <dt className="text-muted">{t('reservation.partySize')}</dt>
                <dd className="mt-1 font-medium">
                  {t('reservation.people', { count: reservation.partySize })}
                  {reservation.seatingArea ? ` · ${t(`seating.${reservation.seatingArea}`)}` : ''}
                </dd>
              </div>
            </dl>

            {reservation.status === 'CANCELLED' ? (
              <Alert tone="success" className="mt-6">
                {t('manage.cancelled')}
              </Alert>
            ) : isReservationCancellableByGuest(reservation.status) ? (
              <div className="border-line mt-8 border-t pt-6">
                {confirming ? (
                  <div className="space-y-4">
                    <TextArea
                      label={t('manage.cancelReason')}
                      optionalLabel={t('common.optional')}
                      maxLength={300}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                    <div className="flex flex-wrap gap-3">
                      <Button
                        variant="danger"
                        busy={cancel.isPending}
                        onClick={() =>
                          cancel.mutate({ ...credentials, ...(reason.trim() ? { reason } : {}) })
                        }
                      >
                        {t('manage.confirmCancel')}
                      </Button>
                      <Button variant="ghost" onClick={() => setConfirming(false)}>
                        {t('common.back')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button variant="danger" onClick={() => setConfirming(true)}>
                    {t('manage.cancel')}
                  </Button>
                )}
                {cancel.isError ? (
                  <Alert tone="error" className="mt-4">
                    {isApiError(cancel.error, ErrorCode.RESERVATION_NOT_CANCELLABLE)
                      ? t('manage.notCancellable')
                      : describeError(t, cancel.error)}
                  </Alert>
                ) : null}
              </div>
            ) : (
              <p className="text-muted mt-6 text-sm">{t('manage.notCancellable')}</p>
            )}
          </article>
        ) : null}
      </div>
    </>
  );
}

/* --------------------------------------------------------- order */

const PICKUP_STEPS: readonly OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'COMPLETED',
];
const DELIVERY_STEPS: readonly OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'COMPLETED',
];

export function OrderProgress({ order }: { readonly order: Order }) {
  const { t } = useTranslation();
  if (order.status === 'CANCELLED') {
    return <Badge tone="fresco">{t('orderStatus.CANCELLED')}</Badge>;
  }
  const steps = order.fulfillmentType === 'DELIVERY' ? DELIVERY_STEPS : PICKUP_STEPS;
  const current = steps.indexOf(order.status);
  return (
    <ol className="grid gap-2 sm:flex sm:gap-0">
      {steps.map((step, index) => (
        <li key={step} className="flex items-center gap-2 sm:flex-1 sm:flex-col sm:items-start">
          <span
            aria-hidden="true"
            className={cn(
              'size-3 shrink-0 rounded-full border-2',
              index <= current ? 'border-saffron bg-saffron' : 'border-line bg-canvas',
            )}
          />
          <span
            className={cn('text-xs font-medium', index === current ? 'text-ink' : 'text-muted')}
          >
            {t(`orderStatus.${step}`)}
            {index === current ? <span className="sr-only"> ✓</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function OrderTrackPage() {
  const { t } = useTranslation();
  const { locale, tag } = useLocale();
  const [errors, setErrors] = useState<FieldErrors>({});
  const lookup = useMutation({ mutationFn: publicApi.lookupOrder });
  const order = lookup.data;
  const initialCode = new URLSearchParams(useLocation().search).get('code') ?? '';

  return (
    <>
      <PageHeader title={t('track.title')} lead={t('track.lead')} />
      <div className="container-page max-w-3xl space-y-6">
        <LookupForm
          codeLabel={t('track.code')}
          submitLabel={t('track.find')}
          placeholder="KO-XXXXXX"
          busy={lookup.isPending}
          errors={errors}
          initialCode={initialCode}
          onSubmit={(code, email) => {
            const parsed = orderLookupSchema.safeParse({ code, email });
            if (!parsed.success) {
              setErrors(zodToFieldErrors(t, parsed.error));
              return;
            }
            setErrors({});
            lookup.mutate(parsed.data);
          }}
        />
        {lookup.isError ? <Alert tone="error">{describeError(t, lookup.error)}</Alert> : null}
        {order ? (
          <article className="border-line space-y-6 rounded-2xl border p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-display text-2xl tracking-[0.1em]">{order.code}</p>
              <p className="text-muted text-sm">
                {t(`fulfillment.${order.fulfillmentType}`)} ·{' '}
                {formatDateTime(order.createdAt, tag, RESTAURANT_TIME_ZONE)}
              </p>
            </div>
            <OrderProgress order={order} />
            <div>
              <h2 className="text-xl">{t('track.items')}</h2>
              <ul className="divide-line mt-3 divide-y text-sm">
                {order.items.map((item) => (
                  <li
                    key={`${item.menuItemId}-${item.note ?? ''}`}
                    className="flex justify-between gap-4 py-2"
                  >
                    <span className="min-w-0">
                      {item.quantity} × {item.name}
                      {item.note ? (
                        <span className="text-muted block text-xs">{item.note}</span>
                      ) : null}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatMoney(item.lineTotalMinor, locale)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="border-line mt-3 flex justify-between border-t pt-3 font-semibold">
                <span>{t('cart.total')}</span>
                <span className="tabular-nums">{formatMoney(order.totalMinor, locale)}</span>
              </p>
            </div>
          </article>
        ) : null}
      </div>
    </>
  );
}
