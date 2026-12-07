/**
 * Splits a stored ingredient list ("tomato, béchamel (milk, butter), egg; …")
 * into display entries. Commas and semicolons inside parentheses stay with
 * their entry, so "béchamel (milk, butter)" is one ingredient, not three.
 */
export function splitIngredients(list: string): string[] {
  const entries: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of list) {
    if (char === '(') {
      depth += 1;
    } else if (char === ')') {
      depth = Math.max(0, depth - 1);
    }
    if (depth === 0 && (char === ',' || char === ';' || char === '·')) {
      entries.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  entries.push(current);
  return entries.map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}
