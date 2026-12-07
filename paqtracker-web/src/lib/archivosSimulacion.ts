import { ARCHIVO_POR_MES, NOMBRE_REGISTRO, mesDeArchivo } from '../services/servicioArchivos';
import type { TipoArchivo } from '../types/simulacion';

// Reglas de la cola de archivos de una simulación: qué archivo se envía, cuál se rechaza antes de enviarlo y cómo
// se cuenta el avance. Solo mira lo que no depende de la gramática del archivo (extensión, tamaño, mes del nombre,
// repetidos): el contenido, línea por línea, lo valida únicamente el servidor.

/** Tamaño máximo que admite el servidor (APP_MAX_ARCHIVO, 20 MB por defecto). */
export const LIMITE_BYTES = 20 * 1024 * 1024;

export type EstadoArchivo = 'en-cola' | 'subiendo' | 'listo' | 'error';

export interface ItemArchivo {
  id: string;
  archivo: File;
  nombre: string;
  /** YYYYMM; en mantenimiento, el que cubre el archivo una vez subido; vacío si aún no se sabe. */
  mes: string;
  estado: EstadoArchivo;
  registros: number;
  lineasInvalidas: number[];
  /** Lote de la base al que se subió; null mientras no esté listo. */
  lote: string | null;
  /** Por qué quedó con error. */
  motivo?: string;
  /** Un error de red se puede reintentar; uno de contenido pide corregir el archivo y elegirlo otra vez. */
  reintentable?: boolean;
  /** Mientras el servidor lo quita del lote: su mes sigue ocupado hasta que termine. */
  quitando?: boolean;
}

const PATRON_DE_TIPO: Record<TipoArchivo, RegExp> = { pedidos: /^ventas/i, bloqueos: /^bloqueo/i, mantenimiento: /^mant/i };
const EJEMPLO_DE_NOMBRE: Record<TipoArchivo, string> = { pedidos: 'ventas.202603.txt', bloqueos: 'bloqueo.2603.txt', mantenimiento: '' };

let contador = 0;
const nuevoId = (tipo: TipoArchivo) => `${tipo}-${++contador}`;

/** Se queda con los archivos que parecen del tipo (por su nombre) y cuenta los demás: sirve al elegir una carpeta. */
export function filtrarPorTipo(tipo: TipoArchivo, elegidos: File[]): { coinciden: File[]; ignorados: number } {
  const coinciden = elegidos.filter((archivo) => PATRON_DE_TIPO[tipo].test(archivo.name));
  return { coinciden, ignorados: elegidos.length - coinciden.length };
}

const conError = (tipo: TipoArchivo, archivo: File, motivo: string, mes = ''): ItemArchivo => ({
  id: nuevoId(tipo), archivo, nombre: archivo.name, mes, estado: 'error', registros: 0, lineasInvalidas: [], lote: null, motivo,
});

/** Motivo por el que el archivo no se envía, o null si pasa las revisiones del navegador. */
function motivoDeRechazo(archivo: File): string | null {
  if (!/\.txt$/i.test(archivo.name)) return 'No es un archivo .txt.';
  if (archivo.size === 0) return 'El archivo está vacío.';
  if (archivo.size > LIMITE_BYTES) return 'Pesa más de 20 MB, el máximo que admite el servidor.';
  return null;
}

/**
 * Convierte los archivos elegidos en elementos de la cola, ordenados por mes y nombre. Los que no pasan las
 * revisiones del navegador quedan con error y su motivo; el resto, en cola. Un archivo con error anterior no
 * ocupa su mes ni su nombre.
 *
 * @param respaldoMes mes (YYYYMM) que toma un único archivo sin mes en el nombre, si no hay otros subidos
 */
export function prepararArchivos(
  tipo: TipoArchivo,
  elegidos: File[],
  existentes: ItemArchivo[],
  respaldoMes: string | null,
): { items: ItemArchivo[] } {
  const porMes = ARCHIVO_POR_MES[tipo];
  const vigentes = existentes.filter((item) => item.estado !== 'error');
  const ocupados = new Set(vigentes.map((item) => (porMes ? item.mes : item.nombre)));
  const respaldo = elegidos.length === 1 && vigentes.length === 0 ? respaldoMes : null;
  const items: ItemArchivo[] = [];
  for (const archivo of [...elegidos].sort((a, b) => a.name.localeCompare(b.name))) {
    const rechazo = motivoDeRechazo(archivo);
    if (rechazo) {
      items.push(conError(tipo, archivo, rechazo));
      continue;
    }
    if (!porMes) {
      if (ocupados.has(archivo.name)) items.push(conError(tipo, archivo, `Ya subiste "${archivo.name}" para esta simulación.`));
      else {
        ocupados.add(archivo.name);
        items.push({ ...conError(tipo, archivo, ''), estado: 'en-cola', motivo: undefined });
      }
      continue;
    }
    const mes = mesDeArchivo(archivo.name, respaldo);
    if (!mes) {
      items.push(conError(tipo, archivo, `No se reconoce el mes de "${archivo.name}". Ponle el mes al nombre del archivo, por ejemplo ${EJEMPLO_DE_NOMBRE[tipo]}.`));
    } else if (ocupados.has(mes)) {
      items.push(conError(tipo, archivo, `Ya hay un archivo de ${NOMBRE_REGISTRO[tipo].plural} del mes ${mes} para esta simulación.`, mes));
    } else {
      ocupados.add(mes);
      items.push({ ...conError(tipo, archivo, '', mes), estado: 'en-cola', motivo: undefined });
    }
  }
  items.sort((a, b) => a.mes.localeCompare(b.mes) || a.nombre.localeCompare(b.nombre));
  return { items };
}

/** Cuántos archivos hay, cuántos están listos, con error y todavía por terminar. */
export function resumenCola(items: ItemArchivo[]): { total: number; listos: number; errores: number; pendientes: number } {
  return {
    total: items.length,
    listos: items.filter((i) => i.estado === 'listo').length,
    errores: items.filter((i) => i.estado === 'error').length,
    pendientes: items.filter((i) => i.estado === 'en-cola' || i.estado === 'subiendo').length,
  };
}

/** Texto del avance de una cola: "12 de 60 listos · 1 con error". */
export const textoAvance = (r: ReturnType<typeof resumenCola>) =>
  `${r.listos} de ${r.total} ${r.listos === 1 ? 'listo' : 'listos'}${r.errores > 0 ? ` · ${r.errores} con error` : ''}`;

/** "mes 202603", "meses 202603, 202604" o, con más de 6, "60 meses, de 202601 a 203012". */
export function mesesTexto(meses: string[]): string {
  if (meses.length === 1) return `mes ${meses[0]}`;
  if (meses.length <= 6) return `meses ${meses.join(', ')}`;
  const ordenados = [...meses].sort();
  return `${meses.length} meses, de ${ordenados[0]} a ${ordenados[ordenados.length - 1]}`;
}
