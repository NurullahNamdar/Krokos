import { LOCALES, LOCALE_ENDONYMS, type Locale } from '@krokos/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation } from 'react-router';

import { SITE } from '../config/site';
import { changeLocale } from '../i18n';
import { useCart } from '../lib/cart-context';
import { cartItemCount } from '../lib/cart-store';
import {
  applyTheme,
  readThemePreference,
  watchSystemTheme,
  type ThemePreference,
} from '../lib/theme';
import { useLocale } from '../lib/use-locale';
import { CrocusMark, Wordmark } from './brand';
import { cn } from './classes';

const NAV = [
  { to: '/menu', key: 'nav.menu' },
  { to: '/reservation', key: 'nav.reservation' },
  { to: '/visit', key: 'nav.visit' },
] as const;

export function LanguageSwitcher({ className }: { readonly className?: string }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  return (
    <div
      role="group"
      aria-label={t('nav.language')}
      className={cn('flex items-center gap-0.5', className)}
    >
      {LOCALES.map((option: Locale) => (
        <button
          key={option}
          type="button"
          lang={option}
          title={LOCALE_ENDONYMS[option]}
          aria-pressed={option === locale}
          onClick={() => void changeLocale(option)}
          className={cn(
            'rounded-full px-2 py-1 text-xs font-semibold uppercase tracking-wider transition',
            option === locale ? 'bg-ink text-canvas' : 'text-muted hover:text-ink',
          )}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle({ className }: { readonly className?: string }) {
  const { t } = useTranslation();
  const [preference, setPreference] = useState<ThemePreference>(readThemePreference);

  useEffect(() => watchSystemTheme(() => preference), [preference]);

  const order: ThemePreference[] = ['system', 'light', 'dark'];
  const next = order[(order.indexOf(preference) + 1) % order.length] ?? 'system';
  const labels: Record<ThemePreference, string> = {
    system: t('nav.themeSystem'),
    light: t('nav.themeLight'),
    dark: t('nav.themeDark'),
  };
  const icon = preference === 'dark' ? '☾' : preference === 'light' ? '☀' : '◐';

  return (
    <button
      type="button"
      onClick={() => {
        applyTheme(next);
        setPreference(next);
      }}
      title={`${t('nav.theme')}: ${labels[preference]}`}
      aria-label={`${t('nav.theme')}: ${labels[preference]} → ${labels[next]}`}
      className={cn(
        'text-ink hover:bg-raised grid size-9 place-items-center rounded-full text-base transition',
        className,
      )}
    >
      <span aria-hidden="true">{icon}</span>
    </button>
  );
}

function CartLink() {
  const { t } = useTranslation();
  const cart = useCart();
  const count = cartItemCount(cart);
  return (
    <Link
      to="/cart"
      aria-label={t('nav.cartCount', { count })}
      className="border-line hover:border-ink relative inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path d="M5 8h14l-1.2 11.1a2 2 0 0 1-2 1.9H8.2a2 2 0 0 1-2-1.9L5 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </svg>
      <span className="tabular-nums">{count}</span>
    </Link>
  );
}

function SiteHeader() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'hover:text-ink text-sm font-medium tracking-wide transition',
      isActive
        ? 'text-ink decoration-saffron underline decoration-2 underline-offset-8'
        : 'text-muted',
    );

  return (
    <header className="border-line/70 bg-canvas/90 supports-[backdrop-filter]:bg-canvas/75 sticky top-0 z-30 border-b backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-3">
        <Link to="/" className="text-ink min-w-0" aria-label={`${SITE.name} — ${t('nav.home')}`}>
          <Wordmark />
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass}>
              {t(item.key)}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <LanguageSwitcher className="hidden sm:flex" />
          <ThemeToggle />
          <CartLink />
          <button
            type="button"
            className="hover:bg-raised grid size-9 place-items-center rounded-full transition md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')}
            onClick={() => setOpen((value) => !value)}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open ? (
        <nav
          id="mobile-nav"
          aria-label="Mobile"
          className="border-line bg-canvas border-t md:hidden"
        >
          <div className="container-page flex flex-col gap-1 py-4">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'font-display rounded-lg px-3 py-3 text-2xl',
                    isActive ? 'bg-raised text-ink' : 'text-ink',
                  )
                }
              >
                {t(item.key)}
              </NavLink>
            ))}
            <NavLink to="/reservation/manage" className="text-muted rounded-lg px-3 py-2 text-sm">
              {t('nav.manageReservation')}
            </NavLink>
            <NavLink to="/order/track" className="text-muted rounded-lg px-3 py-2 text-sm">
              {t('nav.track')}
            </NavLink>
            <LanguageSwitcher className="mt-3 px-2 sm:hidden" />
          </div>
        </nav>
      ) : null}
    </header>
  );
}

function SiteFooter() {
  const { t } = useTranslation();
  return (
    <footer className="border-line mt-24 border-t">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-1">
          <Wordmark />
          <p className="text-muted mt-4 max-w-xs text-sm">{t('common.tagline')}</p>
        </div>
        <address className="text-muted text-sm not-italic leading-relaxed">
          {SITE.addressLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
          <a href={SITE.phoneHref} className="hover:text-ink mt-2 block">
            {SITE.phoneDisplay}
          </a>
          <a href={`mailto:${SITE.email}`} className="hover:text-ink block break-all">
            {SITE.email}
          </a>
        </address>
        <ul className="space-y-2 text-sm">
          <li>
            <Link to="/reservation/manage" className="text-muted hover:text-ink">
              {t('nav.manageReservation')}
            </Link>
          </li>
          <li>
            <Link to="/order/track" className="text-muted hover:text-ink">
              {t('nav.track')}
            </Link>
          </li>
          <li>
            <Link to="/privacy" className="text-muted hover:text-ink">
              {t('footer.privacy')}
            </Link>
          </li>
          <li>
            <Link to="/admin" className="text-muted hover:text-ink">
              {t('footer.staff')}
            </Link>
          </li>
        </ul>
        <div className="flex items-start justify-start lg:justify-end">
          <CrocusMark className="text-saffron-ink/70 size-16" />
        </div>
      </div>
      <div className="container-page border-line text-muted border-t py-6 text-xs">
        © {new Date().getFullYear()} {SITE.name}. {t('footer.rights')}
      </div>
    </footer>
  );
}

/** Public site shell: skip link, header, page, footer. Scrolls to top on navigation. */
export function SiteLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="bg-ink text-canvas sr-only z-50 rounded-full px-4 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t('nav.skipToContent')}
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
