import { useState } from 'react';
import type { CategoriaEvento } from '../types/operacion';

/** Filtro de categoría de la bitácora. */
export type FiltroBitacora = 'TODOS' | CategoriaEvento;

/** Cómo se está mirando la bitácora: filtro, ventana y búsqueda. */
export interface VistaBitacora {
  filtro: FiltroBitacora;
  verTodos: boolean;
  termino: string;
}

const VISTA_INICIAL: VistaBitacora = { filtro: 'TODOS', verTodos: false, termino: '' };

/**
 * La vista de la bitácora vive en quien la contiene: abrir un detalle desmonta la lista, y al volver debe
 * conservar el filtro, la ventana y la búsqueda que tenía.
 */
export function useVistaBitacora() {
  return useState<VistaBitacora>(VISTA_INICIAL);
}
