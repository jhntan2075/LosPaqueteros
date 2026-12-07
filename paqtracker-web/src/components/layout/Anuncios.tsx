import React, { useCallback, useState } from 'react';
import { ContextoAnuncios, type Anunciar } from '../../hooks/useAnuncio';

// Región `aria-live` fija, invisible, donde los avisos del mapa (y las píldoras) dicen su texto. Ver useAnuncio.

export const ProveedorAnuncios: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mensajes, setMensajes] = useState<Record<string, string>>({});
  const anunciar = useCallback<Anunciar>((clave, texto) => {
    setMensajes((previos) => {
      if ((previos[clave] ?? null) === texto) return previos;
      const { [clave]: _quitado, ...resto } = previos;
      return texto === null ? resto : { ...resto, [clave]: texto };
    });
  }, []);
  return (
    <ContextoAnuncios.Provider value={anunciar}>
      {children}
      <div aria-live="polite" data-anuncios="" className="sr-only">
        {Object.entries(mensajes).map(([clave, texto]) => (
          <p key={clave}>{texto}</p>
        ))}
      </div>
    </ContextoAnuncios.Provider>
  );
};
