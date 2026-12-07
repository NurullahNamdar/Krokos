import { createContext, use, useSyncExternalStore } from 'react';

import type { CartState, CartStore } from './cart-store';

export const CartContext = createContext<CartStore | null>(null);

export function useCartStore(): CartStore {
  const store = use(CartContext);
  if (!store) {
    throw new Error('useCart must be used inside <CartProvider>');
  }
  return store;
}

export function useCart(): CartState & { readonly store: CartStore } {
  const store = useCartStore();
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...state, store };
}
