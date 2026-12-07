import { ORDER_RULES, type MenuItem } from '@krokos/shared';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useCart } from '../lib/cart-context';
import { lineKey } from '../lib/cart-store';
import type { FieldErrors } from '../lib/errors';
import { formatMoney } from '../lib/format';
import { splitIngredients } from '../lib/ingredients';
import { useLocale } from '../lib/use-locale';
import { CrocusMark } from './brand';
import { cn } from './classes';
import { Badge, Button, Checkbox, QuantityStepper, TextField } from './ui';

/* --------------------------------------------------------------- menu */

/**
 * 4:3 dish photo. Falls back to the crocus mark when the dish has no photo or
 * the file fails to load, so a card never shows a broken-image icon.
 */
export function DishPhoto({
  src,
  alt,
  className,
  sizes = '(min-width: 1024px) 30vw, (min-width: 768px) 45vw, 100vw',
  framed = true,
}: {
  readonly src: string | null;
  readonly alt: string;
  readonly className?: string;
  readonly sizes?: string;
  /** Rounded corners and a hairline border; off when the photo fills a container edge to edge. */
  readonly framed?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={cn(
        'bg-surface relative aspect-[4/3] overflow-hidden',
        framed && 'border-line rounded-2xl border',
        className,
      )}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          width={960}
          height={720}
          sizes={sizes}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="size-full object-cover transition duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      ) : (
        <div className="grid size-full place-items-center" role="img" aria-label={alt}>
          <CrocusMark className="text-saffron-ink/40 size-16" />
        </div>
      )}
    </div>
  );
}

/** Add-to-cart button, or the quantity stepper once the dish is in the cart. */
function MenuItemCartControls({ item }: { readonly item: MenuItem }) {
  const { t } = useTranslation();
  const { lines, store } = useCart();
  const plainLine = lines.find((line) => line.menuItemId === item.id && line.note === undefined);

  if (!item.isAvailable) {
    return <Badge tone="fresco">{t('menu.soldOut')}</Badge>;
  }
  if (plainLine) {
    return (
      <>
        <QuantityStepper
          value={plainLine.quantity}
          max={ORDER_RULES.maxQuantityPerLine}
          decreaseLabel={`${t('menu.decrease')} — ${item.name}`}
          increaseLabel={`${t('menu.increase')} — ${item.name}`}
          onChange={(next) => store.setQuantity(lineKey(plainLine), next)}
        />
        <Link
          to="/cart"
          className="text-saffron-ink text-sm font-medium underline-offset-4 hover:underline"
        >
          {t('menu.inCart')}
        </Link>
      </>
    );
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => store.add(item.id)}
      aria-label={`${t('menu.add')} — ${item.name}`}
    >
      {t('menu.add')}
    </Button>
  );
}

function DishBadges({ item }: { readonly item: MenuItem }) {
  const { t } = useTranslation();
  if (!item.isSignature && item.dietaryTags.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {item.isSignature ? <Badge tone="saffron">{t('menu.signature')}</Badge> : null}
      {item.dietaryTags.map((tag) => (
        <Badge key={tag} tone={tag === 'SPICY' ? 'fresco' : 'neutral'}>
          {t(`dietary.${tag}`)}
        </Badge>
      ))}
    </div>
  );
}

function AllergenLine({ item }: { readonly item: MenuItem }) {
  const { t } = useTranslation();
  return (
    <p className="text-muted text-xs">
      <span className="font-semibold">{t('menu.allergens')}:</span>{' '}
      {item.allergens.length > 0
        ? item.allergens.map((a) => t(`allergen.${a}`)).join(', ')
        : t('menu.noAllergens')}
    </p>
  );
}

