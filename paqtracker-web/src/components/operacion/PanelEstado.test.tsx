// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { datosRubrica } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { FocoOperacion } from '../../lib/focoOperacion';
import type { IndicadoresApi } from '../../types/api';
import type { DatosOperacion } from '../../types/operacion';
import { PanelEstado } from './PanelEstado';

afterEach(cleanup);

const datos = datosRubrica();
const con = (indicadores: Partial<IndicadoresApi>): DatosOperacion => ({ ...datos, indicadores: { ...datos.indicadores, ...indicadores } });

function montar(props: Partial<React.ComponentProps<typeof PanelEstado>> = {}, conDatos: DatosOperacion = datos) {
  const manejadores = { onAlternar: vi.fn(), onElegir: vi.fn(), onAbrirFlota: vi.fn(), onAbrirAlmacenes: vi.fn() };
  renderConDatos(<PanelEstado abierto foco={null} {...manejadores} {...props} />, conDatos);
  return manejadores;
}
const panel = () => screen.getByRole('complementary', { name: 'Estado de la operación' });
const total = (etiqueta: string) => within(panel()).getByRole('button', { name: new RegExp(`^${etiqueta}:`) });

describe('PanelEstado cerrado', () => {
  it('muestra una franja con los críticos y la ocupación global', () => {
    const m = montar({ abierto: false });
    expect(screen.queryByRole('complementary')).toBeNull();
    const abrir = screen.getByRole('button', { name: /Abrir estado de la operación, \d+ pedidos? críticos?/ });
    expect(abrir.textContent).toContain('Pedidos críticos');
    fireEvent.click(abrir);
    expect(m.onAlternar).toHaveBeenCalled();
    const ocupacion = within(screen.getByRole('region', { name: 'Ocupación global' }));
    fireEvent.click(ocupacion.getByRole('button', { name: /^Flota: 78 %/ }));
    expect(m.onAbrirFlota).toHaveBeenCalled();
    fireEvent.click(ocupacion.getByRole('button', { name: /^Almacenes: 25 %/ }));
    expect(m.onAbrirAlmacenes).toHaveBeenCalled();
  });
});

describe('PanelEstado abierto', () => {
  it('tiene cuatro bloques en orden', () => {
    montar();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Pedidos por holgura',
      'Pedidos por estado',
      'Ocupación',
      'Cumplimiento',
    ]);
  });
  it('no lista pedidos ni unidades por su código', () => {
    montar();
    expect(panel().textContent).not.toMatch(/#\d+|\b[ABM]-\d{2}\b/);
  });
  it.each<[string, FocoOperacion]>([
    ['Críticos', { tipo: 'holgura', nivel: 'ROJO' }],
    ['En espera', { tipo: 'pedidos', estado: 'En espera' }],
    ['Entregados', { tipo: 'pedidos', estado: 'Entregado' }],
    ['Disponibles', { tipo: 'unidades', estado: 'DISPONIBLE' }],
  ])('%s llama a onElegir', (etiqueta, foco) => {
    const m = montar();
    fireEvent.click(total(etiqueta));
    expect(m.onElegir).toHaveBeenCalledWith(foco);
  });
  it('el total elegido queda marcado', () => {
    montar({ foco: { tipo: 'holgura', nivel: 'ROJO' } });
    expect(total('Críticos').getAttribute('aria-pressed')).toBe('true');
    expect(panel().querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
  });
  it('Entregados aclara su lista', () => {
    montar();
    expect(total('Entregados').getAttribute('title')).toBe('Ver los entregados de las últimas 4 h');
  });
  it('cada total mide al menos 24 px de alto', () => {
    montar();
    const totales = panel().querySelectorAll('button[aria-pressed]');
    expect(totales).toHaveLength(11);
    totales.forEach((t) => expect(t.className).toContain('min-h-6'));
  });
  it('sin entregas el cumplimiento dice —', () => {
    montar({}, con({ pedidosEntregadosATiempo: 0, pedidosEntregadosConRetraso: 0, porcentajeCumplimiento: 100 }));
    expect(panel().textContent).not.toContain('100,0 %');
    expect(screen.getByRole('heading', { name: 'Cumplimiento' }).parentElement!.textContent).toContain('—');
  });
  it('flota toda en el almacén: la ocupación dice —', () => {
    montar({}, { ...datos, flota: datos.flota.filter((u) => u.estado === 'DISPONIBLE') });
    const flota = within(screen.getByRole('region', { name: 'Ocupación global' })).getByRole('button', { name: /^Flota: sin unidades fuera/ });
    expect(flota.textContent).toContain('—');
    expect(panel().textContent).not.toContain('NaN');
  });
  it('muestra la antigüedad del dato', () => {
    montar({ segundosDesdeActualizacion: 3 });
    expect(panel().textContent).toContain('actualizado hace 3 s');
  });
  it('incluye Generar reporte de cierre', () => {
    montar();
    expect(within(panel()).getByRole('button', { name: /reporte de cierre|última planificación/ })).toBeTruthy();
  });
});
