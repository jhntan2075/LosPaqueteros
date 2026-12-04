import { describe, expect, it } from 'vitest';
import { RANGOS_POR_DEFECTO } from '../../config/rangosSemaforo';
import type { RangosSemaforoApi } from '../../types/api';
import { aFormulario, aRangos, bandasDe, mismosRangos } from './formularioRangos';

const con = (cambios: Partial<RangosSemaforoApi>): RangosSemaforoApi => ({ ...RANGOS_POR_DEFECTO, ...cambios });

describe('aFormulario / aRangos', () => {
  it('ida y vuelta: los rangos por defecto se escriben en porcentaje y vuelven iguales', () => {
    const formulario = aFormulario(RANGOS_POR_DEFECTO);

    expect(formulario.holgura).toEqual({ rojo: '15', ambar: '40' });
    expect(formulario.inventario).toEqual({ vacio: '0', rojo: '20', ambar: '50' });
    expect(mismosRangos(aRangos(formulario), RANGOS_POR_DEFECTO)).toBe(true);
  });

  it('un campo vacío queda como NaN para que la validación lo marque', () => {
    const formulario = aFormulario(RANGOS_POR_DEFECTO);
    formulario.holgura.rojo = '';

    expect(Number.isNaN(aRangos(formulario).holgura.rojo)).toBe(true);
  });

  it('el stock lleva su vacío en ocupacionAlmacen con los cortes de stock cruzados que exige la API', () => {
    const formulario = aFormulario(RANGOS_POR_DEFECTO);
    formulario.inventario = { vacio: '5', rojo: '20', ambar: '50' };

    expect(aRangos(formulario).ocupacionAlmacen).toEqual({ vacio: 0.05, ambar: 0.2, rojo: 0.5 });
  });

  it('acepta coma decimal', () => {
    const formulario = aFormulario(RANGOS_POR_DEFECTO);
    formulario.holgura.rojo = '12,5';

    expect(aRangos(formulario).holgura.rojo).toBeCloseTo(0.125);
  });
});

describe('mismosRangos', () => {
  it('distingue rangos que difieren en un umbral', () => {
    expect(mismosRangos(RANGOS_POR_DEFECTO, { ...RANGOS_POR_DEFECTO })).toBe(true);
    expect(mismosRangos(RANGOS_POR_DEFECTO, con({ holgura: { rojo: 0.1, ambar: 0.4 } }))).toBe(false);
  });
});

describe('bandasDe', () => {
  it('holgura: crítico, ajustado y holgado cubren de 0 a 100 %', () => {
    const bandas = bandasDe('holgura', RANGOS_POR_DEFECTO)!;

    expect(bandas.map((b) => [b.nivel, b.desde, b.hasta])).toEqual([
      ['ROJO', 0, 0.15],
      ['AMBAR', 0.15, 0.4],
      ['VERDE', 0.4, 1],
    ]);
    expect(bandas.map((b) => b.texto)).toEqual(['< 15 %', '15 %–40 %', '> 40 %']);
  });

  it('carga de unidades: el vacío en 0 queda sin ancho y el verde parte de cero', () => {
    const bandas = bandasDe('ocupacionUnidad', RANGOS_POR_DEFECTO)!;

    expect(bandas[0]).toMatchObject({ nivel: 'VACIO', desde: 0, hasta: 0, texto: '0' });
    expect(bandas[1]).toMatchObject({ nivel: 'VERDE', desde: 0, hasta: 0.7, texto: '< 70 %' });
    expect(bandas[3]).toMatchObject({ nivel: 'ROJO', desde: 0.9, hasta: 1 });
  });

  it('stock: en un almacén, bajo es rojo y abastecido es verde', () => {
    const bandas = bandasDe('inventario', RANGOS_POR_DEFECTO)!;

    expect(bandas.map((b) => b.nivel)).toEqual(['VACIO', 'ROJO', 'AMBAR', 'VERDE']);
    expect(bandas[1]).toMatchObject({ desde: 0, hasta: 0.2 });
    expect(bandas[3]).toMatchObject({ desde: 0.5, hasta: 1 });
  });

  it('con un vacío mayor que 0, nombra el tramo con "≤"', () => {
    const bandas = bandasDe('ocupacionUnidad', con({ ocupacionUnidad: { vacio: 0.05, ambar: 0.6, rojo: 0.85 } }))!;

    expect(bandas[0].texto).toBe('≤ 5 %');
    expect(bandas[1].texto).toBe('5 %–60 %');
  });

  it('sin vista previa si faltan umbrales o están fuera de orden', () => {
    expect(bandasDe('holgura', con({ holgura: { rojo: 0.5, ambar: 0.4 } }))).toBeNull();
    expect(bandasDe('holgura', con({ holgura: { rojo: Number.NaN, ambar: 0.4 } }))).toBeNull();
    expect(bandasDe('ocupacionUnidad', con({ ocupacionUnidad: { vacio: 0.8, ambar: 0.7, rojo: 0.9 } }))).toBeNull();
    expect(bandasDe('inventario', con({ inventario: { rojo: 0.6, ambar: 0.5 } }))).toBeNull();
  });
});
