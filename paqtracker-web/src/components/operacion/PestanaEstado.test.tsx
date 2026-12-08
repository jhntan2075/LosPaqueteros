// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FocoOperacion } from '../../lib/focoOperacion';
import { datosRubrica } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { IndicadoresApi } from '../../types/api';
import type { DatosOperacion } from '../../types/operacion';
import { PestanaEstado } from './PestanaEstado';

// Pestaña "Estado": los totales (cuánto) y debajo lo que requiere atención (qué).

afterEach(cleanup);

const datos = datosRubrica();
const con = (indicadores: Partial<IndicadoresApi>): DatosOperacion => ({ ...datos, indicadores: { ...datos.indicadores, ...indicadores } });

function montar(foco: FocoOperacion | null = null, conDatos: DatosOperacion = datos) {
  const manejadores = { onElegir: vi.fn(), onSeleccionar: vi.fn(), onCentrar: vi.fn(), onRegistrarAveria: vi.fn() };
  renderConDatos(<PestanaEstado foco={foco} {...manejadores} />, conDatos);
  return manejadores;
}
const total = (etiqueta: string) => screen.getByRole('button', { name: new RegExp(`^${etiqueta}:`) });

describe('Estado · totales', () => {
  it('lo que requiere atención va antes de los pedidos por holgura y estado, las unidades y el cumplimiento', () => {
    montar();
    const titulos = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent!);
    const posicion = (patron: RegExp) => titulos.findIndex((t) => patron.test(t));
    expect(titulos[0]).toBe('Averías activas');
    expect(posicion(/^Pedidos activos · \d+$/)).toBeGreaterThan(0);
    expect(posicion(/^Unidades · \d+$/)).toBe(posicion(/^Pedidos activos · \d+$/) + 1);
    expect(document.body.textContent).toContain('a tiempo');
  });

  it.each<[string, FocoOperacion]>([
    ['Críticos', { tipo: 'holgura', nivel: 'ROJO' }],
    ['Ajustados', { tipo: 'holgura', nivel: 'AMBAR' }],
    ['En espera', { tipo: 'pedidos', estado: 'En espera' }],
    ['Entregados', { tipo: 'pedidos', estado: 'Entregado' }],
    ['Disponibles', { tipo: 'unidades', estado: 'DISPONIBLE' }],
  ])('%s llama a onElegir', (etiqueta, foco) => {
    const m = montar();
    fireEvent.click(total(etiqueta));
    expect(m.onElegir).toHaveBeenCalledWith(foco);
  });

  it('el total elegido queda marcado y cada total mide al menos 24 px', () => {
    montar({ tipo: 'holgura', nivel: 'ROJO' });
    expect(total('Críticos').getAttribute('aria-pressed')).toBe('true');
    const totales = document.querySelectorAll('button[aria-pressed]');
    expect(document.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);
    totales.forEach((t) => expect(t.className).toContain('min-h-6'));
  });

  it('refrigerio y fuera de turno solo aparecen si hay alguna unidad así', () => {
    montar();
    expect(screen.queryByRole('button', { name: /^Refrigerio:/ })).toBeNull();
    cleanup();
    montar(null, { ...datos, flota: datos.flota.map((u, i) => (i === 0 ? { ...u, estado: 'EN_REFRIGERIO' as const } : u)) });
    expect(total('Refrigerio')).toBeTruthy();
  });

  it('sin entregas el cumplimiento dice que aún no hay cierres', () => {
    montar(null, con({ pedidosEntregadosATiempo: 0, pedidosEntregadosConRetraso: 0, porcentajeCumplimiento: 100 }));
    expect(document.body.textContent).toContain('Cumplimiento: aún sin entregas cerradas');
    expect(document.body.textContent).not.toContain('100,0 %');
  });

  it('incluye el reporte de cierre', () => {
    montar();
    expect(screen.getByRole('button', { name: /reporte de cierre|última planificación/i })).toBeTruthy();
  });
});

describe('Estado · lo que requiere atención', () => {
  it('lista las averías activas, con la unidad que abre su detalle', () => {
    const m = montar();
    const averias = within(screen.getByRole('region', { name: 'Averías activas' }));
    fireEvent.click(averias.getByRole('button', { name: /Bicicleta B-01/ }));
    expect(m.onSeleccionar).toHaveBeenCalledWith({ tipo: 'vehiculo', codigo: 'B-01' });
  });
});
