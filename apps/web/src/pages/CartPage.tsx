import {
  ErrorCode,
  FulfillmentType,
  ORDER_RULES,
  orderCreateSchema,
  type Order,
  type OrderCreateInput,
} from '@krokos/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ConsentFields,
  ContactFields,
  ReferenceCode,
  type ContactValues,
} from '../components/shared-parts';
import {
  Alert,
  Button,
  ButtonLink,
  LoadingBlock,
  PageHeader,
  QuantityStepper,
  Segmented,
  TextArea,
  TextField,
} from '../components/ui';
import { publicApi } from '../lib/api';
import { isApiError } from '../lib/api-client';
import { useCart } from '../lib/cart-context';
import { lineKey, toOrderLines } from '../lib/cart-store';
import {
  describeError,
  issuesToFieldErrors,
  zodToFieldErrors,
  type FieldErrors,
} from '../lib/errors';
import { formatMoney } from '../lib/format';
import { useMenu, useQuote } from '../lib/queries';
import { useLocale } from '../lib/use-locale';

const newIdempotencyKey = (): string => crypto.randomUUID();

interface AddressValues {
  line1: string;
  line2: string;
  district: string;
  city: string;
  postalCode: string;
  directions: string;
}

const EMPTY_ADDRESS: AddressValues = {
  line1: '',
  line2: '',
  district: '',
  city: '',
  postalCode: '',
  directions: '',
};

