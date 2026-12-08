import { useEffect, useRef } from 'react';

// Atajos de teclado de la pantalla Operación. Un solo oyente en la fase de burbuja: los cierres con Esc de
// capas abiertas (leyenda, filtros, diálogos) corren antes, en captura, y marcan el evento como consumido.

export type AccionAtajo =
  | 'alternarPanel'
  | 'alternarEnfoque'
  | 'pantallaCompleta'
  | 'alternarLeyenda'
  | 'buscar'
  | 'ayuda'
  | 'limpiar'
  | 'pestana1'
  | 'pestana2'
  | 'pestana3'
  | 'pestana4'
  | 'pestana5';

const TECLAS: Record<string, AccionAtajo> = {
  ']': 'alternarPanel',
  f: 'alternarEnfoque',
  p: 'pantallaCompleta',
  l: 'alternarLeyenda',
  '/': 'buscar',
  '?': 'ayuda',
  Escape: 'limpiar',
  '1': 'pestana1',
  '2': 'pestana2',
  '3': 'pestana3',
  '4': 'pestana4',
  '5': 'pestana5',
};

/** Mientras se escribe, las teclas son del texto, no atajos. */
const esCampoDeTexto = (objetivo: EventTarget | null) =>
  objetivo instanceof Element && objetivo.closest('input, textarea, select, [contenteditable]') !== null;

/** Con `deUnaTecla` en false solo queda Esc: los atajos de un carácter se pueden desactivar (WCAG 2.1.4). */
export function useAtajosOperacion(activo: boolean, acciones: Record<AccionAtajo, () => void>, deUnaTecla = true): void {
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
      if (!accion || (!deUnaTecla && accion !== 'limpiar')) return;
      if (accion === 'buscar') evento.preventDefault();
      ultimas.current[accion]();
    };
    window.addEventListener('keydown', alPresionar);
    return () => window.removeEventListener('keydown', alPresionar);
  }, [activo, deUnaTecla]);
}
