// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES } from '../../hooks/useConsultaMedios';
import { COLOR_SEMAFORO } from '../../lib/semaforo';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { PuntoHolgura } from '../pedidos/iconos';
import { GridMap } from '../map/GridMap';
import { PinDestino } from '../map/simbolos';
import { ModuloOperacion } from './ModuloOperacion';
import { PestanaEstado } from './PestanaEstado';

// Accesibilidad de Operación: ningún nivel depende solo del color y nada queda tapado.

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const nada = () => {};
const pin = (color: string, critico = false) =>
  render(
    <svg>
      <PinDestino color={color} critico={critico} />
    </svg>,
  ).container;
const punto = (nivel: 'ROJO' | 'AMBAR' | 'VERDE') => render(<PuntoHolgura nivel={nivel} />).container.innerHTML;

describe('Holgura sin depender del color (WCAG 1.4.1)', () => {
  it('cada nivel del pin tiene su propia marca: cuadrado, triángulo y "!"', () => {
    expect(pin(COLOR_SEMAFORO.VERDE).querySelector('[data-marca="cuadrado"]')).toBeTruthy();
    cleanup();
    expect(pin(COLOR_SEMAFORO.AMBAR).querySelector('[data-marca="triangulo"]')).toBeTruthy();
    cleanup();
    expect(pin(COLOR_SEMAFORO.ROJO, true).querySelector('[data-marca="exclamacion"]')).toBeTruthy();
  });

  it('el punto de las listas usa las mismas formas que los indicadores', () => {
    expect(punto('VERDE')).toContain('<rect');
    expect(punto('AMBAR')).toContain('<path');
    expect(punto('ROJO')).toContain('<circle');
  });
});

describe('Estado · pedidos críticos', () => {
  it('su fila lleva el mismo pin con "!" que en el mapa', () => {
    const datos = datosRubrica();
    const pedidos = Object.fromEntries(Object.values(datos.pedidos).map((p) => [p.codigo, { ...p, nivel: 'ROJO' as const }]));
    const { container } = renderConDatos(
      <PestanaEstado foco={null} onElegir={nada} onSeleccionar={nada} onCentrar={nada} onRegistrarAveria={nada} />,
      { ...datos, pedidos },
    );
    expect(container.querySelector('section[aria-label="Pedidos críticos"] [data-marca="exclamacion"]')).toBeTruthy();
  });
});

describe('Estado · bloques de holgura', () => {
  const total = (etiqueta: string) => screen.getByRole('button', { name: new RegExp(`^${etiqueta}:`) });
  const manejadores = { onElegir: nada, onSeleccionar: nada, onCentrar: nada, onRegistrarAveria: nada };

  it('en cero no se pinta de alarma y los tres miden lo mismo', () => {
    const datos = datosRubrica();
    const pedidos = Object.fromEntries(Object.values(datos.pedidos).map((p) => [p.codigo, { ...p, nivel: 'VERDE' as const }]));
    renderConDatos(<PestanaEstado foco={null} {...manejadores} />, { ...datos, pedidos });
    expect(total('Críticos').getAttribute('aria-label')).toBe('Críticos: 0');
    expect(total('Críticos').className).not.toContain('bg-critical-600');
    expect(total('Ajustados').className).not.toContain('bg-warn-700');
    expect(total('Holgados').className).toContain('bg-ok-700');
    expect(total('Críticos').parentElement!.className).toContain('grid-cols-3');
  });
});

describe('Panel flotante (bajo 1280 px)', () => {
  const medios = (...ciertas: string[]) =>
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: ciertas.includes(consulta), addEventListener() {}, removeEventListener() {} }));
  const controles = () => screen.getByRole('button', { name: 'Acercar' }).parentElement!;
  const operacion = (subvista: 'vivo' | 'resumen') => renderConDatos(<ModuloOperacion subvista={subvista} onCambiarSubvista={nada} />);

  it('con el panel abierto, los controles del mapa se corren fuera de él', () => {
    medios(CONSULTA_PANELES_FLOTANTES);
    operacion('resumen');
    expect(parseInt(controles().style.right, 10)).toBeGreaterThan(100);
  });

  it('cerrado, en pantalla ancha o en celular, quedan en su esquina', () => {
    medios(CONSULTA_PANELES_FLOTANTES);
    operacion('vivo');
    expect(controles().style.right).toBe('16px');
    cleanup();
    medios();
    operacion('resumen');
    expect(controles().style.right).toBe('16px');
    cleanup();
    medios(CONSULTA_PANELES_FLOTANTES, CONSULTA_CELULAR);
    operacion('resumen');
    expect(controles().style.right).toBe('16px');
  });

  it('si queda poco mapa libre, la versión sube a la esquina de arriba para no quedar bajo la escala (A01)', () => {
    // El mapa de prueba mide 1200 px: con 800 tapados quedan 400 libres; con 276, 924.
    const pie = (anchoPanelDerecho: number) => {
      renderConDatos(
        <GridMap unidades={[]} destinos={[]} bloqueos={[]} seleccion={null} riesgo={{ rojo: 0, ambar: 0 }} onSeleccionar={nada} onAbrirIncidencias={nada} acotada anchoPanelDerecho={anchoPanelDerecho} pie={<span>versión</span>} />,
      );
      const clases = screen.getByText('versión').parentElement!.className;
      cleanup();
      return clases;
    };
    expect(pie(800)).toContain('top-3');
    expect(pie(800)).not.toContain('bottom-3');
    expect(pie(276)).toContain('bottom-3');
    expect(pie(0)).toContain('bottom-3');
  });

  it('abrir y cerrar el panel no deja los controles desplazados', () => {
    medios(CONSULTA_PANELES_FLOTANTES);
    operacion('resumen');
    fireEvent.keyDown(window, { key: 'f' });
    expect(controles().style.right).toBe('16px');
  });
});
