import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { DialogoRegistrarBloqueo } from '../components/operacion/DialogoRegistrarBloqueo';
import { useAvisos } from './useAvisos';
import { useRaizDeVentanas } from './useRaizDeVentanas';

/**
 * Registro de bloqueos del día a día reutilizable desde cualquier lista del panel. Devuelve cómo abrir el diálogo y
 * el diálogo para montar (`dialogo`, nulo si está cerrado). Al registrar, avisa cuántas unidades en ruta lo rodean.
 */
export function useRegistroBloqueo(): { abrir: () => void; dialogo: React.ReactNode } {
  const [abierto, setAbierto] = useState(false);
  const mostrarAviso = useAvisos();
  const raiz = useRaizDeVentanas();
  return {
    abrir: () => setAbierto(true),
    // Fuera del panel (en el body, o en el módulo si está en pantalla completa): dentro del panel flotante lo taparía el panel derecho.
    dialogo:
      abierto &&
      createPortal(
        <DialogoRegistrarBloqueo
          onCerrar={() => setAbierto(false)}
          onRegistrado={(respuesta) => {
            setAbierto(false);
            const bloqueos = respuesta.registrados === 1 ? 'Bloqueo registrado' : `${respuesta.registrados} bloqueos registrados`;
            const rutas =
              respuesta.rutasRecalculadas === 0
                ? 'ninguna unidad en ruta lo cruzaba'
                : `${respuesta.rutasRecalculadas} ${respuesta.rutasRecalculadas === 1 ? 'unidad lo rodea' : 'unidades lo rodean'}`;
            mostrarAviso({ texto: `${bloqueos} · ${rutas}` });
          }}
        />,
        raiz,
      ),
  };
}
