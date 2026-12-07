import type { LoginInput, SessionUser } from '@krokos/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { authApi } from './api';
import { AuthContext, type AuthState } from './auth-context';
import { refreshAccessToken, setAccessToken, setRefreshHandler } from './api-client';

/**
 * Staff session. The access token is kept in memory only; after a reload the
 * session is restored through the httpOnly refresh cookie (POST /auth/refresh).
 */
export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });
  const queryClient = useQueryClient();

  const refresh = useCallback(async (): Promise<string | null> => {
    try {
      const session = await authApi.refresh();
      setAccessToken(session.accessToken);
      setState({ status: 'authenticated', user: session.user });
      return session.accessToken;
    } catch {
      setAccessToken(null);
      setState({ status: 'anonymous', user: null });
      return null;
    }
  }, []);

  const bootstrapped = useRef(false);
  useEffect(() => {
    setRefreshHandler(refresh);
    // Once per mount, even under StrictMode's double effects: the refresh
    // cookie rotates on use, so a second parallel refresh would fail.
    if (!bootstrapped.current) {
      bootstrapped.current = true;
      void refreshAccessToken();
    }
    return () => setRefreshHandler(null);
  }, [refresh]);

  const login = useCallback(async (input: LoginInput): Promise<SessionUser> => {
    const session = await authApi.login(input);
    setAccessToken(session.accessToken);
    setState({ status: 'authenticated', user: session.user });
    return session.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setState({ status: 'anonymous', user: null });
      queryClient.removeQueries({ queryKey: ['admin'] });
    }
  }, [queryClient]);

  const value = useMemo(() => ({ state, login, logout }), [state, login, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}
