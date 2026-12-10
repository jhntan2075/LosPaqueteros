import type { jsPDF } from 'jspdf';
import { ALMACENES } from '../config/dominio';
import type { IdAlmacenApi, PlanEstableApi, PuntoPlanificacionApi } from '../types/api';
import { formatearDiaMesHora, formatearFechaLarga, formatearMiles } from './formato';
import { margenMinutos, textoMargenPlan } from '../components/reporte/lecturaPlan';
import type { BarraDeRangos } from '../components/simulacion/textoRangos';
import type { Tono } from '../components/ui';
import firaRegularUrl from '../assets/fonts/FiraSans-Regular.ttf?url';
import firaSemiBoldUrl from '../assets/fonts/FiraSans-SemiBold.ttf?url';
import firaBoldUrl from '../assets/fonts/FiraSans-Bold.ttf?url';

// Informe de la simulación en PDF. Sigue el diseño de docs/prototipos/informe-pdf.html con la
// paleta y tipografía (Fira Sans) del sistema. jsPDF y autotable se cargan solo al exportar.

export interface FilaPdf {
  etiqueta: string;
  valor: string;
  critico?: boolean;
}

export interface KpiPdf {
  etiqueta: string;
  valor: string;
  detalle?: string;
  tono?: Tono;
}

export interface RepartoPdf {
  nombre: string;
  cantidad: number;
  tono: Tono;
  porcentaje?: string;
}

export interface AlertaPdf {
  tono: 'crit' | 'warn';
  titulo: string;
  detalle: string;
}

export interface TardioPdf {
  pedido: string;
  destino: string;
  paquetes: number;
  horaLimite: string;
  entrega: string;
  retraso: string;
  unidad: string;
  noEntregado?: boolean;
}

export interface AlmacenPdf {
  nombre: string;
  stock: string;
  estado: string;
  critico?: boolean;
}

export interface OperacionDetallePdf {
  entregas: FilaPdf[];
  flota: FilaPdf[];
  rutasTipo: { tipo: string; unidades: string; rutas: string }[];
  almacenes: AlmacenPdf[];
  planificador: FilaPdf[];
}

export interface DatosInformePdf {
  ejecucionId: string;
  /** "Simulación 5 días" o "Hasta el colapso". */
  escenario: string;
  /** "Completada", "Colapsada", "En curso"… */
  estado: string;
  /** Si la corrida sigue en curso, muestra aviso parcial y sello PARCIAL. */
  parcial?: boolean;
  /** Fecha/hora simulada de corte, junto al sello FINAL/PARCIAL. */
  datosAl?: string;
  /** Píldora del veredicto ("CUMPLIDA", "CON ATRASOS", "COLAPSO", "EN CURSO"). */
  rotuloVeredicto?: string;
  /** Frase principal del veredicto. */
  titular?: string;
  /** Tono del veredicto. */
  tonoTitular?: Tono;
  /** Periodo simulado y duración real, bajo el titular. */
  contexto?: string;
  kpis: KpiPdf[];
  /** Total de pedidos para el subtítulo de "Cómo quedaron los pedidos". */
  totalPedidos?: number;
  /** Reparto de los pedidos (barra apilada con leyenda de 4 columnas). */
  reparto?: RepartoPdf[];
  /** Detalle del colapso, si la corrida colapsó. */
  colapsoDetalle?: { cuando: string; campos: [string, string][]; explica: string };
  /** Alertas que requieren atención (o mensaje de sin alertas si está vacío). */
  alertas?: AlertaPdf[];
  sinAlertasTxt?: string;
  /** Pedidos fuera de plazo (total, retraso acumulado y los de mayor retraso). */
  tardios?: { total: number; retrasoAcumulado?: string; items: TardioPdf[] };
  /** Bloque "La operación en detalle" de la página 2. */
  operacion?: OperacionDetallePdf;
  /** Almacenes al cierre (respaldo si no viene dentro de `operacion`). */
  almacenes?: AlmacenPdf[];
  planificaciones?: PuntoPlanificacionApi[];
  resultado: FilaPdf[];
  indicadores: FilaPdf[];
  parametros: FilaPdf[];
  /** Semáforos de la simulación dibujados como barras de 3 niveles (igual que en el sistema). */
  semaforos?: BarraDeRangos[];
  /** null si la ejecución aún no planificó o es histórica. */
  plan: PlanEstableApi | null;
  errorPlan?: string;
  sinPlan?: string;
  colapso: boolean;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Paleta clara de tailwind.config.js (el PDF se imprime siempre en claro). */
const C = {
  primario: rgb('#1B4DD9'),
  acento: rgb('#FB8229'),
  texto: rgb('#0D152E'),
  secundario: rgb('#465572'),
  subtitulo: rgb('#2F3C57'),
  fondo: rgb('#F8F9FA'),
  cabeceraTabla: rgb('#F1F3F5'),
  borde: rgb('#E2E5E9'),
  grisBarra: rgb('#AEB8CB'),
  critico: rgb('#C81E3A'),
  okTexto: rgb('#0E6B4C'),
  warnTexto: rgb('#B44D08'),
  blanco: [255, 255, 255] as Rgb,
};

const TONO_PDF: Record<Tono, Rgb> = {
  neutral: rgb('#AEB8CB'),
  primary: rgb('#1B4DD9'),
  info: rgb('#1586D7'),
  ok: rgb('#12805C'),
  warn: rgb('#B44D08'),
  critical: rgb('#C81E3A'),
};

const FONDO_TONO_PDF: Record<Tono, Rgb> = {
  neutral: rgb('#F8F9FA'),
  primary: rgb('#EEF3FF'),
  info: rgb('#EAF5FD'),
  ok: rgb('#E6F6F0'),
  warn: rgb('#FFF3E8'),
  critical: rgb('#FDECEF'),
};

const MARGEN = 14;
const ANCHO_PAGINA = 210;
const ALTO_PAGINA = 297;
const ANCHO_UTIL = ANCHO_PAGINA - 2 * MARGEN;
const ALTO_BANDA = 21;
const ALTO_BANDA_CONT = 13;
const ALTO_PIE = 13;

let fuentesCache: { regular: string; semibold: string; bold: string } | null | undefined;

async function aBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo cargar ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function registrarFiraSans(doc: jsPDF): Promise<string> {
  if (fuentesCache === undefined) {
    try {
      const [regular, semibold, bold] = await Promise.all([
        aBase64(firaRegularUrl),
        aBase64(firaSemiBoldUrl),
        aBase64(firaBoldUrl),
      ]);
      fuentesCache = { regular, semibold, bold };
    } catch {
      fuentesCache = null;
    }
  }
  if (!fuentesCache) return 'helvetica';
  doc.addFileToVFS('FiraSans-Regular.ttf', fuentesCache.regular);
  doc.addFont('FiraSans-Regular.ttf', 'FiraSans', 'normal');
  doc.addFileToVFS('FiraSans-SemiBold.ttf', fuentesCache.semibold);
  doc.addFont('FiraSans-SemiBold.ttf', 'FiraSans', 'bold');
  doc.addFileToVFS('FiraSans-Bold.ttf', fuentesCache.bold);
  doc.addFont('FiraSans-Bold.ttf', 'FiraSans', 'extrabold');
  return 'FiraSans';
}

/** Las fuentes estándar de PDF solo traen Latin-1: se reemplaza lo que no entra cuando no hay TTF. */
export const latin1 = (texto: string) =>
  texto
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/…/g, '...')
    .replace(/→/g, '->')
    .replace(/[   ]/g, ' ')
    .replace(/[^\t\n\x20-\xFF]/g, '');

