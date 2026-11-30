// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EncabezadoCorrida } from './EncabezadoCorrida';

const DIA_MS = 24 * 3600 * 1000;
const INICIO = new Date(2026, 0, 1, 0, 0);

const renderizar = (props: Partial<React.ComponentProps<typeof EncabezadoCorrida>> = {}) =>
  render(
    <EncabezadoCorrida
      escenario="COLAPSO_LOGISTICO"
      estado="EJECUCION"
      inicio={INICIO}
      relojSimulado={new Date(INICIO.getTime() + 297 * DIA_MS)}
      simuladoMs={297 * DIA_MS}
      diasTotales={30}
      transcurridoRealMs={60_000}
      factorAceleracion={180}
      marcas={[]}
      onDetener={async () => true}
      onSalir={() => {}}
      onVerInforme={() => {}}
      {...props}
    />,
  );

afterEach(cleanup);

describe('EncabezadoCorrida', () => {
  it('hasta el colapso: no se limita a los 30 días cargados al inicio ni muestra fecha de fin', () => {
    renderizar();

    expect(screen.getAllByText('Día simulado 298').length).toBeGreaterThan(0);
    expect(screen.queryByText(/de 30/)).toBeNull();
    expect(screen.getByText(/sin fecha de fin/)).toBeTruthy();
    expect(screen.queryByText(/restante/)).toBeNull();
  });

  it('simulación de periodo: sigue mostrando el día sobre el total', () => {
    renderizar({ escenario: 'SIMULACION_PERIODO', diasTotales: 5, simuladoMs: 2 * DIA_MS + 1 });

    expect(screen.getByText('Día 3 de 5')).toBeTruthy();
  });

  it('cambia la velocidad durante la corrida con las opciones fijas', () => {
    const onCambiarVelocidad = vi.fn(async () => {});
    renderizar({ onCambiarVelocidad });

    expect(screen.getByRole('button', { name: '×180' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '×1440' }));

    expect(onCambiarVelocidad).toHaveBeenCalledWith(1440);
  });

  it('una corrida terminada no ofrece cambiar la velocidad', () => {
    renderizar({ estado: 'COLAPSO', onCambiarVelocidad: vi.fn(async () => {}) });

    expect(screen.queryByRole('button', { name: '×1440' })).toBeNull();
  });
});
