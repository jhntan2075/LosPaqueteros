// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { datosRubrica } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { ListaAtencion } from './ListaAtencion';

afterEach(cleanup);

describe('ListaAtencion', () => {
  it('lista por gravedad y filtra por tipo', () => {
    renderConDatos(<ListaAtencion onSeleccionar={() => {}} onCentrar={() => {}} onRegistrarAveria={() => {}} />);
    const filtros = within(screen.getByRole('group', { name: 'Tipo de alerta' }));
    expect(filtros.getByRole('button', { name: /^Todas \d+/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(filtros.getByRole('button', { name: /^Almacenes/ }));
    expect(screen.getAllByRole('listitem').every((li) => /Intermedio/.test(li.textContent ?? ''))).toBe(true);
  });

  it('la fila de una avería abre la unidad', () => {
    const onSeleccionar = vi.fn();
    renderConDatos(<ListaAtencion onSeleccionar={onSeleccionar} onCentrar={() => {}} onRegistrarAveria={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Bicicleta B-01/ }));
    expect(onSeleccionar).toHaveBeenCalledWith({ tipo: 'vehiculo', codigo: 'B-01' });
  });

  it('ofrece registrar una avería cuando la ejecución lo admite', () => {
    const onRegistrarAveria = vi.fn();
    renderConDatos(
      <ListaAtencion onSeleccionar={() => {}} onCentrar={() => {}} onRegistrarAveria={onRegistrarAveria} />,
      datosRubrica({ tipoEscenario: 'DIA_A_DIA' }),
    );
    fireEvent.click(screen.getByRole('button', { name: '+ Registrar avería' }));
    expect(onRegistrarAveria).toHaveBeenCalled();
  });
});
