import { OPENING_HOURS, type Weekday } from '@krokos/shared';
import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, useRouteError } from 'react-router';

import { CrocusMark } from '../components/brand';
import { ButtonLink, PageHeader } from '../components/ui';
import { SITE } from '../config/site';
import { weekdayName } from '../lib/format';
import { useLocale } from '../lib/use-locale';

const WEEK: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export function VisitPage() {
  const { t } = useTranslation();
  const { tag } = useLocale();
  return (
    <>
      <PageHeader eyebrow={t('common.tagline')} title={t('visit.title')} lead={t('visit.lead')} />
      <div className="container-page grid gap-10 md:grid-cols-3">
        <section className="border-line rounded-2xl border p-6">
          <h2 className="text-2xl">{t('visit.address')}</h2>
          <address className="mt-4 text-base not-italic leading-relaxed">
            {SITE.addressLines.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </address>
          <a
            href={SITE.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-saffron-ink mt-5 inline-block text-sm font-semibold underline-offset-4 hover:underline"
          >
            {t('visit.directions')} ↗
          </a>
        </section>
        <section className="border-line rounded-2xl border p-6">
          <h2 className="text-2xl">{t('visit.hours')}</h2>
          <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
            {WEEK.map((day) => {
              const hours = OPENING_HOURS[day];
              return (
                <div key={day} className="contents">
                  <dt className="text-muted capitalize">{weekdayName(day, tag)}</dt>
                  <dd className="text-right tabular-nums">
                    {hours ? `${hours.open} – ${hours.close}` : t('visit.closed')}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="text-muted mt-4 text-xs">{t('visit.kitchenNote')}</p>
        </section>
        <section className="border-line rounded-2xl border p-6">
          <h2 className="text-2xl">{t('visit.contact')}</h2>
          <p className="mt-4 space-y-1 text-base">
            <a href={SITE.phoneHref} className="hover:text-saffron-ink block">
              {SITE.phoneDisplay}
            </a>
            <a href={`mailto:${SITE.email}`} className="hover:text-saffron-ink block break-all">
              {SITE.email}
            </a>
          </p>
          <ButtonLink to="/reservation" className="mt-6">
            {t('nav.reservation')}
          </ButtonLink>
        </section>
      </div>
    </>
  );
}

export function PrivacyPage() {
  const { t } = useTranslation();
  const sections = ['controller', 'data', 'purpose', 'retention', 'rights'] as const;
  return (
    <>
      <PageHeader title={t('privacy.title')} lead={t('privacy.updated')} />
      <div className="container-page max-w-3xl space-y-8">
        {sections.map((section) => (
          <section key={section}>
            <h2 className="text-2xl">{t(`privacy.${section}Title`)}</h2>
            <p className="text-ink/85 mt-2 leading-relaxed">{t(`privacy.${section}Body`)}</p>
          </section>
        ))}
        <p className="text-muted text-sm">
          {SITE.name} · {SITE.addressLines.join(', ')} · {SITE.email}
        </p>
      </div>
    </>
  );
}

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <section className="container-page flex flex-col items-start gap-6 py-24">
      <CrocusMark className="text-muted size-16" />
      <h1 className="text-4xl sm:text-5xl">{t('notFound.title')}</h1>
      <p className="text-muted">{t('notFound.body')}</p>
      <ButtonLink to="/">{t('notFound.home')}</ButtonLink>
    </section>
  );
}

/** Rendered when a route throws while rendering. */
export function RouteErrorPage() {
  const { t } = useTranslation();
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }
  return (
    <section className="container-page flex flex-col items-start gap-6 py-24">
      <h1 className="text-4xl">{t('errors.generic')}</h1>
      <ButtonLink to="/">{t('notFound.home')}</ButtonLink>
    </section>
  );
}
