import React, { useContext } from 'react';
import { Insignia } from '../ui/Insignia';
import { ContextoTiempos } from './contextoTiempos';
import { IndicadorConexion } from './IndicadorConexion';
import { RelojesBarra } from './RelojesBarra';
import { TarjetaTiempos } from './TarjetaTiempos';

interface TiemposOperacionProps {
  /**
   * Tarjeta vertical (plegable) sobre el borde izquierdo del mapa: el reloj de la operación con su turno y, debajo, el
   * estado de la conexión (dice si ese reloj llega en vivo), y bajo él el reloj real. Es la forma del mapa, tanto al
   * costado de la ciudad como en la fila de arriba. Sin esto, una fila (encabezado de las páginas).
   */
  apilado?: boolean;
  /** Solo apilado: empieza plegada si el navegador no recuerda otra cosa (en la fila de arriba del mapa). */
  plegadaPorDefecto?: boolean;
  /** En una fila sobre el mapa (celular, donde falta ancho) la conexión es solo su ícono (con su nombre para el lector). */
  compacto?: boolean;
}

/** Reloj de la operación (con el real del equipo), turno vigente y estado de la conexión. */
export const TiemposOperacion: React.FC<TiemposOperacionProps> = ({ apilado = false, compacto = false, plegadaPorDefecto = false }) => {
  const tiempos = useContext(ContextoTiempos);
  if (!tiempos) return null;
  const conexion = <IndicadorConexion conectado={tiempos.conectado} compacto={compacto} />;
  if (apilado && tiempos.reloj) {
    // En la tarjeta la conexión se escribe («Conectado» / «Sin conexión»): es el estado real del reloj de la operación.
    // Plegada, queda la fecha y hora de la operación (siempre visibles) y el ícono de la conexión.
    return (
      <div role="group" aria-label="Tiempo y conexión" className="self-start">
        <TarjetaTiempos
          conectado={tiempos.conectado}
          plegadaPorDefecto={plegadaPorDefecto}
          resumen={
            <>
              {tiempos.reloj}
              <IndicadorConexion conectado={tiempos.conectado} compacto />
            </>
          }
        >
          <RelojesBarra apilado operacion={tiempos.reloj} turno={tiempos.turno} conexion={<IndicadorConexion conectado={tiempos.conectado} texto />} />
        </TarjetaTiempos>
      </div>
    );
  }
  const turno = tiempos.turno && (
    <Insignia tono="primary" className="hidden shrink-0 py-1 tabular-nums lg:inline-flex">
      Turno {tiempos.turno}
    </Insignia>
  );
  // La conexión se ve siempre (también conectada): es el estado del sistema, no solo un aviso de falla (Nielsen 1).
  return (
    <div role="group" aria-label="Tiempo y conexión" className="flex shrink-0 items-center gap-2">
      {tiempos.reloj && <RelojesBarra operacion={tiempos.reloj} />}
      {turno}
      {conexion}
    </div>
  );
};
