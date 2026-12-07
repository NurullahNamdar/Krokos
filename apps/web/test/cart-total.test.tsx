// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CART_STORAGE_KEY } from '../src/lib/cart-store';
import { CartProvider } from '../src/lib/cart';
import { createQueryClient } from '../src/lib/queries';
import { CartPage } from '../src/pages/CartPage';
import { tr } from '../src/i18n/locales/tr';
import { installFreshBrowserState } from './ui/setup';

installFreshBrowserState();

const FAVA = '0b9c2f3e-6a4d-4c1b-9f2e-1a2b3c4d5e6f';
const OCTOPUS = '6f5e4d3c-2b1a-4e9f-8b1c-4d6a3e2f9c0b';
const CATEGORY = '9d2b1c7e-3f4a-4b5c-8d6e-7f8091a2b3c4';
const PRICES: Record<string, number> = { [FAVA]: 38_000, [OCTOPUS]: 92_000 };
const NAMES: Record<string, string> = { [FAVA]: 'Santorini Favası', [OCTOPUS]: 'Kömürde Ahtapot' };

interface QuoteLine {
  readonly menuItemId: string;
  readonly quantity: number;
  readonly note?: string;
}
interface QuoteBody {
  readonly fulfillmentType: 'PICKUP' | 'DELIVERY';
  readonly items: readonly QuoteLine[];
}

/** Every quote request the page sent, as parsed JSON. */
let quoteRequests: Record<string, unknown>[] = [];

/**
 * A fake API. The quote deliberately applies a 10 % "campaign" discount that the
 * browser cannot know about: whatever the page shows must come from here.
 */
function fakeApi(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(
    typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    'http://localhost',
  );
  const json = (data: unknown) =>
    Promise.resolve(
      new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

  if (url.pathname.endsWith('/menu')) {
    return json({
      locale: 'tr',
      categories: [
        {
          id: CATEGORY,
          slug: 'meze',
          name: 'Mezeler',
          description: null,
          items: [FAVA, OCTOPUS].map((id) => ({
            id,
            slug: id === FAVA ? 'santorini-fava' : 'octopus',
            categoryId: CATEGORY,
            name: NAMES[id],
            description: '—',
            priceMinor: PRICES[id],
            currency: 'TRY',
            allergens: [],
            dietaryTags: [],
            isSignature: false,
            isAvailable: true,
            imageUrl: null,
            portion: null,
            nutrition: null,
            ingredients: null,
          })),
        },
      ],
    });
  }
  if (url.pathname.endsWith('/orders/quote')) {
    const raw = init?.body;
    if (typeof raw !== 'string') {
      throw new Error('The API client should send the quote as a JSON string.');
    }
    const body = JSON.parse(raw) as QuoteBody;
    quoteRequests.push(body as unknown as Record<string, unknown>);
    const items = body.items.map((line) => {
      const unit = Math.round((PRICES[line.menuItemId] ?? 0) * 0.9);
      return {
        menuItemId: line.menuItemId,
        name: NAMES[line.menuItemId] ?? '?',
        unitPriceMinor: unit,
        quantity: line.quantity,
        lineTotalMinor: unit * line.quantity,
        note: line.note ?? null,
      };
    });
    const subtotalMinor = items.reduce((sum, line) => sum + line.lineTotalMinor, 0);
    const deliveryFeeMinor = body.fulfillmentType === 'DELIVERY' ? 7_500 : 0;
    return json({
      fulfillmentType: body.fulfillmentType,
      items,
      currency: 'TRY',
      subtotalMinor,
      deliveryFeeMinor,
      totalMinor: subtotalMinor + deliveryFeeMinor,
      minimumOrderShortfallMinor: 0,
      unavailableMenuItemIds: [],
      acceptingOrders: true,
    });
  }
  return Promise.resolve(new Response(null, { status: 404 }));
}

function renderCart(lines: readonly QuoteLine[]) {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ lines, fulfillmentType: 'PICKUP' }));
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <CartProvider>
        <MemoryRouter initialEntries={['/cart']}>
          <CartPage />
        </MemoryRouter>
      </CartProvider>
    </QueryClientProvider>,
  );
}

/** The value next to a term in the totals list, e.g. valueOf('Toplam'). */
function valueOf(term: string): string {
  const dt = screen.getByText(term, { selector: 'dt' });
  return (dt.nextElementSibling?.textContent ?? '').replace(/\s/g, ' ');
}

beforeEach(() => {
  quoteRequests = [];
  vi.stubGlobal('fetch', vi.fn(fakeApi));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('cart totals', () => {
  it('shows the totals computed by the server, not a sum of menu prices', async () => {
    renderCart([
      { menuItemId: FAVA, quantity: 2 },
      { menuItemId: OCTOPUS, quantity: 1 },
    ]);

    // Menu prices would give 1.680,00 ₺; the server's quote says 1.512,00 ₺.
    await waitFor(() => expect(valueOf(tr.cart.total)).toBe('₺1.512,00'));
    expect(valueOf(tr.cart.subtotal)).toBe('₺1.512,00');
    expect(screen.queryByText(tr.cart.deliveryFee, { selector: 'dt' })).toBeNull();
  });

  it('sends only dish ids, quantities and notes — never a price', async () => {
    renderCart([{ menuItemId: FAVA, quantity: 1, note: 'Ekstra kapari' }]);
    await waitFor(() => expect(quoteRequests).toHaveLength(1));
    expect(quoteRequests[0]).toEqual({
      fulfillmentType: 'PICKUP',
      items: [{ menuItemId: FAVA, quantity: 1, note: 'Ekstra kapari' }],
    });
    expect(JSON.stringify(quoteRequests)).not.toMatch(/price|total|fee/i);
  });

  it('re-quotes when the quantity or the fulfilment type changes', async () => {
    const user = userEvent.setup();
    renderCart([{ menuItemId: FAVA, quantity: 1 }]);
    await waitFor(() => expect(valueOf(tr.cart.total)).toBe('₺342,00'));

    await user.click(screen.getByRole('button', { name: tr.menu.increase }));
    await waitFor(() => expect(valueOf(tr.cart.total)).toBe('₺684,00'));
    expect(quoteRequests.at(-1)).toEqual({
      fulfillmentType: 'PICKUP',
      items: [{ menuItemId: FAVA, quantity: 2 }],
    });

    await user.click(screen.getByRole('radio', { name: tr.fulfillment.DELIVERY }));
    await waitFor(() => expect(valueOf(tr.cart.deliveryFee)).toBe('₺75,00'));
    expect(valueOf(tr.cart.total)).toBe('₺759,00');
    // The basket (without prices) is what survives a reload.
    expect(JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? '{}')).toEqual({
      lines: [{ menuItemId: FAVA, quantity: 2 }],
      fulfillmentType: 'DELIVERY',
    });
  });
});
