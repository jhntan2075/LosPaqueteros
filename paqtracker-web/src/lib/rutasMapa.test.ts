import { describe, expect, it } from 'vitest';
import type { Parada } from '../types/operacion';
import { COLOR_SEMAFORO } from './semaforo';
import {
  carrilesDeRutas,
  COLOR_RUTA_RETORNO,
  GROSOR_RUTA,
  grupoDeRuta,
  nivelDeRuta,
  segmentosDeTramos,
  tramosPendientes,
  tramosUnitarios,
  trazoDeRuta,
} from './rutasMapa';

const parada = (nivel: Parada['nivel']): Parada => ({ pedido: '#1', destino: { x: 0, y: 0 }, cantidad: 1, eta: '', holgura: '01:00', nivel });

describe('Rutas del mapa · color por holgura y grosor por tipo', () => {
  it('toma la holgura más ajustada entre las paradas que le quedan', () => {
    expect(nivelDeRuta({ paradas: [parada('VERDE'), parada('ROJO'), parada('AMBAR')] })).toBe('ROJO');
    expect(nivelDeRuta({ paradas: [parada('VERDE'), parada('AMBAR')] })).toBe('AMBAR');
    expect(nivelDeRuta({ paradas: [] })).toBeNull();
  });

  it('colorea con el semáforo y el grosor depende del tipo; el regreso al almacén queda gris y fino', () => {
    expect(trazoDeRuta({ tipo: 'AUTO', paradas: [parada('AMBAR')] })).toMatchObject({ color: COLOR_SEMAFORO.AMBAR, grosor: GROSOR_RUTA.AUTO });
    expect(trazoDeRuta({ tipo: 'BICICLETA', paradas: [] })).toMatchObject({ color: COLOR_RUTA_RETORNO, grosor: 2 });
  });

  it('los grosores van de auto a bicicleta y quedan entre 2 y 4 px (C31)', () => {
    expect(GROSOR_RUTA.AUTO).toBeGreaterThan(GROSOR_RUTA.MOTO);
    expect(GROSOR_RUTA.MOTO).toBeGreaterThan(GROSOR_RUTA.BICICLETA);
    for (const g of Object.values(GROSOR_RUTA)) {
      expect(g).toBeGreaterThanOrEqual(2);
      expect(g).toBeLessThanOrEqual(4);
    }
  });
});

describe('Rutas del mapa · carriles en calles compartidas', () => {
  it('las rutas que comparten un tramo toman carriles distintos; las que no, quedan en 0', () => {
    const carriles = carrilesDeRutas([
      { codigo: 'A-01', puntos: [{ x: 0, y: 0 }, { x: 5, y: 0 }] },
      { codigo: 'M-01', puntos: [{ x: 3, y: 0 }, { x: 3, y: 0 }, { x: 8, y: 0 }] },
      { codigo: 'B-01', puntos: [{ x: 4, y: 0 }, { x: 2, y: 0 }] },
      { codigo: 'A-02', puntos: [{ x: 0, y: 10 }, { x: 0, y: 20 }] },
    ]);
    expect(carriles.get('A-02')).toBe(0);
    const compartidas = ['A-01', 'B-01', 'M-01'].map((c) => carriles.get(c));
    expect(new Set(compartidas).size).toBe(3);
  });
});

describe('Rutas del mapa · una sola línea por tipo y color', () => {
  it('agrupa por tipo y holgura; todos los regresos al almacén van juntos', () => {
    expect(grupoDeRuta({ tipo: 'AUTO', paradas: [parada('VERDE')] })).toBe(grupoDeRuta({ tipo: 'AUTO', paradas: [parada('VERDE'), parada('VERDE')] }));
    expect(grupoDeRuta({ tipo: 'AUTO', paradas: [parada('VERDE')] })).not.toBe(grupoDeRuta({ tipo: 'MOTO', paradas: [parada('VERDE')] }));
    expect(grupoDeRuta({ tipo: 'AUTO', paradas: [parada('VERDE')] })).not.toBe(grupoDeRuta({ tipo: 'AUTO', paradas: [parada('ROJO')] }));
    expect(grupoDeRuta({ tipo: 'AUTO', paradas: [] })).toBe(grupoDeRuta({ tipo: 'BICICLETA', paradas: [] }));
  });

  it('une los tramos superpuestos de varias rutas en segmentos rectos sin repetir', () => {
    const tramos = tramosUnitarios([{ x: 0, y: 0 }, { x: 5, y: 0 }]);
    tramosUnitarios([{ x: 3, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 2 }]).forEach((t) => tramos.add(t));
    expect(segmentosDeTramos(tramos)).toEqual([
      [{ x: 0, y: 0 }, { x: 8, y: 0 }],
      [{ x: 8, y: 0 }, { x: 8, y: 2 }],
    ]);
  });

  it('a mitad de cuadra separa la punta hasta el siguiente cruce', () => {
    const { tramos, punta } = tramosPendientes([{ x: 2.4, y: 0 }, { x: 5, y: 0 }]);
    expect(punta).toEqual([{ x: 2.4, y: 0 }, { x: 3, y: 0 }]);
    expect(segmentosDeTramos(tramos)).toEqual([[{ x: 3, y: 0 }, { x: 5, y: 0 }]]);
  });

  it('dibuja cada segmento en el sentido de avance, para que el punteado animado vaya hacia donde va la unidad', () => {
    const { tramos } = tramosPendientes([{ x: 5, y: 2 }, { x: 5, y: 0 }, { x: 1, y: 0 }]);
    expect(segmentosDeTramos(tramos)).toEqual([
      [{ x: 5, y: 0 }, { x: 1, y: 0 }],
      [{ x: 5, y: 2 }, { x: 5, y: 0 }],
    ]);
  });

  it('a mitad de cuadra en sentido decreciente, la punta y el resto avanzan hacia x menor', () => {
    const { tramos, punta } = tramosPendientes([{ x: 4.6, y: 0 }, { x: 1, y: 0 }]);
    expect(punta).toEqual([{ x: 4.6, y: 0 }, { x: 4, y: 0 }]);
    expect(segmentosDeTramos(tramos, [{ x: 4, y: 0 }])).toEqual([[{ x: 4, y: 0 }, { x: 1, y: 0 }]]);
  });
});
