// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { SIN_FILTROS } from '../../lib/filtrosMapa';
import { clienteApi } from '../../services/clienteApi';
import type { DatosOperacion } from '../../types/operacion';
import { FiltrosMapa } from '../map/FiltrosMapa';
import { BarraInstrumentos } from './BarraInstrumentos';
import { DialogoAyudaOperacion } from './DialogoAyudaOperacion';
import { ModuloOperacion } from './ModuloOperacion';
import { PanelLateral } from './PanelLateral';

// Textos de Operación (rúbrica G13): un solo nombre por concepto y sin ambigüedades.

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
  vi.spyOn(clienteApi, 'detallePedido').mockResolvedValue({ hitos: [] } as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const nada = () => {};
const panel = (seleccion: React.ComponentProps<typeof PanelLateral>['seleccion'], datos: DatosOperacion = datosRubrica()) =>
  renderConDatos(<PanelLateral variante="columna" seleccion={seleccion} onSeleccionar={nada} onCerrar={nada} onCentrar={nada} />, datos);
const texto = () => document.body.textContent!;

describe('Textos de Operación', () => {
  it('la ayuda habla de un solo panel', () => {
    renderConDatos(<DialogoAyudaOperacion onCerrar={nada} atajosActivos onCambiarAtajos={nada} />);
    expect(screen.getByText('Solo mapa (oculta el panel)')).toBeTruthy();
  });

  it('la cantidad de un pedido se dice en paquetes', () => {
    panel({ tipo: 'pedido', codigo: '#1001' });
    expect(texto()).not.toContain('unidades de P');
    expect(screen.getByText('Cantidad').parentElement!.textContent).toMatch(/\d+ paq\./);
  });

  it('el detalle de la unidad dice su posición y cuántos pedidos críticos lleva', () => {
    const datos = datosRubrica();
    const flota = datos.flota.map((u) => (u.codigo === 'A-01' ? { ...u, paradas: u.paradas.map((p) => ({ ...p, nivel: 'ROJO' as const })) } : u));
    panel({ tipo: 'vehiculo', codigo: 'A-01' }, { ...datos, flota });
    expect(texto()).toMatch(/Posición \(\d+,\d+\)/);
    expect(texto()).toMatch(/\d+ críticos?/);
    expect(texto()).not.toContain('en rojo');
  });

  it('un pedido en espera dice que no tiene unidad y el día de su límite', () => {
    const datos = datosRubrica();
    const [pedido] = Object.values(datos.pedidos).filter((p) => p.estado !== 'Entregado');
    const limite = new Date(datos.reloj.getTime() + 24 * 3_600_000);
    const enEspera = { ...pedido, estado: 'En espera' as const, unidad: '—', fracciones: [], horaLimiteFecha: limite };
    panel({ tipo: 'pedidos' }, { ...datos, flota: [], pedidos: { [pedido.codigo]: enEspera } });
    expect(texto()).toMatch(/Sin unidad · límite mañana \d{2}:\d{2}/);
  });

  it('la operación día a día no habla de minutos simulados; la simulación sí', () => {
    panel({ tipo: 'bitacora' }, { ...datosRubrica(), tipoEscenario: 'DIA_A_DIA' });
    expect(texto()).toContain('en los últimos 30 min');
    expect(texto()).not.toContain('simulados');
    cleanup();
    panel({ tipo: 'bitacora' }, { ...datosRubrica(), tipoEscenario: 'SIMULACION_PERIODO' });
    expect(texto()).toContain('en los últimos 30 min simulados');
  });

  it('los filtros del mapa aclaran que cuentan lo que está en el mapa', () => {
    const niveles = { VACIO: 0, VERDE: 0, AMBAR: 0, ROJO: 0 };
    renderConDatos(
      <FiltrosMapa
        filtros={SIN_FILTROS}
        onCambiar={nada}
        onCerrar={nada}
        conteos={{ tipos: { AUTO: 0, MOTO: 0, BICICLETA: 0 }, carga: niveles, stock: niveles, unidades: { visibles: 2, total: 3 }, almacenes: { visibles: 3, total: 3 } }}
      />,
    );
    expect(texto()).toContain('2 de 3 unidades en el mapa');
  });

  it('Estado desglosa los urgentes', () => {
    renderConDatos(<ModuloOperacion subvista="resumen" onCambiarSubvista={nada} />);
    const desglose = screen.getByRole('note', { name: 'Detalle de urgentes' });
    expect(desglose.textContent).toMatch(/^\d+ urgentes?: .*avería.*pedidos? críticos?/);
    const pestana = screen.getByRole('tab', { name: /^Estado,/ });
    expect(pestana.getAttribute('title')).toBe(desglose.textContent);
  });

  it('la barra cerrada dice que el porcentaje de Flota es carga', () => {
    renderConDatos(<BarraInstrumentos forma="riel" activa={null} onSeleccionar={nada} />);
    expect(within(screen.getByRole('tab', { name: /^Flota:/ })).getByText('de carga')).toBeTruthy();
  });
});
