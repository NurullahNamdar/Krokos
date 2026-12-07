import { describe, expect, it } from 'vitest';

import {
  CART_STORAGE_KEY,
  cartItemCount,
  createCartStore,
  lineKey,
  toOrderLines,
  type KeyValueStorage,
} from '../src/lib/cart-store';

const A = '0b9c2f3e-6a4d-4c1b-9f2e-1a2b3c4d5e6f';
const B = '6f5e4d3c-2b1a-4e9f-8b1c-4d6a3e2f9c0b';

function memoryStorage(
  initial: Record<string, string> = {},
): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('cart store', () => {
  it('adds, merges identical lines and persists', () => {
    const storage = memoryStorage();
    const cart = createCartStore(storage);
    cart.add(A);
    cart.add(A, 2);
    cart.add(A, 1, '  az acılı ');
    const { lines } = cart.getSnapshot();
    expect(lines).toEqual([
      { menuItemId: A, quantity: 3 },
      { menuItemId: A, quantity: 1, note: 'az acılı' },
    ]);
    expect(JSON.parse(storage.data.get(CART_STORAGE_KEY) ?? 'null')).toEqual({
      lines,
      fulfillmentType: 'PICKUP',
    });
  });

  it('clamps quantities and removes a line at zero', () => {
    const cart = createCartStore(memoryStorage());
    cart.add(A, 99);
    expect(cart.getSnapshot().lines[0]?.quantity).toBe(20);
    const key = lineKey({ menuItemId: A });
    cart.setQuantity(key, 0);
    expect(cart.getSnapshot().lines).toHaveLength(0);
  });

  it('merges lines when a note edit makes them identical', () => {
    const cart = createCartStore(memoryStorage());
    cart.add(A, 2);
    cart.add(A, 1, 'soğansız');
    cart.setNote(lineKey({ menuItemId: A, note: 'soğansız' }), '   ');
    expect(cart.getSnapshot().lines).toEqual([{ menuItemId: A, quantity: 3 }]);
  });

  it('notifies subscribers and stops after unsubscribe', () => {
    const cart = createCartStore(null);
    let calls = 0;
    const unsubscribe = cart.subscribe(() => calls++);
    cart.add(A);
    unsubscribe();
    cart.add(B);
    expect(calls).toBe(1);
  });

  it('discards tampered storage instead of trusting it', () => {
    const storage = memoryStorage({
      [CART_STORAGE_KEY]: JSON.stringify({
        lines: [
          { menuItemId: A, quantity: 1, priceMinor: 1 },
          { menuItemId: 'x', quantity: -4 },
        ],
        fulfillmentType: 'PICKUP',
      }),
    });
    const cart = createCartStore(storage);
    expect(cart.getSnapshot().lines).toEqual([]);
    expect(storage.data.has(CART_STORAGE_KEY)).toBe(false);
  });

  it('strips unknown fields such as prices from stored lines', () => {
    const storage = memoryStorage({
      [CART_STORAGE_KEY]: JSON.stringify({
        lines: [{ menuItemId: A, quantity: 2, priceMinor: 1 }],
        fulfillmentType: 'DELIVERY',
      }),
    });
    const state = createCartStore(storage).getSnapshot();
    expect(state.lines).toEqual([{ menuItemId: A, quantity: 2 }]);
    expect(state.fulfillmentType).toBe('DELIVERY');
  });

  it('survives invalid JSON and a throwing storage', () => {
    expect(
      createCartStore(memoryStorage({ [CART_STORAGE_KEY]: '{oops' })).getSnapshot().lines,
    ).toEqual([]);
    const broken: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    const cart = createCartStore(broken);
    cart.add(A);
    expect(cartItemCount(cart.getSnapshot())).toBe(1);
  });

  it('removes items that went off the menu and builds API lines without extras', () => {
    const cart = createCartStore(null);
    cart.add(A, 2, 'ekstra limon');
    cart.add(B, 1);
    cart.removeItems([B]);
    expect(toOrderLines(cart.getSnapshot().lines)).toEqual([
      { menuItemId: A, quantity: 2, note: 'ekstra limon' },
    ]);
    cart.clear();
    expect(cart.getSnapshot().lines).toEqual([]);
  });
});