export function MenuItemCard({ item }: { readonly item: MenuItem }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <article className="group flex min-w-0 flex-col gap-3">
      <button
        type="button"
        onClick={() => setDetailsOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${t('dish.openDetails')} — ${item.name}`}
        className="focus-visible:outline-focus relative mb-1 block w-full cursor-zoom-in rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-4"
      >
        <DishPhoto src={item.imageUrl} alt="" />
        <span
          aria-hidden="true"
          className="bg-canvas/90 text-ink group-hover:bg-ink group-hover:text-canvas absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shadow-sm backdrop-blur transition"
        >
          <InfoIcon />
          {t('dish.openDetails')}
        </span>
      </button>
      <div className="flex min-w-0 items-start justify-between gap-4">
        <h3 className="min-w-0 break-words text-2xl leading-snug">{item.name}</h3>
        <p className="font-display text-saffron-ink shrink-0 pt-1 text-xl tabular-nums">
          {formatMoney(item.priceMinor, locale)}
        </p>
      </div>
      <p className="text-muted text-sm leading-relaxed">{item.description}</p>
      <DishBadges item={item} />
      <AllergenLine item={item} />
      <div className="mt-1 flex items-center gap-3">
        <MenuItemCartControls item={item} />
      </div>
      {detailsOpen ? <DishDialog item={item} onClose={() => setDetailsOpen(false)} /> : null}
    </article>
  );
}

function InfoIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 7.25v4M8 4.75v.01" strokeLinecap="round" />
    </svg>
  );
}

/* -------------------------------------------------------- dish dialog */

const MACROS = [
  { key: 'proteinG', kcalPerGram: 4, bar: 'bg-aegean' },
  { key: 'carbsG', kcalPerGram: 4, bar: 'bg-saffron' },
  { key: 'fatG', kcalPerGram: 9, bar: 'bg-fresco' },
] as const;

/**
 * Dish details in a native modal <dialog>: focus stays inside, Esc and a click
 * on the backdrop close it, and focus returns to the photo button afterwards.
 */
export function DishDialog({
  item,
  onClose,
}: {
  readonly item: MenuItem;
  readonly onClose: () => void;
}) {
  const { t } = useTranslation();
  const { locale, tag } = useLocale();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const number = new Intl.NumberFormat(tag);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return undefined;
    }
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    const root = document.documentElement;
    root.classList.add('overflow-hidden');
    return () => {
      root.classList.remove('overflow-hidden');
    };
  }, []);

  const { portion, nutrition, ingredients } = item;
  const macroKcal = nutrition
    ? MACROS.reduce((sum, macro) => sum + nutrition[macro.key] * macro.kcalPerGram, 0)
    : 0;
  const hasDetails = portion !== null || nutrition !== null || ingredients !== null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A click on the dialog element itself (not its content) is the backdrop.
        if (event.target === event.currentTarget) {
          event.currentTarget.close();
        }
      }}
      className="bg-canvas text-ink border-line m-auto max-h-[92dvh] w-[min(64rem,calc(100vw-1.5rem))] max-w-none overflow-hidden rounded-3xl border p-0 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="grid max-h-[92dvh] overflow-y-auto md:grid-cols-[1.05fr_1fr] md:overflow-hidden">
        <div className="relative md:h-full">
          <DishPhoto
            src={item.imageUrl}
            alt={item.name}
            sizes="(min-width: 768px) 50vw, 100vw"
            framed={false}
            className="md:aspect-auto md:h-full"
          />
          <form method="dialog" className="absolute right-3 top-3">
            <button
              type="submit"
              aria-label={t('common.close')}
              className="bg-canvas/90 text-ink hover:bg-ink hover:text-canvas focus-visible:outline-focus grid size-10 place-items-center rounded-full shadow backdrop-blur transition focus-visible:outline-2"
            >
              <svg viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="1.75">
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" strokeLinecap="round" />
              </svg>
            </button>
          </form>
        </div>

        <div className="flex min-w-0 flex-col gap-5 p-6 sm:p-8 md:max-h-[92dvh] md:overflow-y-auto">
          <div>
            <div className="flex items-start justify-between gap-4">
              <h2 id={titleId} className="min-w-0 break-words text-3xl leading-tight sm:text-4xl">
                {item.name}
              </h2>
              <p className="font-display text-saffron-ink shrink-0 pt-1 text-2xl tabular-nums">
                {formatMoney(item.priceMinor, locale)}
              </p>
            </div>
            <p className="text-muted mt-3 leading-relaxed">{item.description}</p>
          </div>
          <DishBadges item={item} />

          {portion || nutrition ? (
            <dl className="grid grid-cols-2 gap-3">
              {portion ? (
                <div className="border-line bg-surface rounded-2xl border p-4">
                  <dt className="eyebrow text-[0.65rem]">{t('dish.portion')}</dt>
                  <dd className="font-display mt-1 text-3xl tabular-nums">
                    {number.format(portion.amount)}
                    <span className="text-muted ml-1 text-lg">
                      {t(`dish.unit.${portion.unit}`)}
                    </span>
                  </dd>
                </div>
              ) : null}
              {nutrition ? (
                <div className="border-line bg-surface rounded-2xl border p-4">
                  <dt className="eyebrow text-[0.65rem]">{t('dish.kcal')}</dt>
                  <dd className="font-display mt-1 text-3xl tabular-nums">
                    {number.format(nutrition.kcal)}
                    <span className="text-muted ml-1 text-lg">kcal</span>
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {nutrition ? (
            <section aria-labelledby={`${titleId}-nutrition`}>
              <h3 id={`${titleId}-nutrition`} className="mb-3 text-sm font-semibold">
                {t('dish.nutrition')}
              </h3>
              {macroKcal > 0 ? (
                <div
                  aria-hidden="true"
                  className="bg-line mb-3 flex h-2 overflow-hidden rounded-full"
                >
                  {MACROS.map((macro) => (
                    <span
                      key={macro.key}
                      className={macro.bar}
                      style={{
                        width: `${String((nutrition[macro.key] * macro.kcalPerGram * 100) / macroKcal)}%`,
                      }}
                    />
                  ))}
                </div>
              ) : null}
              <dl className="grid gap-2 text-sm sm:grid-cols-3 sm:gap-3">
                {MACROS.map((macro) => (
                  <div key={macro.key} className="flex min-w-0 items-center gap-2 sm:items-start">
                    <span
                      aria-hidden="true"
                      className={cn('size-2 shrink-0 rounded-full sm:mt-1.5', macro.bar)}
                    />
                    <div className="flex min-w-0 flex-1 items-baseline justify-between gap-3 sm:block">
                      <dt className="text-muted min-w-0 break-words">{t(`dish.${macro.key}`)}</dt>
                      <dd className="font-semibold tabular-nums">
                        {number.format(nutrition[macro.key])} g
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {ingredients ? (
            <section aria-labelledby={`${titleId}-ingredients`}>
              <h3 id={`${titleId}-ingredients`} className="mb-3 text-sm font-semibold">
                {t('dish.ingredients')}
              </h3>
              <ul className="flex flex-wrap gap-2">
                {splitIngredients(ingredients).map((entry) => (
                  <li
                    key={entry}
                    className="border-line rounded-full border px-3 py-1 text-sm leading-snug"
                  >
                    {entry}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <AllergenLine item={item} />

          {!hasDetails ? <p className="text-muted text-sm">{t('dish.noDetails')}</p> : null}

          <div className="border-line mt-auto flex flex-wrap items-center gap-3 border-t pt-5">
            <MenuItemCartControls item={item} />
          </div>
          {nutrition ? (
            <p className="text-muted text-xs leading-relaxed">{t('dish.approximate')}</p>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}

/* ---------------------------------------------------------- contacts */

export interface ContactValues {
  fullName: string;
  email: string;
  phone: string;
}

export function ContactFields({
  values,
  onChange,
  errors,
  prefix,
}: {
  readonly values: ContactValues;
  readonly onChange: (values: ContactValues) => void;
  readonly errors: FieldErrors;
  /** Error path prefix: "guest" or "customer". */
  readonly prefix: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label={t('contact.fullName')}
        autoComplete="name"
        required
        value={values.fullName}
        onChange={(event) => onChange({ ...values, fullName: event.target.value })}
        error={errors[`${prefix}.fullName`]}
        fieldClassName="sm:col-span-2"
      />
      <TextField
        label={t('contact.email')}
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        value={values.email}
        onChange={(event) => onChange({ ...values, email: event.target.value })}
        error={errors[`${prefix}.email`]}
      />
      <TextField
        label={t('contact.phone')}
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        required
        value={values.phone}
        hint={t('contact.phoneHint')}
        onChange={(event) => onChange({ ...values, phone: event.target.value })}
        error={errors[`${prefix}.phone`]}
      />
    </div>
  );
}

export function ConsentFields({
  privacy,
  marketing,
  onPrivacy,
  onMarketing,
  errors,
}: {
  readonly privacy: boolean;
  readonly marketing: boolean;
  readonly onPrivacy: (value: boolean) => void;
  readonly onMarketing: (value: boolean) => void;
  readonly errors: FieldErrors;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <Checkbox
        checked={privacy}
        onChange={(event) => onPrivacy(event.target.checked)}
        error={errors['acceptPrivacyNotice']}
        label={
          <>
            {t('consent.privacyBefore')}
            <Link
              to="/privacy"
              target="_blank"
              className="font-semibold underline underline-offset-2"
            >
              {t('consent.privacyLink')}
            </Link>
            {t('consent.privacyAfter')}
          </>
        }
      />
      <Checkbox
        checked={marketing}
        onChange={(event) => onMarketing(event.target.checked)}
        label={t('consent.marketing')}
      />
    </div>
  );
}

/** Code shown large and copy-friendly (reservation / order references). */
export function ReferenceCode({ label, code }: { readonly label: string; readonly code: string }) {
  return (
    <div className="border-saffron/70 bg-saffron/8 rounded-xl border border-dashed px-5 py-4">
      <p className="eyebrow">{label}</p>
      <p className="font-display mt-1 select-all text-3xl tracking-[0.12em]">{code}</p>
    </div>
  );
}
