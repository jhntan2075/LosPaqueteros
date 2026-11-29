import { useEffect, useRef, useState } from 'react';
import type { AlertaOperacion } from '../lib/atencion';

/** Un crítico que sale y vuelve antes de este rato no se vuelve a anunciar (oscila entre rojo y ámbar). */
const REPETIR_MS = 60_000;

/**
 * Alertas críticas aparecidas desde la última vez que se miró. Las presentes al cargar no son nuevas. Con
 * `activo` en false (pantalla oculta, o la lista de incidencias a la vista) no se acumulan.
 */
export function useCriticosNuevos(alertas: AlertaOperacion[], activo: boolean): { nuevas: AlertaOperacion[]; descartar: () => void } {
  const criticas = alertas.filter((a) => a.gravedad === 'critica');
  const clave = criticas.map((a) => a.id).join('|');
  const presentes = useRef<Set<string> | null>(null);
  const salidas = useRef(new Map<string, number>());
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    const actuales = new Set(clave ? clave.split('|') : []);
    const antes = presentes.current;
    presentes.current = actuales;
    if (antes === null) return;
    // Dentro de un efecto, no en el render: falso positivo de la regla.
    // oxlint-disable-next-line react/purity
    const ahora = Date.now();
    antes.forEach((id) => {
      if (!actuales.has(id)) salidas.current.set(id, ahora);
    });
    const aparecidas = [...actuales].filter((id) => !antes.has(id) && ahora - (salidas.current.get(id) ?? -Infinity) >= REPETIR_MS);
    // oxlint-disable-next-line react/set-state-in-effect
    setIds((previas) => (activo ? [...previas.filter((id) => actuales.has(id) && !aparecidas.includes(id)), ...aparecidas] : []));
  }, [clave, activo]);

  return {
    nuevas: activo ? ids.flatMap((id) => criticas.find((a) => a.id === id) ?? []) : [],
    descartar: () => setIds([]),
  };
}
