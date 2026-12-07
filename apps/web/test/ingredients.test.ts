import { describe, expect, it } from 'vitest';

import { splitIngredients } from '../src/lib/ingredients';

describe('splitIngredients', () => {
  it('splits on commas and semicolons, trimming each entry', () => {
    expect(splitIngredients('Domates, salatalık ;  kekik')).toEqual([
      'Domates',
      'salatalık',
      'kekik',
    ]);
  });

  it('keeps commas inside parentheses with their entry', () => {
    expect(
      splitIngredients('Patlıcan, beşamel (süt, tereyağı, buğday unu, yumurta), tarçın'),
    ).toEqual(['Patlıcan', 'beşamel (süt, tereyağı, buğday unu, yumurta)', 'tarçın']);
  });

  it('drops empty entries', () => {
    expect(splitIngredients(' , Bal,, ')).toEqual(['Bal']);
    expect(splitIngredients('')).toEqual([]);
  });
});
