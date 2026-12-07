// @vitest-environment jsdom
import type { MenuItem } from '@krokos/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { MenuItemCard } from '../src/components/shared-parts';
import { tr } from '../src/i18n/locales/tr';
import { CartProvider } from '../src/lib/cart';
import { installFreshBrowserState } from './ui/setup';

installFreshBrowserState();

const MOUSSAKA: MenuItem = {
  id: '0b9c2f3e-6a4d-4c1b-9f2e-1a2b3c4d5e6f',
  slug: 'moussaka',
  categoryId: '9d2b1c7e-3f4a-4b5c-8d6e-7f8091a2b3c4',
  name: 'Musakka',
  description: 'Patlıcan, patates ve beşamel.',
  priceMinor: 72_000,
  currency: 'TRY',
  allergens: ['GLUTEN', 'MILK'],
  dietaryTags: [],
  isSignature: false,
  isAvailable: true,
  imageUrl: '/images/menu/moussaka.webp',
  portion: { amount: 400, unit: 'G' },
  nutrition: { kcal: 680, proteinG: 30, carbsG: 40, fatG: 44 },
  ingredients: 'Patlıcan, beşamel (süt, tereyağı), tarçın',
};

function renderCard(item: MenuItem) {
  return render(
    <CartProvider>
      <MemoryRouter>
        <MenuItemCard item={item} />
      </MemoryRouter>
    </CartProvider>,
  );
}

describe('dish details dialog', () => {
  it('opens from the photo with portion, nutrition and ingredients', async () => {
    const user = userEvent.setup();
    renderCard(MOUSSAKA);
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: `${tr.dish.openDetails} — Musakka` }));

    const dialog = screen.getByRole('dialog', { name: 'Musakka' });
    const valueOf = (term: string) =>
      (
        within(dialog).getByText(term, { selector: 'dt' }).nextElementSibling?.textContent ?? ''
      ).replace(/\s/g, ' ');
    expect(valueOf(tr.dish.portion)).toBe('400g');
    expect(valueOf(tr.dish.kcal)).toBe('680kcal');
    expect(valueOf(tr.dish.proteinG)).toBe('30 g');
    expect(valueOf(tr.dish.fatG)).toBe('44 g');
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((entry) => entry.textContent),
    ).toEqual(['Patlıcan', 'beşamel (süt, tereyağı)', 'tarçın']);
    expect(within(dialog).getByText(tr.dish.approximate)).toBeTruthy();
  });

  it('says so when a dish has no details yet', async () => {
    const user = userEvent.setup();
    renderCard({ ...MOUSSAKA, portion: null, nutrition: null, ingredients: null });
    await user.click(screen.getByRole('button', { name: `${tr.dish.openDetails} — Musakka` }));
    const dialog = screen.getByRole('dialog', { name: 'Musakka' });
    expect(within(dialog).getByText(tr.dish.noDetails)).toBeTruthy();
    expect(within(dialog).queryByText(tr.dish.approximate)).toBeNull();
  });
});
