import React, { useMemo, useRef, useState } from 'react';
import { ContextoDatosOperacion, useDatosOperacion, useEjecucionEnVivo } from '../../hooks/useDatosOperacion';
import { useConexionStomp } from '../../hooks/useConexionStomp';
import { CONSULTA_CELULAR, CONSULTA_TABLETA, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useControlEjecucion } from '../../hooks/useEjecuciones';
import { TITULO_OPERACION, useNavegacionPanel } from '../../hooks/useNavegacionPanel';
import { usePanelDeTrabajo } from '../../hooks/usePanelDeTrabajo';
import { usePantallaCompleta } from '../../hooks/usePantallaCompleta';
import { useSegundosDesde } from '../../hooks/useSegundosDesde';
import { ProveedorAnuncios } from '../layout/Anuncios';
import { ContextoRanuraRelojes } from '../layout/ranuraRelojes';
import { AvisoDatoAtrasado } from '../operacion/AvisoDatoAtrasado';
import type { SeleccionResaltable } from '../../lib/envios';
import { fueraDelAlmacen, resumenRiesgo } from '../../lib/operacion';
import type { EjecucionApi } from '../../types/api';
import type { PestanaPanel } from '../../types/operacion';
import type { EscenarioSimulacion, EstadoCorrida, MarcaAvance } from '../../types/simulacion';
import { EstadoConexion } from '../layout/EstadoConexion';
import { GridMap, type DestinoMapa, type GridMapHandle } from '../map/GridMap';
import { AreaMapaPanel } from '../operacion/AreaMapaPanel';
import { Focus } from 'lucide-react';
import { AvisosAveria, ColumnaAvisos, PildoraResaltado, PildoraSiguiendo, PildoraSoloMapa } from '../operacion/AvisosMapa';
import { BotonPantallaCompleta, claseBotonMapa } from '../operacion/BotonPantallaCompleta';
import { PanelLateral } from '../operacion/PanelLateral';
import { Boton } from '../ui';
import { DiagnosticoColapso } from './DiagnosticoColapso';
import { EncabezadoCorrida } from './EncabezadoCorrida';
import { InformeCorrida } from './InformeCorrida';

// Corrida de simulación (Figma "Corrida de Simulación" y variantes con panel de incidencias, flota,
// bitácora, detalle de pedido o vehículo, y "· Hasta el colapso"). Muestra en vivo la ejecución que
// corre en paqtracker-api: cualquier dispositivo que la abra ve lo mismo. El mapa y el panel son los de
// Operación; la columna de la izquierda (la franja de arriba en celular), con los dos pares de tiempos, deja claro
// que es una simulación y le deja al mapa todo el alto.

const DIA_MS = 24 * 3600 * 1000;
/** Margen para no confundir una corrida que llegó a su horizonte con una detenida a mano. */
const TOLERANCIA_HORIZONTE_MS = 60_000;
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

interface CorridaSimulacionProps {
  ejecucion: EjecucionApi;
  /** Vuelve a la lista de simulaciones. */
  onSalir: () => void;
  /** Abre el formulario de una simulación nueva; sin él, "Nueva corrida" vuelve a la lista. */
  onNueva?: () => void;
  onCambioInforme?: (abierto: boolean) => void;
}

export const CorridaSimulacion: React.FC<CorridaSimulacionProps> = (props) => {
  const { datos, error, recibidoEnMs } = useEjecucionEnVivo(props.ejecucion.id);
  if (!datos) return <EstadoConexion titulo={props.ejecucion.nombre} error={error} />;
  return (
    <ContextoDatosOperacion.Provider value={datos}>
      <CorridaEnVivo {...props} recibidoEnMs={recibidoEnMs} />
    </ContextoDatosOperacion.Provider>
  );
};

