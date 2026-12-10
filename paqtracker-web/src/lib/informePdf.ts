import type { jsPDF } from 'jspdf';
import { ALMACENES, UNIDADES } from '../config/dominio';
import type { IdAlmacenApi, PlanEstableApi, PuntoPlanificacionApi } from '../types/api';
import { capitalizar, formatearDiaMes, formatearDiaMesHora, formatearFechaLarga, formatearMiles } from './formato';
import { ejeTiempoPlan, fraseRuta, hora, margenMinutos, resumirPlan, textoMargenPlan, tonoMargen, veredictoPlan } from '../components/reporte/lecturaPlan';
import type { Tono } from '../components/ui';

// Informe de la corrida en PDF. Sigue la estructura de los reportes de Lliclla (banda de encabezado,
// tarjetas KPI, secciones con barra de acento, tablas con filas alternadas y pie paginado) con la paleta de
// PaqTracker. jsPDF y autotable se cargan al exportar, no con la página.

export interface FilaPdf {
  etiqueta: string;
  valor: string;
  critico?: boolean;
}

export interface DatosInformePdf {
  ejecucionId: string;
  /** "Simulación 5 días". */
  escenario: string;
  /** "Detenida", "Completada"… */
  estado: string;
  /** Cómo terminó, en una frase (lo primero que se lee, como en pantalla). */
  titular?: string;
  /** Color de la franja del titular (el mismo tono del veredicto en pantalla). */
  tonoTitular?: Tono;
  /** Periodo simulado y duración real, bajo el titular. */
  contexto?: string;
  kpis: { etiqueta: string; valor: string }[];
  /** Reparto de los pedidos al cierre (barra apilada con su leyenda). */
  reparto?: { nombre: string; cantidad: number; tono: Tono }[];
  /** Un punto por planificación, para el gráfico de tiempo de cómputo; vacío en una corrida guardada. */
  planificaciones?: PuntoPlanificacionApi[];
  resultado: FilaPdf[];
  indicadores: FilaPdf[];
  parametros: FilaPdf[];
  /** null si la ejecución aún no planificó. */
  plan: PlanEstableApi | null;
  /** Mensaje si no se pudo pedir el plan; el informe se genera igual. */
  errorPlan?: string;
  /** Qué decir si no hay plan (por defecto, que la corrida todavía no planificó). */
  sinPlan?: string;
  colapso: boolean;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Paleta clara de tailwind.config.js (el PDF se imprime siempre en claro). */
const C = {
  primario: rgb('#1B4DD9'), // primary-600
  acento: rgb('#FB8229'), // warn-500
  texto: rgb('#0D152E'), // neutral-900
  secundario: rgb('#465572'), // neutral-600
  fondo: rgb('#F8F9FA'), // neutral-50
  borde: rgb('#E2E5E9'), // neutral-200
  critico: rgb('#C81E3A'), // critical-600
  blanco: [255, 255, 255] as Rgb,
};

/** Tonos del proyecto en el PDF (mismos de la pantalla en tema claro). */
const TONO_PDF: Record<Tono, Rgb> = {
  neutral: rgb('#AEB8CB'),
  primary: rgb('#1B4DD9'),
  info: rgb('#1586D7'),
  ok: rgb('#12805C'),
  warn: rgb('#FB8229'),
  critical: rgb('#C81E3A'),
};
/** Fondo suave de la franja del veredicto por tono. */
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
const ALTO_BANDA = 30;
const ALTO_BANDA_CONT = 14;
const ALTO_PIE = 14;

/** Las fuentes estándar de PDF solo traen Latin-1: se reemplaza lo que no entra. */
export const latin1 = (texto: string) =>
  texto
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/…/g, '...')
    .replace(/→/g, '->')
    .replace(/[   ]/g, ' ')
    .replace(/[^\t\n\x20-\xFF]/g, '');

const nombreAlmacen = (id: IdAlmacenApi) => ALMACENES.find((a) => a.id === id)?.nombre ?? id;
const fecha = (ms: number) => formatearDiaMesHora(new Date(ms));

