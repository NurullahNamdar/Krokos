import {
  OrderStatus,
  RESTAURANT_TIME_ZONE,
  ReservationStatus,
  SEATING_AREA_PRIORITY,
  getNextOrderStatuses,
  getNextReservationStatuses,
  toZonedDateTime,
  type OrderAdmin,
  type OrderListQuery,
  type ReservationAdmin,
  type ReservationListQuery,
  type SeatingArea,
} from '@krokos/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Alert, Badge, Button, LoadingBlock, SelectField, TextField } from '../components/ui';
import { adminApi } from '../lib/api';
import { describeError } from '../lib/errors';
import { formatDate, formatDateTime, formatMoney } from '../lib/format';
import { useAdminMutation, useAdminOrders, useAdminReservations } from '../lib/queries';
import { useLocale } from '../lib/use-locale';
import { AdminPageTitle } from './AdminShell';

const todayInIstanbul = (): string => toZonedDateTime(new Date(), RESTAURANT_TIME_ZONE).date;
const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
];

/* ------------------------------------------------------------ helpers */

function Pager({
  page,
  pages,
  onChange,
}: {
  readonly page: number;
  readonly pages: number;
  readonly onChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  if (pages <= 1) {
    return null;
  }
  return (
    <div className="mt-6 flex items-center gap-3 text-sm">
      <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ← {t('admin.previous')}
      </Button>
      <span className="text-muted">{t('admin.pageOf', { page, pages })}</span>
      <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        {t('admin.next')} →
      </Button>
    </div>
  );
}

/** Status buttons for the allowed next steps; cancelling asks for a reason first. */
function StatusActions<S extends string>({
  next,
  label,
  onMove,
  busy,
  cancelled,
}: {
  readonly next: readonly S[];
  readonly label: (status: S) => string;
  readonly onMove: (status: S, reason?: string) => void;
  readonly busy: boolean;
  readonly cancelled: S;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState<string | null>(null);
  if (next.length === 0) {
    return null;
  }
  if (reason !== null) {
    return (
      <div className="flex flex-wrap items-end gap-2">
        <TextField
          label={t('admin.reasonPrompt')}
          value={reason}
          maxLength={300}
          onChange={(event) => setReason(event.target.value)}
          fieldClassName="min-w-48 flex-1"
        />
        <Button
          size="sm"
          variant="danger"
          busy={busy}
          disabled={!reason.trim()}
          onClick={() => onMove(cancelled, reason)}
        >
          {t('admin.confirm')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setReason(null)}>
          {t('common.cancel')}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {next.map((status) =>
        status === cancelled ? (
          <Button
            key={status}
            size="sm"
            variant="danger"
            disabled={busy}
            onClick={() => setReason('')}
          >
            {t('admin.cancelAction')}
          </Button>
        ) : (
          <Button
            key={status}
            size="sm"
            variant="secondary"
            busy={busy}
            onClick={() => onMove(status)}
          >
            {t('admin.moveTo', { status: label(status) })}
          </Button>
        ),
      )}
    </div>
  );
}

/* ------------------------------------------------------------- orders */

function OrderCard({ order }: { readonly order: OrderAdmin }) {
  const { t } = useTranslation();
  const { locale, tag } = useLocale();
  const update = useAdminMutation((input: { status: OrderStatus; reason?: string }) =>
    adminApi.updateOrderStatus(order.id, {
      status: input.status,
      ...(input.reason ? { cancellationReason: input.reason } : {}),
    }),
  );
  return (
    <article className="border-line bg-surface rounded-2xl border p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xl tracking-[0.08em]">{order.code}</span>
          <Badge tone={order.fulfillmentType === 'DELIVERY' ? 'aegean' : 'neutral'}>
            {t(`fulfillment.${order.fulfillmentType}`)}
          </Badge>
          <Badge tone={order.status === 'CANCELLED' ? 'fresco' : 'saffron'}>
            {t(`orderStatus.${order.status}`)}
          </Badge>
        </div>
        <span className="text-muted text-xs">
          {formatDateTime(order.createdAt, tag, RESTAURANT_TIME_ZONE)}
        </span>
      </header>
      <div className="mt-4 grid gap-4 text-sm md:grid-cols-2">
        <ul className="space-y-1">
          {order.items.map((item) => (
            <li key={`${item.menuItemId}-${item.note ?? ''}`}>
              <span className="font-semibold tabular-nums">{item.quantity}×</span> {item.name}
              {item.note ? <span className="text-muted"> — {item.note}</span> : null}
            </li>
          ))}
          <li className="pt-2 font-semibold tabular-nums">
            {formatMoney(order.totalMinor, locale)}
          </li>
        </ul>
        <div className="text-muted min-w-0 space-y-1">
          <p className="text-ink">{order.customerName}</p>
          <p>
            <a href={`tel:${order.customerPhone}`} className="hover:text-ink">
              {order.customerPhone}
            </a>
          </p>
          {order.deliveryAddress ? (
            <p className="break-words">
              {order.deliveryAddress.line1}
              {order.deliveryAddress.line2 ? `, ${order.deliveryAddress.line2}` : ''},{' '}
              {order.deliveryAddress.district} / {order.deliveryAddress.city}
              {order.deliveryAddress.directions ? ` — ${order.deliveryAddress.directions}` : ''}
            </p>
          ) : null}
          {order.notes ? <p className="text-ink">“{order.notes}”</p> : null}
          {order.cancellationReason ? (
            <p className="text-danger">{order.cancellationReason}</p>
          ) : null}
        </div>
      </div>
      <div className="border-line mt-4 border-t pt-4">
        <StatusActions
          next={getNextOrderStatuses(order.status, order.fulfillmentType)}
          label={(status) => t(`orderStatus.${status}`)}
          cancelled={OrderStatus.CANCELLED}
          busy={update.isPending}
          onMove={(status, reason) => update.mutate(reason ? { status, reason } : { status })}
        />
        {update.isError ? (
          <Alert tone="error" className="mt-3">
            {describeError(t, update.error)}
          </Alert>
        ) : null}
      </div>
    </article>
  );
}

export function AdminOrdersPage() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [page, setPage] = useState(1);
  const query: Partial<OrderListQuery> = { page, pageSize: 20, ...(status ? { status } : {}) };
  const orders = useAdminOrders(query);

  return (
    <>
      <AdminPageTitle title={t('admin.orders')}>
        <SelectField
          label={t('admin.status')}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as OrderStatus | '');
            setPage(1);
          }}
          fieldClassName="w-48"
        >
          <option value="">{t('common.all')}</option>
          {Object.values(OrderStatus).map((value) => (
            <option key={value} value={value}>
              {t(`orderStatus.${value}`)}
            </option>
          ))}
        </SelectField>
      </AdminPageTitle>
      {orders.isPending ? <LoadingBlock label={t('common.loading')} /> : null}
      {orders.isError ? <Alert tone="error">{describeError(t, orders.error)}</Alert> : null}
      {orders.data?.items.length === 0 ? (
        <p className="text-muted">{t('admin.nothingYet')}</p>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-2">
        {orders.data?.items.map((order) => (
          <OrderCard key={order.id} order={order} />
        ))}
      </div>
      <Pager page={page} pages={orders.data?.meta.totalPages ?? 0} onChange={setPage} />
    </>
  );
}

/* ------------------------------------------------------- reservations */

function ReservationRow({ reservation }: { readonly reservation: ReservationAdmin }) {
  const { t } = useTranslation();
  const update = useAdminMutation((patch: Parameters<typeof adminApi.updateReservation>[1]) =>
    adminApi.updateReservation(reservation.id, patch),
  );
  return (
    <article className="border-line bg-surface grid gap-4 rounded-2xl border p-5 md:grid-cols-[6rem_1fr_auto]">
      <div>
        <p className="font-display text-3xl tabular-nums">{reservation.time}</p>
        <p className="text-muted text-xs">
          {t('reservation.people', { count: reservation.partySize })}
        </p>
      </div>
      <div className="min-w-0 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{reservation.guestName}</span>
          <Badge
            tone={
              reservation.status === 'CANCELLED' || reservation.status === 'NO_SHOW'
                ? 'fresco'
                : 'saffron'
            }
          >
            {t(`reservationStatus.${reservation.status}`)}
          </Badge>
          <span className="text-muted font-mono text-xs">{reservation.code}</span>
        </div>
        <p className="text-muted">
          <a href={`tel:${reservation.guestPhone}`} className="hover:text-ink">
            {reservation.guestPhone}
          </a>{' '}
          · <span className="break-all">{reservation.guestEmail}</span>
        </p>
        {reservation.specialRequests ? <p>“{reservation.specialRequests}”</p> : null}
        {reservation.cancellationReason ? (
          <p className="text-danger">{reservation.cancellationReason}</p>
        ) : null}
        <div className="pt-2">
          <StatusActions
            next={getNextReservationStatuses(reservation.status)}
            label={(status) => t(`reservationStatus.${status}`)}
            cancelled={ReservationStatus.CANCELLED}
            busy={update.isPending}
            onMove={(status, reason) =>
              update.mutate(reason ? { status, cancellationReason: reason } : { status })
            }
          />
        </div>
        {update.isError ? <Alert tone="error">{describeError(t, update.error)}</Alert> : null}
      </div>
      <SelectField
        label={t('admin.area')}
        value={reservation.seatingArea ?? ''}
        disabled={update.isPending}
        onChange={(event) =>
          update.mutate({ seatingArea: (event.target.value || null) as SeatingArea | null })
        }
        fieldClassName="md:w-36"
      >
        <option value="">—</option>
        {SEATING_AREA_PRIORITY.map((area) => (
          <option key={area} value={area}>
            {t(`seating.${area}`)}
          </option>
        ))}
      </SelectField>
    </article>
  );
}

export function AdminReservationsPage() {
  const { t } = useTranslation();
  const { tag } = useLocale();
  const [date, setDate] = useState(todayInIstanbul);
  const [page, setPage] = useState(1);
  const query: Partial<ReservationListQuery> = { from: date, to: date, page, pageSize: 50 };
  const reservations = useAdminReservations(query);
  const items = reservations.data?.items ?? [];
  const covers = items
    .filter((item) => item.status !== 'CANCELLED' && item.status !== 'NO_SHOW')
    .reduce((sum, item) => sum + item.partySize, 0);

  return (
    <>
      <AdminPageTitle title={t('admin.reservations')}>
        <TextField
          label={t('reservation.date')}
          type="date"
          value={date}
          onChange={(event) => {
            if (event.target.value) {
              setDate(event.target.value);
              setPage(1);
            }
          }}
          fieldClassName="w-48"
        />
      </AdminPageTitle>
      <p className="text-muted mb-6 text-sm capitalize">
        {formatDate(date, tag)} · {t('admin.covers')}:{' '}
        <span className="text-ink font-semibold">{covers}</span>
      </p>
      {reservations.isPending ? <LoadingBlock label={t('common.loading')} /> : null}
      {reservations.isError ? (
        <Alert tone="error">{describeError(t, reservations.error)}</Alert>
      ) : null}
      {reservations.isSuccess && items.length === 0 ? (
        <p className="text-muted">{t('admin.nothingYet')}</p>
      ) : null}
      <div className="space-y-3">
        {items.map((reservation) => (
          <ReservationRow key={reservation.id} reservation={reservation} />
        ))}
      </div>
      <Pager page={page} pages={reservations.data?.meta.totalPages ?? 0} onChange={setPage} />
    </>
  );
}

/* ---------------------------------------------------------- dashboard */

export function AdminDashboardPage() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const today = todayInIstanbul();
  const reservations = useAdminReservations({ from: today, to: today, page: 1, pageSize: 100 });
  const orders = useAdminOrders({ page: 1, pageSize: 50 });

  const todays = (reservations.data?.items ?? []).filter(
    (r) => r.status !== 'CANCELLED' && r.status !== 'NO_SHOW',
  );
  const active = (orders.data?.items ?? []).filter((order) =>
    ACTIVE_ORDER_STATUSES.includes(order.status),
  );
  const stats = [
    { label: t('admin.todayReservations'), value: String(todays.length) },
    { label: t('admin.covers'), value: String(todays.reduce((sum, r) => sum + r.partySize, 0)) },
    { label: t('admin.activeOrders'), value: String(active.length) },
  ];

  return (
    <>
      <AdminPageTitle title={t('admin.dashboard')} />
      <dl className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="border-line bg-surface rounded-2xl border p-5">
            <dt className="text-muted text-sm">{stat.label}</dt>
            <dd className="font-display mt-2 text-5xl tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>
      {reservations.isError || orders.isError ? (
        <Alert tone="error" className="mt-6">
          {describeError(t, reservations.error ?? orders.error)}
        </Alert>
      ) : null}
      <div className="mt-10 grid gap-10 xl:grid-cols-2">
        {/* min-w-0: grid items default to min-width:auto, which lets truncated names widen the page. */}
        <section className="min-w-0">
          <h2 className="text-2xl">{t('admin.todayReservations')}</h2>
          <ul className="divide-line border-line mt-4 divide-y border-y text-sm">
            {todays.length === 0 ? (
              <li className="text-muted py-4">{t('admin.nothingYet')}</li>
            ) : null}
            {todays.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                <span className="w-14 font-semibold tabular-nums">{r.time}</span>
                <span className="min-w-0 flex-1 truncate">{r.guestName}</span>
                <span className="text-muted">
                  {t('reservation.people', { count: r.partySize })}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="min-w-0">
          <h2 className="text-2xl">{t('admin.activeOrders')}</h2>
          <ul className="divide-line border-line mt-4 divide-y border-y text-sm">
            {active.length === 0 ? (
              <li className="text-muted py-4">{t('admin.nothingYet')}</li>
            ) : null}
            {active.map((order) => (
              <li key={order.id} className="flex items-center justify-between gap-3 py-3">
                <span className="font-mono text-xs">{order.code}</span>
                <span className="min-w-0 flex-1 truncate">{order.customerName}</span>
                <span className="text-muted">{t(`orderStatus.${order.status}`)}</span>
                <span className="tabular-nums">{formatMoney(order.totalMinor, locale)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
