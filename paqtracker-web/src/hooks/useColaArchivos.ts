import { useCallback, useEffect, useRef, useState } from 'react';
import { mensajeDeError } from './useEjecuciones';
import { ErrorDeApi } from '../services/clienteApi';
import { NOMBRE_REGISTRO, quitarArchivo, subirArchivo } from '../services/servicioArchivos';
import { prepararArchivos, resumenCola, type ItemArchivo } from '../lib/archivosSimulacion';
import type { TipoArchivo } from '../types/simulacion';

// Cola de subida de los archivos de un tipo (pedidos, bloqueos o mantenimiento). El primer archivo crea el lote en
// el servidor, así que va solo; con el lote creado, suben hasta MAX_SIMULTANEAS a la vez. Un error en un archivo
// no frena a los demás. El lote de la cola es el del primer archivo listo: si se quitan todos, el siguiente
// archivo crea uno nuevo.

/** Subidas a la vez por tipo, una vez creado el lote. */
export const MAX_SIMULTANEAS = 3;

const textoLineas = (lineas: number[]) =>
  `${lineas.length} ${lineas.length === 1 ? 'línea no respeta' : 'líneas no respetan'} el formato (${lineas.length === 1 ? 'línea' : 'líneas'} ${lineas.slice(0, 5).join(', ')}${lineas.length > 5 ? '…' : ''}). No se subió el archivo: corrige esas líneas y vuelve a elegirlo.`;

export interface ColaArchivos {
  items: ItemArchivo[];
  resumen: ReturnType<typeof resumenCola>;
  /** Hay archivos en cola, subiéndose o quitándose del servidor. */
  hayEnCurso: boolean;
  /** Último fallo al quitar un archivo del servidor, para mostrarlo; se limpia al elegir archivos. */
  errorAlQuitar: string | null;
  agregar: (archivos: File[], respaldoMes: string | null) => void;
  quitar: (id: string) => void;
  quitarTodos: () => void;
  reintentar: (id: string) => void;
}

export function useColaArchivos(tipo: TipoArchivo): ColaArchivos {
  const [items, setItems] = useState<ItemArchivo[]>([]);
  const [errorAlQuitar, setErrorAlQuitar] = useState<string | null>(null);
  const actual = useRef<ItemArchivo[]>([]);
  const enVuelo = useRef(new Set<string>());
  /** Archivos que se quitaron mientras subían: al terminar se borran del servidor. */
  const descartados = useRef(new Set<string>());

  const actualizar = useCallback((cambio: (previos: ItemArchivo[]) => ItemArchivo[]) => {
    actual.current = cambio(actual.current);
    setItems(actual.current);
  }, []);
  const cambiar = useCallback(
    (id: string, parche: Partial<ItemArchivo>) => actualizar((previos) => previos.map((i) => (i.id === id ? { ...i, ...parche } : i))),
    [actualizar],
  );

  const subir = useCallback(
    async (item: ItemArchivo, lote: string | null) => {
      try {
        const resultado = await subirArchivo(tipo, item.archivo, item.mes, lote);
        if (descartados.current.delete(item.id)) {
          // Se quitó mientras subía: si el servidor lo guardó, se saca de su lote.
          if (resultado.guardado && resultado.lote) await quitarArchivo(tipo, resultado.lote, { mes: resultado.mes, nombre: item.nombre }).catch(() => undefined);
          return;
        }
        if (resultado.guardado) {
          cambiar(item.id, { estado: 'listo', mes: resultado.mes, registros: resultado.registros, lote: resultado.lote, lineasInvalidas: [] });
        } else {
          cambiar(item.id, {
            estado: 'error',
            registros: resultado.registros,
            lineasInvalidas: resultado.lineasInvalidas,
            motivo: resultado.lineasInvalidas.length > 0 ? textoLineas(resultado.lineasInvalidas) : `El archivo no tiene ${NOMBRE_REGISTRO[tipo].plural} válidos.`,
            reintentable: false,
          });
        }
      } catch (e) {
        if (descartados.current.delete(item.id)) return;
        cambiar(item.id, {
          estado: 'error',
          motivo: mensajeDeError(e, `No se pudo subir "${item.nombre}". Inténtalo de nuevo.`),
          reintentable: !(e instanceof ErrorDeApi) || e.estado === 0 || e.estado >= 500 || e.estado === 404,
        });
      } finally {
        enVuelo.current.delete(item.id);
      }
    },
    [tipo, cambiar],
  );

  // Planificador: con el lote creado suben varios a la vez; sin él, uno solo (el primero crea el lote).
  useEffect(() => {
    const lote = items.find((i) => i.estado === 'listo')?.lote ?? null;
    const subiendo = items.filter((i) => i.estado === 'subiendo').length;
    const cupo = lote ? MAX_SIMULTANEAS - subiendo : subiendo === 0 ? 1 : 0;
    const siguientes = items.filter((i) => i.estado === 'en-cola' && !enVuelo.current.has(i.id)).slice(0, Math.max(0, cupo));
    for (const item of siguientes) {
      enVuelo.current.add(item.id);
      cambiar(item.id, { estado: 'subiendo' });
      void subir(item, lote);
    }
  }, [items, subir, cambiar]);

  const agregar = useCallback(
    (archivos: File[], respaldoMes: string | null) => {
      setErrorAlQuitar(null);
      const { items: nuevos } = prepararArchivos(tipo, archivos, actual.current, respaldoMes);
      actualizar((previos) => [...previos, ...nuevos].sort((a, b) => a.mes.localeCompare(b.mes) || a.nombre.localeCompare(b.nombre)));
    },
    [tipo, actualizar],
  );

  const quitar = useCallback(
    (id: string) => {
      const item = actual.current.find((i) => i.id === id);
      if (!item) return;
      if (item.estado === 'subiendo') {
        descartados.current.add(id);
        actualizar((previos) => previos.filter((i) => i.id !== id));
      } else if (item.estado === 'listo' && item.lote) {
        cambiar(id, { quitando: true });
        quitarArchivo(tipo, item.lote, { mes: item.mes, nombre: item.nombre })
          .then(() => actualizar((previos) => previos.filter((i) => i.id !== id)))
          .catch(() => {
            cambiar(id, { quitando: false });
            setErrorAlQuitar(`No se pudo quitar "${item.nombre}". Revisa la conexión e inténtalo de nuevo.`);
          });
      } else {
        actualizar((previos) => previos.filter((i) => i.id !== id));
      }
    },
    [tipo, actualizar, cambiar],
  );

  const quitarTodos = useCallback(() => {
    for (const item of actual.current) if (item.estado === 'subiendo') descartados.current.add(item.id);
    setErrorAlQuitar(null);
    // El lote anterior queda sin uso: el siguiente archivo crea otro y el servidor borra el viejo al reiniciar.
    actualizar(() => []);
  }, [actualizar]);

  const reintentar = useCallback((id: string) => cambiar(id, { estado: 'en-cola', motivo: undefined, reintentable: undefined }), [cambiar]);

  return {
    items,
    resumen: resumenCola(items),
    hayEnCurso: items.some((i) => i.estado === 'en-cola' || i.estado === 'subiendo' || i.quitando),
    errorAlQuitar,
    agregar,
    quitar,
    quitarTodos,
    reintentar,
  };
}