type AutoTable = typeof import('jspdf-autotable').default;

/**
 * El módulo de jsPDF que pedía la página ya no está en el servidor: se desplegó una versión nueva después de abrirla.
 * Reintentar no sirve; hay que recargar la página.
 */
export class ErrorVersionNueva extends Error {
  constructor() {
    super('Hay una versión nueva de PaqTracker: recarga la página para exportar el informe.');
    this.name = 'ErrorVersionNueva';
  }
}

/** jsPDF y autotable se cargan solo al exportar; si su archivo no llega (404 tras un despliegue), ErrorVersionNueva. */
export async function cargarLibrerias() {
  try {
    return await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  } catch {
    throw new ErrorVersionNueva();
  }
}
const finalY = (doc: jsPDF) => (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0;

/** Formas del isotipo (src/assets/marca/logo.svg, viewBox 147 × 162), en coordenadas del SVG. */
const ISOTIPO = {
  ancho: 147,
  alto: 162,
  hexagono: { color: rgb('#0D152E'), puntos: [[0, 40], [73.5, 0], [147, 40], [147, 122], [73, 161.5], [0, 122]] },
  caras: [
    { color: rgb('#1B4DD9'), puntos: [[8, 51.17], [68, 83.17], [68, 151.17], [8, 119.17]] },
    { color: rgb('#1586D7'), puntos: [[73, 8.17], [138, 43.11], [73, 77.67], [8, 43.11]] },
    { color: rgb('#FB8229'), puntos: [[138, 51.17], [78, 83.17], [78, 151.17], [138, 119.17]] },
  ],
  /** Agujas del reloj y la línea punteada que baja por la arista. */
  trazos: [
    [[40, 50.17], [73, 67.17]],
    [[102.5, 50.79], [73, 67.17]],
    ...[72.17, 84.17, 96.17, 108.17, 120.17].map((y) => [[72.93, y], [72.93, y + 6.23]]),
  ],
  centro: { color: rgb('#E2E2E4'), x: 73, y: 67.17, r: 6 },
} as const;

/** Polígono relleno a partir de puntos absolutos (jsPDF.lines usa tramos relativos). */
function poligono(doc: jsPDF, puntos: readonly (readonly number[])[], x: number, y: number, escala: number) {
  const [inicio, ...resto] = puntos;
  const tramos = resto.map((p, i) => [(p[0] - puntos[i][0]) * escala, (p[1] - puntos[i][1]) * escala]);
  doc.lines(tramos, x + inicio[0] * escala, y + inicio[1] * escala, [1, 1], 'F', true);
}

/** Dibuja el isotipo en vectores (nítido a cualquier zoom, sin cargar imágenes) con su esquina superior en (x, y). */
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

function encabezado(doc: jsPDF, datos: DatosInformePdf, generado: string) {
  doc.setFillColor(...C.primario);
  doc.rect(0, 0, ANCHO_PAGINA, ALTO_BANDA, 'F');
  // Marca: el isotipo (cubo con reloj) sobre una placa blanca para que contraste con la banda.
  doc.setFillColor(...C.blanco);
  doc.roundedRect(MARGEN, 7, 16, 16, 2.5, 2.5, 'F');
  dibujarIsotipo(doc, MARGEN + 2.1, 8.5, 13);
  doc.setTextColor(...C.blanco);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('PaqTracker', MARGEN + 18, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Seguimiento de entregas', MARGEN + 18, 20.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Informe de la corrida', ANCHO_PAGINA - MARGEN, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(latin1(`${datos.escenario} · ${datos.estado}`), ANCHO_PAGINA - MARGEN, 20.5, { align: 'right' });

  doc.setTextColor(...C.secundario);
  doc.setFontSize(8.5);
  doc.text(latin1(`Ejecución ${datos.ejecucionId} · generado el ${generado}`), MARGEN, ALTO_BANDA + 7);
}

function encabezadoContinuacion(doc: jsPDF) {
  doc.setFillColor(...C.primario);
  doc.rect(0, 0, ANCHO_PAGINA, ALTO_BANDA_CONT, 'F');
  doc.setTextColor(...C.blanco);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  dibujarIsotipo(doc, MARGEN, 3, 8);
  doc.text('PaqTracker', MARGEN + 9.5, 9);
  doc.setFont('helvetica', 'normal');
  doc.text('Informe de la corrida (cont.)', ANCHO_PAGINA - MARGEN, 9, { align: 'right' });
}

function pie(doc: jsPDF, generado: string, pagina: number, total: number) {
  doc.setFillColor(...C.fondo);
  doc.rect(0, ALTO_PAGINA - ALTO_PIE, ANCHO_PAGINA, ALTO_PIE, 'F');
  doc.setTextColor(...C.secundario);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(latin1(`PaqTracker · Informe generado el ${generado}`), MARGEN, ALTO_PAGINA - 5.5);
  doc.text(`Página ${pagina} de ${total}`, ANCHO_PAGINA - MARGEN, ALTO_PAGINA - 5.5, { align: 'right' });
}

/** Título de sección con barra de acento a la izquierda; salta de página si no queda espacio. */
function tituloSeccion(doc: jsPDF, titulo: string, y: number, x = MARGEN, ancho = ANCHO_UTIL): number {
  if (y > ALTO_PAGINA - ALTO_PIE - 30) {
    doc.addPage();
    y = ALTO_BANDA_CONT + 10;
  }
  doc.setFillColor(...C.acento);
  doc.rect(x, y - 4.5, 1.2, 6, 'F');
  doc.setTextColor(...C.texto);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(latin1(titulo), x + 3.5, y);
  doc.setDrawColor(...C.borde);
  doc.setLineWidth(0.3);
  doc.line(x, y + 2.5, x + ancho, y + 2.5);
  return y + 5;
}

function tarjetasKpi(doc: jsPDF, kpis: DatosInformePdf['kpis'], y: number): number {
  const separacion = 4;
  const ancho = (ANCHO_UTIL - separacion * (kpis.length - 1)) / kpis.length;
  const alto = 19;
  kpis.forEach((kpi, i) => {
    const x = MARGEN + i * (ancho + separacion);
    doc.setFillColor(...C.fondo);
    doc.setDrawColor(...C.borde);
    doc.roundedRect(x, y, ancho, alto, 1.5, 1.5, 'FD');
    doc.setFillColor(...C.primario);
    doc.rect(x, y + 2, 1.2, alto - 4, 'F');
    doc.setTextColor(...C.secundario);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(latin1(kpi.etiqueta), x + 4.5, y + 6.5);
    doc.setTextColor(...C.texto);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(latin1(kpi.valor), x + 4.5, y + 14.5);
  });
  return y + alto;
}

const ESTILO_TABLA = {
  theme: 'plain' as const,
  styles: { font: 'helvetica', fontSize: 8.5, cellPadding: { top: 1.8, bottom: 1.8, left: 2.5, right: 2.5 }, textColor: C.texto, overflow: 'linebreak' as const },
  headStyles: { fillColor: C.primario, textColor: C.blanco, fontStyle: 'bold' as const },
  alternateRowStyles: { fillColor: C.fondo },
  margin: { top: ALTO_BANDA_CONT + 8, bottom: ALTO_PIE + 6, left: MARGEN, right: MARGEN },
};

function tablaDatos(doc: jsPDF, autoTable: AutoTable, filas: FilaPdf[], y: number, x: number, ancho: number) {
  autoTable(doc, {
    ...ESTILO_TABLA,
    startY: y,
    margin: { ...ESTILO_TABLA.margin, left: x, right: ANCHO_PAGINA - x - ancho },
    tableWidth: ancho,
    body: filas.map((f) => [latin1(f.etiqueta), latin1(f.valor)]),
    columnStyles: { 0: { textColor: C.secundario, cellWidth: ancho * 0.48 }, 1: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (celda) => {
      if (celda.section === 'body' && celda.column.index === 1 && filas[celda.row.index]?.critico) celda.cell.styles.textColor = C.critico;
    },
  });
  return finalY(doc);
}

/** autotable no aplica columnStyles al encabezado: las columnas numéricas alinean su título a la derecha. */
const alinearEncabezado =
  (columnas: number[]) =>
  (celda: { section: string; column: { index: number }; cell: { styles: { halign?: unknown } } }) => {
    if (celda.section === 'head' && columnas.includes(celda.column.index)) celda.cell.styles.halign = 'right';
  };

/** Salta de página si lo que sigue (alto en mm) no cabe; devuelve la y donde dibujar. */
function asegurarEspacio(doc: jsPDF, y: number, alto: number) {
  if (y + alto <= ALTO_PAGINA - ALTO_PIE - 6) return y;
  doc.addPage();
  return ALTO_BANDA_CONT + 10;
}

/** Franja del veredicto: barra de color a la izquierda, la frase en negrita y el contexto debajo. */
function franjaVeredicto(doc: jsPDF, frase: string, detalle: string | undefined, tono: Tono, y: number): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  const lineas = doc.splitTextToSize(latin1(frase), ANCHO_UTIL - 10) as string[];
  const alto = 6 + lineas.length * 4.6 + (detalle ? 5 : 0);
  y = asegurarEspacio(doc, y, alto);
  doc.setFillColor(...FONDO_TONO_PDF[tono]);
  doc.setDrawColor(...C.borde);
  doc.roundedRect(MARGEN, y, ANCHO_UTIL, alto, 1.5, 1.5, 'FD');
  doc.setFillColor(...TONO_PDF[tono]);
  doc.rect(MARGEN, y, 1.4, alto, 'F');
  doc.setTextColor(...C.texto);
  doc.text(lineas, MARGEN + 5, y + 6);
  if (detalle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...C.secundario);
    doc.text(latin1(detalle), MARGEN + 5, y + 6 + lineas.length * 4.6, { maxWidth: ANCHO_UTIL - 10 });
  }
  return y + alto;
}

/** Reparto de los pedidos: barra apilada con la leyenda (cifra + estado) debajo. */
function barraReparto(doc: jsPDF, reparto: NonNullable<DatosInformePdf['reparto']>, y: number): number {
  const total = reparto.reduce((s, t) => s + t.cantidad, 0);
  if (total === 0) return y;
  y = tituloSeccion(doc, 'Reparto de los pedidos', y + 10);
  y += 2;
  let x = MARGEN;
  for (const t of reparto.filter((t) => t.cantidad > 0)) {
    const ancho = (t.cantidad / total) * ANCHO_UTIL;
    doc.setFillColor(...TONO_PDF[t.tono]);
    doc.rect(x, y, ancho, 4, 'F');
    x += ancho;
  }
  y += 9;
  x = MARGEN;
  doc.setFontSize(8.5);
  for (const t of reparto) {
    doc.setFillColor(...TONO_PDF[t.tono]);
    doc.circle(x + 1.3, y - 1.2, 1.3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.texto);
    const cifra = formatearMiles(t.cantidad);
    doc.text(cifra, x + 4, y);
    const anchoCifra = doc.getTextWidth(cifra);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.secundario);
    doc.text(latin1(t.nombre), x + 5 + anchoCifra, y);
    x += 9 + anchoCifra + doc.getTextWidth(latin1(t.nombre));
  }
  return y + 2;
}

