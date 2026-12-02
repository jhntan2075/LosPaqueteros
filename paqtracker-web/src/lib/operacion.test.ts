import { describe, expect, it } from 'vitest';
import { INICIO_MS, datosOperacion, pedidoApi, unidadApi } from '../test/fabricas';
import {
  motivoRescate,
  rotuloRescate,
  textoRescate,
  cantidadBloqueos,
  estadoFlota,
  fueraDelAlmacen,
  ocupacionAlmacenes,
  ocupacionFlota,
  pedidosEnRiesgo,
  resumenRiesgo,
  unidadPorCodigo,
} from './operacion';

describe('estado de la flota', () => {
  const datos = datosOperacion({
    unidades: [
      unidadApi({ codigo: 'A-01', estado: 'EN_RUTA', cargaActual: 10, capacidadMaxima: 10 }),
      unidadApi({ id: 2, codigo: 'A-02', estado: 'DISPONIBLE_EN_ALMACEN' }),
      unidadApi({ id: 3, codigo: 'M-01', tipo: 'MOTO', estado: 'EN_REFRIGERIO', cargaActual: 2, capacidadMaxima: 4 }),
      unidadApi({ id: 4, codigo: 'M-02', tipo: 'MOTO', estado: 'FUERA_DE_TURNO' }),
      unidadApi({ id: 5, codigo: 'M-03', tipo: 'MOTO', estado: 'AVERIADA', cargaActual: 0, capacidadMaxima: 4 }),
    ],
  });

  it('cuenta las unidades por estado', () => {
    const flota = estadoFlota(datos);
    expect(flota.total).toBe(5);
    expect(flota.enRuta).toBe(1);
    expect(flota.disponibles).toBe(1);
    expect(flota.fueraDeTurno).toBe(1);
    expect(flota.enRefrigerio.map((u) => u.codigo)).toEqual(['M-01']);
    expect(flota.averiadas.map((u) => u.codigo)).toEqual(['M-03']);
    expect(flota.llenas.map((u) => u.codigo)).toEqual(['A-01']);
  });

  it('calcula la carga a bordo solo con unidades fuera del almacén', () => {
    const porTipo = Object.fromEntries(estadoFlota(datos).porTipo.map((t) => [t.tipo, t]));
    expect(porTipo.AUTO.cargaABordo).toBe(1);
    // Motos fuera: M-01 (2 de 4) y M-03 averiada (0 de 4); M-02 fuera de turno no cuenta.
    expect(porTipo.MOTO.cargaABordo).toBeCloseTo(2 / 8);
    expect(porTipo.BICICLETA.cargaABordo).toBeNull();
  });

  it('fueraDelAlmacen excluye disponibles y fuera de turno', () => {
    const [ruta, libre, , fuera, averiada] = datos.flota;
    expect(fueraDelAlmacen(ruta)).toBe(true);
    expect(fueraDelAlmacen(averiada)).toBe(true);
    expect(fueraDelAlmacen(libre)).toBe(false);
    expect(fueraDelAlmacen(fuera)).toBe(false);
  });

  it('fueraDelAlmacen deja dentro a las en refrigerio o mantenimiento sobre un almacén', () => {
    const central = { x: 27, y: 14 };
    expect(fueraDelAlmacen({ estado: 'EN_REFRIGERIO', posicion: central })).toBe(false);
    expect(fueraDelAlmacen({ estado: 'EN_MANTENIMIENTO', posicion: { x: 57, y: 27 } })).toBe(false);
    expect(fueraDelAlmacen({ estado: 'EN_REFRIGERIO', posicion: { x: 30, y: 14 } })).toBe(true);
    expect(fueraDelAlmacen({ estado: 'AVERIADA', posicion: central })).toBe(true);
    expect(fueraDelAlmacen({ estado: 'EN_RUTA', posicion: central })).toBe(true);
  });

  it('busca unidades por código', () => {
    expect(unidadPorCodigo(datos, 'M-01')?.estado).toBe('EN_REFRIGERIO');
    expect(unidadPorCodigo(datos, 'X-99')).toBeUndefined();
  });
});

