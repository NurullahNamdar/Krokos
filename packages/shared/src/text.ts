/**
 * Characters that must never appear in user-supplied text:
 *  - C0 control characters except TAB, LF and CR, plus DEL;
 *  - bidirectional override / isolate controls, which can visually reorder text
 *    ("Trojan Source") and spoof names or notes in the admin panel;
 *  - zero-width characters that hide content or break search/deduplication.
 */
export function containsForbiddenCharacters(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    const isC0Control = code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d;
    const isDelete = code === 0x7f;
    const isBidiControl = (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
    const isZeroWidth = code === 0x200b || code === 0x200c || code === 0x200d || code === 0xfeff;
    if (isC0Control || isDelete || isBidiControl || isZeroWidth) {
      return true;
    }
  }
  return false;
}

/** True when the value contains a line break; used to keep single-line fields single-line. */
export function containsLineBreak(value: string): boolean {
  return value.includes('\n') || value.includes('\r');
}
