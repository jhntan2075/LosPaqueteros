import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useParametroUrl } from '../../hooks/useParametroUrl';
import { mensajeDeError } from '../../hooks/useEjecuciones';
import { useRangosDeSimulacion } from '../../hooks/useRangosSemaforo';
import { clienteApi } from '../../services/clienteApi';
import type { EjecucionApi } from '../../types/api';
import { Aviso, Boton, Tarjeta } from '../ui';
import { ConfiguracionEscenario } from './ConfiguracionEscenario';
import { CorridaSimulacion } from './CorridaSimulacion';
import { ListaSimulaciones } from './ListaSimulaciones';
import { ResultadoHistorico } from './ResultadoHistorico';

// Flujo de Simulación: lista de simulaciones → (nueva simulación | corrida) → informe.
// Lo que se ve se refleja en la URL: ?tab=simulacion&ejecucion=<id> abre esa corrida y ?tab=simulacion&nueva=1
// el formulario de una simulación nueva. El enlace se puede compartir o recargar y abre esa misma pantalla
// directamente, sin pasar por la lista — "cualquier dispositivo puede ver cualquier corrida" vale también
// para quien todavía no tiene la pestaña abierta.

interface ModuloSimulacionProps {
  onCorridaActiva?: (activa: boolean) => void;
  /** Falso mientras la pestaña de Simulación está oculta: sus rangos de semáforo no deben afectar a Operación. */
  visible?: boolean;
}

export const ModuloSimulacion: React.FC<ModuloSimulacionProps> = ({ onCorridaActiva, visible = true }) => {
  const [ejecucionId, fijarEjecucionId] = useParametroUrl('ejecucion');
  const [nueva, fijarNueva] = useParametroUrl('nueva');
  const [ejecucion, setEjecucion] = useState<EjecucionApi | null>(null);
  // Simulación de la que parte el formulario nuevo ("Duplicar configuración"); null para uno en blanco.
  const [plantilla, setPlantilla] = useState<EjecucionApi | null>(null);
  const [enInforme, setEnInforme] = useState(false);
  // El error queda con el id al que corresponde: así no hace falta limpiarlo a mano al cambiar de id,
  // solo se muestra mientras sigue siendo el que está en la URL (ver `errorActual` más abajo).
  const [error, setError] = useState<{ id: string; mensaje: string } | null>(null);

  // Cada simulación se pinta con sus propios rangos de semáforo mientras se ve: en la corrida, en su informe y en
  // su resultado guardado.
  useRangosDeSimulacion(ejecucion?.rangosSemaforo, visible);

  const corridaActiva = Boolean(ejecucion && !ejecucion.historica && !enInforme);
  useEffect(() => {
    onCorridaActiva?.(corridaActiva);
  }, [corridaActiva, onCorridaActiva]);
  useEffect(() => () => onCorridaActiva?.(false), [onCorridaActiva]);

  // La URL trae un id que el estado local todavía no tiene: llegada directa al enlace, o recarga de
  // la página con una corrida abierta. Se busca una sola vez por id (si cambia a otro, se busca de nuevo).
  useEffect(() => {
    if (!ejecucionId || ejecucion?.id === ejecucionId) return;
    let vigente = true;
    clienteApi
      .consultarEjecucion(ejecucionId)
      .then((encontrada) => {
        if (vigente) setEjecucion(encontrada);
      })
      .catch((e: unknown) => {
        if (vigente) setError({ id: ejecucionId, mensaje: mensajeDeError(e, 'No se pudo abrir esta simulación') });
      });
    return () => {
      vigente = false;
    };
  }, [ejecucionId, ejecucion?.id]);

  const errorActual = error?.id === ejecucionId ? error.mensaje : null;

  const abrir = (abierta: EjecucionApi) => {
    setEnInforme(false);
    setEjecucion(abierta);
    fijarEjecucionId(abierta.id, { empujar: true });
    fijarNueva(null);
  };
  /** Vuelve a la lista de simulaciones. */
  const salir = () => {
    setEnInforme(false);
    setEjecucion(null);
    setPlantilla(null);
    fijarEjecucionId(null, { empujar: true });
    fijarNueva(null);
  };
  /** Abre el formulario de una simulación nueva, en blanco o partiendo de otra. */
  const abrirFormulario = (base: EjecucionApi | null = null) => {
    setEnInforme(false);
    setEjecucion(null);
    setPlantilla(base);
    fijarEjecucionId(null);
    fijarNueva('1', { empujar: true });
  };

  // Hay un id en la URL (se pidió abrir esa corrida) pero el estado local todavía no la tiene.
  if (ejecucionId && !ejecucion) {
    return (
      <div className="flex flex-1 items-center justify-center bg-superficie p-6">
        <Tarjeta className="w-full max-w-md" cuerpoClassName="flex flex-col items-center gap-3 px-6 py-6 text-center">
          <p className="text-title-sm text-neutral-900">Abrir simulación</p>
          {errorActual ? (
            <>
              <Aviso tono="critical" compacto role="alert">
                {errorActual}
              </Aviso>
              <Boton variante="secundario" tamano="sm" icono={ArrowLeft} onClick={salir}>
                Ver otras simulaciones
              </Boton>
            </>
          ) : (
            <p className="flex items-center justify-center gap-2 text-body-sm text-neutral-600">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-primary-600 motion-safe:animate-pulse" />
              Abriendo…
            </p>
          )}
        </Tarjeta>
      </div>
    );
  }

  if (!ejecucion) {
    return nueva !== null ? (
      <ConfiguracionEscenario key={plantilla?.id ?? 'en-blanco'} onAbrir={abrir} onVolver={salir} base={plantilla} />
    ) : (
      <ListaSimulaciones onAbrir={abrir} onNueva={() => abrirFormulario()} onDuplicar={abrirFormulario} />
    );
  }
  // Una corrida que ya no está en memoria solo tiene su resultado guardado: no hay mapa ni instantáneas.
  if (ejecucion.historica) {
    return <ResultadoHistorico ejecucion={ejecucion} onSalir={salir} onNueva={() => abrirFormulario()} />;
  }
  return (
    <CorridaSimulacion
      key={ejecucion.id}
      ejecucion={ejecucion}
      onSalir={salir}
      onNueva={() => abrirFormulario()}
      onCambioInforme={setEnInforme}
    />
  );
};
