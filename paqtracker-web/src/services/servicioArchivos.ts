import { clienteApi } from './clienteApi';
import type { ArchivoCargado, TipoArchivo } from '../types/simulacion';

// Archivos de entrada de una simulación. Se suben a paqtracker-api, que los valida línea por línea
// (CU-02) con el mismo lector del planificador y los guarda solo si no tienen errores. Pedidos, bloqueos y
// mantenimiento quedan en la base como un lote que usa solo la corrida que se crea con él; un lote reúne
// varios archivos. Pedidos y bloqueos llevan uno por mes; el mantenimiento trae la fecha en cada línea:
//   pedidos:       ventas.YYYYMM.txt          líneas ##d##h##m:x,y,cCLIENTE,cantidad,plazoHoras
//   bloqueos:      bloqueo.YYMM.txt           líneas ##d##h##m-##d##h##m:x1,y1,x2,y2[,...]
//   mantenimiento: mant.preventivo*.txt       líneas aaaammdd:TA01 (opcional; sin él, sin mantenimientos)

export const NOMBRE_REGISTRO: Record<TipoArchivo, { singular: string; plural: string }> = {
  pedidos: { singular: 'pedido', plural: 'pedidos' },
  bloqueos: { singular: 'bloqueo', plural: 'bloqueos' },
  mantenimiento: { singular: 'mantenimiento', plural: 'mantenimientos' },
};

/** Tipos cuyos archivos van uno por mes; el mantenimiento se distingue por el nombre del archivo. */
export const ARCHIVO_POR_MES: Record<TipoArchivo, boolean> = { pedidos: true, bloqueos: true, mantenimiento: false };

/**
 * Mes (YYYYMM) de un archivo: del nombre si sigue la convención (ventas.202703.txt, bloqueo.2703.txt
 * o bloqueo.202703.txt); si no, el mes de respaldo (el de la fecha de inicio de la simulación).
 */
export function mesDeArchivo(nombre: string, respaldo: string | null): string | null {
  const largo = nombre.match(/\.(\d{6})\.txt$/i);
  if (largo) return largo[1];
  const corto = nombre.match(/\.(\d{4})\.txt$/i);
  if (corto) return `20${corto[1]}`;
  return respaldo;
}

/**
 * Quita de su lote un archivo ya guardado, para descartarlo o volver a subirlo. En pedidos y bloqueos se
 * identifica por su mes; en mantenimiento, por el nombre.
 */
export async function quitarArchivo(tipo: TipoArchivo, lote: string, referencia: { mes: string; nombre: string }): Promise<void> {
  if (tipo === 'mantenimiento') await clienteApi.quitarMantenimiento(lote, referencia.nombre);
  else await clienteApi.quitarMes(tipo, lote, referencia.mes);
}

/**
 * Sube un archivo. Sin lote, el servidor crea uno nuevo; con lote, agrega el archivo a ese lote para que la
 * simulación reciba varios (rechaza un mes, o un mantenimiento, que el lote ya trae). El mes no se usa en el
 * mantenimiento.
 */
export async function subirArchivo(tipo: TipoArchivo, archivo: File, mes: string, lote?: string | null): Promise<ArchivoCargado> {
  const respuesta =
    tipo === 'mantenimiento'
      ? lote
        ? await clienteApi.subirMantenimiento(archivo, lote)
        : await clienteApi.subirMantenimiento(archivo)
      : await (async () => {
          const subir = tipo === 'pedidos' ? clienteApi.subirVentas : clienteApi.subirBloqueos;
          return lote ? subir(archivo, mes, lote) : subir(archivo, mes);
        })();
  return {
    nombre: archivo.name,
    mes: respuesta.mes,
    registros: respuesta.registrosValidos,
    lineasInvalidas: respuesta.lineasInvalidas,
    guardado: respuesta.guardado,
    lote: respuesta.lote,
  };
}
