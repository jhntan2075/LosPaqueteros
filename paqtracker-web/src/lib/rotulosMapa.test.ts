import { describe, expect, it } from 'vitest';
import { colocarRotulos, type Caja } from './rotulosMapa';

const caja = (x0: number, y0: number): Caja => ({ x0, y0, x1: x0 + 20, y1: y0 + 10 });
const rotulo = (id: string) => ({
  id,
  candidatos: [
    { valor: 'derecha', caja: caja(10, 0) },
    { valor: 'izquierda', caja: caja(-30, 0) },
    { valor: 'abajo', caja: caja(10, 12) },
  ],
});

describe('colocarRotulos', () => {
  it('sin estorbos usa la primera posición', () => {
    expect(colocarRotulos([rotulo('A')], []).get('A')).toBe('derecha');
  });

  it('dos rótulos en el mismo sitio no se enciman', () => {
    const posiciones = colocarRotulos([rotulo('A'), rotulo('B'), rotulo('C')], []);
    expect([...posiciones.values()]).toEqual(['derecha', 'izquierda', 'abajo']);
  });

  it('evita los estorbos ajenos, pero no el propio', () => {
    const estorbo = { ...caja(10, 0), de: 'A' };
    expect(colocarRotulos([rotulo('A')], [estorbo]).get('A')).toBe('derecha');
    expect(colocarRotulos([rotulo('B')], [estorbo]).get('B')).toBe('izquierda');
  });

  it('prefiere quedar dentro del marco', () => {
    const marco: Caja = { x0: -100, y0: -100, x1: 15, y1: 100 };
    expect(colocarRotulos([rotulo('A')], [], marco).get('A')).toBe('izquierda');
  });

  it('si ninguna posición queda libre, elige la menos encimada y no omite el rótulo', () => {
    const estorbos = [caja(10, 0), caja(-30, 0), { x0: 10, y0: 12, x1: 14, y1: 22 }];
    expect(colocarRotulos([rotulo('A')], estorbos).get('A')).toBe('abajo');
  });
});
