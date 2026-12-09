import type { jsPDF } from 'jspdf';
import { ALMACENES, UNIDADES } from '../config/dominio';
import type { IdAlmacenApi, PlanEstableApi } from '../types/api';
import { capitalizar, formatearDiaMesHora, formatearFechaLarga, formatearMiles } from './formato';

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
  kpis: { etiqueta: string; valor: string }[];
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

  autoTable(doc, {
    ...ESTILO_TABLA,
    startY: y + 8,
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
      const holgura = Math.round((p.horaLimiteMs - p.llegadaMs) / 60_000);
      return { fila: [r.unidad, String(i + 1), p.pedido, `(${p.destino.x}, ${p.destino.y})`, String(p.cantidad), fecha(p.llegadaMs), fecha(p.horaLimiteMs), holgura < 0 ? `${-holgura} min tarde` : `${holgura} min antes`], tarde: holgura < 0 };
    }),
  );
  if (paradas.length > 0) {
    let yParadas = tituloSeccion(doc, 'Paradas del plan', finalY(doc) + 12);
    yParadas += 2;
    autoTable(doc, {
      ...ESTILO_TABLA,
      startY: yParadas,
      head: [['Unidad', 'N.º', 'Pedido', 'Destino', 'Paq.', 'Llegada', 'Hora límite', 'Margen al llegar']],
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
  let y = tarjetasKpi(doc, datos.kpis, ALTO_BANDA + 12);

  // Resultado e Indicadores lado a lado; Parámetros a todo el ancho.
  const anchoMitad = (ANCHO_UTIL - 6) / 2;
  const xDerecha = MARGEN + anchoMitad + 6;
  const yTitulos = y + 12;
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
