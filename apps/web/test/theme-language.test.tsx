// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTranslation } from 'react-i18next';
import { describe, expect, it } from 'vitest';

import { LanguageSwitcher, ThemeToggle } from '../src/components/layout';
import { el } from '../src/i18n/locales/el';
import { en } from '../src/i18n/locales/en';
import { tr } from '../src/i18n/locales/tr';
import { installColorScheme, installFreshBrowserState } from './ui/setup';

installFreshBrowserState();

const theme = () => document.documentElement.dataset['theme'];
const themeButton = () => screen.getByRole('button', { name: new RegExp(`^${tr.nav.theme}:`) });

describe('ThemeToggle', () => {
  it('cycles system → light → dark → system and remembers the explicit choice', async () => {
    installColorScheme(false);
    const user = userEvent.setup();
    render(<ThemeToggle />);

    expect(themeButton().getAttribute('aria-label')).toBe(
      `${tr.nav.theme}: ${tr.nav.themeSystem} → ${tr.nav.themeLight}`,
    );

    await user.click(themeButton());
    expect(theme()).toBe('light');
    expect(localStorage.getItem('krokos.theme')).toBe('light');

    await user.click(themeButton());
    expect(theme()).toBe('dark');
    expect(localStorage.getItem('krokos.theme')).toBe('dark');

    await user.click(themeButton());
    expect(theme()).toBe('light'); // back to "system", and the OS is light
    expect(localStorage.getItem('krokos.theme')).toBeNull();
  });

  it('follows the operating system only while the preference is "system"', async () => {
    const os = installColorScheme(true);
    const user = userEvent.setup();
    render(<ThemeToggle />);

    act(() => os.setDark(false));
    expect(theme()).toBe('light');
    act(() => os.setDark(true));
    expect(theme()).toBe('dark');

    await user.click(themeButton()); // explicit "light"
    act(() => os.setDark(true));
    expect(theme()).toBe('light');
  });

  it('starts from the saved preference', () => {
    installColorScheme(false);
    localStorage.setItem('krokos.theme', 'dark');
    render(<ThemeToggle />);
    expect(themeButton().getAttribute('aria-label')).toBe(
      `${tr.nav.theme}: ${tr.nav.themeDark} → ${tr.nav.themeSystem}`,
    );
  });
});

function Probe() {
  const { t } = useTranslation();
  return <h1>{t('nav.menu')}</h1>;
}

describe('LanguageSwitcher', () => {
  it('switches every translated string, the document language and the saved choice', async () => {
    const user = userEvent.setup();
    render(
      <>
        <LanguageSwitcher />
        <Probe />
      </>,
    );
    expect(screen.getByRole('heading').textContent).toBe(tr.nav.menu);
    expect(screen.getByRole('button', { name: 'tr' }).getAttribute('aria-pressed')).toBe('true');

    await user.click(screen.getByRole('button', { name: 'en' }));
    expect(screen.getByRole('heading').textContent).toBe(en.nav.menu);
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('krokos.locale')).toBe('en');
    expect(screen.getByRole('button', { name: 'en' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'tr' }).getAttribute('aria-pressed')).toBe('false');

    await user.click(screen.getByRole('button', { name: 'el' }));
    expect(screen.getByRole('heading').textContent).toBe(el.nav.menu);
    expect(document.documentElement.lang).toBe('el');
    // The group label itself is translated too.
    expect(screen.getByRole('group', { name: el.nav.language })).toBeTruthy();
  });
});
