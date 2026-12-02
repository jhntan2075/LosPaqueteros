import { useEffect, useMemo, useState } from 'react';
import { construirDatosOperacion } from '../services/adaptadorOperacion';
import type { MensajeEstadoApi, MensajeEventoApi } from '../types/api';
import type { DatosOperacion } from '../types/operacion';

// Revisión de una corrida (revisión 5D): el servidor solo difunde el presente, así que el navegador guarda las
// instantáneas que recibe y permite volver a cualquier momento ya visto, avanzar paso a paso o reproducirlo,
// para entender un caso raro sin detener la simulación. Mientras se revisa, la corrida sigue en vivo.

/** Instantáneas que se guardan como máximo; al pasarse, la mitad más antigua se queda con una de cada dos. */
export const MAXIMO_INSTANTANEAS = 720;
/** Corridas cuya grabación se conserva al salir al listado y volver (las más recientes). */
const CORRIDAS_GRABADAS = 2;
/** Reproducción: minutos simulados que avanza cada paso y cada cuánto (ms reales) se da un paso. */
export const PASO_REPRODUCCION_MS = 2 * 60_000;
const INTERVALO_REPRODUCCION_MS = 250;

export interface Instantanea {
  relojMs: number;
  mensaje: MensajeEstadoApi;
}

/**
 * Agrega una instantánea en orden de reloj simulado. Una con el mismo reloj reemplaza a la última (p. ej. la
 * corrida se pausó); una más vieja (llegó tarde) se ignora.
 */
export function agregarInstantanea(lista: Instantanea[], mensaje: MensajeEstadoApi): Instantanea[] {
  const ultima = lista.at(-1);
  const nueva = { relojMs: mensaje.relojSimuladoMs, mensaje };
  if (ultima && mensaje.relojSimuladoMs < ultima.relojMs) return lista;
  if (ultima && mensaje.relojSimuladoMs === ultima.relojMs) return [...lista.slice(0, -1), nueva];
  const resultado = [...lista, nueva];
  if (resultado.length <= MAXIMO_INSTANTANEAS) return resultado;
  // La mitad reciente se conserva entera (es la que más se revisa); la antigua queda con una de cada dos.
  const mitad = Math.floor(resultado.length / 2);
  return [...resultado.slice(0, mitad).filter((_, i) => i % 2 === 0), ...resultado.slice(mitad)];
}

/** La última instantánea tomada en o antes del instante (búsqueda binaria); undefined si es anterior a todas. */
export function instantaneaEn(lista: Instantanea[], instanteMs: number): Instantanea | undefined {
  let bajo = 0;
  let alto = lista.length - 1;
  let hallada: Instantanea | undefined;
  while (bajo <= alto) {
    const medio = (bajo + alto) >> 1;
    if (lista[medio].relojMs <= instanteMs) {
      hallada = lista[medio];
      bajo = medio + 1;
    } else alto = medio - 1;
  }
  return hallada;
}

/** Grabaciones por corrida, fuera de React: sobreviven a salir al listado y volver a abrir la corrida. */
const grabaciones = new Map<string, Instantanea[]>();

function guardarGrabacion(ejecucionId: string, lista: Instantanea[]) {
  grabaciones.delete(ejecucionId);
  grabaciones.set(ejecucionId, lista);
  while (grabaciones.size > CORRIDAS_GRABADAS) grabaciones.delete(grabaciones.keys().next().value!);
}

/** Solo para pruebas: olvida las grabaciones guardadas. */
export const olvidarGrabaciones = () => grabaciones.clear();

export interface RevisionCorrida {
  /** Instante simulado que se está revisando; null mientras se ve el vivo. */
  instanteMs: number | null;
  /** Primer instante grabado, desde el que se puede revisar; null si aún no hay nada grabado. */
  desdeMs: number | null;
  /** Instante del vivo: hasta donde se puede avanzar. */
  hastaMs: number | null;
  reproduciendo: boolean;
  /** Va al instante pedido, acotado a lo grabado; llegar al vivo sale de la revisión. */
  irA: (instanteMs: number) => void;
  /** Avanza (positivo) o retrocede (negativo) desde el instante revisado o desde el vivo. */
  mover: (deltaMs: number) => void;
  alternarReproduccion: () => void;
  volverAlVivo: () => void;
}

