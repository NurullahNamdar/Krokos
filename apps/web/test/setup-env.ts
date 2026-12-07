/**
 * Vitest set-up for every web test file.
 *
 * Recent Node versions ship an experimental global `localStorage` that is
 * `undefined` unless Node is started with --localstorage-file. It shadows the
 * jsdom storage Vitest would otherwise install, so component tests saw
 * "Cannot read properties of undefined". Point the globals back at jsdom's own
 * Web Storage (or, failing that, an in-memory one). Node-environment test files
 * have no DOM and are left untouched.
 */

/** Minimal spec-shaped Web Storage, used only if jsdom's cannot be reached. */
class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    this.items.set(key, String(value));
  }
}

/** The current global, or undefined — some Node versions throw from the getter. */
function currentStorage(key: 'localStorage' | 'sessionStorage'): Storage | undefined {
  try {
    return (globalThis as Partial<Record<typeof key, Storage>>)[key];
  } catch {
    return undefined;
  }
}

const hasDom = typeof document !== 'undefined';
const jsdomWindow = (globalThis as { jsdom?: { window?: Window } }).jsdom?.window;

if (hasDom) {
  for (const key of ['localStorage', 'sessionStorage'] as const) {
    if (currentStorage(key) !== undefined) {
      continue; // the environment's storage works: keep it
    }
    Object.defineProperty(globalThis, key, {
      configurable: true,
      enumerable: true,
      value: jsdomWindow?.[key] ?? new MemoryStorage(),
    });
  }
}
