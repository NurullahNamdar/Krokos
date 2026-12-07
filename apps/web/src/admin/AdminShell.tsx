import { loginSchema } from '@krokos/shared';
import { Suspense, useState, type SubmitEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';

import { Wordmark } from '../components/brand';
import { LanguageSwitcher, ThemeToggle } from '../components/layout';
import { Alert, Button, LoadingBlock, TextField } from '../components/ui';
import { cn } from '../components/classes';
import { AuthProvider } from '../lib/auth';
import { useAuth } from '../lib/auth-context';
import { describeError, zodToFieldErrors, type FieldErrors } from '../lib/errors';

/** Every /admin route shares one auth session. */
export function AdminRoot() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

function RequireAuth({ children }: { readonly children: ReactNode }) {
  const { t } = useTranslation();
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading') {
    return (
      <div className="container-page">
        <LoadingBlock label={t('common.loading')} />
      </div>
    );
  }
  if (state.status === 'anonymous') {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

export function AdminLoginPage() {
  const { t } = useTranslation();
  const { state, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/admin';
  if (state.status === 'authenticated') {
    return <Navigate to={from} replace />;
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(zodToFieldErrors(t, parsed.error));
      return;
    }
    setErrors({});
    setFailure(null);
    setBusy(true);
    try {
      await login(parsed.data);
      await navigate(from, { replace: true });
    } catch (error) {
      setFailure(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-12">
      <div className="w-full max-w-sm">
        <Link to="/" className="text-ink mb-10 inline-block">
          <Wordmark />
        </Link>
        <h1 className="text-3xl">{t('admin.loginTitle')}</h1>
        <form noValidate onSubmit={(event) => void submit(event)} className="mt-8 space-y-4">
          <TextField
            label={t('admin.email')}
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={errors['email']}
          />
          <TextField
            label={t('admin.password')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors['password']}
          />
          {failure ? <Alert tone="error">{describeError(t, failure)}</Alert> : null}
          <Button
            type="submit"
            size="lg"
            className="w-full"
            busy={busy || state.status === 'loading'}
          >
            {busy ? t('admin.signingIn') : t('admin.signIn')}
          </Button>
        </form>
      </div>
    </main>
  );
}

export function AdminLayout() {
  const { t } = useTranslation();
  const { state, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = state.user?.role === 'ADMIN';

  const links = [
    { to: '/admin', label: t('admin.dashboard'), end: true },
    { to: '/admin/orders', label: t('admin.orders') },
    { to: '/admin/reservations', label: t('admin.reservations') },
    { to: '/admin/menu', label: t('admin.menu') },
    ...(isAdmin ? [{ to: '/admin/staff', label: t('admin.staff') }] : []),
  ];

  return (
    <RequireAuth>
      <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
        <aside className="border-line bg-surface border-b lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3 px-5 py-4 lg:block lg:py-6">
            <Link to="/admin" className="text-ink">
              <Wordmark />
            </Link>
            <div className="flex items-center gap-1 lg:mt-6">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </div>
          <nav aria-label={t('admin.title')} className="overflow-x-auto px-3 pb-3 lg:px-3">
            <ul className="flex w-max gap-1 lg:w-auto lg:flex-col">
              {links.map((link) => (
                <li key={link.to}>
                  <NavLink
                    to={link.to}
                    end={'end' in link ? link.end : false}
                    className={({ isActive }) =>
                      cn(
                        'block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition',
                        isActive
                          ? 'bg-ink text-canvas'
                          : 'text-muted hover:bg-raised hover:text-ink',
                      )
                    }
                  >
                    {link.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="border-line hidden border-t px-5 py-4 text-sm lg:absolute lg:inset-x-0 lg:bottom-0 lg:block">
            <p className="truncate font-medium">{state.user?.fullName}</p>
            <p className="text-muted truncate text-xs">{state.user?.email}</p>
            <div className="mt-3 flex gap-3 text-xs">
              <Link to="/" className="text-muted hover:text-ink">
                {t('admin.viewSite')}
              </Link>
              <button
                type="button"
                className="text-muted hover:text-ink"
                onClick={() => void logout().then(() => navigate('/admin/login'))}
              >
                {t('admin.signOut')}
              </button>
            </div>
          </div>
        </aside>
        <main className="min-w-0 px-5 py-8 sm:px-8 lg:px-10">
          <Suspense fallback={<LoadingBlock label={t('common.loading')} />}>
            <Outlet />
          </Suspense>
          <button
            type="button"
            className="text-muted mt-12 text-xs underline lg:hidden"
            onClick={() => void logout().then(() => navigate('/admin/login'))}
          >
            {t('admin.signOut')}
          </button>
        </main>
      </div>
    </RequireAuth>
  );
}

export function AdminPageTitle({
  title,
  children,
}: {
  readonly title: string;
  readonly children?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-4xl">{title}</h1>
      {children}
    </div>
  );
}