describe('riesgo de pedidos', () => {
  const datos = datosOperacion({
    pedidos: [
      pedidoApi({ codigo: '#1', nivelHolgura: 'VERDE' }),
      pedidoApi({ id: 2, codigo: '#2', nivelHolgura: 'AMBAR', horaLimiteMs: INICIO_MS + 30 * 60_000 }),
      pedidoApi({ id: 3, codigo: '#3', nivelHolgura: 'ROJO', horaLimiteMs: INICIO_MS + 10 * 60_000 }),
    ],
  });

  it('lista rojos y ámbar de menor a mayor holgura', () => {
    expect(pedidosEnRiesgo(datos).map((p) => p.codigo)).toEqual(['#3', '#2']);
  });

  it('resume el riesgo con la holgura mínima', () => {
    expect(resumenRiesgo(datos)).toEqual({ rojo: 1, ambar: 1, holguraMinima: '00:10' });
  });

  it('sin pedidos en riesgo la holgura mínima es "—"', () => {
    expect(resumenRiesgo(datosOperacion()).holguraMinima).toBe('—');
  });
});

describe('cantidadBloqueos', () => {
  it('cuenta bloqueos distintos, no los tramos en que se parte cada polilínea', () => {
    const datos = datosOperacion({
      bloqueos: [
        // Polilínea de 3 puntos: se parte en 2 tramos, pero es un solo bloqueo.
        { id: 1, puntos: [{ x: 0, y: 0 }, { x: 0, y: 5 }, { x: 5, y: 5 }], inicioMs: INICIO_MS, finMs: INICIO_MS + 3_600_000 },
        { id: 2, puntos: [{ x: 10, y: 10 }, { x: 10, y: 15 }], inicioMs: INICIO_MS, finMs: INICIO_MS + 3_600_000 },
      ],
    });
    expect(datos.bloqueos).toHaveLength(3); // 2 tramos del primero + 1 del segundo
    expect(cantidadBloqueos(datos)).toBe(2);
  });
});

describe('ocupación global', () => {
  it('flota: carga a bordo sobre la capacidad de las unidades fuera del almacén', () => {
    const o = ocupacionFlota([
      { estado: 'EN_RUTA', posicion: { x: 30, y: 14 }, carga: 20, capacidad: 24 },
      { estado: 'AVERIADA', posicion: { x: 30, y: 20 }, carga: 0, capacidad: 4 },
      { estado: 'DISPONIBLE', posicion: { x: 27, y: 14 }, carga: 0, capacidad: 24 },
      { estado: 'EN_REFRIGERIO', posicion: { x: 27, y: 14 }, carga: 0, capacidad: 8 },
    ]);
    expect(o).toMatchObject({ cantidad: 20, capacidad: 28, nivel: 'AMBAR' });
  });

  it('flota sin unidades fuera: sin dato', () => {
    expect(ocupacionFlota([{ estado: 'DISPONIBLE', posicion: { x: 27, y: 14 }, carga: 0, capacidad: 24 }])).toMatchObject({ fraccion: null, nivel: null });
  });

  it('almacenes: stock de los intermedios sobre su capacidad; el central no cuenta', () => {
    const almacen = (stock: number | null, capacidad: number | null) =>
      ({ id: 'INTERMEDIO_1', stock, capacidad, porcentajeStock: null, nivelStock: null, stockBajo: false }) as const;
    expect(ocupacionAlmacenes([almacen(null, null), almacen(0, 100), almacen(0, 100)])).toMatchObject({ cantidad: 0, capacidad: 200, nivel: 'VACIO' });
    expect(ocupacionAlmacenes([almacen(90, 100), almacen(80, 100)])).toMatchObject({ nivel: 'VERDE' });
    expect(ocupacionAlmacenes([almacen(10, 100), almacen(5, 100)])).toMatchObject({ nivel: 'ROJO' });
  });
});

describe('textos del rescate (trasbordo por avería)', () => {
  const rescate = { unidadAveriada: 'B-03', tipoAveria: 3 as const, pedidos: ['#1', '#2', '#3', '#4'], recibiendo: false };

  it('dicen en palabras del operador quién recoge a quién, por qué y para qué pedidos', () => {
    expect(textoRescate(rescate)).toBe('Va a recoger la carga de B-03');
    expect(textoRescate({ ...rescate, recibiendo: true })).toBe('Recibiendo la carga de B-03');
    expect(motivoRescate(rescate)).toBe('B-03 tiene una avería tipo 3 · así se entregan #1, #2, #3 +1');
    expect(rotuloRescate(rescate)).toBe('rescata B-03');
  });

  it('sin evento ni unidad identificada, el texto sigue siendo comprensible', () => {
    const sinDatos = { unidadAveriada: null, tipoAveria: null, pedidos: [], recibiendo: false };
    expect(textoRescate(sinDatos)).toBe('Va a recoger la carga de una unidad averiada');
    expect(motivoRescate(sinDatos)).toBe('La unidad está averiada · así sus pedidos se entregan a tiempo');
  });
});
