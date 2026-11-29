import { useCallback, useEffect, useState } from 'react';
import { ErrorDeApi, clienteApi } from '../services/clienteApi';
import type { EjecucionApi, SolicitudEjecucionApi } from '../types/api';

// Ejecuciones de la API: lista para elegir cuál ver (cualquier dispositivo puede abrir cualquiera) y
// creación de simulaciones (CU-16, CU-17). La lista se recarga al pedirlo, no por polling.

export interface Ejecuciones {
  ejecuciones: EjecucionApi[];
  cargando: boolean;
  error: string | null;
  recargar: () => void;
  /** Crea la simulación y arranca su reloj; devuelve la ejecución en curso. */
  crearEIniciar: (solicitud: SolicitudEjecucionApi) => Promise<EjecucionApi>;
}

const mensajeDe = (error: unknown, porDefecto: string) => (error instanceof ErrorDeApi ? error.message : porDefecto);

export function useEjecuciones(): Ejecuciones {
  const [ejecuciones, setEjecuciones] = useState<EjecucionApi[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let vigente = true;
    clienteApi
      .listarEjecuciones()
      .then((lista) => {
        if (!vigente) return;
        setEjecuciones(lista);
        setError(null);
      })
      .catch((e: unknown) => {
        if (vigente) setError(mensajeDe(e, 'No se pudo obtener la lista de ejecuciones'));
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [version]);

  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  const crearEIniciar = useCallback(async (solicitud: SolicitudEjecucionApi) => {
    const creada = await clienteApi.crearEjecucion(solicitud);
    const iniciada = await clienteApi.iniciar(creada.id);
    setVersion((v) => v + 1);
    return iniciada;
  }, []);

  return { ejecuciones, cargando, error, recargar, crearEIniciar };
}

export { mensajeDe as mensajeDeError };

/** Acciones sobre el reloj de una ejecución: detenerla y cambiar su velocidad. */
export function useControlEjecucion(ejecucionId: string) {
  const [error, setError] = useState<string | null>(null);
  /** Devuelve si el servidor aceptó detenerla; si no, deja el motivo en `error`. */
  const detener = useCallback(async () => {
    setError(null);
    try {
      await clienteApi.detener(ejecucionId);
      return true;
    } catch (e) {
      setError(mensajeDe(e, 'No se pudo detener la simulación. Inténtalo de nuevo.'));
      return false;
    }
  }, [ejecucionId]);
  /** La velocidad nueva llega a todos con la siguiente instantánea; si el servidor la rechaza, deja el motivo. */
  const cambiarVelocidad = useCallback(
    async (factorAceleracion: number) => {
      setError(null);
      try {
        await clienteApi.cambiarVelocidad(ejecucionId, factorAceleracion);
      } catch (e) {
        setError(mensajeDe(e, 'No se pudo cambiar la velocidad. Inténtalo de nuevo.'));
      }
    },
    [ejecucionId],
  );
  return { detener, cambiarVelocidad, error };
}
