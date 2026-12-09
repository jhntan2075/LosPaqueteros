// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { PanelLateral } from './PanelLateral';

beforeEach(() => prepararEntornoMapa());
afterEach(cleanup);

const nada = () => {};
type Props = Partial<React.ComponentProps<typeof PanelLateral>>;
const panelCon = (props: Props) => <PanelLateral seleccion={{ tipo: 'incidencias' }} onSeleccionar={nada} onCerrar={nada} onCentrar={nada} {...props} />;

describe('PanelLateral en columna (Operación)', () => {
  it('Estado reúne los totales y lo que requiere atención', () => {
    renderConDatos(panelCon({ variante: 'columna', seleccion: { tipo: 'resumen' } }));
    expect(screen.getByRole('complementary', { name: 'Panel de la operación' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Urgentes:/ })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Averías activas' })).toBeTruthy();
  });
  it('Flota va sin resumen y conserva la lista de unidades', () => {
    renderConDatos(panelCon({ variante: 'columna', seleccion: { tipo: 'flota' } }));
    expect(screen.queryByText(/Estado de la flota/)).toBeNull();
    expect(screen.getByRole('region', { name: 'Todas las unidades' })).toBeTruthy();
  });
  it('la variante flotante conserva la lista y el resumen de Simulación', () => {
    renderConDatos(panelCon({}));
    expect(screen.queryByRole('group', { name: 'Tipo de alerta' })).toBeNull();
    expect(screen.getByText(/Pedidos en riesgo/)).toBeTruthy();
    cleanup();
    renderConDatos(panelCon({ seleccion: { tipo: 'flota' } }));
    expect(screen.getByText(/Estado de la flota/)).toBeTruthy();
  });
  it('filtros.version nueva reabre Pedidos con su filtro', () => {
    renderConDatos(panelCon({ variante: 'columna', seleccion: { tipo: 'pedidos' } }));
    const marcado = (nombre: string) => {
      const boton = screen.getByRole('button', { name: /^Filtrar lista/ });
      if (boton.getAttribute('aria-expanded') === 'false') fireEvent.click(boton);
      return within(screen.getByRole('group', { name: 'Filtrar pedidos' })).getByRole('button', { name: new RegExp(`^${nombre}`) }).getAttribute('aria-pressed');
    };
    expect(marcado('Todos')).toBe('true');
    cleanup();
    renderConDatos(panelCon({ variante: 'columna', seleccion: { tipo: 'pedidos' }, filtros: { version: 1, pedidos: 'CRITICOS' } }));
    expect(marcado('Urgentes')).toBe('true');
  });
  it('filtros abre Flota con su estado', () => {
    renderConDatos(panelCon({ variante: 'columna', seleccion: { tipo: 'flota' }, filtros: { version: 1, flota: 'DISPONIBLE' } }));
    fireEvent.click(screen.getByRole('button', { name: /^Filtrar lista/ }));
    const filtros = within(screen.getByRole('group', { name: 'Filtrar unidades' }));
    expect(filtros.getByRole('button', { name: 'Disponibles' }).getAttribute('aria-pressed')).toBe('true');
  });
});
