import { useRef, type KeyboardEvent } from 'react';

/**
 * Patrón de pestañas (WAI-ARIA): Tab entra en una sola; las flechas, Inicio y Fin recorren el resto. Sin pestaña
 * activa (panel cerrado) solo se mueve el foco: abrirlo es una decisión (Enter o Espacio).
 */
export function useFlechasPestanas<T extends string>(pestanas: T[], activa: T | null, onSeleccionar: (pestana: T) => void) {
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  const enTabulacion = Math.max(0, activa === null ? 0 : pestanas.indexOf(activa));
  return (indice: number) => ({
    ref: (el: HTMLButtonElement | null) => {
      botones.current[indice] = el;
    },
    tabIndex: indice === enTabulacion ? 0 : -1,
    onKeyDown: (e: KeyboardEvent) => {
      const destino: Record<string, number> = {
        ArrowRight: indice + 1,
        ArrowDown: indice + 1,
        ArrowLeft: indice - 1,
        ArrowUp: indice - 1,
        Home: 0,
        End: pestanas.length - 1,
      };
      if (!(e.key in destino)) return;
      e.preventDefault();
      e.stopPropagation();
      const siguiente = (destino[e.key] + pestanas.length) % pestanas.length;
      botones.current[siguiente]?.focus();
      if (activa !== null) onSeleccionar(pestanas[siguiente]);
    },
  });
}
