const TABLE_PREFIXES = [
  'refresh_tokens_',
  'menu_categories_',
  'menu_items_',
  'order_items_',
  'reservations_',
  'orders_',
  'users_',
];

const snakeToCamel = (value: string): string =>
  value.replace(/_([a-z0-9])/g, (_match, char: string) => char.toUpperCase());

/**
 * Prisma reports the violated unique index either as a list of columns
 * (["idempotency_key"]) or as the index name ("orders_idempotency_key_key").
 * Both are normalised to model field names (["idempotencyKey"]).
 */
export function normaliseUniqueTarget(target: unknown): string[] {
  const entries = Array.isArray(target) ? target : [target];
  return entries
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => {
      let column = entry;
      const prefix = TABLE_PREFIXES.find((candidate) => column.startsWith(candidate));
      if (prefix && column.endsWith('_key')) {
        column = column.slice(prefix.length, -'_key'.length);
      }
      return snakeToCamel(column);
    });
}
