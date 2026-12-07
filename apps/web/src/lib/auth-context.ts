import type { LoginInput, SessionUser } from '@krokos/shared';
import { createContext, use } from 'react';

export type AuthState =
  | { readonly status: 'loading'; readonly user: null }
  | { readonly status: 'anonymous'; readonly user: null }
  | { readonly status: 'authenticated'; readonly user: SessionUser };

export interface AuthContextValue {
  readonly state: AuthState;
  /** Function properties (no `this`), safe to destructure from useAuth(). */
  readonly login: (input: LoginInput) => Promise<SessionUser>;
  readonly logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = use(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
