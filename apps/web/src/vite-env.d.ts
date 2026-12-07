/**
 * Build-time variables this app reads. Declaring them gives them real types
 * (instead of Vite's `any` index signature) and satisfies
 * `noPropertyAccessFromIndexSignature`. Everything here ends up in the public
 * bundle — never put secrets in a VITE_ variable.
 */
interface ImportMetaEnv {
  /** API prefix; defaults to /api/v1 (same origin, proxied). */
  readonly VITE_API_BASE_URL?: string;
  /** Public site address, e.g. https://krokos.com.tr. */
  readonly VITE_SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
