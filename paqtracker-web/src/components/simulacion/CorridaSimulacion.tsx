import React, { useMemo, useRef, useState } from 'react';
import { ContextoDatosOperacion, useDatosOperacion, useEjecucionEnVivo } from '../../hooks/useDatosOperacion';
import { useConexionStomp } from '../../hooks/useConexionStomp';
import { useControlEjecucion } from '../../hooks/useEjecuciones';
import { useRevisionCorrida, type RevisionCorrida } from '../../hooks/useRevisionCorrida';
import { TITULO_OPERACION, useNavegacionPanel } from '../../hooks/useNavegacionPanel';
import { usePanelDeTrabajo } from '../../hooks/usePanelDeTrabajo';
import { useSegundosDesde } from '../../hooks/useSegundosDesde';
import { AvisoDatoAtrasado } from '../operacion/AvisoDatoAtrasado';
import type { SeleccionResaltable } from '../../lib/envios';
import { fueraDelAlmacen, resumenRiesgo } from '../../lib/operacion';
import type { EjecucionApi } from '../../types/api';
import type { DatosOperacion, PestanaPanel } from '../../types/operacion';
import type { EscenarioSimulacion, EstadoCorrida, MarcaAvance } from '../../types/simulacion';
import { EstadoConexion } from '../layout/EstadoConexion';
import { GridMap, type DestinoMapa, type GridMapHandle } from '../map/GridMap';
import { AreaMapaPanel } from '../operacion/AreaMapaPanel';
import { AvisosRescate, ColumnaAvisos, PildoraResaltado, PildoraSiguiendo } from '../operacion/AvisosMapa';
import { PanelLateral } from '../operacion/PanelLateral';
import { Boton } from '../ui';
import { DiagnosticoColapso } from './DiagnosticoColapso';
import { EncabezadoCorrida } from './EncabezadoCorrida';
import { InformeCorrida } from './InformeCorrida';

// Corrida de simulación (Figma "Corrida de Simulación" y variantes con panel de incidencias, flota,
// bitácora, detalle de pedido o vehículo, y "· Hasta el colapso"). Muestra en vivo la ejecución que
// corre en paqtracker-api: cualquier dispositivo que la abra ve lo mismo. El mapa y el panel son los de
// Operación; la franja de arriba, con los dos pares de tiempos, deja claro que es una simulación.

const DIA_MS = 24 * 3600 * 1000;
/** Margen para no confundir una corrida que llegó a su horizonte con una detenida a mano. */
const TOLERANCIA_HORIZONTE_MS = 60_000;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

interface CorridaSimulacionProps {
  ejecucion: EjecucionApi;
  onSalir: () => void;
}

export const CorridaSimulacion: React.FC<CorridaSimulacionProps> = (props) => {
  const { datos, error, recibidoEnMs, mensaje, eventos } = useEjecucionEnVivo(props.ejecucion.id);
  // Revisión (5D): el mapa y el panel pueden mostrar un momento ya grabado; la franja sigue mostrando el vivo.
  const { datos: datosRevision, revision } = useRevisionCorrida(props.ejecucion.id, mensaje, eventos, datos?.reloj.getTime() ?? null);
  if (!datos) return <EstadoConexion titulo={props.ejecucion.nombre} error={error} />;
  return (
    <ContextoDatosOperacion.Provider value={datosRevision ?? datos}>
      <CorridaEnVivo {...props} recibidoEnMs={recibidoEnMs} vivo={datos} revision={revision} />
    </ContextoDatosOperacion.Provider>
  );
};

