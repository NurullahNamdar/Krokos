import { useEffect, useMemo, type ReactNode } from 'react';

import { CartContext } from './cart-context';
import { CART_STORAGE_KEY, createCartStore } from './cart-store';

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function CartProvider({ children }: { readonly children: ReactNode }) {
  const store = useMemo(() => createCartStore(browserStorage()), []);

  // Another tab changed the basket: pick up its version.
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key === CART_STORAGE_KEY) {
        store.reload();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [store]);

  return <CartContext value={store}>{children}</CartContext>;
}