const txt = (fuente: string, valor: string) => (fuente === 'helvetica' ? latin1(valor) : valor);
const nombreAlmacen = (id: IdAlmacenApi) => ALMACENES.find((a) => a.id === id)?.nombre ?? id;
const fecha = (ms: number) => formatearDiaMesHora(new Date(ms));

type AutoTable = typeof import('jspdf-autotable').default;

export class ErrorVersionNueva extends Error {
  constructor() {
    super('Hay una versión nueva de PaqTracker: recarga la página para exportar el informe.');
    this.name = 'ErrorVersionNueva';
  }
}

export async function cargarLibrerias() {
  try {
    return await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  } catch {
    throw new ErrorVersionNueva();
  }
}
const finalY = (doc: jsPDF) => (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0;

const ISOTIPO = {
  ancho: 147,
  alto: 162,
  hexagono: { color: rgb('#0D152E'), puntos: [[0, 40], [73.5, 0], [147, 40], [147, 122], [73, 161.5], [0, 122]] },
  caras: [
    { color: rgb('#1B4DD9'), puntos: [[8, 51.17], [68, 83.17], [68, 151.17], [8, 119.17]] },
    { color: rgb('#1586D7'), puntos: [[73, 8.17], [138, 43.11], [73, 77.67], [8, 43.11]] },
    { color: rgb('#FB8229'), puntos: [[138, 51.17], [78, 83.17], [78, 151.17], [138, 119.17]] },
  ],
  trazos: [
    [[40, 50.17], [73, 67.17]],
    [[102.5, 50.79], [73, 67.17]],
    ...[72.17, 84.17, 96.17, 108.17, 120.17].map((y) => [[72.93, y], [72.93, y + 6.23]]),
  ],
  centro: { color: rgb('#E2E2E4'), x: 73, y: 67.17, r: 6 },
} as const;

function poligono(doc: jsPDF, puntos: readonly (readonly number[])[], x: number, y: number, escala: number) {
  const [inicio, ...resto] = puntos;
  const tramos = resto.map((p, i) => [(p[0] - puntos[i][0]) * escala, (p[1] - puntos[i][1]) * escala]);
  doc.lines(tramos, x + inicio[0] * escala, y + inicio[1] * escala, [1, 1], 'F', true);
}

export function dibujarIsotipo(doc: jsPDF, x: number, y: number, alto: number) {
  const escala = alto / ISOTIPO.alto;
  doc.setFillColor(...ISOTIPO.hexagono.color);
  poligono(doc, ISOTIPO.hexagono.puntos, x, y, escala);
  for (const cara of ISOTIPO.caras) {
    doc.setFillColor(...cara.color);
    poligono(doc, cara.puntos, x, y, escala);
  }
  doc.setDrawColor(...C.blanco);
  doc.setLineWidth(4 * escala);
  doc.setLineCap('round');
  for (const [a, b] of ISOTIPO.trazos) doc.line(x + a[0] * escala, y + a[1] * escala, x + b[0] * escala, y + b[1] * escala);
  doc.setLineCap('butt');
  doc.setFillColor(...ISOTIPO.centro.color);
  doc.circle(x + ISOTIPO.centro.x * escala, y + ISOTIPO.centro.y * escala, ISOTIPO.centro.r * escala, 'F');
}

function encabezado(doc: jsPDF, datos: DatosInformePdf, generado: string, fuente: string) {
  dibujarIsotipo(doc, MARGEN, 4.2, 12.6);
  doc.setTextColor(...C.texto);
  doc.setFont(fuente, 'bold');
  doc.setFontSize(14.5);
  doc.text('PaqTracker', MARGEN + 14.5, 10.2);
  doc.setFont(fuente, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...C.secundario);
  doc.text('Seguimiento de entregas', MARGEN + 14.5, 14.8);

  doc.setTextColor(...C.texto);
  doc.setFont(fuente, 'bold');
  doc.setFontSize(14);
  doc.text(txt(fuente, 'Informe de la simulación'), ANCHO_PAGINA - MARGEN, 10.2, { align: 'right' });
  doc.setFont(fuente, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...C.secundario);
  doc.text(txt(fuente, `${datos.escenario} · ${datos.estado}`), ANCHO_PAGINA - MARGEN, 14.8, { align: 'right' });

  doc.setFontSize(8);
  doc.text(txt(fuente, `Ejecución ${datos.ejecucionId} · generado el ${generado}`), MARGEN, ALTO_BANDA + 2.5);
  if (datos.datosAl !== undefined || datos.parcial !== undefined) {
    const sello = datos.parcial ? 'PARCIAL' : 'FINAL';
    const tono = datos.parcial ? C.warnTexto : C.okTexto;
    const fondo = datos.parcial ? FONDO_TONO_PDF.warn : FONDO_TONO_PDF.ok;
    const textoDerecha = datos.datosAl ? `datos al ${datos.datosAl} (reloj simulado)` : '';
    const anchoTexto = textoDerecha ? doc.getTextWidth(txt(fuente, textoDerecha)) : 0;
    doc.setFont(fuente, 'bold');
    doc.setFontSize(7.2);
    const anchoSello = doc.getTextWidth(sello) + 4;
    const xSello = ANCHO_PAGINA - MARGEN - anchoTexto - (anchoTexto ? 2.5 : 0) - anchoSello;
    doc.setFillColor(...fondo);
    doc.setDrawColor(...tono);
    doc.setLineWidth(0.28);
    doc.roundedRect(xSello, ALTO_BANDA - 1.1, anchoSello, 4.4, 1.4, 1.4, 'FD');
    doc.setTextColor(...tono);
    doc.text(sello, xSello + anchoSello / 2, ALTO_BANDA + 1.1, { align: 'center', baseline: 'middle' });
    if (textoDerecha) {
      doc.setFont(fuente, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...C.secundario);
      doc.text(txt(fuente, textoDerecha), ANCHO_PAGINA - MARGEN, ALTO_BANDA + 2.3, { align: 'right' });
    }
  }
}

function encabezadoContinuacion(doc: jsPDF, fuente: string) {
  doc.setFillColor(...C.blanco);
  doc.rect(0, 0, ANCHO_PAGINA, ALTO_BANDA_CONT, 'F');
  dibujarIsotipo(doc, MARGEN, 2.9, 7.2);
  doc.setTextColor(...C.texto);
  doc.setFont(fuente, 'bold');
  doc.setFontSize(10);
  doc.text('PaqTracker', MARGEN + 9, 8.2);
  doc.setFont(fuente, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...C.secundario);
  doc.text(txt(fuente, 'Informe de la simulación'), ANCHO_PAGINA - MARGEN, 8.2, { align: 'right' });
  doc.setDrawColor(...C.borde);
  doc.setLineWidth(0.3);
  doc.line(MARGEN, ALTO_BANDA_CONT, ANCHO_PAGINA - MARGEN, ALTO_BANDA_CONT);
}

function pie(doc: jsPDF, generado: string, pagina: number, total: number, fuente: string) {
  doc.setFillColor(...C.fondo);
  doc.rect(0, ALTO_PAGINA - ALTO_PIE, ANCHO_PAGINA, ALTO_PIE, 'F');
  doc.setDrawColor(...C.borde);
  doc.setLineWidth(0.3);
  doc.line(0, ALTO_PAGINA - ALTO_PIE, ANCHO_PAGINA, ALTO_PAGINA - ALTO_PIE);
  doc.setTextColor(...C.secundario);
  doc.setFont(fuente, 'normal');
  doc.setFontSize(7.8);
  doc.text(txt(fuente, `PaqTracker · Informe generado el ${generado}`), MARGEN, ALTO_PAGINA - 5);
  doc.text(`Página ${pagina} de ${total}`, ANCHO_PAGINA - MARGEN, ALTO_PAGINA - 5, { align: 'right' });
}

function asegurarEspacio(doc: jsPDF, y: number, alto: number) {
  if (y + alto <= ALTO_PAGINA - ALTO_PIE - 6) return y;
  doc.addPage();
  return ALTO_BANDA_CONT + 8;
}

function tituloSeccion(
  doc: jsPDF,
  titulo: string,
  y: number,
  fuente: string,
  x = MARGEN,
  ancho = ANCHO_UTIL,
  subtitulo?: string,
): number {
  if (y > ALTO_PAGINA - ALTO_PIE - 28) {
    doc.addPage();
    y = ALTO_BANDA_CONT + 8;
  }
  doc.setTextColor(...C.texto);
  doc.setFont(fuente, 'bold');
  doc.setFontSize(11.5);
  doc.text(txt(fuente, titulo), x, y);
  if (subtitulo) {
    doc.setFont(fuente, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...C.secundario);
    doc.text(txt(fuente, subtitulo), x + ancho, y, { align: 'right' });
  }
  doc.setDrawColor(...C.borde);
  doc.setLineWidth(0.3);
  doc.line(x, y + 2, x + ancho, y + 2);
  return y + 4.8;
}

function tarjetasKpi(doc: jsPDF, kpis: KpiPdf[], y: number, fuente: string): number {
  if (kpis.length === 0) return y;
  const separacion = 2.8;
  const ancho = (ANCHO_UTIL - separacion * (kpis.length - 1)) / kpis.length;
  const textoMax = ancho - 5.2;

  const medidas = kpis.map((kpi) => {
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.2);
    const lineasEtiq = doc.splitTextToSize(txt(fuente, kpi.etiqueta), textoMax) as string[];

    const valTxt = txt(fuente, kpi.valor);
    let tamValor = 12.8;
    doc.setFont(fuente, 'bold');
    doc.setFontSize(tamValor);
    while (tamValor > 9 && doc.getTextWidth(valTxt) > textoMax) {
      tamValor -= 0.6;
      doc.setFontSize(tamValor);
    }
    const lineasVal = doc.splitTextToSize(valTxt, textoMax) as string[];

    doc.setFont(fuente, 'normal');
    doc.setFontSize(7);
    const lineasDet = kpi.detalle ? (doc.splitTextToSize(txt(fuente, kpi.detalle), textoMax) as string[]) : [];

    const altoEtiq = lineasEtiq.length * 3.1;
    const pasoVal = tamValor * 0.42;
    const altoVal = lineasVal.length * pasoVal;
    const altoDet = lineasDet.length > 0 ? 1.8 + lineasDet.length * 2.9 : 0;
    const altoTotal = 3.2 + altoEtiq + 2.2 + altoVal + altoDet + 2.4;
    return { kpi, lineasEtiq, lineasVal, tamValor, pasoVal, lineasDet, altoEtiq, altoVal, altoTotal };
  });

  const alto = Math.max(17, ...medidas.map((m) => m.altoTotal));
  y = asegurarEspacio(doc, y, alto);

  medidas.forEach((m, i) => {
    const x = MARGEN + i * (ancho + separacion);
    const { kpi } = m;
    const fondo = kpi.tono && kpi.tono !== 'neutral' && kpi.tono !== 'primary' ? FONDO_TONO_PDF[kpi.tono] : C.blanco;
    const borde = kpi.tono && kpi.tono !== 'neutral' && kpi.tono !== 'primary' ? TONO_PDF[kpi.tono] : C.borde;
    doc.setFillColor(...fondo);
    doc.setDrawColor(...borde);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, ancho, alto, 2.2, 2.2, 'FD');

    let cy = y + 5.2;
    doc.setTextColor(...C.secundario);
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.2);
    doc.text(m.lineasEtiq, x + 2.6, cy);
    cy += m.altoEtiq + 2.2;

    const colorValor =
      kpi.tono === 'critical' ? C.critico : kpi.tono === 'ok' ? C.okTexto : kpi.tono === 'warn' ? C.warnTexto : C.texto;
    doc.setTextColor(...colorValor);
    doc.setFont(fuente, 'bold');
    doc.setFontSize(m.tamValor);
    doc.text(m.lineasVal, x + 2.6, cy);
    cy += m.altoVal;

    if (m.lineasDet.length > 0) {
      cy += 1.6;
      doc.setTextColor(...C.secundario);
      doc.setFont(fuente, 'normal');
      doc.setFontSize(7);
      doc.text(m.lineasDet, x + 2.6, cy);
    }
  });
  return y + alto;
}