/** Tiempo de cómputo por planificación: barras, línea del promedio y la más lenta en naranja. */
function graficoComputo(doc: jsPDF, puntos: PuntoPlanificacionApi[], y: number): number {
  if (puntos.length < 2) return y;
  y = tituloSeccion(doc, '¿Cuánto tardó el planificador cada vez?', y + 10);
  const alto = 32;
  y = asegurarEspacio(doc, y + 2, alto + 14);
  const valores = puntos.map((p) => p.tiempoComputoMs);
  const maximo = Math.max(10, Math.ceil(Math.max(...valores) / 10) * 10);
  const indiceMax = valores.indexOf(Math.max(...valores));
  const promedio = valores.reduce((a, b) => a + b, 0) / valores.length;
  const x0 = MARGEN + 10;
  const ancho = ANCHO_UTIL - 10;
  const anchoBarra = ancho / valores.length;
  const yBase = y + alto;
  doc.setDrawColor(...C.borde);
  doc.setLineWidth(0.2);
  doc.line(x0, yBase, x0 + ancho, yBase);
  doc.setFontSize(7);
  doc.setTextColor(...C.secundario);
  doc.text(`${maximo} ms`, x0 - 1.5, y + 2, { align: 'right' });
  doc.text('0', x0 - 1.5, yBase, { align: 'right' });
  valores.forEach((v, i) => {
    const h = (v / maximo) * alto;
    doc.setFillColor(...(i === indiceMax ? TONO_PDF.warn : rgb('#A9BEF2')));
    doc.rect(x0 + i * anchoBarra, yBase - h, Math.max(0.15, anchoBarra - 0.15), h, 'F');
  });
  const yProm = yBase - (promedio / maximo) * alto;
  doc.setDrawColor(...rgb('#153CB0'));
  doc.setLineWidth(0.4);
  doc.setLineDashPattern([1.5, 1], 0);
  doc.line(x0, yProm, x0 + ancho, yProm);
  doc.setLineDashPattern([], 0);
  doc.text(fecha(puntos[0].instanteMs), x0, yBase + 4);
  doc.text(fecha(puntos[puntos.length - 1].instanteMs), x0 + ancho, yBase + 4, { align: 'right' });
  doc.setFontSize(8.5);
  doc.setTextColor(...C.texto);
  doc.text(
    latin1(`${puntos.length} planificaciones · promedio ${Math.round(promedio)} ms · la más lenta ${valores[indiceMax]} ms (en naranja)`),
    MARGEN,
    yBase + 10,
  );
  return yBase + 12;
}