/**
 * Graba las instantáneas de la corrida y, si se está revisando, arma los datos de ese instante: la instantánea
 * anterior más cercana, con las posiciones interpoladas hasta el instante, y la bitácora hasta ese momento.
 */
export function useRevisionCorrida(
  ejecucionId: string,
  mensaje: MensajeEstadoApi | null,
  eventos: MensajeEventoApi[],
  relojVivoMs: number | null,
): { datos: DatosOperacion | null; revision: RevisionCorrida } {
  const [grabacion, setGrabacion] = useState<{ id: string; lista: Instantanea[] }>(() => ({ id: ejecucionId, lista: grabaciones.get(ejecucionId) ?? [] }));
  const [instanteMs, setInstanteMs] = useState<number | null>(null);
  const [reproduciendo, setReproduciendo] = useState(false);
  const lista = grabacion.id === ejecucionId ? grabacion.lista : (grabaciones.get(ejecucionId) ?? []);

  // Cada instantánea nueva se graba; al cambiar de corrida se parte de lo que ya estaba grabado para ella.
  // Ajustar el estado durante el render a partir de una prop es el patrón que recomienda React.
  const [ultimoMensaje, setUltimoMensaje] = useState<MensajeEstadoApi | null>(null);
  if (mensaje && mensaje !== ultimoMensaje && mensaje.ejecucionId === ejecucionId) {
    setUltimoMensaje(mensaje);
    const nueva = agregarInstantanea(lista, mensaje);
    if (nueva !== lista) {
      setGrabacion({ id: ejecucionId, lista: nueva });
      guardarGrabacion(ejecucionId, nueva);
    }
  }

  const desdeMs = lista.length > 0 ? lista[0].relojMs : null;
  const hastaMs = relojVivoMs;

  const irA = (destino: number) => {
    if (desdeMs === null || hastaMs === null) return;
    if (destino >= hastaMs) {
      setInstanteMs(null);
      setReproduciendo(false);
      return;
    }
    setInstanteMs(Math.max(desdeMs, destino));
  };

  // Reproducción: avanza a paso fijo hasta alcanzar el vivo, donde se detiene sola.
  useEffect(() => {
    if (!reproduciendo || instanteMs === null) return undefined;
    const temporizador = setTimeout(() => {
      if (hastaMs !== null && instanteMs + PASO_REPRODUCCION_MS >= hastaMs) {
        setInstanteMs(null);
        setReproduciendo(false);
      } else setInstanteMs(instanteMs + PASO_REPRODUCCION_MS);
    }, INTERVALO_REPRODUCCION_MS);
    return () => clearTimeout(temporizador);
  }, [reproduciendo, instanteMs, hastaMs]);

  const datos = useMemo(() => {
    if (instanteMs === null) return null;
    const instantanea = instantaneaEn(lista, instanteMs);
    if (!instantanea) return null;
    const hastaAhi = eventos.filter((e) => e.timestampSimuladoMs <= instanteMs);
    return { ...construirDatosOperacion(instantanea.mensaje, instanteMs, hastaAhi), enRevision: true };
  }, [lista, instanteMs, eventos]);

  return {
    datos,
    revision: {
      instanteMs,
      desdeMs,
      hastaMs,
      reproduciendo,
      irA,
      mover: (deltaMs) => irA((instanteMs ?? hastaMs ?? 0) + deltaMs),
      alternarReproduccion: () => {
        if (instanteMs === null) return;
        setReproduciendo((r) => !r);
      },
      volverAlVivo: () => {
        setInstanteMs(null);
        setReproduciendo(false);
      },
    },
  };
}
