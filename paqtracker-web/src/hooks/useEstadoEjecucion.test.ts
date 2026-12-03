// @vitest-environment jsdom
// El hook importa el cliente STOMP, que necesita window al cargarse.
import { describe, expect, it } from 'vitest';
import type { MensajeEventoApi } from '../types/api';
import { unirEventos } from './useEstadoEjecucion';

const evento = (id: string, timestampSimuladoMs: number): MensajeEventoApi => ({
  id,
  ejecucionId: 'ej',
  tipo: 'PEDIDO_ENTREGADO',
  mensaje: '',
  timestampSimuladoMs,
  detalle: {},
});

const ids = (eventos: MensajeEventoApi[]) => eventos.map((e) => e.id);

describe('unirEventos', () => {
  it('ordena del más reciente al más antiguo por hora simulada, aunque lleguen desordenados', () => {
    expect(ids(unirEventos([evento('b', 100)], [evento('a', 300), evento('c', 200)]))).toEqual(['a', 'c', 'b']);
  });

  it('no repite un evento que llega por el historial y por STOMP', () => {
    const historial = [evento('a', 300), evento('b', 100)];
    expect(ids(unirEventos([evento('a', 300)], historial))).toEqual(['a', 'b']);
  });

  it('a igual hora conserva el orden de llegada: lo nuevo primero', () => {
    expect(ids(unirEventos([evento('nuevo', 100)], [evento('viejo', 100)]))).toEqual(['nuevo', 'viejo']);
  });
});
