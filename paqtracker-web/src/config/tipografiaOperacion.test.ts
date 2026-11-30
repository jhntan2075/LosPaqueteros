import { describe, expect, it } from 'vitest';

// Letra mínima de Operación y del mapa: 12 px en texto, sin negrita de 700.

const fuentes = Object.entries(
  import.meta.glob(['../components/{operacion,map}/*.tsx', '!../components/{operacion,map}/*.test.tsx'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>,
);
const conCoincidencia = (patron: RegExp) => fuentes.filter(([, texto]) => patron.test(texto)).map(([ruta]) => ruta);

describe('Tipografía de Operación', () => {
  it('encuentra las fuentes que revisa', () => {
    expect(fuentes.length).toBeGreaterThan(20);
  });

  it('el texto no baja de 12 px', () => {
    expect(conCoincidencia(/\btext-caption\b/)).toEqual([]);
    expect(conCoincidencia(/fontSize=(?:"|\{)(?:[0-9]|10)(?:"|\})/)).toEqual([]);
  });

  it('el único rótulo de 11 px es el número dentro de la insignia de avería', () => {
    expect(conCoincidencia(/fontSize=(?:"|\{)11(?:"|\})/)).toEqual(['../components/map/simbolos.tsx']);
  });

  it('el mapa no usa negrita de 700', () => {
    expect(conCoincidencia(/fontWeight=(?:"|\{)(?:700|800|900|bold)/)).toEqual([]);
  });
});
