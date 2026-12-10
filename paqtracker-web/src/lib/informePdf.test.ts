import { describe, expect, it } from 'vitest';
import { latin1 } from './informePdf';

describe('texto del PDF', () => {
  it('reemplaza los signos que las fuentes estándar del PDF no traen', () => {
    expect(latin1('vacío ≤ 0 % · ámbar ≥ 70 %…')).toBe('vacío <= 0 % · ámbar >= 70 %...');
    expect(latin1('×180 · ñandú')).toBe('×180 · ñandú');
  });
});

describe('isotipo del PDF', () => {
  it('dibuja el cubo del logo con sus colores dentro del recuadro pedido', async () => {
    const { jsPDF } = await import('jspdf');
    const { dibujarIsotipo } = await import('./informePdf');
    const doc = new jsPDF();
    const colores: string[] = [];
    const original = doc.setFillColor.bind(doc);
    doc.setFillColor = ((...c: number[]) => {
      colores.push(c.map((v) => v.toString(16).padStart(2, '0')).join(''));
      return original(...(c as [number, number, number]));
    }) as typeof doc.setFillColor;
    const lineas: number[][] = [];
    const linea = doc.line.bind(doc);
    doc.line = ((x1: number, y1: number, x2: number, y2: number) => {
      lineas.push([x1, y1, x2, y2]);
      return linea(x1, y1, x2, y2);
    }) as typeof doc.line;
    dibujarIsotipo(doc, 10, 20, 16.2);
    expect(colores).toEqual(['0d152e', '1b4dd9', '1586d7', 'fb8229', 'e2e2e4']);
    // Dos agujas y cinco trazos de la línea punteada, todos dentro del isotipo (14,7 × 16,2 mm).
    expect(lineas).toHaveLength(7);
    for (const [x1, y1, x2, y2] of lineas) {
      expect(Math.min(x1, x2)).toBeGreaterThanOrEqual(10);
      expect(Math.max(x1, x2)).toBeLessThanOrEqual(24.7);
      expect(Math.min(y1, y2)).toBeGreaterThanOrEqual(20);
      expect(Math.max(y1, y2)).toBeLessThanOrEqual(36.2);
    }
  });
});

describe('línea de tiempo del plan en el PDF', () => {
  it('parte cada barra en el momento del plan, numera las entregas y lleva la leyenda de símbolos', async () => {
    const { construirInformePdf } = await import('./informePdf');
    const plan0 = new Date(2026, 11, 6, 23, 30).getTime();
    const h = 3_600_000;
    const ruta = (unidad: string, salida: number, regreso: number, llegadas: [number, number][]) => ({
      unidad,
      tipo: 'AUTO' as const,
      almacenOrigen: 'CENTRAL' as const,
      salidaMs: plan0 + salida * h,
      regresoMs: plan0 + regreso * h,
      distanciaKm: 30,
      carga: 10,
      capacidad: 25,
      paradas: llegadas.map(([llegada, margen], i) => ({
        pedido: `${unidad}-${i}`,
        destino: { x: 10 + i, y: 20 },
        cantidad: 2,
        llegadaMs: plan0 + llegada * h,
        horaLimiteMs: plan0 + (llegada + margen) * h,
      })),
    });
    // 30 unidades: el diagrama sigue en otra página con su eje.
    const rutas = Array.from({ length: 30 }, (_, i) => ruta(`A-${String(i + 1).padStart(2, '0')}`, i % 2 ? -2 : 0.5, 5, [[1, 4], [2, 1], [3, -1]]));
    const doc = await construirInformePdf({
      ejecucionId: 'sim-1',
      escenario: 'Periodo',
      estado: 'Completada',
      kpis: [],
      resultado: [],
      indicadores: [],
      parametros: [],
      colapso: false,
      plan: {
        ejecucionId: 'sim-1',
        tipoEscenario: 'PERIODO',
        algoritmo: 'GA',
        instanteMs: plan0,
        tiempoComputoMs: 120,
        unidadesDespachadas: 15,
        rutas,
        pedidosSinAsignar: [],
        colapso: null,
      } as never,
    });
    const texto = doc.output();
    expect(texto).toContain('(Plan 23:30)');
    expect(texto).toContain('(Recorrido)');
    expect(texto).toContain('(Por recorrer)');
    expect(texto).toContain('(Momento del plan)');
    expect(texto).toContain('(06/12)');
    expect(texto).toContain('(07/12)');
    expect(doc.getNumberOfPages()).toBeGreaterThan(2);
  });
});
