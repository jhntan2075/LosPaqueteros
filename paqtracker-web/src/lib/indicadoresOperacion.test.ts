import { describe, expect, it } from 'vitest';
import { datosRubrica } from '../test/rubrica/escenario';
import type { IndicadoresApi } from '../types/api';
import { conteoEstados, conteoHolgura, cumplimiento } from './indicadoresOperacion';

const datos = datosRubrica();
const con = (indicadores: Partial<IndicadoresApi>) => ({ ...datos, indicadores: { ...datos.indicadores, ...indicadores } });

describe('totales de la operación', () => {
  it('cuenta por holgura solo los pedidos no entregados', () => {
    const c = conteoHolgura(datos);
    expect(c.rojo + c.ambar + c.verde).toBe(c.activos);
    expect(c.activos).toBe(Object.values(datos.pedidos).filter((p) => p.estado !== 'Entregado').length);
    expect(c.activos).toBeGreaterThan(0);
  });
  it('un pedido ya entregado que aún viene en la instantánea no cuenta', () => {
    const [primero] = Object.values(datos.pedidos);
    const conEntregado = { ...datos, pedidos: { ...datos.pedidos, [primero.codigo]: { ...primero, estado: 'Entregado' as const } } };
    expect(conteoHolgura(conEntregado).activos).toBe(conteoHolgura(datos).activos - 1);
  });
  it('el nivel global es el de la API, aunque no haya pedidos en rojo (colapso)', () =>
    expect(conteoHolgura(con({ estadoSemaforoGlobal: 'ROJO' })).nivel).toBe('ROJO'));
  it('entregados suma a tiempo y con retraso', () =>
    expect(
      conteoEstados(con({ pedidosEntregadosATiempo: 7, pedidosEntregadosConRetraso: 2, pedidosPendientes: 3, pedidosEnTransito: 4 })),
    ).toEqual({ enEspera: 3, enTransito: 4, entregados: 9 }));
  it('con entregas da el porcentaje de la API y el reparto', () =>
    expect(cumplimiento(con({ pedidosEntregadosATiempo: 9, pedidosEntregadosConRetraso: 1, porcentajeCumplimiento: 90 }))).toEqual({
      porcentaje: 90,
      aTiempo: 9,
      conRetraso: 1,
    }));
  it('sin entregas no hay porcentaje', () =>
    expect(
      cumplimiento(con({ pedidosEntregadosATiempo: 0, pedidosEntregadosConRetraso: 0, porcentajeCumplimiento: 100 })).porcentaje,
    ).toBeNull());
});
