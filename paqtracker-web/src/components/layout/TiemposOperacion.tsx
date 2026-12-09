import React, { useContext } from 'react';
import { Clock } from 'lucide-react';
import { Insignia } from '../ui/Insignia';
import { ContextoTiempos } from './contextoTiempos';
import { IndicadorConexion } from './IndicadorConexion';
import { RelojesBarra } from './RelojesBarra';
import { TarjetaTiempos } from './TarjetaTiempos';

interface TiemposOperacionProps {
  /**
   * Tarjeta vertical (plegable) sobre el borde izquierdo del mapa: el reloj de la operación con su turno y, debajo, el
   * estado de la conexión (dice si ese reloj llega en vivo), y bajo él el reloj real. Sin esto, una fila (encabezado de
   * las páginas y celular).
   */
  apilado?: boolean;
  /** En una fila sobre el mapa (celular, donde falta ancho) la conexión es solo su ícono y no se pinta mientras todo va bien. */
  compacto?: boolean;
}

/** Reloj de la operación (con el real del equipo), turno vigente y estado de la conexión. */
export const TiemposOperacion: React.FC<TiemposOperacionProps> = ({ apilado = false, compacto = false }) => {
  const tiempos = useContext(ContextoTiempos);
  if (!tiempos) return null;
  const conexion = <IndicadorConexion conectado={tiempos.conectado} compacto={compacto} />;
  if (apilado && tiempos.reloj) {
    // En la tarjeta la conexión se escribe («Conectado» / «Sin conexión»): es el estado real del reloj de la operación.
    // Plegada, queda solo su ícono.
    const hora = tiempos.reloj.split(' · ')[1] ?? '';
    return (
      <div role="group" aria-label="Tiempo y conexión">
        <TarjetaTiempos
          resumen={
            <>
              <Clock aria-hidden="true" className="size-3.5 shrink-0 text-primary-600" />
              {hora}
              <IndicadorConexion conectado={tiempos.conectado} compacto />
            </>
          }
        >
          <RelojesBarra apilado operacion={tiempos.reloj} turno={tiempos.turno} conexion={<IndicadorConexion conectado={tiempos.conectado} />} />
        </TarjetaTiempos>
      </div>
    );
  }
  const turno = tiempos.turno && (
    <Insignia tono="primary" className="hidden shrink-0 py-1 tabular-nums lg:inline-flex">
      Turno {tiempos.turno}
    </Insignia>
  );
  const conexionVisible = !compacto || !tiempos.conectado;
  return (
    <div role="group" aria-label="Tiempo y conexión" className="flex shrink-0 items-center gap-2">
      {tiempos.reloj && <RelojesBarra operacion={tiempos.reloj} />}
      {turno}
      {conexionVisible && conexion}
    </div>
  );
};
