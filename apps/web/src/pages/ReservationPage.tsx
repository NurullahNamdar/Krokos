import {
  ErrorCode,
  OPENING_HOURS,
  RESERVATION_RULES,
  RESTAURANT_TIME_ZONE,
  SEATING_AREA_PRIORITY,
  addDays,
  getWeekday,
  reservationCreateSchema,
  toZonedDateTime,
  type Reservation,
  type ReservationCreateInput,
  type SeatingArea,
} from '@krokos/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type SubmitEvent } from 'react';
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
  SelectField,
  TextArea,
  TextField,
} from '../components/ui';
import { cn } from '../components/classes';
import { publicApi } from '../lib/api';
import { isApiError } from '../lib/api-client';
import {
  describeError,
  issuesToFieldErrors,
  zodToFieldErrors,
  type FieldErrors,
} from '../lib/errors';
import { formatDate } from '../lib/format';
import { queryKeys, useAvailability } from '../lib/queries';
import { useLocale } from '../lib/use-locale';

/** Today in Istanbul, or the next open day. */
function firstBookableDate(): string {
  let date = toZonedDateTime(new Date(), RESTAURANT_TIME_ZONE).date;
  for (let i = 0; i < 7 && OPENING_HOURS[getWeekday(date)] === null; i += 1) {
    date = addDays(date, 1);
  }
  return date;
}

const PARTY_SIZES = Array.from(
  { length: RESERVATION_RULES.maxPartySize - RESERVATION_RULES.minPartySize + 1 },
  (_, index) => RESERVATION_RULES.minPartySize + index,
);

