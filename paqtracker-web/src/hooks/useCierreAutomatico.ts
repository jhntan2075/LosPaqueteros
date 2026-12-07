import { useEffect, useRef, useState } from 'react';

// Cierre automático de un aviso que no debe irse mientras se lo está leyendo (WCAG 2.2.1): con el puntero o el
// foco encima el plazo se detiene, y al soltarlo corre completo otra vez.

interface Opciones {
  /** Milisegundos hasta cerrarse; `null` = no se cierra solo (p. ej. un error). */
  duracionMs: number | null;
  alVencer: () => void;
  /** Cambia cuando llega un aviso distinto en el mismo lugar: el plazo vuelve a empezar. */
  reinicio?: string;
}

export function useCierreAutomatico({ duracionMs, alVencer, reinicio }: Opciones) {
  const [retenido, setRetenido] = useState(false);
  const vencer = useRef(alVencer);
  useEffect(() => {
    vencer.current = alVencer;
  });
  useEffect(() => {
    if (duracionMs === null || retenido) return undefined;
    const temporizador = setTimeout(() => vencer.current(), duracionMs);
    return () => clearTimeout(temporizador);
  }, [duracionMs, retenido, reinicio]);

  return {
    retenido,
    /** Al desaparecer un aviso retenido no llega mouseleave ni blur: quien lo quita suelta la retención. */
    soltar: () => setRetenido(false),
    /** Se esparcen sobre el contenedor del aviso. */
    propsRetener: {
      onMouseEnter: () => setRetenido(true),
      onMouseLeave: () => setRetenido(false),
      onFocus: () => setRetenido(true),
      onBlur: () => setRetenido(false),
    },
  };
}
