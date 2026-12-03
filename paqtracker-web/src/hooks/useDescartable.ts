import { useState } from 'react';

/**
 * Aviso que el usuario puede cerrar con su ✕: queda cerrado mientras la situación siga, y vuelve a mostrarse
 * la próxima vez que ocurra (cuando `presente` pasa de falso a verdadero).
 */
export function useDescartable(presente: boolean): { visible: boolean; cerrar: () => void } {
  const [cerrado, setCerrado] = useState(false);
  // Se ajusta durante el render a partir de la prop, como recomienda React: al irse la situación, se reabre.
  if (!presente && cerrado) setCerrado(false);
  return { visible: presente && !cerrado, cerrar: () => setCerrado(true) };
}
