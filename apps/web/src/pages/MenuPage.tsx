import { DietaryTag, isAcceptingOrders } from '@krokos/shared';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MenuItemCard } from '../components/shared-parts';
import { Alert, Button, LoadingBlock, PageHeader } from '../components/ui';
import { cn } from '../components/classes';
import { describeError } from '../lib/errors';
import { useMenu } from '../lib/queries';
import { useLocale } from '../lib/use-locale';

type Filter =
  'ALL' | typeof DietaryTag.VEGAN | typeof DietaryTag.VEGETARIAN | typeof DietaryTag.GLUTEN_FREE;
const FILTERS: readonly Filter[] = [
  'ALL',
  DietaryTag.VEGETARIAN,
  DietaryTag.VEGAN,
  DietaryTag.GLUTEN_FREE,
];

export function MenuPage() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const menu = useMenu(locale);
  const [filter, setFilter] = useState<Filter>('ALL');
  const accepting = useMemo(() => isAcceptingOrders(new Date()), []);

  const categories = useMemo(
    () =>
      (menu.data?.categories ?? [])
        .map((category) => ({
          ...category,
          items:
            filter === 'ALL'
              ? category.items
              : category.items.filter(
                  (item) =>
                    item.dietaryTags.includes(filter) ||
                    // Vegan dishes are vegetarian too.
                    (filter === DietaryTag.VEGETARIAN &&
                      item.dietaryTags.includes(DietaryTag.VEGAN)),
                ),
        }))
        .filter((category) => category.items.length > 0),
    [menu.data, filter],
  );

  return (
    <>
      <PageHeader eyebrow={t('common.tagline')} title={t('menu.title')} lead={t('menu.lead')} />

      <div className="border-line bg-canvas/95 sticky top-16 z-20 border-y backdrop-blur">
        <div className="container-page flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
          <nav
            aria-label={t('menu.categories')}
            className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0"
          >
            <ul className="flex w-max gap-5 text-sm">
              {categories.map((category) => (
                <li key={category.id}>
                  <a
                    href={`#${category.slug}`}
                    className="text-muted hover:text-ink whitespace-nowrap transition"
                  >
                    {category.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div role="group" aria-label={t('menu.filters')} className="flex flex-wrap gap-1.5">
            {FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={filter === option}
                onClick={() => setFilter(option)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold transition',
                  filter === option
                    ? 'border-ink bg-ink text-canvas'
                    : 'border-line text-muted hover:border-ink hover:text-ink',
                )}
              >
                {option === 'ALL' ? t('menu.filterAll') : t(`dietary.${option}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="container-page pt-10">
        {!accepting ? <Alert tone="warning">{t('menu.orderingClosed')}</Alert> : null}

        {menu.isPending ? <LoadingBlock label={t('common.loading')} /> : null}
        {menu.isError ? (
          <Alert
            tone="error"
            className="mt-6"
            action={
              <Button size="sm" variant="secondary" onClick={() => void menu.refetch()}>
                {t('common.retry')}
              </Button>
            }
          >
            {describeError(t, menu.error)}
          </Alert>
        ) : null}
        {menu.isSuccess && categories.length === 0 ? (
          <p className="text-muted py-12">{t('menu.empty')}</p>
        ) : null}

        {categories.map((category) => (
          <section
            key={category.id}
            id={category.slug}
            aria-labelledby={`${category.slug}-title`}
            className="scroll-mt-36 pt-14"
          >
            <div className="mb-6 max-w-2xl">
              <h2 id={`${category.slug}-title`} className="text-4xl">
                {category.name}
              </h2>
              {category.description ? (
                <p className="text-muted mt-2">{category.description}</p>
              ) : null}
            </div>
            <div className="grid gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
              {category.items.map((item) => (
                <MenuItemCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        ))}

        {menu.isSuccess && categories.length > 0 ? (
          <p className="border-line text-muted mt-16 border-t pt-6 text-xs">
            {t('menu.photoNote')}{' '}
            <a
              href="/images/menu/credits.html"
              className="hover:text-ink underline underline-offset-4"
            >
              {t('menu.photoCredits')}
            </a>
          </p>
        ) : null}
      </div>
    </>
  );
}
