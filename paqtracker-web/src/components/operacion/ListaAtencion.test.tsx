// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { alertasOperacion } from '../../lib/atencion';
import { datosRubrica } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { DatosOperacion } from '../../types/operacion';
import { ListaAtencion } from './ListaAtencion';

afterEach(cleanup);

const base = datosRubrica();
const montar = (datos: DatosOperacion = base, props: Partial<React.ComponentProps<typeof ListaAtencion>> = {}) =>
  renderConDatos(<ListaAtencion onSeleccionar={() => {}} onCentrar={() => {}} onRegistrarAveria={() => {}} {...props} />, datos);
const grupos = () => screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
const avisos = () => screen.getByRole('button', { name: /^Avisos/ });

describe('ListaAtencion · por tema, con lo urgente primero', () => {
  it('van averías activas, stock bajo y pedidos críticos; el stock bajo antes, para que no quede fuera de la vista', () => {
    montar();
    expect(grupos()).toEqual(['Averías activas', 'Stock bajo', 'Pedidos críticos', 'Avisos']);
    expect(screen.queryByRole('group', { name: 'Tipo de alerta' })).toBeNull();
  });

  it('la fila de una avería dice tipo, regreso y nodo, y abre la unidad', () => {
    const onSeleccionar = vi.fn();
    montar(base, { onSeleccionar });
    const fila = within(screen.getByRole('region', { name: 'Averías activas' })).getByRole('button', { name: /Bicicleta B-01/ });
    expect(fila.textContent).toMatch(/Tipo 1/i);
    expect(fila.textContent).toContain('(10,10)');
    fireEvent.click(fila);
    expect(onSeleccionar).toHaveBeenCalledWith({ tipo: 'vehiculo', codigo: 'B-01' });
  });

  it('en el día a día ofrece registrar un bloqueo aunque no haya ninguno, y abre su diálogo', () => {
    montar({ ...datosRubrica({ tipoEscenario: 'DIA_A_DIA' }), flota: [], pedidos: {}, bloqueos: [], almacenes: [] });
    const seccion = screen.getByRole('region', { name: 'Bloqueos activos' });
    expect(within(seccion).getByText('Ninguna vía bloqueada.')).toBeTruthy();
    fireEvent.click(within(seccion).getByRole('button', { name: '+ Registrar bloqueo' }));
    expect(screen.getByRole('dialog', { name: 'Registrar bloqueo' })).toBeTruthy();
  });

  it('en una simulación no ofrece registrar bloqueos', () => {
    montar({ ...base, bloqueos: [] });
    expect(screen.queryByRole('button', { name: '+ Registrar bloqueo' })).toBeNull();
  });

  it('ofrece registrar una avería cuando la ejecución lo admite, aunque no haya ninguna', () => {
    const onRegistrarAveria = vi.fn();
    montar({ ...datosRubrica({ tipoEscenario: 'DIA_A_DIA' }), flota: [], pedidos: {}, bloqueos: [], almacenes: [] }, { onRegistrarAveria });
    expect(screen.getByText('Sin averías, stock bajo ni pedidos críticos.')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Stock bajo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+ Registrar avería' }));
    expect(onRegistrarAveria).toHaveBeenCalled();
  });

  it('los avisos van plegados, dicen cuántos son y al abrirlos se listan todos', () => {
    montar();
    const total = alertasOperacion(base).filter((a) => a.gravedad === 'aviso').length;
    expect(avisos().getAttribute('aria-expanded')).toBe('false');
    expect(avisos().textContent).toContain(String(total));
    // Plegados dicen de qué son, no solo cuántos.
    expect(screen.getByRole('region', { name: 'Avisos' }).textContent).toMatch(/\d+ en espera de unidad/);
    const region = () => within(screen.getByRole('region', { name: 'Avisos' }));
    expect(region().queryAllByRole('listitem')).toHaveLength(0);
    fireEvent.click(avisos());
    expect(region().getAllByRole('listitem')).toHaveLength(total);
  });
});
