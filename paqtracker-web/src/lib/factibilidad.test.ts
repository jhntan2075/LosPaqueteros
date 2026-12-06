import { describe, expect, it } from 'vitest';
import type { AlmacenOperacion, UnidadOperacion } from '../types/operacion';
import { almacenesDeSalida, evaluarFactibilidad } from './factibilidad';

const unidad = (estado: UnidadOperacion['estado'], origen: UnidadOperacion['origen']) =>
  ({ estado, origen }) as UnidadOperacion;

const almacen = (id: AlmacenOperacion['id'], stock: number | null) => ({ id, stock }) as AlmacenOperacion;

const ALMACENES_LLENOS = [almacen('CENTRAL', null), almacen('INTERMEDIO_1', 1000), almacen('INTERMEDIO_2', 1000)];

describe('almacenesDeSalida', () => {
  it('con toda la flota en el central, solo sale del central', () => {
    const flota = [unidad('DISPONIBLE', 'CENTRAL'), unidad('DISPONIBLE', 'CENTRAL')];

    expect(almacenesDeSalida(flota, ALMACENES_LLENOS)).toEqual(['CENTRAL']);
  });

  it('ignora las unidades que no están libres y los intermedios sin stock', () => {
    const flota = [unidad('EN_RUTA', 'CENTRAL'), unidad('DISPONIBLE', 'INTERMEDIO_1'), unidad('DISPONIBLE', 'INTERMEDIO_2')];
    const almacenes = [almacen('CENTRAL', null), almacen('INTERMEDIO_1', 0), almacen('INTERMEDIO_2', 500)];

    expect(almacenesDeSalida(flota, almacenes)).toEqual(['INTERMEDIO_2']);
  });
});

describe('evaluarFactibilidad', () => {
  it('con la flota en el central, el origen es el central aunque un intermedio quede más cerca', () => {
    const evaluacion = evaluarFactibilidad({ x: 65, y: 47 }, 90, 36, ['CENTRAL']);

    expect(evaluacion.origen.almacen.id).toBe('CENTRAL');
    expect(evaluacion.origen.km).toBe(38 + 33);
    expect(evaluacion.distancias[0].almacen.id).toBe('INTERMEDIO_2');
  });

  it('con una unidad libre en el intermedio más cercano, sale de ahí', () => {
    const evaluacion = evaluarFactibilidad({ x: 65, y: 47 }, 90, 36, ['CENTRAL', 'INTERMEDIO_2']);

    expect(evaluacion.origen.almacen.id).toBe('INTERMEDIO_2');
    expect(evaluacion.origen.km).toBe(28);
  });

  it('sin unidades libres en ningún almacén, estima desde el central', () => {
    expect(evaluarFactibilidad({ x: 65, y: 47 }, 4, 36, []).origen.almacen.id).toBe('CENTRAL');
  });
});
