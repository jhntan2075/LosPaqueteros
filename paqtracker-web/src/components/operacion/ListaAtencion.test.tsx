// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { datosRubrica } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { alertasOperacion } from '../../lib/atencion';
import { ListaAtencion } from './ListaAtencion';

afterEach(cleanup);

describe('ListaAtencion', () => {
  it('lista por gravedad y filtra por tipo', () => {
    renderConDatos(<ListaAtencion onSeleccionar={() => {}} onCentrar={() => {}} onRegistrarAveria={() => {}} />);
    const filtros = within(screen.getByRole('group', { name: 'Tipo de alerta' }));
    expect(filtros.getByRole('button', { name: 'Todas' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(filtros.getByRole('button', { name: 'Almacenes' }));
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

describe('ListaAtencion · por gravedad y sin conteos repetidos', () => {
  const base = datosRubrica();
  const enEspera = (n: number) => {
    const modelo = Object.values(base.pedidos).find((p) => p.estado === 'En espera')!;
    const registro = new Date(base.reloj.getTime() - 24 * 3_600_000);
    const pedidos = Object.fromEntries(
      Array.from({ length: n }, (_, i) => {
        const codigo = `#9${i}`;
        return [codigo, { ...modelo, codigo, registroFecha: registro }];
      }),
    );
    return { ...base, pedidos };
  };
  const montar = (datos = base) =>
    renderConDatos(<ListaAtencion onSeleccionar={() => {}} onCentrar={() => {}} onRegistrarAveria={() => {}} />, datos);

  it('separa Crítico y Aviso, y los avisos muestran 6 con "Mostrar N más"', () => {
    const datos = enEspera(9);
    montar(datos);
    const avisos = within(screen.getByRole('region', { name: 'Aviso' }));
    expect(within(screen.getByRole('region', { name: 'Crítico' })).getByRole('button', { name: /Bicicleta B-01/ })).toBeTruthy();
    expect(avisos.getAllByRole('listitem')).toHaveLength(6);
    const total = alertasOperacion(datos).filter((a) => a.gravedad === 'aviso').length;
    fireEvent.click(screen.getByRole('button', { name: `Mostrar ${total - 6} más` }));
    expect(avisos.getAllByRole('listitem')).toHaveLength(total);
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar menos' }));
    expect(avisos.getAllByRole('listitem')).toHaveLength(6);
  });

  it('los filtros no repiten conteos', () => {
    montar();
    const filtros = within(screen.getByRole('group', { name: 'Tipo de alerta' }));
    expect(filtros.getByRole('button', { name: 'Todas' })).toBeTruthy();
    filtros.getAllByRole('button').forEach((b) => expect(b.textContent).not.toMatch(/\d/));
  });

  it('Registrar avería está aunque no haya alertas', () => {
    montar({ ...datosRubrica({ tipoEscenario: 'DIA_A_DIA' }), flota: [], pedidos: {}, bloqueos: [], almacenes: [] });
    expect(screen.getByText('Nada requiere atención ahora.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Registrar avería' })).toBeTruthy();
  });
});
