import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { DialogoRegistrarAveria } from '../components/operacion/DialogoRegistrarAveria';
import { mensajeDeError } from '../lib/errores';
import { formatearMomento } from '../lib/formato';
import { useAvisos } from './useAvisos';
import { useAverias } from './useAverias';
import { useDatosOperacion } from './useDatosOperacion';
import { useRaizDeVentanas } from './useRaizDeVentanas';

/** Abre el diálogo de registro de avería; con unidad, ya elegida. */
export type AbrirRegistroAveria = (unidad?: string) => void;

/**
 * Registro de avería (CU-13) reutilizable desde cualquier superficie: el panel lateral y el mapa. Devuelve cómo
 * abrir el diálogo, cómo deshacer una avería ya registrada y el diálogo para montar (`dialogo`, nulo si está
 * cerrado). `onRegistrada` se llama con la unidad averiada cuando el registro se confirma.
 */
export function useRegistroAveria(onRegistrada: (codigoUnidad: string) => void): {
  abrir: AbrirRegistroAveria;
  deshacer: (codigoUnidad: string) => Promise<void>;
  dialogo: React.ReactNode;
} {
  const datos = useDatosOperacion();
  const mostrarAviso = useAvisos();
  const raiz = useRaizDeVentanas();
  const { cancelar } = useAverias();
  const deshacerAveria = async (codigoUnidad: string) => {
    try {
      await cancelar(datos.ejecucionId, codigoUnidad);
      mostrarAviso({ texto: `Avería de ${codigoUnidad} cancelada: sigue en servicio` });
    } catch (e) {
      mostrarAviso({ tipo: 'error', texto: mensajeDeError(e, 'No se pudo deshacer la avería. Intenta de nuevo.') });
    }
  };
  // Diálogo de registro de avería: null cerrado; con unidad, abierto desde su detalle.
  const [registro, setRegistro] = useState<{ unidad?: string } | null>(null);
  const abrirRegistro: AbrirRegistroAveria = (codigo) => setRegistro({ unidad: codigo });
  return {
    abrir: abrirRegistro,
    deshacer: deshacerAveria,
    // Fuera del panel (en el body, o en el módulo si está en pantalla completa): dentro del panel izquierdo
    // (flotante, con su propio contexto de apilamiento) lo taparía el derecho.
    dialogo:
      registro &&
      createPortal(
        <DialogoRegistrarAveria
          unidadInicial={registro.unidad}
          onCerrar={() => setRegistro(null)}
          onRegistrada={(respuesta) => {
            setRegistro(null);
            onRegistrada(respuesta.unidad);
            mostrarAviso({
              texto: `Avería registrada en ${respuesta.unidad} · vuelve a operar ${formatearMomento(new Date(respuesta.reincorporacionMs), datos.reloj)}`,
              // Deshacer es la acción más valiosa justo después de registrar; la bitácora está a una pestaña.
              accion: { etiqueta: 'Deshacer', alHacer: () => deshacerAveria(respuesta.unidad), conAtajo: true },
            });
          }}
        />,
        raiz,
      ),
  };
}
