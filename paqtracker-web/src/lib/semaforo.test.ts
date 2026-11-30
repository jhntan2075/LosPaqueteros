import { describe, expect, it } from 'vitest';
import { COLOR_SEMAFORO, COLOR_STOCK, nivelDeOcupacion, nivelDeStock } from './semaforo';

describe('nivelDeOcupacion', () => {
  it('sin carga es vacío', () => {
    expect(nivelDeOcupacion(0, 10)).toBe('VACIO');
  });

  it('aplica los cortes ámbar (70 %) y rojo (90 %)', () => {
    expect(nivelDeOcupacion(1, 10)).toBe('VERDE');
    expect(nivelDeOcupacion(6, 10)).toBe('VERDE');
    expect(nivelDeOcupacion(7, 10)).toBe('AMBAR');
    expect(nivelDeOcupacion(9, 10)).toBe('ROJO');
    expect(nivelDeOcupacion(10, 10)).toBe('ROJO');
  });

  it('capacidad cero no divide por cero', () => {
    expect(nivelDeOcupacion(5, 0)).toBe('VACIO');
  });
});

describe('nivelDeStock', () => {
  it('verde es lleno y rojo es poco stock, con los mismos cortes que la alerta de la API (20 % y 50 %)', () => {
    expect(nivelDeStock(0, 100)).toBe('VACIO');
    expect(nivelDeStock(10, 100)).toBe('ROJO');
    expect(nivelDeStock(19, 100)).toBe('ROJO');
    expect(nivelDeStock(20, 100)).toBe('AMBAR');
    expect(nivelDeStock(49, 100)).toBe('AMBAR');
    expect(nivelDeStock(50, 100)).toBe('VERDE');
    expect(nivelDeStock(100, 100)).toBe('VERDE');
  });

  it('el almacén vacío se pinta de rojo; la unidad vacía sigue en gris', () => {
    expect(COLOR_STOCK.VACIO).toBe(COLOR_SEMAFORO.ROJO);
    expect(COLOR_STOCK.VERDE).toBe(COLOR_SEMAFORO.VERDE);
    expect(COLOR_SEMAFORO.VACIO).not.toBe(COLOR_SEMAFORO.ROJO);
  });
});
