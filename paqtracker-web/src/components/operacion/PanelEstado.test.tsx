// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSULTA_CELULAR } from '../../hooks/useConsultaMedios';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { PanelEstado } from './PanelEstado';
import { RecursosOperacion } from './RecursosOperacion';

beforeEach(() => {
  prepararEntornoMapa();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('PanelEstado', () => {
  it('cerrado: franja con el contador', () => {
    const onAlternar = vi.fn();
    renderConDatos(<PanelEstado abierto={false} onAlternar={onAlternar} onSeleccionar={() => {}} onCentrar={() => {}} />);
    expect(screen.queryByRole('complementary', { name: 'Estado de la operación' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Abrir estado de la operación, \d+ requieren atención$/ }));
    expect(onAlternar).toHaveBeenCalled();
  });

  it('abierto: recursos y requiere atención', () => {
    renderConDatos(<PanelEstado abierto onAlternar={() => {}} onSeleccionar={() => {}} onCentrar={() => {}} />);
    const panel = within(screen.getByRole('complementary', { name: 'Estado de la operación' }));
    expect(panel.getByRole('heading', { name: 'Requiere atención' })).toBeTruthy();
    expect(panel.getByRole('group', { name: 'Tipo de alerta' })).toBeTruthy();
    expect(panel.getByRole('button', { name: 'Cerrar estado de la operación' })).toBeTruthy();
    expect(panel.queryByRole('region', { name: 'Resultados del día' })).toBeNull();
  });

  it('en celular, el resumen del día va dentro del panel', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === CONSULTA_CELULAR, addEventListener() {}, removeEventListener() {} }));
    renderConDatos(<PanelEstado abierto onAlternar={() => {}} onSeleccionar={() => {}} onCentrar={() => {}} />);
    expect(within(screen.getByRole('complementary', { name: 'Estado de la operación' })).getByRole('region', { name: 'Resultados del día' })).toBeTruthy();
  });

  it('className se combina sobre la raíz en los dos estados', () => {
    const { container } = renderConDatos(
      <PanelEstado abierto={false} onAlternar={() => {}} onSeleccionar={() => {}} onCentrar={() => {}} className="mi-clase" />,
    );
    expect(container.querySelector('.mi-clase')).not.toBeNull();
    cleanup();
    renderConDatos(<PanelEstado abierto onAlternar={() => {}} onSeleccionar={() => {}} onCentrar={() => {}} className="mi-clase" />);
    expect(screen.getByRole('complementary', { name: 'Estado de la operación' }).className).toContain('mi-clase');
  });
});

describe('RecursosOperacion', () => {
  it('recursos: flota por estado, almacenes con semáforo y red vial', () => {
    const onSeleccionar = vi.fn();
    renderConDatos(<RecursosOperacion onSeleccionar={onSeleccionar} />);
    const estados = screen.getByRole('group', { name: 'Unidades por estado' }).textContent;
    ['2 En ruta', '1 Disponibles', '1 Averiadas'].forEach((t) => expect(estados).toContain(t));
    fireEvent.click(screen.getByRole('button', { name: 'Intermedio 1: 40 %, con espacio' }));
    expect(onSeleccionar).toHaveBeenCalledWith({ tipo: 'almacen', codigo: 'INTERMEDIO_1' });
    expect(screen.getByRole('button', { name: 'Intermedio 2: 10 %, con espacio, stock bajo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Central: sin tope' })).toBeTruthy();
    expect(screen.getByText(/bloqueos activos/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver la flota' }));
    expect(onSeleccionar).toHaveBeenLastCalledWith({ tipo: 'flota' });
  });

  it('sin unidades fuera del almacén muestra — en vez de NaN', () => {
    renderConDatos(<RecursosOperacion onSeleccionar={() => {}} />, { ...datosRubrica(), flota: [] });
    expect(document.body.textContent).not.toContain('NaN');
    expect(screen.getByRole('group', { name: 'Carga a bordo por tipo' }).textContent).toContain('—');
  });
});
