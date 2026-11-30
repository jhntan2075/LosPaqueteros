// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES } from '../../hooks/useConsultaMedios';
import { ALTO_MAPA, datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { EstadoFlota } from './EstadoFlota';
import { ModuloOperacion } from './ModuloOperacion';
import { PestanaEstado } from './PestanaEstado';

// Pendientes de la revisión de diseño.

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const nada = () => {};
const operacion = () => renderConDatos(<ModuloOperacion subvista="vivo" onCambiarSubvista={nada} />);

describe('Naranja solo para lo que pide atención', () => {
  it('el refrigerio va en gris y la carga completa en ámbar', () => {
    const datos = datosRubrica();
    const base = datos.flota.find((u) => u.estado === 'EN_RUTA')!;
    const flota = [
      { ...base, codigo: 'A-01', carga: base.capacidad },
      { ...base, codigo: 'A-02', estado: 'EN_REFRIGERIO' as const, carga: 0 },
    ];
    renderConDatos(<EstadoFlota onSeleccionar={nada} compacta />, { ...datos, flota });
    const barraDe = (titulo: string) => screen.getByText(titulo).parentElement!.previousElementSibling!.className;
    expect(barraDe('1 unidad en refrigerio')).toContain('bg-neutral-400');
    expect(barraDe('1 unidad al 100 % de carga')).toContain('bg-warn-500');
  });
});

describe('Un solo juego de símbolos de nivel', () => {
  it('la insignia de Estado usa la marca del semáforo y no ✓ ⚠ ✕', () => {
    const { container } = renderConDatos(<PestanaEstado foco={null} onElegir={nada} onSeleccionar={nada} onCentrar={nada} onRegistrarAveria={nada} />);
    const insignia = container.querySelector('[title="Peor nivel entre los pedidos activos"]')!;
    expect(insignia.querySelector('svg rect, svg path, svg circle')).toBeTruthy();
    expect(insignia.textContent).not.toMatch(/[✓⚠✕]/);
  });
});

describe('Buscador y encabezado', () => {
  it('el buscador muestra el foco en toda la píldora', () => {
    operacion();
    expect(screen.getByRole('search').className).toContain('focus-within:ring-2');
  });

  it('la pantalla tiene su encabezado de nivel 1', () => {
    operacion();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Operación día a día');
  });
});

describe('Celular · la ciudad queda libre de controles', () => {
  const territorio = () => {
    const { container } = operacion();
    const r = container.querySelector('[data-territorio]')!;
    return { arriba: Number(r.getAttribute('y')), abajo: Number(r.getAttribute('y')) + Number(r.getAttribute('height')) };
  };

  it('reserva la franja del buscador arriba y la de los controles abajo', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: consulta === CONSULTA_CELULAR || consulta === CONSULTA_PANELES_FLOTANTES,
      addEventListener() {},
      removeEventListener() {},
    }));
    const { arriba, abajo } = territorio();
    expect(arriba).toBeGreaterThanOrEqual(56);
    expect(abajo).toBeLessThanOrEqual(ALTO_MAPA - 136);
  });

  it('en pantalla ancha la ciudad sigue usando todo el alto', () => {
    const { arriba, abajo } = territorio();
    expect(abajo - arriba).toBeGreaterThan(ALTO_MAPA - 136 - 56);
  });
});