const CorridaEnVivo: React.FC<CorridaSimulacionProps & { recibidoEnMs: number }> = ({ ejecucion, onSalir, onNueva, onCambioInforme, recibidoEnMs }) => {
  const datos = useDatosOperacion();
  const { detener, cambiarVelocidad, pausar, reanudar, error: errorDetener } = useControlEjecucion(ejecucion.id);
  const conectado = useConexionStomp();
  const segundosActualizado = useSegundosDesde(recibidoEnMs);
  const mapaRef = useRef<GridMapHandle>(null);
  // Contenedor que se amplía a pantalla completa: la franja de la corrida, el mapa y su panel. Pausa, velocidad y
  // Detener siguen a mano mientras se mira el mapa.
  const moduloRef = useRef<HTMLDivElement>(null);
  const pantallaCompleta = usePantallaCompleta(moduloRef);
  // Desde 640 px los controles van en una columna a la izquierda (en tableta arranca plegada); en celular, arriba.
  const celular = useConsultaMedios(CONSULTA_CELULAR);
  const tableta = useConsultaMedios(CONSULTA_TABLETA);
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
  // "Solo mapa", como en Operación: oculta la barra de pestañas y el panel para ver la ciudad completa.
  const [enfoque, setEnfoque] = useState(false);
  // Hueco de la fila flotante del mapa donde se pintan los relojes de la corrida; null hasta que el mapa se monta.
  const [huecoRelojes, setHuecoRelojes] = useState<HTMLElement | null>(null);
  // El diagnóstico se abre solo al detectar el colapso; el usuario puede cerrarlo y reabrirlo.
  const [diagnosticoCerrado, setDiagnosticoCerrado] = useState(false);

  // El servidor marca FINALIZADA tanto al llegar al horizonte como al detenerla: se distingue por el avance.
  const llegoAlHorizonte = datos.transcurridoSimuladoMs >= ejecucion.dias * DIA_MS - TOLERANCIA_HORIZONTE_MS;
  const estado: EstadoCorrida =
    datos.estadoEjecucion === 'COLAPSADA'
      ? 'COLAPSO'
      : datos.estadoEjecucion === 'FINALIZADA'
        ? llegoAlHorizonte
          ? 'COMPLETADA'
          : 'DETENIDA'
        : datos.estadoEjecucion === 'PAUSADA'
          ? 'PAUSADA'
          : 'EJECUCION';
  const colapso = estado === 'COLAPSO';
  const verDiagnostico = colapso && !diagnosticoCerrado && !nav.panelAbierto;
  const dia = `${datos.reloj.getDate()} ${MESES[datos.reloj.getMonth()]}`;
  const destinos: DestinoMapa[] = useMemo(
    () => datos.flota.flatMap((u) => u.paradas.map((p) => ({ pedido: p.pedido, destino: p.destino, nivel: p.nivel, holgura: p.holgura, unidad: u.codigo }))),
    [datos.flota],
  );
  // Las marcas de avance salen de la bitácora: planificaciones e incidencias.
  const marcas: MarcaAvance[] = useMemo(
    () =>
      datos.eventos
        .filter((e) => e.categoria === 'PLANIFICADOR' || e.categoria === 'INCIDENCIA')
        .map((e) => ({ id: e.id, minuto: (e.instanteMs - datos.relojInicio.getTime()) / 60_000, tipo: e.categoria === 'PLANIFICADOR' ? 'PLANIFICADOR' : 'INCIDENCIA' })),
    [datos.eventos, datos.relojInicio],
  );

  // Pasar del diagnóstico a una pestaña o a un objeto lo cierra: al ocultar el panel no reaparece solo.
  const dejarDiagnostico = () => {
    if (colapso) setDiagnosticoCerrado(true);
  };
  /** Abrir una pestaña sale de Solo mapa. */
  const abrirPestana = (tipo: PestanaPanel) => {
    dejarDiagnostico();
    setEnfoque(false);
    trabajo.abrirPestana(tipo);
  };
  const elegirEnMapa = (objeto: SeleccionResaltable) => {
    dejarDiagnostico();
    nav.elegirEnMapa(objeto);
  };
  // Desde un aviso del mapa: abre el detalle de la unidad y la deja a la vista.
  const verUnidad = (codigo: string) => {
    setEnfoque(false);
    elegirEnMapa({ tipo: 'vehiculo', codigo });
    const unidad = datos.flota.find((u) => u.codigo === codigo);
    if (unidad) mapaRef.current?.mostrar(unidad.posicion);
  };
  const reabrirDiagnostico = () => {
    setEnfoque(false);
    trabajo.cerrarPanel();
    setDiagnosticoCerrado(false);
  };

  const abrirInforme = (abierto: boolean) => {
    setVerInforme(abierto);
    onCambioInforme?.(abierto);
  };

  if (verInforme) {
    return <InformeCorrida ejecucion={ejecucion} estado={estado} onVolverACorrida={() => abrirInforme(false)} onNuevaCorrida={onNueva ?? onSalir} />;
  }

  return (
    <ContextoRanuraRelojes.Provider value={huecoRelojes}>
    {/* En pantallas bajas las franjas no dejan sitio al mapa: este conserva un mínimo y la pantalla se desplaza. */}
    <div
      ref={moduloRef}
      className={`flex-1 flex min-h-0 bg-superficie overflow-y-auto ${celular ? 'flex-col' : 'flex-row'} ${pantallaCompleta.ampliadaPorCss ? 'fixed inset-0 z-[45]' : ''}`}
    >
      <EncabezadoCorrida
        escenario={ejecucion.tipoEscenario as EscenarioSimulacion}
        estado={estado}
        inicio={datos.relojInicio}
        relojSimulado={datos.reloj}
        simuladoMs={datos.transcurridoSimuladoMs}
        diasTotales={ejecucion.dias}
        transcurridoRealMs={datos.transcurridoRealMs}
        factorAceleracion={datos.factorAceleracion}
        marcas={marcas}
        onDetener={detener}
        errorDetener={errorDetener}
        onSalir={onSalir}
        onVerInforme={() => abrirInforme(true)}
        conectado={conectado}
        onCambiarVelocidad={cambiarVelocidad}
        onAlternarPausa={estado === 'PAUSADA' ? reanudar : pausar}
        relojesEnLinea={pantallaCompleta.activa}
        disposicion={celular ? 'franja' : 'columna'}
        plegadaPorDefecto={tableta}
      />
      <div className="flex min-h-[320px] min-w-0 flex-1 flex-col max-sm:min-h-[480px]">
      <AreaMapaPanel
        panelAbierto={nav.panelAbierto || verDiagnostico}
        enfoque={enfoque}
        enDetalle={nav.detalle !== null}
        pestanaActiva={nav.pestanaActiva}
        marcada={verDiagnostico ? null : nav.pestanaActiva}
        onAbrirPestana={abrirPestana}
        onCerrarPanel={verDiagnostico ? () => setDiagnosticoCerrado(true) : trabajo.cerrarPanel}
        conAtajos={false}
        mapa={({ solape, celular }) => (
          <ProveedorAnuncios>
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
              onQuitarSeleccion={trabajo.quitarSeleccion}
              onAbrirIncidencias={() => abrirPestana('resumen')}
              onVistaMovida={() => trabajo.setSiguiendo(null)}
              // Hueco donde los controles pintan los tiempos cuando su columna está plegada: una tarjeta que flota sobre
              // el borde izquierdo del mapa. En celular no hay sitio: van en línea bajo la franja.
              tiempos={celular ? undefined : () => <div ref={setHuecoRelojes} data-hueco-relojes className="contents" />}
              controlesExtra={
                <>
                  <button
                    type="button"
                    onClick={() => setEnfoque((activo) => !activo)}
                    aria-pressed={enfoque}
                    aria-label="Solo mapa"
                    title="Solo mapa"
                    className={`${claseBotonMapa} ${enfoque ? 'bg-primary-50 text-primary-600' : 'text-neutral-600'}`}
                  >
                    <Focus aria-hidden="true" className="size-4" />
                  </button>
                  <BotonPantallaCompleta activa={pantallaCompleta.activa} onAlternar={pantallaCompleta.alternar} />
                </>
              }
            />
            <ColumnaAvisos solape={solape} celular={celular}>
              {/* Terminada la corrida el servidor deja de difundir: la antigüedad del dato ya no indica un problema. */}
              {estado === 'EJECUCION' && <AvisoDatoAtrasado conectado={conectado} segundos={segundosActualizado} />}
              {/* El diagnóstico se puede cerrar para ver el mapa completo; este acceso lo reabre. */}
              {colapso && !verDiagnostico && (
                <Boton
                  variante="peligro-secundario"
                  tamano="sm"
                  onClick={reabrirDiagnostico}
                  className="pointer-events-auto border-critical-600 bg-superficie shadow-overlay"
                >
                  Ver diagnóstico del colapso
                </Boton>
              )}
              <AvisosAveria flota={datos.flota} onVer={verUnidad} />
              {trabajo.objetos && <PildoraResaltado etiqueta={trabajo.objetos.etiqueta} conEsc={false} onQuitar={() => trabajo.setFoco(null)} />}
              {trabajo.siguiendo && <PildoraSiguiendo codigo={trabajo.siguiendo} onDejar={() => trabajo.setSiguiendo(null)} />}
              {enfoque && <PildoraSoloMapa onMostrarPaneles={() => setEnfoque(false)} />}
            </ColumnaAvisos>
          </ProveedorAnuncios>
        )}
        panel={
          verDiagnostico ? (
            <DiagnosticoColapso
              diaColapso={dia}
              onCerrar={() => setDiagnosticoCerrado(true)}
              onEstadoCompleto={() => abrirPestana('resumen')}
              onVerInforme={() => abrirInforme(true)}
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
    </ContextoRanuraRelojes.Provider>
  );
};
