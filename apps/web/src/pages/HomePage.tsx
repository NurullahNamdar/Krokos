import { OPENING_HOURS, type Weekday } from '@krokos/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { CrocusMark, FrescoDivider } from '../components/brand';
import { ButtonLink } from '../components/ui';
import { DishPhoto } from '../components/shared-parts';
import { formatMoney, weekdayName } from '../lib/format';
import { useMenu } from '../lib/queries';
import { useLocale } from '../lib/use-locale';

const WEEK: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export function HomePage() {
  const { t } = useTranslation();
  const { locale, tag } = useLocale();
  const menu = useMenu(locale);
  const signatures = (menu.data?.categories ?? []).flatMap((category) =>
    category.items.filter((item) => item.isSignature),
  );

  return (
    <>
      {/* Hero */}
      <section className="border-line relative overflow-hidden border-b">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_80%_10%,color-mix(in_oklab,var(--color-saffron)_22%,transparent),transparent_55%),radial-gradient(ellipse_at_0%_100%,color-mix(in_oklab,var(--color-fresco)_14%,transparent),transparent_50%)]"
        />
        <div className="container-page relative grid gap-12 py-20 sm:py-28 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div className="animate-fade-up">
            <p className="eyebrow">{t('home.eyebrow')}</p>
            <h1 className="font-display mt-6 text-[clamp(3.5rem,14vw,9rem)] leading-[0.9] tracking-[0.06em]">
              KROKOS
            </h1>
            <p className="font-display text-muted mt-3 text-2xl italic sm:text-3xl">
              {t('home.greek')}
            </p>
            <p className="text-ink/85 mt-8 max-w-xl text-lg leading-relaxed">{t('home.lead')}</p>
            <div className="mt-10 flex flex-wrap gap-3">
              <ButtonLink to="/reservation" size="lg">
                {t('home.reserve')}
              </ButtonLink>
              <ButtonLink to="/menu" size="lg" variant="secondary">
                {t('home.viewMenu')}
              </ButtonLink>
            </div>
          </div>
          <div className="hidden justify-end lg:flex">
            <CrocusMark className="text-saffron-ink/80 size-72" />
          </div>
        </div>
      </section>

      {/* Story */}
      <section className="container-page grid gap-10 py-20 md:grid-cols-[1fr_1.2fr] md:gap-16 md:py-28">
        <div>
          <p className="eyebrow">{t('home.storyEyebrow')}</p>
          <h2 className="mt-4 text-4xl leading-tight sm:text-5xl">{t('home.storyTitle')}</h2>
        </div>
        <div className="text-ink/85 space-y-5 text-base leading-relaxed sm:text-lg">
          <p>{t('home.storyP1')}</p>
          <p>{t('home.storyP2')}</p>
          <p className="font-display text-saffron-ink text-2xl italic">{t('home.storyP3')}</p>
        </div>
      </section>

      <FrescoDivider className="container-page" />

      {/* Signatures */}
      <section className="container-page py-20 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="eyebrow">{t('home.signaturesEyebrow')}</p>
            <h2 className="mt-4 text-4xl sm:text-5xl">{t('home.signaturesTitle')}</h2>
          </div>
          <Link
            to="/menu"
            className="text-saffron-ink text-sm font-semibold underline-offset-4 hover:underline"
          >
            {t('home.viewMenu')} →
          </Link>
        </div>
        <ol className="mt-12 grid gap-x-10 gap-y-2 md:grid-cols-2">
          {signatures.map((item, index) => (
            <li key={item.id} className="border-line flex min-w-0 items-center gap-4 border-t py-5">
              <DishPhoto
                src={item.imageUrl}
                alt=""
                sizes="112px"
                className="w-24 shrink-0 sm:w-28"
              />
              <span className="font-display text-muted self-start pt-1 text-lg tabular-nums">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display break-words text-2xl">{item.name}</p>
                <p className="text-muted mt-1 line-clamp-2 text-sm">{item.description}</p>
              </div>
              <span className="font-display text-saffron-ink shrink-0 text-xl tabular-nums">
                {formatMoney(item.priceMinor, locale)}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Visit */}
      <section className="border-line bg-surface border-y">
        <div className="container-page grid gap-10 py-20 md:grid-cols-2 md:items-center">
          <div>
            <p className="eyebrow">{t('home.visitEyebrow')}</p>
            <h2 className="mt-4 text-4xl sm:text-5xl">{t('home.visitTitle')}</h2>
            <ButtonLink to="/visit" variant="secondary" className="mt-8">
              {t('home.visitCta')}
            </ButtonLink>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {WEEK.map((day) => {
              const hours = OPENING_HOURS[day];
              return (
                <div key={day} className="contents">
                  <dt className="text-muted capitalize">{weekdayName(day, tag)}</dt>
                  <dd className="tabular-nums">
                    {hours ? `${hours.open} – ${hours.close}` : t('visit.closed')}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </section>
    </>
  );
}