const GRIS_RECORRIDO = rgb('#AEB8CB'); // neutral-300
const AZUL_POR_RECORRER = rgb('#ABBDF1'); // primary-600 al 35 % sobre blanco
const LINEA_EJE = rgb('#E2E5E9'); // neutral-200

/** Diagrama de Gantt del plan: cada unidad de su salida a su regreso, partida en el momento del plan (gris lo ya
 *  recorrido, azul lo que falta, como en el mapa) y con sus entregas numeradas en el orden de la tabla de paradas. */
function lineaTiempoPlan(doc: jsPDF, plan: PlanEstableApi, y: number): number {
  const rutas = [...plan.rutas].sort((a, b) => a.salidaMs - b.salidaMs);
  if (rutas.length === 0) return y;
  const { inicio, fin, marcas } = ejeTiempoPlan(plan);
  const x0 = MARGEN + 18;
  const ancho = ANCHO_UTIL - 18;
  const xDe = (ms: number) => x0 + ((ms - inicio) / (fin - inicio)) * ancho;
  const xPlan = xDe(plan.instanteMs);
  const ALTO_FILA = 7;

  y = tituloSeccion(doc, '¿Cuándo está cada unidad en la calle?', y + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...C.secundario);
  doc.text(latin1('De la salida al regreso de cada unidad; los números son sus entregas, en el orden de la tabla de paradas.'), MARGEN, y + 4);
  y += 7;

  const encabezado = (yEje: number) => {
    // Rótulo del momento del plan, arriba de todo.
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    const rotulo = `Plan ${hora(plan.instanteMs)}`;
    const anchoRotulo = doc.getTextWidth(rotulo) + 3;
    const xRotulo = Math.min(Math.max(xPlan - anchoRotulo / 2, x0), x0 + ancho - anchoRotulo);
    doc.setFillColor(...C.texto);
    doc.roundedRect(xRotulo, yEje, anchoRotulo, 3.8, 0.8, 0.8, 'F');
    doc.setTextColor(...C.blanco);
    doc.text(rotulo, xRotulo + 1.5, yEje + 2.75);
    // Fecha en la primera marca y en cada medianoche; la hora en todas.
    doc.setFontSize(6.5);
    marcas.forEach((t, i) => {
      const d = new Date(t);
      const medianoche = d.getHours() === 0 && d.getMinutes() === 0;
      const align = i === 0 ? 'left' : i === marcas.length - 1 ? 'right' : 'center';
      if (i === 0 || medianoche) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...C.texto);
        doc.text(formatearDiaMes(d), xDe(t), yEje + 7, { align });
      }
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...C.secundario);
      doc.text(hora(t), xDe(t), yEje + 10, { align });
    });
    return yEje + 12;
  };

  y = asegurarEspacio(doc, y, 12 + ALTO_FILA * Math.min(rutas.length, 4));
  y = encabezado(y);
  rutas.forEach((r, fila) => {
    const nuevaPagina = asegurarEspacio(doc, y, ALTO_FILA);
    if (nuevaPagina !== y) y = encabezado(nuevaPagina);
    if (fila % 2 === 0) {
      doc.setFillColor(...C.fondo);
      doc.rect(MARGEN, y, ANCHO_UTIL, ALTO_FILA, 'F');
    }
    // Rejilla de horas y línea del plan.
    doc.setDrawColor(...LINEA_EJE);
    doc.setLineWidth(0.15);
    for (const t of marcas) doc.line(xDe(t), y, xDe(t), y + ALTO_FILA);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...C.texto);
    doc.text(r.unidad, MARGEN + 1.5, y + ALTO_FILA / 2 + 1);
    // Barra partida en el momento del plan.
    const yBarra = y + ALTO_FILA / 2 - 1.5;
    const corte = Math.min(Math.max(plan.instanteMs, r.salidaMs), r.regresoMs);
    if (corte > r.salidaMs) {
      doc.setFillColor(...GRIS_RECORRIDO);
      doc.rect(xDe(r.salidaMs), yBarra, xDe(corte) - xDe(r.salidaMs), 3, 'F');
    }
    if (r.regresoMs > corte) {
      doc.setFillColor(...AZUL_POR_RECORRER);
      doc.rect(xDe(corte), yBarra, Math.max(0.6, xDe(r.regresoMs) - xDe(corte)), 3, 'F');
    }
    doc.setDrawColor(...C.texto);
    doc.setLineWidth(0.35);
    doc.line(xPlan, y, xPlan, y + ALTO_FILA);
    // Entregas numeradas, del color de su margen.
    doc.setFontSize(5);
    r.paradas.forEach((p, i) => {
      const cx = xDe(p.llegadaMs);
      doc.setFillColor(...TONO_PDF[tonoMargen(margenMinutos(p))]);
      doc.circle(cx, y + ALTO_FILA / 2, 1.7, 'F');
      doc.setTextColor(...C.blanco);
      doc.text(String(i + 1), cx, y + ALTO_FILA / 2 + 0.65, { align: 'center' });
    });
    y += ALTO_FILA;
  });
  doc.setDrawColor(...C.borde);
  doc.setLineWidth(0.2);
  doc.line(MARGEN, y, MARGEN + ANCHO_UTIL, y);

  // Leyenda de una línea, con los mismos símbolos.
  y = asegurarEspacio(doc, y + 2, 6);
  const yl = y + 3;
  let x = MARGEN;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  const texto = (t: string) => {
    doc.setTextColor(...C.secundario);
    doc.text(latin1(t), x, yl + 1);
    x += doc.getTextWidth(latin1(t)) + 5;
  };
  const barra = (color: Rgb, t: string) => {
    doc.setFillColor(...color);
    doc.rect(x, yl - 1, 6, 2.6, 'F');
    x += 7.5;
    texto(t);
  };
  const punto = (tono: Tono, t: string) => {
    doc.setFillColor(...TONO_PDF[tono]);
    doc.circle(x + 1.4, yl + 0.3, 1.4, 'F');
    x += 4;
    texto(t);
  };
  barra(GRIS_RECORRIDO, 'Recorrido');
  barra(AZUL_POR_RECORRER, 'Por recorrer');
  punto('ok', 'A tiempo');
  punto('warn', 'Justo (menos de 2 h)');
  punto('critical', 'Tarde');
  doc.setDrawColor(...C.texto);
  doc.setLineWidth(0.35);
  doc.line(x + 0.5, yl - 1.4, x + 0.5, yl + 2);
  x += 2.5;
  texto('Momento del plan');
  return yl + 4;
}

