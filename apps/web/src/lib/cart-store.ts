import {
  FulfillmentType,
  ORDER_RULES,
  fulfillmentTypeSchema,
  idSchema,
  orderLineKey,
  type OrderLineInput,
} from '@krokos/shared';
import * as z from 'zod';

/**
 * Persistent basket.
 *
 * Stores only *what* the guest wants — dish ids, quantities, notes — never a
 * price: totals always come from the server quote. Persisted to localStorage,
 * re-validated on load (a tampered or outdated entry is discarded, not
 * trusted), and kept in sync across tabs via the `storage` event.
 */

export interface CartLine {
  readonly menuItemId: string;
  readonly quantity: number;
  readonly note?: string;
}

export interface CartState {
  readonly lines: readonly CartLine[];
  readonly fulfillmentType: FulfillmentType;
}

export const CART_STORAGE_KEY = 'krokos.cart.v1';

const storedCartSchema = z.object({
  lines: z
    .array(
      z.object({
        menuItemId: idSchema,
        quantity: z.int().min(1).max(ORDER_RULES.maxQuantityPerLine),
        note: z.string().trim().min(1).max(ORDER_RULES.lineNoteMaxLength).optional(),
      }),
    )
    .max(ORDER_RULES.maxLineItems),
  fulfillmentType: fulfillmentTypeSchema,
});

export const EMPTY_CART: CartState = Object.freeze({
  lines: [],
  fulfillmentType: FulfillmentType.PICKUP,
});

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const lineKey = (line: Pick<CartLine, 'menuItemId' | 'note'>): string => orderLineKey(line);

const clampQuantity = (quantity: number): number =>
  Math.min(ORDER_RULES.maxQuantityPerLine, Math.max(1, Math.trunc(quantity)));

const normaliseNote = (note: string | undefined): string | undefined => {
  const trimmed = note?.trim().slice(0, ORDER_RULES.lineNoteMaxLength);
  // An empty note is no note.
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
};

function load(storage: KeyValueStorage | null): CartState {
  if (!storage) {
    return EMPTY_CART;
  }
  try {
    const raw = storage.getItem(CART_STORAGE_KEY);
    if (raw === null) {
      return EMPTY_CART;
    }
    const parsed = storedCartSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      storage.removeItem(CART_STORAGE_KEY);
      return EMPTY_CART;
    }
    // Merge any duplicate lines an older version may have stored.
    const merged = new Map<string, CartLine>();
    for (const line of parsed.data.lines) {
      const key = lineKey(line);
      const existing = merged.get(key);
      merged.set(key, {
        ...line,
        quantity: clampQuantity((existing?.quantity ?? 0) + line.quantity),
      });
    }
    return { lines: [...merged.values()], fulfillmentType: parsed.data.fulfillmentType };
  } catch {
    return EMPTY_CART;
  }
}

/**
 * Function properties rather than methods: none of them use `this`, so they can
 * be passed around detached (e.g. straight into useSyncExternalStore).
 */
export interface CartStore {
  readonly getSnapshot: () => CartState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly add: (menuItemId: string, quantity?: number, note?: string) => void;
  readonly setQuantity: (key: string, quantity: number) => void;
  readonly setNote: (key: string, note: string) => void;
  readonly remove: (key: string) => void;
  readonly removeItems: (menuItemIds: readonly string[]) => void;
  readonly setFulfillmentType: (type: FulfillmentType) => void;
  readonly clear: () => void;
  /** Re-reads storage (another tab changed it). */
  readonly reload: () => void;
}

export function createCartStore(storage: KeyValueStorage | null): CartStore {
  let state = load(storage);
  const listeners = new Set<() => void>();

  const commit = (next: CartState): void => {
    state = next;
    try {
      if (next.lines.length === 0 && next.fulfillmentType === FulfillmentType.PICKUP) {
        storage?.removeItem(CART_STORAGE_KEY);
      } else {
        storage?.setItem(CART_STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Quota exceeded or storage disabled: the basket still works in memory.
    }
    for (const listener of listeners) {
      listener();
    }
  };

  const mapLines = (mapper: (lines: readonly CartLine[]) => CartLine[]): void => {
    commit({ ...state, lines: mapper(state.lines) });
  };

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add(menuItemId, quantity = 1, note) {
      const cleanNote = normaliseNote(note);
      const key = lineKey({ menuItemId, note: cleanNote });
      const existing = state.lines.find((line) => lineKey(line) === key);
      if (existing) {
        mapLines((lines) =>
          lines.map((line) =>
            lineKey(line) === key
              ? { ...line, quantity: clampQuantity(line.quantity + quantity) }
              : line,
          ),
        );
        return;
      }
      if (state.lines.length >= ORDER_RULES.maxLineItems) {
        return;
      }
      const line: CartLine = cleanNote
        ? { menuItemId, quantity: clampQuantity(quantity), note: cleanNote }
        : { menuItemId, quantity: clampQuantity(quantity) };
      mapLines((lines) => [...lines, line]);
    },
    setQuantity(key, quantity) {
      if (quantity < 1) {
        mapLines((lines) => lines.filter((line) => lineKey(line) !== key));
        return;
      }
      mapLines((lines) =>
        lines.map((line) =>
          lineKey(line) === key ? { ...line, quantity: clampQuantity(quantity) } : line,
        ),
      );
    },
    setNote(key, note) {
      const target = state.lines.find((line) => lineKey(line) === key);
      if (!target) {
        return;
      }
      const cleanNote = normaliseNote(note);
      const rest = state.lines.filter((line) => lineKey(line) !== key);
      const updated: CartLine = cleanNote
        ? { menuItemId: target.menuItemId, quantity: target.quantity, note: cleanNote }
        : { menuItemId: target.menuItemId, quantity: target.quantity };
      // Editing a note may make the line identical to another one: merge them.
      const twin = rest.find((line) => lineKey(line) === lineKey(updated));
      if (twin) {
        commit({
          ...state,
          lines: rest.map((line) =>
            line === twin
              ? { ...line, quantity: clampQuantity(line.quantity + updated.quantity) }
              : line,
          ),
        });
        return;
      }
      commit({ ...state, lines: state.lines.map((line) => (line === target ? updated : line)) });
    },
    remove(key) {
      mapLines((lines) => lines.filter((line) => lineKey(line) !== key));
    },
    removeItems(menuItemIds) {
      const drop = new Set(menuItemIds);
      mapLines((lines) => lines.filter((line) => !drop.has(line.menuItemId)));
    },
    setFulfillmentType(fulfillmentType) {
      commit({ ...state, fulfillmentType });
    },
    clear() {
      commit({ ...EMPTY_CART });
    },
    reload() {
      state = load(storage);
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

/** Order input lines exactly as the API expects them. */
export function toOrderLines(lines: readonly CartLine[]): OrderLineInput[] {
  return lines.map((line) =>
    line.note
      ? { menuItemId: line.menuItemId, quantity: line.quantity, note: line.note }
      : {
          menuItemId: line.menuItemId,
          quantity: line.quantity,
        },
  );
}

export function cartItemCount(state: CartState): number {
  return state.lines.reduce((sum, line) => sum + line.quantity, 0);
}