const estiloTabla = (fuente: string) => ({
  theme: 'plain' as const,
  styles: {
    font: fuente,
    fontSize: 8,
    cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 },
    textColor: C.texto,
    overflow: 'linebreak' as const,
  },
  headStyles: { fillColor: C.cabeceraTabla, textColor: C.subtitulo, fontStyle: 'bold' as const, fontSize: 7.4 },
  alternateRowStyles: { fillColor: C.fondo },
  margin: { top: ALTO_BANDA_CONT + 8, bottom: ALTO_PIE + 6, left: MARGEN, right: MARGEN },
});

function tablaDatos(doc: jsPDF, autoTable: AutoTable, filas: FilaPdf[], y: number, x: number, ancho: number, fuente: string) {
  autoTable(doc, {
    ...estiloTabla(fuente),
    startY: y,
    margin: { ...estiloTabla(fuente).margin, left: x, right: ANCHO_PAGINA - x - ancho },
    tableWidth: ancho,
    body: filas.map((f) => [txt(fuente, f.etiqueta), txt(fuente, f.valor)]),
    columnStyles: { 0: { textColor: C.secundario, cellWidth: ancho * 0.5 }, 1: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (celda) => {
      if (celda.section === 'body' && celda.column.index === 1 && filas[celda.row.index]?.critico) celda.cell.styles.textColor = C.critico;
    },
  });
  return finalY(doc);
}

const alinearEncabezado =
  (columnas: number[]) =>
  (celda: { section: string; column: { index: number }; cell: { styles: { halign?: unknown } } }) => {
    if (celda.section === 'head' && columnas.includes(celda.column.index)) celda.cell.styles.halign = 'right';
  };

function franjaVeredicto(
  doc: jsPDF,
  frase: string,
  detalle: string | undefined,
  tono: Tono,
  y: number,
  fuente: string,
  rotulo?: string,
): number {
  doc.setFont(fuente, 'bold');
  doc.setFontSize(9.8);
  const anchoRotulo = rotulo ? doc.getTextWidth(txt(fuente, rotulo)) + 7 : 0;
  const xTexto = MARGEN + 4 + anchoRotulo;
  const maxAnchoTxt = ANCHO_UTIL - (xTexto - MARGEN) - 4;
  const lineas = doc.splitTextToSize(txt(fuente, frase), maxAnchoTxt) as string[];
  doc.setFont(fuente, 'normal');
  doc.setFontSize(7.8);
  const lineasDet = detalle ? (doc.splitTextToSize(txt(fuente, detalle), maxAnchoTxt) as string[]) : [];

  const pasoFrase = 4.2;
  const pasoDet = 3.5;
  const altoContenido = lineas.length * pasoFrase + (lineasDet.length > 0 ? 0.8 + lineasDet.length * pasoDet : 0);
  const alto = Math.max(12, altoContenido + 5.2);
  y = asegurarEspacio(doc, y, alto);

  doc.setFillColor(...FONDO_TONO_PDF[tono]);
  doc.setDrawColor(...TONO_PDF[tono]);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGEN, y, ANCHO_UTIL, alto, 2.2, 2.2, 'FD');
  if (rotulo) {
    doc.setFillColor(...TONO_PDF[tono]);
    doc.roundedRect(MARGEN + 3.5, y + (alto - 5.2) / 2, anchoRotulo - 2.5, 5.2, 1.4, 1.4, 'F');
    doc.setFont(fuente, 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...C.blanco);
    doc.text(txt(fuente, rotulo), MARGEN + 3.5 + (anchoRotulo - 2.5) / 2, y + alto / 2, {
      align: 'center',
      baseline: 'middle',
    });
  }

  // Centrar verticalmente el bloque de texto (frase + detalle) dentro del recuadro.
  const yInicioTexto = y + (alto - altoContenido) / 2 + 2.8;
  doc.setFont(fuente, 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(...C.texto);
  doc.text(lineas, xTexto, yInicioTexto);
  if (lineasDet.length > 0) {
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...C.secundario);
    doc.text(lineasDet, xTexto, yInicioTexto + lineas.length * pasoFrase + 0.4);
  }
  return y + alto;
}