const CorridaEnVivo: React.FC<CorridaSimulacionProps & { recibidoEnMs: number; vivo: DatosOperacion; revision: RevisionCorrida }> = ({
  ejecucion,
  onSalir,
  recibidoEnMs,
  vivo,
  revision,
}) => {
  // `datos`: lo que se ve en el mapa y el panel (el vivo o el momento revisado). `vivo`: el estado de la corrida.
  const datos = useDatosOperacion();
  const { detener, cambiarVelocidad, pausar, reanudar, error: errorDetener } = useControlEjecucion(ejecucion.id);
  const conectado = useConexionStomp();
  const segundosActualizado = useSegundosDesde(recibidoEnMs);
  const mapaRef = useRef<GridMapHandle>(null);
  // Pestaña abierta del panel (null: cerrado). El detalle, lo resaltado y la pila de "Volver" los lleva la
  // navegación del panel, la misma que en Operación.
  const [pestana, setPestana] = useState<PestanaPanel | null>(null);
  const nav = useNavegacionPanel({
    pestana,
    abrirPestana: setPestana,
    cerrarPanel: () => setPestana(null),
    pestanaInicial: 'resumen',
    titulos: TITULO_OPERACION,
  });
  const trabajo = usePanelDeTrabajo(datos, mapaRef, nav);
  const [verInforme, setVerInforme] = useState(false);
  // El diagnóstico se abre solo al detectar el colapso; el usuario puede cerrarlo y reabrirlo.
  const [diagnosticoCerrado, setDiagnosticoCerrado] = useState(false);

  // El servidor marca FINALIZADA tanto al llegar al horizonte como al detenerla: se distingue por el avance.
  const llegoAlHorizonte = vivo.transcurridoSimuladoMs >= ejecucion.dias * DIA_MS - TOLERANCIA_HORIZONTE_MS;
  const estado: EstadoCorrida =
    vivo.estadoEjecucion === 'COLAPSADA'
      ? 'COLAPSO'
      : vivo.estadoEjecucion === 'FINALIZADA'
        ? llegoAlHorizonte
          ? 'COMPLETADA'
          : 'DETENIDA'
        : vivo.estadoEjecucion === 'PAUSADA'
          ? 'PAUSADA'
          : 'EJECUCION';
  const colapso = estado === 'COLAPSO';
  // Mientras se revisa el pasado el diagnóstico no tapa el mapa: se reabre con su botón.
  const verDiagnostico = colapso && !diagnosticoCerrado && !nav.panelAbierto && revision.instanteMs === null;
  const dia = `${vivo.reloj.getDate()} ${MESES[vivo.reloj.getMonth()]}`;
  const destinos: DestinoMapa[] = useMemo(
    () => datos.flota.flatMap((u) => u.paradas.map((p) => ({ pedido: p.pedido, destino: p.destino, nivel: p.nivel, holgura: p.holgura, unidad: u.codigo }))),
    [datos.flota],
  );
  // Las marcas de avance salen de la bitácora: planificaciones e incidencias.
  const marcas: MarcaAvance[] = useMemo(
    () =>
      vivo.eventos
        .filter((e) => e.categoria === 'PLANIFICADOR' || e.categoria === 'INCIDENCIA')
        .map((e) => ({ id: e.id, minuto: (e.instanteMs - vivo.relojInicio.getTime()) / 60_000, tipo: e.categoria === 'PLANIFICADOR' ? 'PLANIFICADOR' : 'INCIDENCIA' })),
    [vivo.eventos, vivo.relojInicio],
  );

  // Pasar del diagnóstico a una pestaña o a un objeto lo cierra: al ocultar el panel no reaparece solo.
  const dejarDiagnostico = () => {
    if (colapso) setDiagnosticoCerrado(true);
  };
  const abrirPestana = (tipo: PestanaPanel) => {
    dejarDiagnostico();
    trabajo.abrirPestana(tipo);
  };
  const elegirEnMapa = (objeto: SeleccionResaltable) => {
    dejarDiagnostico();
    nav.elegirEnMapa(objeto);
  };
  // Desde un aviso del mapa: abre el detalle de la unidad y la deja a la vista.
  const verUnidad = (codigo: string) => {
    elegirEnMapa({ tipo: 'vehiculo', codigo });
    const unidad = datos.flota.find((u) => u.codigo === codigo);
    if (unidad) mapaRef.current?.mostrar(unidad.posicion);
  };
  const reabrirDiagnostico = () => {
    trabajo.cerrarPanel();
    setDiagnosticoCerrado(false);
  };

  if (verInforme) {
    return <InformeCorrida ejecucion={ejecucion} estado={estado} onVolverACorrida={() => setVerInforme(false)} onNuevaCorrida={onSalir} />;
  }

  return (
    // En pantallas bajas las franjas no dejan sitio al mapa: este conserva un mínimo y la pantalla se desplaza.
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
      <EncabezadoCorrida
        escenario={ejecucion.tipoEscenario as EscenarioSimulacion}
        estado={estado}
        inicio={vivo.relojInicio}
        relojSimulado={vivo.reloj}
        simuladoMs={vivo.transcurridoSimuladoMs}
        diasTotales={ejecucion.dias}
        transcurridoRealMs={vivo.transcurridoRealMs}
        factorAceleracion={vivo.factorAceleracion}
        revision={revision}
        marcas={marcas}
        onDetener={detener}
        errorDetener={errorDetener}
        onSalir={onSalir}
        onVerInforme={() => setVerInforme(true)}
        conectado={conectado}
        onCambiarVelocidad={cambiarVelocidad}
        onAlternarPausa={estado === 'PAUSADA' ? reanudar : pausar}
      />
      <div className="flex min-h-[320px] flex-1 flex-col max-sm:min-h-[480px]">
      <AreaMapaPanel
        panelAbierto={nav.panelAbierto || verDiagnostico}
        enDetalle={nav.detalle !== null}
        pestanaActiva={nav.pestanaActiva}
        marcada={verDiagnostico ? null : nav.pestanaActiva}
        onAbrirPestana={abrirPestana}
        onCerrarPanel={verDiagnostico ? () => setDiagnosticoCerrado(true) : trabajo.cerrarPanel}
        conAtajos={false}
        mapa={({ solape, celular }) => (
          <>
            <GridMap
              ref={mapaRef}
              unidades={datos.flota.filter(fueraDelAlmacen)}
              destinos={destinos}
              bloqueos={datos.bloqueos}
              almacenes={datos.almacenes}
              seleccion={nav.seleccionMapa}
              riesgo={resumenRiesgo(datos)}
              acotada
              indicadoresEnMapa={false}
              anchoPanelDerecho={solape}
              controlesAlMargen
              reservaControles={celular}
              mostrarCoordenadas
              foco={trabajo.focoDelMapa}
              onSeleccionar={elegirEnMapa}
              onAbrirIncidencias={() => abrirPestana('resumen')}
              onVistaMovida={() => trabajo.setSiguiendo(null)}
            />
            <ColumnaAvisos solape={solape}>
              {/* Terminada la corrida el servidor deja de difundir: la antigüedad del dato ya no indica un problema. */}
              {estado === 'EJECUCION' && <AvisoDatoAtrasado conectado={conectado} segundos={segundosActualizado} />}
              {/* El diagnóstico se puede cerrar para ver el mapa completo; este acceso lo reabre. */}
              {colapso && !verDiagnostico && (
                <Boton
                  variante="peligro-secundario"
                  tamano="sm"
                  onClick={reabrirDiagnostico}
                  className="pointer-events-auto rounded-full border-critical-600 px-3.5 shadow-xs"
                >
                  Ver diagnóstico del colapso
                </Boton>
              )}
              <AvisosRescate flota={datos.flota} onVer={verUnidad} />
              {trabajo.objetos && <PildoraResaltado etiqueta={trabajo.objetos.etiqueta} conEsc={false} onQuitar={() => trabajo.setFoco(null)} />}
              {trabajo.siguiendo && <PildoraSiguiendo codigo={trabajo.siguiendo} onDejar={() => trabajo.setSiguiendo(null)} />}
            </ColumnaAvisos>
          </>
        )}
        panel={
          verDiagnostico ? (
            <DiagnosticoColapso
              diaColapso={dia}
              onCerrar={() => setDiagnosticoCerrado(true)}
              onEstadoCompleto={() => abrirPestana('resumen')}
              onVerInforme={() => setVerInforme(true)}
            />
          ) : (
            <PanelLateral
              variante="columna"
              etiqueta="Panel de la simulación"
              resumenDeFlota
              {...trabajo.propsDelPanel}
              seleccion={nav.seleccionPanel}
              onSeleccionar={nav.seleccionar}
              onCerrar={trabajo.cerrarPanel}
              onCentrar={(punto) => mapaRef.current?.centrarEn(punto)}
              onMostrar={(punto) => mapaRef.current?.mostrar(punto)}
              onVolver={nav.volver}
              etiquetaVolver={nav.etiquetaVolver}
              resaltado={nav.resaltado}
              onResaltar={nav.resaltar}
            />
          )
        }
      />
      </div>
    </div>
  );
};
