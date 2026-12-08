// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { datosRubrica } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { DatosOperacion, EventoBitacora, PestanaPanel } from '../../types/operacion';
import { BarraInstrumentos, type FormaBarra } from './BarraInstrumentos';
import { PestanaEstado } from './PestanaEstado';

// Barra de pestañas (variante D del prototipo docs/prototipos/barra-lateral-variantes.html): íconos del sistema,
// todas con la misma anatomía, Eventos aparte y la selección en azul.

afterEach(cleanup);

const nada = () => {};
const montar = (forma: FormaBarra = 'riel', activa: PestanaPanel | null = null, datos: DatosOperacion = datosRubrica()) =>
  renderConDatos(<BarraInstrumentos forma={forma} activa={activa} onSeleccionar={nada} />, datos);
const pestana = (tipo: PestanaPanel) => document.querySelector<HTMLElement>(`[data-pestana="${tipo}"]`)!;
const lineas = (tipo: PestanaPanel) => [...pestana(tipo).querySelectorAll('[data-linea]')].map((l) => l.textContent);
const arcos = (tipo: PestanaPanel) => [...pestana(tipo).querySelectorAll('circle[stroke-dasharray]')];
const alDia = (): DatosOperacion => ({ ...datosRubrica(), flota: [], pedidos: {}, almacenes: [], eventos: [] });

describe('Barra · íconos del sistema', () => {
  it.each<[PestanaPanel, string]>([
    ['resumen', 'lucide-layout-dashboard'],
    ['pedidos', 'lucide-package'],
    ['flota', 'lucide-truck'],
    ['almacenes', 'lucide-warehouse'],
    ['bitacora', 'lucide-activity'],
  ])('%s usa %s', (tipo, clase) => {
    montar();
    expect(pestana(tipo).querySelector(`.${clase}`)).toBeTruthy();
  });
});

describe('Barra · tamaño de los íconos', () => {
  it('el de Eventos, sin anillo alrededor, mide lo mismo que los demás', () => {
    montar();
    for (const tipo of ['resumen', 'pedidos', 'flota', 'almacenes', 'bitacora'] as const) {
      expect(pestana(tipo).querySelector('svg svg')!.getAttribute('width'), tipo).toBe('18');
    }
  });
});

describe('Barra · Estado es un anillo como sus vecinas', () => {
  it('reparte el anillo por tipo de asunto urgente y dice la cifra debajo', () => {
    const datos = datosRubrica();
    const urgentes = Number(montar('riel', null, datos) && pestana('resumen').getAttribute('aria-label')!.match(/\d+/)![0]);
    expect(arcos('resumen').length).toBeGreaterThan(0);
    expect(arcos('resumen').length).toBeLessThanOrEqual(3);
    arcos('resumen').forEach((a) => expect(a.getAttribute('class')).toContain('stroke-critical-600'));
    expect(pestana('resumen').textContent).toContain(String(urgentes));
    expect(lineas('resumen')).toEqual([urgentes === 1 ? 'urgente' : 'urgentes']);
  });

  it('sin urgentes: anillo verde completo, el mismo ícono y "al día"', () => {
    montar('riel', null, alDia());
    expect(arcos('resumen')).toHaveLength(1);
    expect(arcos('resumen')[0].getAttribute('class')).toContain('stroke-ok-600');
    expect(pestana('resumen').querySelector('.lucide-layout-dashboard')).toBeTruthy();
    expect(pestana('resumen').textContent).toContain('al día');
    expect(lineas('resumen')).toEqual(['sin urgentes']);
  });
});