function avisoParcial(doc: jsPDF, datosAl: string | undefined, y: number, fuente: string): number {
  const texto = `Informe parcial. La simulación sigue en curso${datosAl ? `: las cifras son las del ${datosAl} (reloj simulado)` : ''}. Vuelve a exportarlo al terminar.`;
  doc.setFont(fuente, 'normal');
  doc.setFontSize(8);
  const lineas = doc.splitTextToSize(txt(fuente, texto), ANCHO_UTIL - 8) as string[];
  const alto = 4 + lineas.length * 3.7;
  y = asegurarEspacio(doc, y, alto);
  doc.setFillColor(...FONDO_TONO_PDF.warn);
  doc.setDrawColor(...C.warnTexto);
  doc.setLineWidth(0.28);
  doc.roundedRect(MARGEN, y, ANCHO_UTIL, alto, 2, 2, 'FD');
  doc.setTextColor(...C.warnTexto);
  doc.text(lineas, MARGEN + 4, y + 4.4);
  return y + alto + 3;
}

/** Barra apilada + leyenda en 4 columnas con cifra grande y porcentaje, igual al prototipo. */
function barraReparto(
  doc: jsPDF,
  reparto: RepartoPdf[],
  totalPedidos: number | undefined,
  y: number,
  fuente: string,
): number {
  const suma = reparto.reduce((s, t) => s + t.cantidad, 0);
  const total = totalPedidos ?? suma;
  if (suma === 0 && total === 0) return y;
  y = tituloSeccion(
    doc,
    'Cómo quedaron los pedidos',
    y + 7,
    fuente,
    MARGEN,
    ANCHO_UTIL,
    `${formatearMiles(total)} pedidos en total`,
  );
  if (suma > 0) {
    // Recorte redondeado para que los tramos internos no sobresalgan en las esquinas del borde.
    doc.saveGraphicsState();
    doc.roundedRect(MARGEN, y, ANCHO_UTIL, 4.5, 1.2, 1.2, null);
    doc.clip();
    doc.discardPath();
    let x = MARGEN;
    for (const t of reparto.filter((item) => item.cantidad > 0)) {
      const ancho = Math.max(0.8, (t.cantidad / suma) * ANCHO_UTIL);
      doc.setFillColor(...TONO_PDF[t.tono]);
      doc.rect(x, y, ancho, 4.5, 'F');
      x += ancho;
    }
    doc.restoreGraphicsState();
    doc.setDrawColor(...C.borde);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGEN, y, ANCHO_UTIL, 4.5, 1.2, 1.2, 'D');
  }
  y += 8.2;
  const colAncho = ANCHO_UTIL / Math.max(1, reparto.length);
  reparto.forEach((t, i) => {
    const cx = MARGEN + i * colAncho;
    doc.setFillColor(...TONO_PDF[t.tono]);
    doc.roundedRect(cx, y - 2.1, 2.3, 2.3, 0.5, 0.5, 'F');
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...C.secundario);
    doc.text(txt(fuente, t.nombre), cx + 3.6, y);
    doc.setFont(fuente, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...C.texto);
    doc.text(formatearMiles(t.cantidad), cx, y + 4.3);
    const pct = t.porcentaje ?? (total > 0 ? `${((t.cantidad / total) * 100).toFixed(1).replace('.', ',')} %` : '0,0 %');
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...C.secundario);
    doc.text(pct, cx, y + 7.8);
  });
  return y + 10;
}

