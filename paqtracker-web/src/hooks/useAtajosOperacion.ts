import { useEffect, useRef } from 'react';

// Atajos de teclado de la pantalla Operación. Un solo oyente en la fase de burbuja: los cierres con Esc de
// capas abiertas (leyenda, filtros, diálogos) corren antes, en captura, y marcan el evento como consumido.

export type AccionAtajo = 'alternarEstado' | 'alternarPanel' | 'alternarEnfoque' | 'alternarLeyenda' | 'buscar' | 'ayuda' | 'limpiar';

const TECLAS: Record<string, AccionAtajo> = {
  '[': 'alternarEstado',
  ']': 'alternarPanel',
  f: 'alternarEnfoque',
  l: 'alternarLeyenda',
  '/': 'buscar',
  '?': 'ayuda',
  Escape: 'limpiar',
};

/** Mientras se escribe, las teclas son del texto, no atajos. */
const esCampoDeTexto = (objetivo: EventTarget | null) =>
  objetivo instanceof Element && objetivo.closest('input, textarea, select, [contenteditable]') !== null;

export function useAtajosOperacion(activo: boolean, acciones: Record<AccionAtajo, () => void>): void {
  // Las acciones se recrean en cada render: el oyente lee siempre las últimas sin volver a suscribirse.
  const ultimas = useRef(acciones);
  useEffect(() => {
    ultimas.current = acciones;
  });

  useEffect(() => {
    if (!activo) return;
    const alPresionar = (evento: KeyboardEvent) => {
      if (evento.defaultPrevented || evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (esCampoDeTexto(evento.target) || document.querySelector('[role="dialog"]')) return;
      // Las letras valen con mayúscula (F, L); Escape y el resto de teclas con nombre se buscan tal cual.
      const accion = TECLAS[evento.key] ?? (evento.key.length === 1 ? TECLAS[evento.key.toLowerCase()] : undefined);
      if (!accion) return;
      if (accion === 'buscar') evento.preventDefault();
      ultimas.current[accion]();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [activo]);
}
