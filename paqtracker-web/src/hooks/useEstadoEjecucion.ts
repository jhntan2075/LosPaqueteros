import { useEffect, useState } from 'react';
import { ErrorDeApi, clienteApi } from '../services/clienteApi';
import { suscribir } from '../services/clienteStomp';
import type { MensajeEstadoApi, MensajeEventoApi } from '../types/api';

// Estado en vivo de una ejecución: al montarse pide por REST la última instantánea y los eventos ya
// difundidos (quien se conecta tarde ve el estado actual y la bitácora desde antes de entrar) y luego se
// suscribe a los tópicos de estado y eventos de esa ejecución. Sin polling: lo nuevo llega solo por STOMP.

/** Igual que el historial que guarda la API por ejecución. */
const MAXIMO_EVENTOS = 1000;

/**
 * Une eventos sin repetir (el historial REST y STOMP pueden traer el mismo) y los deja del más reciente al
 * más antiguo por hora simulada: en un mismo paso el servidor puede difundirlos fuera de orden. A igual hora
 * se conserva el orden de llegada.
 */
export function unirEventos(nuevos: MensajeEventoApi[], actuales: MensajeEventoApi[]): MensajeEventoApi[] {
  const vistos = new Set<string>();
  return [...nuevos, ...actuales]
    .filter((e) => (vistos.has(e.id) ? false : (vistos.add(e.id), true)))
    .sort((a, b) => b.timestampSimuladoMs - a.timestampSimuladoMs)
    .slice(0, MAXIMO_EVENTOS);
}

export interface EstadoEjecucion {
  mensaje: MensajeEstadoApi | null;
  /** Instante real (Date.now) en que llegó la instantánea, para interpolar desde ahí. */
  recibidoEnMs: number;
  /** Eventos de la ejecución (los ya difundidos al abrir la vista y los que llegan), el más reciente primero. */
  eventos: MensajeEventoApi[];
  error: string | null;
}

const INICIAL: EstadoEjecucion = { mensaje: null, recibidoEnMs: 0, eventos: [], error: null };

/** Estado guardado junto con la ejecución a la que pertenece: al cambiar de ejecución se descarta solo. */
type EstadoDe = EstadoEjecucion & { ejecucionId: string | null };

export function useEstadoEjecucion(ejecucionId: string | null): EstadoEjecucion {
  const [guardado, setEstado] = useState<EstadoDe>({ ...INICIAL, ejecucionId: null });

  useEffect(() => {
    if (!ejecucionId) return undefined;
    // Las actualizaciones de una ejecución anterior se descartan; la primera de la nueva parte de cero.
    const deEsta = (previo: EstadoDe): EstadoDe => (previo.ejecucionId === ejecucionId ? previo : { ...INICIAL, ejecucionId });
    let vigente = true;

    // Una instantánea más vieja que la vigente (p. ej. la respuesta REST llega después de un
    // mensaje STOMP) se descarta.
    const aplicar = (mensaje: MensajeEstadoApi) => {
      if (!vigente) return;
      setEstado((anterior) => {
        const previo = deEsta(anterior);
        return previo.mensaje && previo.mensaje.pasoSc > mensaje.pasoSc ? previo : { ...previo, mensaje, recibidoEnMs: Date.now(), error: null };
      });
    };

    clienteApi
      .estado(ejecucionId)
      .then(aplicar)
      .catch((error: unknown) => {
        if (!vigente) return;
        const texto = error instanceof ErrorDeApi ? error.message : 'No se pudo obtener el estado';
        setEstado((anterior) => ({ ...deEsta(anterior), error: texto }));
      });

    const agregarEventos = (nuevos: MensajeEventoApi[]) => {
      if (!vigente) return;
      setEstado((anterior) => {
        const previo = deEsta(anterior);
        return { ...previo, eventos: unirEventos(nuevos, previo.eventos) };
      });
    };

    // Sin historial (API anterior o ejecución ya cerrada) la bitácora sigue con lo que llegue por STOMP.
    clienteApi
      .eventos(ejecucionId)
      .then(agregarEventos)
      .catch(() => undefined);

    const cancelarEstado = suscribir(`/topic/ejecuciones/${ejecucionId}/estado`, (cuerpo) => aplicar(cuerpo as MensajeEstadoApi));
    const cancelarEventos = suscribir(`/topic/ejecuciones/${ejecucionId}/eventos`, (cuerpo) => agregarEventos([cuerpo as MensajeEventoApi]));

    return () => {
      vigente = false;
      cancelarEstado();
      cancelarEventos();
    };
  }, [ejecucionId]);

  return guardado.ejecucionId === ejecucionId ? guardado : INICIAL;
}