describe('Barra · una sola línea bajo cada cifra', () => {
  const evento = { id: 'e1', instanteMs: 0, hora: '12:48:20', titulo: 'Entrega', detalle: '', categoria: 'ENTREGA', color: 'gris' } as EventoBitacora;

  it('cada pestaña lleva exactamente una', () => {
    montar('riel', null, { ...datosRubrica(), eventos: [evento] });
    for (const tipo of ['resumen', 'pedidos', 'flota', 'almacenes', 'bitacora'] as const) expect(lineas(tipo), tipo).toHaveLength(1);
    expect(lineas('flota')).toEqual(['de carga']);
    expect(pestana('flota').getAttribute('aria-label')).toContain('disponible');
    expect(lineas('bitacora')).toEqual(['último']);
    expect(pestana('bitacora').textContent).toContain('12:48');
    expect(pestana('bitacora').textContent).not.toContain('12:48:20');
    expect(pestana('bitacora').getAttribute('aria-label')).toContain('12:48:20');
  });

  it('sin datos lo dice, sin dejar huecos', () => {
    montar('riel', null, alDia());
    expect(lineas('flota')).toEqual(['sin salidas']);
    expect(lineas('almacenes')).toEqual(['de stock']);
    expect(lineas('bitacora')).toEqual(['sin eventos']);
  });
});

describe('Barra · orden, selección y contraste', () => {
  it.each<FormaBarra>(['riel', 'tablero', 'fila'])('%s separa Eventos y conserva el orden', (forma) => {
    montar(forma);
    expect(screen.getAllByRole('tab').map((t) => t.dataset.pestana)).toEqual(['resumen', 'pedidos', 'flota', 'almacenes', 'bitacora']);
    expect(pestana('bitacora').previousElementSibling?.hasAttribute('data-separador')).toBe(true);
    expect(document.querySelectorAll('[data-separador]')).toHaveLength(1);
  });

  it('la activa se marca con fondo y borde azul, sin raya ni marca lateral', () => {
    montar('tablero', 'pedidos');
    const clases = pestana('pedidos').className;
    expect(clases).toContain('bg-primary-50');
    expect(clases).toContain('ring-primary-600');
    expect(clases).not.toMatch(/after:|before:/);
    expect(within(pestana('pedidos')).getByText('Pedidos').className).toContain('text-primary-700');
  });

  it('el ámbar del anillo de Pedidos tiene contraste suficiente', () => {
    const datos = datosRubrica();
    // El escenario de la rúbrica no trae pedidos ajustados: sin ellos ese tramo no se dibuja.
    const pedidos = Object.fromEntries(Object.values(datos.pedidos).map((p) => [p.codigo, { ...p, nivel: 'AMBAR' as const }]));
    montar('riel', null, { ...datos, pedidos });
    expect(pestana('pedidos').innerHTML).toContain('stroke-warn-700');
    expect(pestana('pedidos').innerHTML).not.toContain('stroke-warn-500');
  });

  it('al pasar el puntero dice su atajo', () => {
    montar();
    expect(pestana('pedidos').getAttribute('title')).toMatch(/\(2\)$/);
    expect(pestana('bitacora').getAttribute('title')).toMatch(/\(5\)$/);
  });
});

describe('Estado · primero lo que hay que atender', () => {
  it('las secciones urgentes van antes de los totales; bloqueos y avisos, después', () => {
    const datos = datosRubrica();
    const bloqueo = { id: 'BQ-1', idOriginal: 1, desde: { x: 1, y: 1 }, hasta: { x: 2, y: 1 }, fin: '14:30', rutasAfectadas: 0 };
    const { container } = renderConDatos(
      <PestanaEstado foco={null} onElegir={nada} onSeleccionar={nada} onCentrar={nada} onRegistrarAveria={nada} />,
      { ...datos, bloqueos: [bloqueo] },
    );
    const texto = container.textContent!;
    const donde = (fragmento: string | RegExp) => (typeof fragmento === 'string' ? texto.indexOf(fragmento) : texto.search(fragmento));
    expect(donde('Averías activas')).toBeGreaterThanOrEqual(0);
    expect(donde('Averías activas')).toBeLessThan(donde(/Pedidos activos · \d+/));
    expect(donde('Bloqueos activos')).toBeGreaterThan(donde(/\d+ unidades/));
    expect(screen.queryByRole('note', { name: 'Detalle de urgentes' })).toBeNull();
    expect(screen.getAllByRole('region', { name: 'Averías activas' })).toHaveLength(1);
  });
});
