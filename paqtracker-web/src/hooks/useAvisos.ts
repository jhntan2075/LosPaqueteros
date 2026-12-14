import { createContext, useContext } from 'react';

// Aviso no bloqueante (snackbar) que confirma una acción con efecto. Lo muestra ProveedorAvisos.

export interface Aviso {
  texto: string;
  /** "exito" (por defecto) confirma una acción; "error" informa que no se pudo hacer. */
  tipo?: 'exito' | 'error';
  /** Acción opcional, p. ej. "Ver en bitácora". Con `conAtajo`, Ctrl+Z (⌘Z) la ejecuta mientras el aviso se ve. */
  accion?: { etiqueta: string; alHacer: () => void; conAtajo?: boolean };
}

export const ContextoAvisos = createContext<(aviso: Aviso) => void>(() => {});

/** Muestra un aviso; fuera de un ProveedorAvisos no hace nada. */
export const useAvisos = () => useContext(ContextoAvisos);

/**
 * Registra dónde mostrar el snackbar: una vista con su propia columna de avisos (el mapa) lo pone ahí, junto a
 * sus tarjetas. Con null vuelve a su lugar: arriba al centro de la pantalla.
 */
export const ContextoRanuraAvisos = createContext<(ranura: HTMLElement | null) => void>(() => {});