function seccionPlan(doc: jsPDF, autoTable: AutoTable, datos: DatosInformePdf, y: number) {
  const titulo = datos.colapso ? 'Última planificación estable (antes del colapso)' : 'Última planificación estable';
  y = tituloSeccion(doc, titulo, y + 10);
  const { plan } = datos;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (!plan) {
    doc.setTextColor(...C.secundario);
    doc.text(latin1(datos.errorPlan ?? datos.sinPlan ?? 'Sin planificación todavía: el primer plan se genera en el primer salto del planificador.'), MARGEN, y + 4, {
      maxWidth: ANCHO_UTIL,
    });
    return;
  }
  doc.setTextColor(...C.secundario);
  doc.text(
    latin1(
      `Planificada el ${fecha(plan.instanteMs)} (reloj simulado) · ${formatearMiles(plan.tiempoComputoMs)} ms de cómputo · ` +
        `${plan.unidadesDespachadas} ${plan.unidadesDespachadas === 1 ? 'unidad salió' : 'unidades salieron'} con este plan`,
    ),
    MARGEN,
    y + 4,
    { maxWidth: ANCHO_UTIL },
  );
  const veredicto = veredictoPlan(resumirPlan(plan));
  y = franjaVeredicto(doc, veredicto.frase, undefined, veredicto.tono, y + 8);
  y = lineaTiempoPlan(doc, plan, y);
  y = tituloSeccion(doc, 'Rutas del plan', y + 6);

  autoTable(doc, {
    ...ESTILO_TABLA,
    startY: y + 2,
    head: [['Unidad', 'Origen', 'Salida', 'Regreso', 'Paradas', 'Carga', 'Km']],
    body: plan.rutas.map((r) => [
      `${capitalizar(UNIDADES[r.tipo].nombre)} ${r.unidad}`,
      latin1(nombreAlmacen(r.almacenOrigen)),
      fecha(r.salidaMs),
      fecha(r.regresoMs),
      String(r.paradas.length),
      `${r.carga}/${r.capacidad} · ${r.capacidad === 0 ? 0 : Math.round((r.carga / r.capacidad) * 100)} %`,
      formatearMiles(r.distanciaKm),
    ]),
    columnStyles: { 0: { fontStyle: 'bold' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
    didParseCell: alinearEncabezado([4, 5, 6]),
  });

  const paradas = plan.rutas.flatMap((r) =>
    r.paradas.map((p, i) => {
      const holgura = margenMinutos(p);
      return { fila: [r.unidad, String(i + 1), p.pedido, `(${p.destino.x}, ${p.destino.y})`, String(p.cantidad), fecha(p.llegadaMs), fecha(p.horaLimiteMs), latin1(textoMargenPlan(holgura))], tarde: holgura < 0 };
    }),
  );
  // Cada ruta contada en una frase, como en la pantalla.
  let yFrases = tituloSeccion(doc, 'Qué hace cada unidad', finalY(doc) + 12) + 2;
  for (const r of [...plan.rutas].sort((a, b) => a.salidaMs - b.salidaMs)) {
    doc.setFontSize(8.5);
    const lineas = doc.splitTextToSize(latin1(fraseRuta(r, plan)), ANCHO_UTIL - 22) as string[];
    yFrases = asegurarEspacio(doc, yFrases, lineas.length * 3.9 + 2);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...C.texto);
    doc.text(r.unidad, MARGEN, yFrases + 3);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.secundario);
    doc.text(lineas, MARGEN + 22, yFrases + 3);
    yFrases += lineas.length * 3.9 + 2.5;
  }

  if (paradas.length > 0) {
    let yParadas = tituloSeccion(doc, 'Paradas del plan', yFrases + 8);
    yParadas += 2;
    autoTable(doc, {
      ...ESTILO_TABLA,
      startY: yParadas,
      head: [['Unidad', 'N.º', 'Pedido', 'Destino', 'Paq.', 'Llegada', 'Entregar antes de', 'Margen al llegar']],
      body: paradas.map((p) => p.fila),
      columnStyles: { 1: { halign: 'right' }, 4: { halign: 'right' }, 7: { halign: 'right' } },
      didParseCell: (celda) => {
        alinearEncabezado([1, 4, 7])(celda);
        if (celda.section === 'body' && celda.column.index === 7 && paradas[celda.row.index]?.tarde) celda.cell.styles.textColor = C.critico;
      },
    });
  }

  if (plan.pedidosSinAsignar.length > 0) {
    let ySin = finalY(doc) + 8;
    if (ySin > ALTO_PAGINA - ALTO_PIE - 20) {
      doc.addPage();
      ySin = ALTO_BANDA_CONT + 10;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...C.critico);
    doc.text(`Pedidos sin unidad asignada (${plan.pedidosSinAsignar.length})`, MARGEN, ySin);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...C.texto);
    doc.text(latin1(plan.pedidosSinAsignar.join(', ')), MARGEN, ySin + 5, { maxWidth: ANCHO_UTIL });
  }
}

