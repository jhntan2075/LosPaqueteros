import { describe, expect, it } from 'vitest';
import { latin1 } from './informePdf';

describe('texto del PDF', () => {
  it('reemplaza los signos que las fuentes estándar del PDF no traen', () => {
    expect(latin1('vacío ≤ 0 % · ámbar ≥ 70 %…')).toBe('vacío <= 0 % · ámbar >= 70 %...');
    expect(latin1('×180 · ñandú')).toBe('×180 · ñandú');
  });
});
