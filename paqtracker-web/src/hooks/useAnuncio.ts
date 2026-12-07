import { createContext, useContext, useEffect } from 'react';

// Anunciador para lectores de pantalla. Una región `aria-live` que se monta junto con su contenido suele no
// leerse; esta existe siempre (la monta ProveedorAnuncios, dentro de ProveedorAvisos) y los avisos le piden decir
// su texto. Así lo que se anuncia es solo el mensaje —no el contador que cambia cada segundo ni los botones— y
// cada aviso suena una vez.

export type Anunciar = (clave: string, texto: string | null) => void;

export const ContextoAnuncios = createContext<Anunciar>(() => {});

/** Anuncia `texto` mientras el aviso esté en pantalla (`null` = nada). Fuera de un proveedor no hace nada. */
export function useAnuncio(clave: string, texto: string | null): void {
  const anunciar = useContext(ContextoAnuncios);
  useEffect(() => {
    anunciar(clave, texto);
    return () => anunciar(clave, null);
  }, [anunciar, clave, texto]);
}
