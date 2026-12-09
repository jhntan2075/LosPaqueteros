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
