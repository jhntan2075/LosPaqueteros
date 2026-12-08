import { useSyncExternalStore } from 'react';

// En pantalla completa el navegador pinta solo el elemento ampliado y lo que lleva dentro. Los diálogos y avisos que
// se montan con `createPortal` en `document.body` quedarían fuera y no se verían. Todo portal de ventana o aviso usa
// esta raíz: el elemento ampliado si lo hay, y si no, el body. Una prueba (useRaizDeVentanas.test.tsx) impide
// volver a montar nada en document.body por otro camino.

const alCambiar = (avisar: () => void) => {
  document.addEventListener('fullscreenchange', avisar);
  return () => document.removeEventListener('fullscreenchange', avisar);
};

const raiz = (): HTMLElement => (document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : document.body);

/** Dónde montar ventanas y avisos: el elemento en pantalla completa, o `document.body`. */
export function useRaizDeVentanas(): HTMLElement {
  return useSyncExternalStore(alCambiar, raiz, raiz);
}