export function ReservationPage() {
  const { t } = useTranslation();
  const { locale, tag } = useLocale();
  const queryClient = useQueryClient();

  const today = useMemo(() => toZonedDateTime(new Date(), RESTAURANT_TIME_ZONE).date, []);
  const [date, setDate] = useState(firstBookableDate);
  const [partySize, setPartySize] = useState(2);
  const [time, setTime] = useState<string | null>(null);
  const [contact, setContact] = useState<ContactValues>({ fullName: '', email: '', phone: '' });
  const [seating, setSeating] = useState<SeatingArea | ''>('');
  const [requests, setRequests] = useState('');
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [confirmed, setConfirmed] = useState<Reservation | null>(null);

  const closedDay = OPENING_HOURS[getWeekday(date)] === null;
  const availability = useAvailability(closedDay ? null : date, partySize);
  const slot = availability.data?.slots.find((candidate) => candidate.time === time);

  const create = useMutation({
    mutationFn: (input: ReservationCreateInput) => publicApi.createReservation(input),
    onSuccess: (reservation) => {
      setConfirmed(reservation);
      window.scrollTo({ top: 0 });
    },
    onError: (error) => {
      if (isApiError(error, ErrorCode.VALIDATION_FAILED)) {
        setErrors(issuesToFieldErrors(t, error.issues));
      }
      if (isApiError(error, ErrorCode.RESERVATION_SLOT_UNAVAILABLE)) {
        setTime(null);
        void queryClient.invalidateQueries({ queryKey: queryKeys.availability(date, partySize) });
      }
    },
  });

  const people = t('reservation.people', { count: partySize });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!time) {
      return;
    }
    const input: ReservationCreateInput = {
      date,
      time,
      partySize,
      guest: contact,
      locale,
      acceptPrivacyNotice: privacy as true,
      marketingOptIn: marketing,
      ...(seating ? { seatingPreference: seating } : {}),
      ...(requests.trim() ? { specialRequests: requests } : {}),
    };
    const parsed = reservationCreateSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(zodToFieldErrors(t, parsed.error));
      return;
    }
    setErrors({});
    create.mutate(input);
  };

  if (confirmed) {
    const isPending = confirmed.status === 'PENDING';
    return (
      <section className="container-page max-w-3xl py-16">
        <p className="eyebrow">{t('reservation.title')}</p>
        <h1 className="mt-4 text-4xl sm:text-5xl">
          {isPending ? t('reservation.pendingTitle') : t('reservation.confirmedTitle')}
        </h1>
        <p className="text-muted mt-5 text-lg">
          {isPending
            ? t('reservation.pendingBody')
            : t('reservation.confirmedBody', {
                date: formatDate(confirmed.date, tag),
                time: confirmed.time,
                people: t('reservation.people', { count: confirmed.partySize }),
                area: confirmed.seatingArea ? t(`seating.${confirmed.seatingArea}`) : '',
              })}
        </p>
        <div className="mt-8 max-w-sm">
          <ReferenceCode label={t('reservation.code')} code={confirmed.code} />
          <p className="text-muted mt-3 text-sm">{t('reservation.codeHint')}</p>
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink to="/reservation/manage">{t('reservation.manage')}</ButtonLink>
          <Button
            variant="secondary"
            onClick={() => {
              setConfirmed(null);
              setTime(null);
            }}
          >
            {t('reservation.another')}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={t('common.tagline')}
        title={t('reservation.title')}
        lead={t('reservation.lead')}
      />
      <div className="container-page grid gap-12 lg:grid-cols-[1fr_1.15fr]">
        {/* Step 1 + 2 */}
        <section aria-labelledby="step-when" className="min-w-0">
          <h2 id="step-when" className="text-2xl">
            1 · {t('reservation.step1')}
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-4">
            <TextField
              label={t('reservation.date')}
              type="date"
              value={date}
              min={today}
              max={addDays(today, RESERVATION_RULES.maxDaysAhead)}
              onChange={(event) => {
                if (event.target.value) {
                  setDate(event.target.value);
                  setTime(null);
                }
              }}
            />
            <SelectField
              label={t('reservation.partySize')}
              value={partySize}
              onChange={(event) => {
                setPartySize(Number(event.target.value));
                setTime(null);
              }}
            >
              {PARTY_SIZES.map((size) => (
                <option key={size} value={size}>
                  {t('reservation.people', { count: size })}
                </option>
              ))}
            </SelectField>
          </div>

          <h2 className="mt-10 text-2xl">2 · {t('reservation.step2')}</h2>
          <p className="text-muted mt-1 text-sm capitalize">{formatDate(date, tag)}</p>
          <div className="mt-5">
            {closedDay ? <Alert tone="warning">{t('reservation.closedDay')}</Alert> : null}
            {!closedDay && availability.isPending ? (
              <LoadingBlock label={t('common.loading')} />
            ) : null}
            {availability.isError ? (
              <Alert tone="error">{describeError(t, availability.error)}</Alert>
            ) : null}
            {availability.data && !availability.data.slots.some((s) => s.available) ? (
              <Alert tone="warning">{t('reservation.noSlots')}</Alert>
            ) : null}
            {availability.data ? (
              <div
                role="radiogroup"
                aria-label={t('reservation.pickTime')}
                className="xs:grid-cols-4 grid grid-cols-3 gap-2 sm:grid-cols-5"
              >
                {availability.data.slots.map((candidate) => (
                  <button
                    key={candidate.time}
                    type="button"
                    role="radio"
                    aria-checked={candidate.time === time}
                    disabled={!candidate.available}
                    onClick={() => setTime(candidate.time)}
                    className={cn(
                      'rounded-lg border py-2.5 text-sm font-semibold tabular-nums transition',
                      candidate.time === time
                        ? 'border-ink bg-ink text-canvas'
                        : 'border-line bg-surface hover:border-ink disabled:text-muted/50 disabled:cursor-not-allowed disabled:border-transparent disabled:bg-transparent disabled:line-through',
                    )}
                  >
                    {candidate.time}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        {/* Step 3 */}
        <section aria-labelledby="step-details" className="min-w-0">
          <form
            noValidate
            onSubmit={submit}
            className={cn(
              'border-line bg-surface rounded-2xl border p-5 sm:p-8',
              !time && 'opacity-60',
            )}
            aria-disabled={!time}
          >
            <h2 id="step-details" className="text-2xl">
              3 · {t('reservation.step3')}
            </h2>
            {time ? (
              <p className="text-saffron-ink mt-2 text-sm">
                {t('reservation.selected', { date: formatDate(date, tag, false), time, people })}
              </p>
            ) : (
              <p className="text-muted mt-2 text-sm">{t('reservation.pickTime')}</p>
            )}
            <fieldset disabled={!time || create.isPending} className="mt-6 space-y-5">
              <ContactFields
                values={contact}
                onChange={setContact}
                errors={errors}
                prefix="guest"
              />
              <SelectField
                label={t('reservation.seatingPreference')}
                value={seating}
                onChange={(event) => setSeating(event.target.value as SeatingArea | '')}
              >
                <option value="">{t('seating.any')}</option>
                {SEATING_AREA_PRIORITY.map((area) => (
                  <option
                    key={area}
                    value={area}
                    disabled={slot ? !slot.seatingAreas.includes(area) : false}
                  >
                    {t(`seating.${area}`)}
                  </option>
                ))}
              </SelectField>
              <TextArea
                label={t('reservation.specialRequests')}
                optionalLabel={t('common.optional')}
                placeholder={t('reservation.specialRequestsHint')}
                maxLength={500}
                value={requests}
                onChange={(event) => setRequests(event.target.value)}
                error={errors['specialRequests']}
              />
              <ConsentFields
                privacy={privacy}
                marketing={marketing}
                onPrivacy={setPrivacy}
                onMarketing={setMarketing}
                errors={errors}
              />
              {create.isError && !isApiError(create.error, ErrorCode.VALIDATION_FAILED) ? (
                <Alert tone="error">{describeError(t, create.error)}</Alert>
              ) : null}
              <Button type="submit" size="lg" busy={create.isPending} className="w-full">
                {create.isPending ? t('reservation.submitting') : t('reservation.submit')}
              </Button>
            </fieldset>
          </form>
        </section>
      </div>
    </>
  );
}