function seccionAtencion(doc: jsPDF, autoTable: AutoTable, datos: DatosInformePdf, y: number, fuente: string): number {
  const tieneBloque =
    datos.colapsoDetalle || datos.alertas !== undefined || (datos.tardios && datos.tardios.items.length > 0);
  if (!tieneBloque) return y;
  y = tituloSeccion(doc, 'Qué requiere atención', y + 6, fuente);

  if (datos.colapsoDetalle) {
    const col = datos.colapsoDetalle;
    const anchoCampo = (ANCHO_UTIL - 6) / Math.max(1, col.campos.length);
    const camposMedidos = col.campos.map(([k, v]) => {
      doc.setFont(fuente, 'normal');
      doc.setFontSize(7.1);
      const lK = doc.splitTextToSize(txt(fuente, k), anchoCampo - 2.4) as string[];
      doc.setFont(fuente, 'bold');
      doc.setFontSize(8.4);
      const lV = doc.splitTextToSize(txt(fuente, v), anchoCampo - 2.4) as string[];
      return { lK, lV };
    });
    const maxCamposH = Math.max(...camposMedidos.map((c) => c.lK.length * 3 + c.lV.length * 3.7));
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.8);
    const lineasExplica = doc.splitTextToSize(txt(fuente, col.explica), ANCHO_UTIL - 6) as string[];
    const yExplicaRel = 10.2 + maxCamposH + 1.8;
    const altoCol = yExplicaRel + lineasExplica.length * 3.5 + 1.8;
    y = asegurarEspacio(doc, y, altoCol);
    doc.setFillColor(...C.blanco);
    doc.setDrawColor(...C.critico);
    doc.setLineWidth(0.35);
    doc.roundedRect(MARGEN, y, ANCHO_UTIL, altoCol, 2.2, 2.2, 'FD');
    doc.setFillColor(...FONDO_TONO_PDF.critical);
    doc.roundedRect(MARGEN, y, ANCHO_UTIL, 6, 2.2, 2.2, 'F');
    doc.setFont(fuente, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...C.critico);
    doc.text(txt(fuente, 'El colapso: por qué se detuvo la simulación'), MARGEN + 3, y + 4.2);
    doc.text(txt(fuente, col.cuando), ANCHO_PAGINA - MARGEN - 3, y + 4.2, { align: 'right' });

    camposMedidos.forEach(({ lK, lV }, idx) => {
      const fx = MARGEN + 3 + idx * anchoCampo;
      doc.setFont(fuente, 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...C.secundario);
      doc.text(lK, fx, y + 10.2);
      doc.setFont(fuente, 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...C.texto);
      doc.text(lV, fx, y + 10.2 + lK.length * 3 + 0.8);
    });
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...C.secundario);
    doc.text(lineasExplica, MARGEN + 3, y + yExplicaRel);
    y += altoCol + 3;
  }

  if (datos.alertas) {
    if (datos.alertas.length === 0 && datos.sinAlertasTxt) {
      doc.setFont(fuente, 'bold');
      doc.setFontSize(8.1);
      const lineas = doc.splitTextToSize(txt(fuente, `Sin alertas: ${datos.sinAlertasTxt}`), ANCHO_UTIL - 8) as string[];
      const alto = 4.4 + lineas.length * 3.7;
      y = asegurarEspacio(doc, y, alto);
      doc.setFillColor(...FONDO_TONO_PDF.ok);
      doc.setDrawColor(...C.okTexto);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGEN, y, ANCHO_UTIL, alto, 1.8, 1.8, 'FD');
      doc.setTextColor(...C.okTexto);
      doc.text(lineas, MARGEN + 4, y + 4.6);
      y += alto + 3;
    } else if (datos.alertas.length > 0) {
      const anchoAl = (ANCHO_UTIL - 3.5) / 2;
      const textoMaxAl = anchoAl - 5.2;
      for (let i = 0; i < datos.alertas.length; i += 2) {
        const par = datos.alertas.slice(i, i + 2).map((al) => {
          doc.setFont(fuente, 'bold');
          doc.setFontSize(8);
          const lTit = doc.splitTextToSize(txt(fuente, al.titulo), textoMaxAl) as string[];
          doc.setFont(fuente, 'normal');
          doc.setFontSize(7.3);
          const lDet = doc.splitTextToSize(txt(fuente, al.detalle), textoMaxAl) as string[];
          const altoAl = 3.6 + lTit.length * 3.4 + 1.2 + lDet.length * 3.1 + 2;
          return { al, lTit, lDet, altoAl };
        });
        const altoFila = Math.max(11.5, ...par.map((p) => p.altoAl));
        y = asegurarEspacio(doc, y, altoFila + 2);
        par.forEach(({ al, lTit, lDet }, j) => {
          const ax = MARGEN + j * (anchoAl + 3.5);
          const fondo = al.tono === 'crit' ? FONDO_TONO_PDF.critical : FONDO_TONO_PDF.warn;
          const borde = al.tono === 'crit' ? C.critico : C.warnTexto;
          doc.setFillColor(...fondo);
          doc.setDrawColor(...borde);
          doc.setLineWidth(0.3);
          doc.roundedRect(ax, y, anchoAl, altoFila, 1.8, 1.8, 'FD');
          doc.setFont(fuente, 'bold');
          doc.setFontSize(8);
          doc.setTextColor(...borde);
          doc.text(lTit, ax + 2.6, y + 4.3);
          doc.setFont(fuente, 'normal');
          doc.setFontSize(7.3);
          doc.setTextColor(...C.secundario);
          doc.text(lDet, ax + 2.6, y + 4.3 + lTit.length * 3.4 + 0.6);
        });
        y += altoFila + 2.4;
      }
      y += 1.2;
    }
  }

  if (datos.tardios && datos.tardios.items.length > 0) {
    y = asegurarEspacio(doc, y + 1.5, 26);
    doc.setFont(fuente, 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...C.subtitulo);
    doc.text(
      txt(fuente, `Pedidos fuera de plazo · los ${datos.tardios.items.length} de mayor retraso, de ${datos.tardios.total}`),
      MARGEN,
      y + 2,
    );
    autoTable(doc, {
      ...estiloTabla(fuente),
      startY: y + 3.8,
      head: [['Pedido', 'Destino', 'Paq.', txt(fuente, 'Hora límite'), 'Entrega', 'Retraso', 'Unidad']],
      body: datos.tardios.items.map((t) => [
        t.pedido,
        t.destino,
        String(t.paquetes),
        txt(fuente, t.horaLimite),
        txt(fuente, t.entrega),
        t.retraso,
        t.unidad,
      ]),
      columnStyles: { 2: { halign: 'right' }, 5: { halign: 'right', fontStyle: 'bold', textColor: C.critico } },
      didParseCell: alinearEncabezado([2, 5]),
    });
    y = finalY(doc);
    if (datos.tardios.total > datos.tardios.items.length && datos.tardios.retrasoAcumulado) {
      doc.setFont(fuente, 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...C.secundario);
      doc.text(
        txt(
          fuente,
          `Faltan ${datos.tardios.total - datos.tardios.items.length} pedidos con menos retraso; el retraso acumulado de los ${datos.tardios.total} es ${datos.tardios.retrasoAcumulado}.`,
        ),
        MARGEN,
        y + 3.8,
      );
      y += 5.5;
    }
  }
  return y;
}

