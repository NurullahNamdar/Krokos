import './styles/index.css';
import './i18n';

import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { AppRouter } from './app/router';
import { currentLocale } from './i18n';
import { setLanguageProvider } from './lib/api-client';
import { CartProvider } from './lib/cart';
import { createQueryClient } from './lib/queries';

setLanguageProvider(currentLocale);

const container = document.getElementById('root');
if (!container) {
  throw new Error('Missing #root element');
}

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <CartProvider>
        <AppRouter />
      </CartProvider>
    </QueryClientProvider>
  </StrictMode>,
);