export function CartPage() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { lines, fulfillmentType, store } = useCart();
  const menu = useMenu(locale);

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of menu.data?.categories ?? []) {
      for (const item of category.items) {
        map.set(item.id, item.name);
      }
    }
    return map;
  }, [menu.data]);

  const quoteRequest = useMemo(
    () => (lines.length > 0 ? { fulfillmentType, items: toOrderLines(lines) } : null),
    [lines, fulfillmentType],
  );
  const quote = useQuote(quoteRequest, locale);
  const pricedByKey = useMemo(
    () =>
      new Map(
        (quote.data?.items ?? []).map((item) => [
          lineKey({ menuItemId: item.menuItemId, note: item.note ?? undefined }),
          item,
        ]),
      ),
    [quote.data],
  );

  const [contact, setContact] = useState<ContactValues>({ fullName: '', email: '', phone: '' });
  const [address, setAddress] = useState<AddressValues>(EMPTY_ADDRESS);
  const [notes, setNotes] = useState('');
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [placed, setPlaced] = useState<Order | null>(null);
  // One key per checkout attempt: a retried submit (double click, flaky
  // network) can never create a second order. A changed basket gets a new key.
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  useEffect(() => {
    setIdempotencyKey(newIdempotencyKey());
  }, [lines, fulfillmentType]);

  const place = useMutation({
    mutationFn: ({ input, key }: { input: OrderCreateInput; key: string }) =>
      publicApi.placeOrder(input, key),
    onSuccess: (order) => {
      setPlaced(order);
      store.clear();
      window.scrollTo({ top: 0 });
    },
    onError: (error) => {
      if (isApiError(error, ErrorCode.VALIDATION_FAILED)) {
        setErrors(issuesToFieldErrors(t, error.issues));
      }
      if (isApiError(error, ErrorCode.MENU_ITEM_UNAVAILABLE)) {
        void quote.refetch();
      }
    },
  });

  if (placed) {
    return (
      <section className="container-page max-w-3xl py-16">
        <p className="eyebrow">{t(`fulfillment.${placed.fulfillmentType}`)}</p>
        <h1 className="mt-4 text-4xl sm:text-5xl">{t('order.confirmedTitle')}</h1>
        <p className="text-muted mt-5 text-lg">{t('order.confirmedBody')}</p>
        <div className="mt-8 max-w-sm">
          <ReferenceCode label={t('order.code')} code={placed.code} />
        </div>
        <p className="font-display mt-6 text-2xl tabular-nums">
          {t('cart.total')}: {formatMoney(placed.totalMinor, locale)}
        </p>
        <ButtonLink to={`/order/track?code=${encodeURIComponent(placed.code)}`} className="mt-8">
          {t('order.track')}
        </ButtonLink>
      </section>
    );
  }

  if (lines.length === 0) {
    return (
      <>
        <PageHeader title={t('cart.title')} lead={t('cart.empty')} />
        <div className="container-page">
          <ButtonLink to="/menu">{t('cart.browse')}</ButtonLink>
        </div>
      </>
    );
  }

  const data = quote.data;
  const delivery = fulfillmentType === FulfillmentType.DELIVERY;
  const canOrder =
    data !== undefined &&
    data.acceptingOrders &&
    data.unavailableMenuItemIds.length === 0 &&
    data.minimumOrderShortfallMinor === 0;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const common = {
      items: toOrderLines(lines),
      customer: contact,
      locale,
      acceptPrivacyNotice: privacy as true,
      marketingOptIn: marketing,
      ...(notes.trim() ? { notes } : {}),
    };
    const input: OrderCreateInput = delivery
      ? {
          ...common,
          fulfillmentType: FulfillmentType.DELIVERY,
          deliveryAddress: {
            line1: address.line1,
            district: address.district,
            city: address.city,
            ...(address.line2.trim() ? { line2: address.line2 } : {}),
            ...(address.postalCode.trim() ? { postalCode: address.postalCode } : {}),
            ...(address.directions.trim() ? { directions: address.directions } : {}),
          },
        }
      : { ...common, fulfillmentType: FulfillmentType.PICKUP };
    const parsed = orderCreateSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(zodToFieldErrors(t, parsed.error));
      return;
    }
    setErrors({});
    place.mutate({ input, key: idempotencyKey });
  };

  const addressField = (field: keyof AddressValues) => ({
    value: address[field],
    onChange: (event: { target: { value: string } }) =>
      setAddress({ ...address, [field]: event.target.value }),
    error: errors[`deliveryAddress.${field}`],
  });

  return (
    <>
      <PageHeader title={t('cart.title')} />
      <div className="container-page grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:items-start">
        {/* Lines */}
        <section aria-label={t('cart.title')} className="min-w-0 space-y-6">
          <Segmented
            label={t('cart.fulfillment')}
            value={fulfillmentType}
            onChange={(value) => store.setFulfillmentType(value)}
            options={[
              { value: FulfillmentType.PICKUP, label: t('fulfillment.PICKUP') },
              { value: FulfillmentType.DELIVERY, label: t('fulfillment.DELIVERY') },
            ]}
          />
          <ul className="divide-line border-line divide-y border-y">
            {lines.map((line) => {
              const key = lineKey(line);
              const priced = pricedByKey.get(key);
              const unavailable = data?.unavailableMenuItemIds.includes(line.menuItemId) ?? false;
              return (
                <li key={key} className="grid gap-3 py-5 sm:grid-cols-[1fr_auto] sm:items-start">
                  <div className="min-w-0">
                    <p className="font-display break-words text-xl">
                      {priced?.name ?? names.get(line.menuItemId) ?? '…'}
                    </p>
                    {unavailable ? (
                      <p className="text-danger text-sm">{t('menu.soldOut')}</p>
                    ) : null}
                    <TextField
                      label={t('cart.note')}
                      optionalLabel={t('common.optional')}
                      placeholder={t('cart.notePlaceholder')}
                      maxLength={ORDER_RULES.lineNoteMaxLength}
                      defaultValue={line.note ?? ''}
                      onBlur={(event) => store.setNote(key, event.target.value)}
                      fieldClassName="mt-3 max-w-sm"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <p className="font-display text-xl tabular-nums">
                      {priced ? formatMoney(priced.lineTotalMinor, locale) : '—'}
                    </p>
                    <div className="flex items-center gap-2">
                      <QuantityStepper
                        value={line.quantity}
                        max={ORDER_RULES.maxQuantityPerLine}
                        decreaseLabel={t('menu.decrease')}
                        increaseLabel={t('menu.increase')}
                        onChange={(next) => store.setQuantity(key, next)}
                      />
                      <Button variant="ghost" size="sm" onClick={() => store.remove(key)}>
                        {t('cart.remove')}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Totals */}
          <div className="border-line bg-surface rounded-2xl border p-5 sm:p-6">
            {quote.isPending ? <LoadingBlock label={t('common.loading')} /> : null}
            {quote.isError ? (
              <Alert
                tone="error"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void quote.refetch()}>
                    {t('common.retry')}
                  </Button>
                }
              >
                {t('cart.quoteError')}
              </Alert>
            ) : null}
            {data ? (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{t('cart.subtotal')}</dt>
                  <dd className="tabular-nums">{formatMoney(data.subtotalMinor, locale)}</dd>
                </div>
                {delivery ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">{t('cart.deliveryFee')}</dt>
                    <dd className="tabular-nums">
                      {data.deliveryFeeMinor === 0
                        ? t('cart.free')
                        : formatMoney(data.deliveryFeeMinor, locale)}
                    </dd>
                  </div>
                ) : null}
                <div className="border-line font-display flex justify-between gap-4 border-t pt-3 text-2xl">
                  <dt>{t('cart.total')}</dt>
                  <dd className="tabular-nums">{formatMoney(data.totalMinor, locale)}</dd>
                </div>
              </dl>
            ) : null}
            {delivery ? (
              <p className="text-muted mt-3 text-xs">
                {t('cart.freeDeliveryHint', {
                  amount: formatMoney(ORDER_RULES.freeDeliveryThresholdMinor, locale),
                })}
              </p>
            ) : null}
            <p className="text-muted mt-1 text-xs">{t('cart.priceNote')}</p>
            <div className="mt-4 space-y-3 empty:hidden">
              {data && data.minimumOrderShortfallMinor > 0 ? (
                <Alert tone="warning">
                  {t('cart.minimumShortfall', {
                    amount: formatMoney(data.minimumOrderShortfallMinor, locale),
                  })}
                </Alert>
              ) : null}
              {data && data.unavailableMenuItemIds.length > 0 ? (
                <Alert
                  tone="warning"
                  action={
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => store.removeItems(data.unavailableMenuItemIds)}
                    >
                      {t('cart.removeUnavailable')}
                    </Button>
                  }
                >
                  {t('cart.unavailable')}
                </Alert>
              ) : null}
              {data && !data.acceptingOrders ? (
                <Alert tone="warning">{t('cart.closedNotice')}</Alert>
              ) : null}
            </div>
          </div>
        </section>

        {/* Checkout */}
        <section aria-labelledby="checkout-title" className="min-w-0">
          <form
            noValidate
            onSubmit={submit}
            className="border-line space-y-5 rounded-2xl border p-5 sm:p-8"
          >
            <h2 id="checkout-title" className="text-2xl">
              {t('cart.details')}
            </h2>
            <fieldset disabled={place.isPending} className="space-y-5">
              <ContactFields
                values={contact}
                onChange={setContact}
                errors={errors}
                prefix="customer"
              />
              {delivery ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label={t('cart.line1')}
                    autoComplete="address-line1"
                    fieldClassName="sm:col-span-2"
                    {...addressField('line1')}
                  />
                  <TextField
                    label={t('cart.line2')}
                    autoComplete="address-line2"
                    fieldClassName="sm:col-span-2"
                    {...addressField('line2')}
                  />
                  <TextField
                    label={t('cart.district')}
                    autoComplete="address-level2"
                    {...addressField('district')}
                  />
                  <TextField
                    label={t('cart.city')}
                    autoComplete="address-level1"
                    {...addressField('city')}
                  />
                  <TextField
                    label={t('cart.postalCode')}
                    autoComplete="postal-code"
                    inputMode="numeric"
                    maxLength={5}
                    optionalLabel={t('common.optional')}
                    {...addressField('postalCode')}
                  />
                  <TextArea
                    label={t('cart.directions')}
                    optionalLabel={t('common.optional')}
                    maxLength={200}
                    fieldClassName="sm:col-span-2"
                    value={address.directions}
                    onChange={(event) => setAddress({ ...address, directions: event.target.value })}
                    error={errors['deliveryAddress.directions']}
                  />
                </div>
              ) : null}
              <TextArea
                label={t('cart.notes')}
                optionalLabel={t('common.optional')}
                maxLength={ORDER_RULES.orderNoteMaxLength}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                error={errors['notes']}
              />
              <ConsentFields
                privacy={privacy}
                marketing={marketing}
                onPrivacy={setPrivacy}
                onMarketing={setMarketing}
                errors={errors}
              />
              {place.isError && !isApiError(place.error, ErrorCode.VALIDATION_FAILED) ? (
                <Alert tone="error">{describeError(t, place.error)}</Alert>
              ) : null}
              <Button
                type="submit"
                size="lg"
                className="w-full"
                busy={place.isPending}
                disabled={!canOrder}
              >
                {place.isPending
                  ? t('cart.placing')
                  : t('cart.placeOrder', {
                      total: data ? formatMoney(data.totalMinor, locale) : '—',
                    })}
              </Button>
              <p className="text-muted text-center text-xs">{t('cart.paymentNote')}</p>
            </fieldset>
          </form>
        </section>
      </div>
    </>
  );
}