function seccionOperacionDetalle(doc: jsPDF, autoTable: AutoTable, op: OperacionDetallePdf, y: number, fuente: string): number {
  y = asegurarEspacio(doc, y, 42);
  y = tituloSeccion(doc, 'La operación en detalle', y, fuente);
  const anchoMitad = (ANCHO_UTIL - 6) / 2;
  const xDerecha = MARGEN + anchoMitad + 6;

  doc.setFont(fuente, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...C.subtitulo);
  doc.text('Entregas', MARGEN, y + 2);
  doc.text('Flota y distancia', xDerecha, y + 2);
  const finIzq = tablaDatos(doc, autoTable, op.entregas, y + 4, MARGEN, anchoMitad, fuente);
  const finDer = tablaDatos(doc, autoTable, op.flota, y + 4, xDerecha, anchoMitad, fuente);
  y = Math.max(finIzq, finDer) + 5;

  y = asegurarEspacio(doc, y, 28);
  doc.setFont(fuente, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...C.subtitulo);
  doc.text('Rutas hechas por tipo de unidad', MARGEN, y + 2);
  doc.text('Almacenes al cierre', xDerecha, y + 2);
  autoTable(doc, {
    ...estiloTabla(fuente),
    startY: y + 4,
    margin: { ...estiloTabla(fuente).margin, left: MARGEN, right: ANCHO_PAGINA - MARGEN - anchoMitad },
    tableWidth: anchoMitad,
    head: [['Tipo', 'Unidades', 'Rutas']],
    body: op.rutasTipo.map((r) => [r.tipo, r.unidades, r.rutas]),
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: alinearEncabezado([1, 2]),
  });
  const finRutas = finalY(doc);

  autoTable(doc, {
    ...estiloTabla(fuente),
    startY: y + 4,
    margin: { ...estiloTabla(fuente).margin, left: xDerecha, right: MARGEN },
    tableWidth: anchoMitad,
    head: [[txt(fuente, 'Almacén'), 'Stock', 'Estado']],
    body: op.almacenes.map((a) => [txt(fuente, a.nombre), a.stock, txt(fuente, a.estado)]),
    columnStyles: { 1: { halign: 'right' } },
    didParseCell: (celda) => {
      alinearEncabezado([1])(celda);
      if (celda.section === 'body' && celda.column.index === 2 && op.almacenes[celda.row.index]?.critico) {
        celda.cell.styles.textColor = C.critico;
        celda.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = Math.max(finRutas, finalY(doc)) + 5;

  y = asegurarEspacio(doc, y, 26);
  doc.setFont(fuente, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...C.subtitulo);
  doc.text('Planificador', MARGEN, y + 2);
  return tablaDatos(doc, autoTable, op.planificador, y + 4, MARGEN, ANCHO_UTIL, fuente);
}

function seccionPlan(doc: jsPDF, autoTable: AutoTable, datos: DatosInformePdf, y: number, fuente: string): number {
  const titulo = datos.colapso ? 'Última planificación estable (antes del colapso)' : 'Última planificación estable';
  const { plan } = datos;
  const sub = plan ? `planificada el ${fecha(plan.instanteMs)} · reloj simulado` : undefined;
  y = tituloSeccion(doc, titulo, y + 7, fuente, MARGEN, ANCHO_UTIL, sub);
  if (!plan) {
    const mensaje =
      datos.errorPlan ??
      datos.sinPlan ??
      'Esta corrida guardada no conserva su plan. La base guarda el resultado de la simulación, no sus rutas: el plan solo existe mientras la corrida está en memoria.';
    doc.setFont(fuente, 'normal');
    doc.setFontSize(8);
    const lineas = doc.splitTextToSize(txt(fuente, mensaje), ANCHO_UTIL - 8) as string[];
    const alto = 5 + lineas.length * 3.8;
    y = asegurarEspacio(doc, y, alto);
    doc.setFillColor(...C.fondo);
    doc.setDrawColor(...C.borde);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGEN, y, ANCHO_UTIL, alto, 2.2, 2.2, 'FD');
    doc.setTextColor(...C.secundario);
    doc.text(lineas, MARGEN + 4, y + 4.8);
    return y + alto;
  }

  const todasParadas = plan.rutas.flatMap((r) =>
    r.paradas.map((p, idx) => ({
      unidad: r.unidad,
      num: idx + 1,
      pedido: p.pedido,
      destino: `(${p.destino.x}, ${p.destino.y})`,
      llegadaMs: p.llegadaMs,
      horaLimiteMs: p.horaLimiteMs,
      margen: margenMinutos(p),
    })),
  );
  const paradasTarde = todasParadas.filter((p) => p.margen < 0).length;
  const totalPaquetes = plan.rutas.reduce((s, r) => s + r.carga, 0);
  const totalKm = Math.round(plan.rutas.reduce((s, r) => s + r.distanciaKm, 0));

  const stats: [string, string, boolean?][] = [
    ['Unidades con ruta', formatearMiles(plan.rutas.length)],
    ['Paradas pendientes', formatearMiles(todasParadas.length)],
    ['Paquetes · km', `${formatearMiles(totalPaquetes)} · ${formatearMiles(totalKm)} km`],
    ['Sin asignar · paradas tarde', `${plan.pedidosSinAsignar.length} · ${paradasTarde}`, plan.pedidosSinAsignar.length > 0 || paradasTarde > 0],
  ];
  const anchoStat = (ANCHO_UTIL - 8.4) / 4;
  const maxStatTxt = anchoStat - 5;
  const statsMedidos = stats.map(([etq, val, crit]) => {
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.2);
    const lEtq = doc.splitTextToSize(txt(fuente, etq), maxStatTxt) as string[];
    const valStr = txt(fuente, val);
    let tamVal = 10;
    doc.setFont(fuente, 'bold');
    doc.setFontSize(tamVal);
    while (tamVal > 7.8 && doc.getTextWidth(valStr) > maxStatTxt) {
      tamVal -= 0.5;
      doc.setFontSize(tamVal);
    }
    const lVal = doc.splitTextToSize(valStr, maxStatTxt) as string[];
    const altoStat = 3 + lEtq.length * 3.1 + 1.8 + lVal.length * (tamVal * 0.42) + 2;
    return { lEtq, lVal, tamVal, crit, altoStat };
  });
  const altoStats = Math.max(12.5, ...statsMedidos.map((s) => s.altoStat));
  y = asegurarEspacio(doc, y, altoStats + 3);
  statsMedidos.forEach(({ lEtq, lVal, tamVal, crit }, idx) => {
    const sx = MARGEN + idx * (anchoStat + 2.8);
    doc.setFillColor(...C.fondo);
    doc.setDrawColor(...C.borde);
    doc.setLineWidth(0.3);
    doc.roundedRect(sx, y, anchoStat, altoStats, 1.8, 1.8, 'FD');
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...C.secundario);
    doc.text(lEtq, sx + 2.5, y + 4.3);
    doc.setFont(fuente, 'bold');
    doc.setFontSize(tamVal);
    doc.setTextColor(...(crit ? C.critico : C.texto));
    doc.text(lVal, sx + 2.5, y + 4.3 + lEtq.length * 3.1 + 1.8);
  });
  y += altoStats + 2.5;

  const rutasOrdenadas = [...plan.rutas].sort((a, b) => b.paradas.length - a.paradas.length);
  const rutasMostradas = rutasOrdenadas.slice(0, 8);
  autoTable(doc, {
    ...estiloTabla(fuente),
    startY: y,
    head: [['Unidad', 'Origen', 'Salida', 'Regreso', 'Paradas', 'Carga', 'Km']],
    body: rutasMostradas.map((r) => [
      r.unidad,
      txt(fuente, nombreAlmacen(r.almacenOrigen)),
      txt(fuente, fecha(r.salidaMs)),
      txt(fuente, fecha(r.regresoMs)),
      String(r.paradas.length),
      `${r.carga}/${r.capacidad} · ${r.capacidad === 0 ? 0 : Math.round((r.carga / r.capacidad) * 100)} %`,
      formatearMiles(Math.round(r.distanciaKm)),
    ]),
    columnStyles: { 0: { fontStyle: 'bold' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
    didParseCell: alinearEncabezado([4, 5, 6]),
  });
  y = finalY(doc);
  if (rutasOrdenadas.length > rutasMostradas.length) {
    const resto = rutasOrdenadas.slice(rutasMostradas.length);
    const rParadas = resto.reduce((s, r) => s + r.paradas.length, 0);
    const rPaq = resto.reduce((s, r) => s + r.carga, 0);
    const rKm = Math.round(resto.reduce((s, r) => s + r.distanciaKm, 0));
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...C.secundario);
    doc.text(
      txt(
        fuente,
        `Se muestran ${rutasMostradas.length} de ${rutasOrdenadas.length} rutas, las de más paradas. Las otras ${resto.length} suman ${rParadas} paradas, ${rPaq} paquetes y ${rKm} km.`,
      ),
      MARGEN,
      y + 3.8,
    );
    y += 5;
  }

  // Paradas del plan con menos margen (flujo continuo, sin salto forzado de página) + sin asignar.
  if (todasParadas.length > 0) {
    const ordenadas = [...todasParadas].sort((a, b) => a.margen - b.margen);
    const ajustadas = ordenadas.filter((p) => p.margen <= 15);
    const mostradas = (ajustadas.length > 0 ? ajustadas : ordenadas).slice(0, 8);
    y = tituloSeccion(
      doc,
      'Paradas del plan con menos margen',
      y + 7,
      fuente,
      MARGEN,
      ANCHO_UTIL,
      'margen al llegar = hora límite - llegada prevista',
    );
    autoTable(doc, {
      ...estiloTabla(fuente),
      startY: y,
      head: [['Unidad', 'N.º', 'Pedido', 'Destino', 'Llegada prevista', txt(fuente, 'Hora límite'), 'Margen']],
      body: mostradas.map((p) => [
        p.unidad,
        String(p.num),
        p.pedido,
        p.destino,
        txt(fuente, fecha(p.llegadaMs)),
        txt(fuente, fecha(p.horaLimiteMs)),
        txt(fuente, textoMargenPlan(p.margen)),
      ]),
      columnStyles: { 1: { halign: 'right' }, 6: { halign: 'right' } },
      didParseCell: (celda) => {
        alinearEncabezado([1, 6])(celda);
        if (celda.section === 'body' && celda.column.index === 6 && mostradas[celda.row.index]?.margen < 0) {
          celda.cell.styles.textColor = C.critico;
          celda.cell.styles.fontStyle = 'bold';
        }
      },
    });
    y = finalY(doc);
    doc.setFont(fuente, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...C.secundario);
    const resumenMargen =
      ajustadas.length > 0
        ? `Paradas con margen de 15 min o menos: ${ajustadas.length} de ${todasParadas.length}${paradasTarde > 0 ? `, ${paradasTarde} de ellas ya tarde` : ''}. Las ${todasParadas.length - ajustadas.length} restantes llegan con más holgura.`
        : `Ninguna parada llega tarde. Se muestran las ${mostradas.length} de menor margen.`;
    doc.text(txt(fuente, resumenMargen), MARGEN, y + 3.8);
    y += 6;

    if (plan.pedidosSinAsignar.length > 0) {
      y = asegurarEspacio(doc, y + 3, 12);
      doc.setFont(fuente, 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...C.critico);
      doc.text(`Pedidos sin unidad asignada (${plan.pedidosSinAsignar.length})`, MARGEN, y + 2);
      doc.setFont(fuente, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...C.texto);
      const lista = doc.splitTextToSize(txt(fuente, plan.pedidosSinAsignar.join(', ')), ANCHO_UTIL) as string[];
      doc.text(lista, MARGEN, y + 6);
      y += 6 + lista.length * 3.6;
    }
  }
  return y;
}

function seccionParametros(
  doc: jsPDF,
  autoTable: AutoTable,
  params: FilaPdf[],
  semaforos: BarraDeRangos[] | undefined,
  y: number,
  fuente: string,
): number {
  y = asegurarEspacio(doc, y + 7, 36);
  y = tituloSeccion(doc, 'Parámetros de la simulación', y, fuente, MARGEN, ANCHO_UTIL, 'para reproducirla');
  const filtrados =
    semaforos && semaforos.length > 0 ? params.filter((p) => !p.etiqueta.startsWith('Semáforo de ')) : params;
  const mitad = Math.ceil(filtrados.length / 2);
  const izq = filtrados.slice(0, mitad);
  const der = filtrados.slice(mitad);
  const anchoMitad = (ANCHO_UTIL - 6) / 2;
  const xDerecha = MARGEN + anchoMitad + 6;
  const finIzq = izq.length > 0 ? tablaDatos(doc, autoTable, izq, y, MARGEN, anchoMitad, fuente) : y;
  const finDer = der.length > 0 ? tablaDatos(doc, autoTable, der, y, xDerecha, anchoMitad, fuente) : finIzq;
  let yFin = Math.max(finIzq, finDer);

  if (semaforos && semaforos.length > 0) {
    yFin += 4;
    const sep = 4;
    const anchoCol = (ANCHO_UTIL - sep * (semaforos.length - 1)) / semaforos.length;
    const medidos = semaforos.map((b) => {
      doc.setFont(fuente, 'normal');
      doc.setFontSize(7.2);
      const lineas = doc.splitTextToSize(txt(fuente, b.texto), anchoCol - 4) as string[];
      const alto = 3.5 + 3.2 + 2.4 + 2 + lineas.length * 3 + 2.4;
      return { b, lineas, alto };
    });
    const altoCaja = Math.max(15, ...medidos.map((m) => m.alto));
    yFin = asegurarEspacio(doc, yFin, altoCaja + 2);
    medidos.forEach(({ b, lineas }, idx) => {
      const bx = MARGEN + idx * (anchoCol + sep);
      doc.setFillColor(...C.fondo);
      doc.setDrawColor(...C.borde);
      doc.setLineWidth(0.3);
      doc.roundedRect(bx, yFin, anchoCol, altoCaja, 1.8, 1.8, 'FD');

      doc.setFont(fuente, 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...C.texto);
      doc.text(txt(fuente, b.etiqueta), bx + 2.2, yFin + 4.3);

      const barX = bx + 2.2;
      const barY = yFin + 6.2;
      const barW = anchoCol - 4.4;
      const barH = 2.4;
      doc.saveGraphicsState();
      doc.roundedRect(barX, barY, barW, barH, 1.2, 1.2, null);
      doc.clip();
      doc.discardPath();
      for (const t of b.tramos) {
        const sx = barX + t.desde * barW;
        const sw = Math.max(0.4, (t.hasta - t.desde) * barW);
        const color = t.tono === 'warn' ? C.acento : TONO_PDF[t.tono];
        doc.setFillColor(...color);
        doc.rect(sx, barY, sw, barH, 'F');
      }
      doc.restoreGraphicsState();

      doc.setFont(fuente, 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...C.secundario);
      doc.text(lineas, bx + 2.2, barY + barH + 3.2);
    });
    yFin += altoCaja;
  }
  return yFin;
}

/** Arma el documento del informe (sin descargarlo). */
export async function construirInformePdf(datos: DatosInformePdf): Promise<jsPDF> {
  const [{ jsPDF }, { default: autoTable }] = await cargarLibrerias();
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const fuente = await registrarFiraSans(doc);
  doc.setFont(fuente, 'normal');
  const generado = formatearFechaLarga(new Date(), false);

  encabezado(doc, datos, generado, fuente);
  let y = ALTO_BANDA + 7;
  if (datos.parcial) y = avisoParcial(doc, datos.datosAl, y, fuente);
  if (datos.titular) {
    y = franjaVeredicto(doc, datos.titular, datos.contexto, datos.tonoTitular ?? 'primary', y, fuente, datos.rotuloVeredicto) + 3.5;
  }
  y = tarjetasKpi(doc, datos.kpis, y, fuente);
  if (datos.reparto) y = barraReparto(doc, datos.reparto, datos.totalPedidos, y, fuente);
  y = seccionAtencion(doc, autoTable, datos, y, fuente);

  if (datos.operacion) {
    y = seccionOperacionDetalle(doc, autoTable, datos.operacion, y + 7, fuente);
  } else {
    const anchoMitad = (ANCHO_UTIL - 6) / 2;
    const xDerecha = MARGEN + anchoMitad + 6;
    const yTitulos = asegurarEspacio(doc, y + 10, 50);
    tituloSeccion(doc, 'Resultado', yTitulos, fuente, MARGEN, anchoMitad);
    tituloSeccion(doc, 'Indicadores', yTitulos, fuente, xDerecha, anchoMitad);
    const finIzq = tablaDatos(doc, autoTable, datos.resultado, yTitulos + 5, MARGEN, anchoMitad, fuente);
    const finDer = tablaDatos(doc, autoTable, datos.indicadores, yTitulos + 5, xDerecha, anchoMitad, fuente);
    y = Math.max(finIzq, finDer);
  }

  y = seccionPlan(doc, autoTable, datos, y, fuente);
  seccionParametros(doc, autoTable, datos.parametros, datos.semaforos, y, fuente);

  const total = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina);
    if (pagina > 1) encabezadoContinuacion(doc, fuente);
    pie(doc, generado, pagina, total, fuente);
  }
  return doc;
}

/** Arma el PDF del informe y lo descarga como `informe-{id}.pdf`. */
export async function descargarInformePdf(datos: DatosInformePdf): Promise<void> {
  const doc = await construirInformePdf(datos);
  doc.save(`informe-${datos.ejecucionId}.pdf`);
}