/** Arma el documento del informe (sin descargarlo). */
export async function construirInformePdf(datos: DatosInformePdf): Promise<jsPDF> {
  const [{ jsPDF }, { default: autoTable }] = await cargarLibrerias();
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const generado = formatearFechaLarga(new Date(), false);

  encabezado(doc, datos, generado);
  let y = ALTO_BANDA + 12;
  if (datos.titular) y = franjaVeredicto(doc, datos.titular, datos.contexto, datos.tonoTitular ?? 'primary', y) + 5;
  y = tarjetasKpi(doc, datos.kpis, y);
  if (datos.reparto) y = barraReparto(doc, datos.reparto, y);
  if (datos.planificaciones) y = graficoComputo(doc, datos.planificaciones, y);

  // Resultado e Indicadores lado a lado; Parámetros a todo el ancho.
  const anchoMitad = (ANCHO_UTIL - 6) / 2;
  const xDerecha = MARGEN + anchoMitad + 6;
  // Las dos columnas arrancan en la misma página: si no caben juntas, se salta antes de dibujar sus títulos.
  const yTitulos = asegurarEspacio(doc, y + 12, 60);
  tituloSeccion(doc, 'Resultado', yTitulos, MARGEN, anchoMitad);
  tituloSeccion(doc, 'Indicadores', yTitulos, xDerecha, anchoMitad);
  const finIzq = tablaDatos(doc, autoTable, datos.resultado, yTitulos + 5, MARGEN, anchoMitad);
  const finDer = tablaDatos(doc, autoTable, datos.indicadores, yTitulos + 5, xDerecha, anchoMitad);
  y = Math.max(finIzq, finDer);

  y = tituloSeccion(doc, 'Parámetros de la corrida', y + 12);
  y = tablaDatos(doc, autoTable, datos.parametros, y, MARGEN, ANCHO_UTIL);

  seccionPlan(doc, autoTable, datos, y);

  const total = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina);
    if (pagina > 1) encabezadoContinuacion(doc);
    pie(doc, generado, pagina, total);
  }
  return doc;
}

/** Arma el PDF del informe y lo descarga como `informe-{id}.pdf`. */
export async function descargarInformePdf(datos: DatosInformePdf): Promise<void> {
  const doc = await construirInformePdf(datos);
  doc.save(`informe-${datos.ejecucionId}.pdf`);
}
