import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, Focus } from 'lucide-react';
import { useAtajosOperacion } from '../../hooks/useAtajosOperacion';
import { CONSULTA_CELULAR, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useCriticosNuevos } from '../../hooks/useCriticosNuevos';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { PESTANAS_OPERACION, TITULO_OPERACION, useNavegacionPanel } from '../../hooks/useNavegacionPanel';
import { usePanelDeTrabajo } from '../../hooks/usePanelDeTrabajo';
import { usePantallaCompleta } from '../../hooks/usePantallaCompleta';
import { alertasOperacion } from '../../lib/atencion';
import { fueraDelAlmacen, resumenRiesgo } from '../../lib/operacion';
import { guardarPreferencia, leerPreferencia } from '../../lib/preferencias';
import type { Coordenada } from '../../types/domain';
import type { PestanaPanel, SubvistaOperacion } from '../../types/operacion';
import { GridMap, type DestinoMapa, type GridMapHandle } from '../map/GridMap';
import { AreaMapaPanel } from './AreaMapaPanel';
import { ProveedorAnuncios } from '../layout/Anuncios';
import { AvisoCriticos } from './AvisoCriticos';
import { AvisoDatoAtrasado } from './AvisoDatoAtrasado';
import { AvisoSinPedidos } from './AvisoSinPedidos';
import { AvisosAveria, ColumnaAvisos, Pildora, PildoraResaltado, PildoraSiguiendo } from './AvisosMapa';
import { BotonPantallaCompleta, claseBotonMapa } from './BotonPantallaCompleta';
import { DialogoAyudaOperacion } from './DialogoAyudaOperacion';
import { PanelLateral } from './PanelLateral';

// Operación día a día: el mapa de la ejecución que difunde paqtracker-api (dónde) y un solo panel a la derecha,
// con Resumen, Pedidos, Flota, Almacenes y Eventos. La barra cerrada ya dice cuánto; Resumen reúne los totales y lo
// que requiere atención; las otras pestañas nombran cuál. El mapa conserva la proporción 70:50 de la malla y llena
// el alto; el ancho que sobra es del lienzo, con el mapa al centro. El panel arranca cerrado.

const CLAVE_SIN_ATAJOS = 'paqtracker.atajosDesactivados';

interface ModuloOperacionProps {
  subvista: SubvistaOperacion;
  onCambiarSubvista: (subvista: SubvistaOperacion) => void;
  onHoverCoordenada?: (coord: Coordenada) => void;
  /** Pedido que otra pantalla pidió ubicar (p. ej. "Ubicar en el mapa" desde Pedidos). */
  pedidoAEnfocar?: string | null;
  /** Avisa que el pedido solicitado ya se abrió, para no reabrirlo al volver a Operación. */
  onPedidoEnfocado?: () => void;
  /** Falso mientras la pantalla está montada pero oculta: sin atajos ni avisos. */
  visible?: boolean;
  segundosDesdeActualizacion?: number;
  conectado?: boolean;
  /** Abre el registro de pedidos, desde el aviso de operación sin pedidos. */
  onRegistrarPedido?: () => void;
}

export const ModuloOperacion: React.FC<ModuloOperacionProps> = ({
  subvista,
  onCambiarSubvista,
  onHoverCoordenada,
  pedidoAEnfocar,
  onPedidoEnfocado,
  visible = true,
  segundosDesdeActualizacion,
  conectado = true,
  onRegistrarPedido,
}) => {
  const datos = useDatosOperacion();
  // En celular todo se apila: mapa y barra de pestañas; el panel abierto ocupa toda el área.
  const celular = useConsultaMedios(CONSULTA_CELULAR);
  const mapaRef = useRef<GridMapHandle>(null);
  // Contenedor que se amplía a pantalla completa: el mapa con su panel, sus avisos y sus diálogos.
  const moduloRef = useRef<HTMLDivElement>(null);
  const pantallaCompleta = usePantallaCompleta(moduloRef);
  const [enfoque, setEnfoque] = useState(false);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  const [sinAtajos, setSinAtajos] = useState(() => leerPreferencia(CLAVE_SIN_ATAJOS));

  // `?panel=incidencias` (enlaces anteriores) es hoy parte de Estado.
  const pestanaPanel = subvista === 'vivo' ? null : subvista === 'incidencias' ? 'resumen' : subvista;
  const nav = useNavegacionPanel({
    pestana: pestanaPanel,
    abrirPestana: onCambiarSubvista,
    cerrarPanel: () => onCambiarSubvista('vivo'),
    pestanaInicial: 'resumen',
    titulos: TITULO_OPERACION,
  });
  const { panelAbierto } = nav;
  // Destino por centrar: se reintenta con cada instantánea hasta que el mapa midió su contenedor.
  const porCentrarRef = useRef<Coordenada | null>(null);
  // Último pedidoAEnfocar ya abierto: evita reabrirlo en cada render mientras la prop sigue viva.
  const [ultimoPedidoAEnfocar, setUltimoPedidoAEnfocar] = useState<string | null>(null);

  const riesgo = resumenRiesgo(datos);
  const destinos: DestinoMapa[] = useMemo(
    () => datos.flota.flatMap((u) => u.paradas.map((p) => ({ pedido: p.pedido, destino: p.destino, nivel: p.nivel, holgura: p.holgura, unidad: u.codigo }))),
    [datos.flota],
  );
  const unidadesEnMapa = datos.flota.filter(fueraDelAlmacen);
  const alertas = alertasOperacion(datos);
  const atencionALaVista = !enfoque && panelAbierto && nav.seleccionPanel.tipo === 'resumen';
  const nuevos = useCriticosNuevos(alertas, visible && !atencionALaVista);

  const trabajo = usePanelDeTrabajo(datos, mapaRef, nav);
  const { siguiendo, setSiguiendo, foco, setFoco, objetos, cerrarPanel } = trabajo;
  /** Abrir una pestaña sale del modo enfoque. */
  const abrirPestana = (tipo: PestanaPanel) => {
    setEnfoque(false);
    trabajo.abrirPestana(tipo);
  };
  // En modo enfoque, pedir el panel sale del enfoque y lo muestra.
  const alternarPanel = () => (panelAbierto && !enfoque ? cerrarPanel() : abrirPestana(nav.pestanaActiva));

  /** Esc quita una cosa cada vez: la selección, luego el resaltado y por último el modo enfoque. */
  const limpiar = () => {
    if (nav.detalle || nav.resaltado || siguiendo) {
      setSiguiendo(null);
      nav.limpiar();
    } else if (foco) setFoco(null);
    else if (enfoque) setEnfoque(false);
  };

  useAtajosOperacion(
    visible,
    {
      alternarPanel,
      alternarEnfoque: () => setEnfoque((activo) => !activo),
      pantallaCompleta: pantallaCompleta.alternar,
      alternarLeyenda: () => mapaRef.current?.alternarLeyenda(),
      buscar: () => mapaRef.current?.enfocarBuscador(),
      ayuda: () => setAyudaAbierta(true),
      limpiar,
      pestana1: () => abrirPestana(PESTANAS_OPERACION[0]),
      pestana2: () => abrirPestana(PESTANAS_OPERACION[1]),
      pestana3: () => abrirPestana(PESTANAS_OPERACION[2]),
      pestana4: () => abrirPestana(PESTANAS_OPERACION[3]),
      pestana5: () => abrirPestana(PESTANAS_OPERACION[4]),
    },
    !sinAtajos,
  );

  // Un enlace anterior (?panel=incidencias) queda con la URL de Estado.
  useEffect(() => {
    if (subvista === 'incidencias') onCambiarSubvista('resumen');
  }, [subvista, onCambiarSubvista]);

  // Pedido pedido desde otra pantalla: se abre en cuanto cambia la prop, no solo al montar (Operación queda
  // montada entre pestañas). El detalle se ajusta durante el render, como recomienda React.
  const pedidoAEnfocarActual = pedidoAEnfocar ?? null;
  if (pedidoAEnfocarActual !== ultimoPedidoAEnfocar) {
    setUltimoPedidoAEnfocar(pedidoAEnfocarActual);
    const pedido = pedidoAEnfocarActual ? datos.pedidos[pedidoAEnfocarActual] : undefined;
    if (pedido) {
      setEnfoque(false);
      nav.seleccionar({ tipo: 'pedido', codigo: pedido.codigo });
    }
  }

  useEffect(() => {
    if (!pedidoAEnfocar) return;
    const pedido = datos.pedidos[pedidoAEnfocar];
    if (pedido) porCentrarRef.current = pedido.destino;
    onPedidoEnfocado?.();
  }, [pedidoAEnfocar, datos, onPedidoEnfocado]);

  useEffect(() => {
    if (porCentrarRef.current && panelAbierto && mapaRef.current?.centrarEn(porCentrarRef.current)) porCentrarRef.current = null;
  }, [datos, panelAbierto]);

  return (
    <div
      ref={moduloRef}
      className={`flex min-h-0 min-w-0 flex-1 flex-col bg-superficie ${pantallaCompleta.ampliadaPorCss ? 'fixed inset-0 z-[45]' : ''}`}
    >
    <AreaMapaPanel
      titulo="Operación día a día"
      panelAbierto={panelAbierto}
      enfoque={enfoque}
      enDetalle={nav.detalle !== null}
      pestanaActiva={nav.pestanaActiva}
      onAbrirPestana={abrirPestana}
      onCerrarPanel={cerrarPanel}
      mapa={({ solape }) => (
        <ProveedorAnuncios>
          <GridMap
            ref={mapaRef}
            unidades={unidadesEnMapa}
            destinos={destinos}
            bloqueos={datos.bloqueos}
            almacenes={datos.almacenes}
            seleccion={nav.seleccionMapa}
            riesgo={riesgo}
            acotada
            indicadoresEnMapa={false}
            anchoPanelDerecho={solape}
            controlesAlMargen
            reservaControles={celular}
            mostrarCoordenadas
            foco={trabajo.focoDelMapa}
            onSeleccionar={nav.elegirEnMapa}
            onQuitarSeleccion={trabajo.quitarSeleccion}
            onAbrirIncidencias={() => abrirPestana('resumen')}
            onHoverCoordenada={onHoverCoordenada}
            onVistaMovida={() => setSiguiendo(null)}
            controlesExtra={
              <>
                <button
                  type="button"
                  onClick={() => setEnfoque((activo) => !activo)}
                  aria-pressed={enfoque}
                  aria-label="Solo mapa"
                  title="Solo mapa (F)"
                  className={`${claseBotonMapa} ${enfoque ? 'bg-primary-50 text-primary-600' : 'text-neutral-600'}`}
                >
                  <Focus aria-hidden="true" className="size-4" />
                </button>
                <BotonPantallaCompleta activa={pantallaCompleta.activa} onAlternar={pantallaCompleta.alternar} atajo="P" />
                <button
                  type="button"
                  onClick={() => setAyudaAbierta(true)}
                  aria-label="Ayuda y atajos"
                  title="Ayuda (?)"
                  className={`${claseBotonMapa} text-neutral-600`}
                >
                  <CircleHelp aria-hidden="true" className="size-4" />
                </button>
              </>
            }
          />
          {/* Una sola columna, por prioridad: dato atrasado, críticos, sin pedidos, resaltado, seguimiento. Nunca se superponen. */}
          <ColumnaAvisos solape={solape}>
            <AvisoDatoAtrasado conectado={conectado} segundos={segundosDesdeActualizacion} />
            <AvisoCriticos
              alertas={nuevos.nuevas}
              onVer={() => {
                abrirPestana('resumen');
                nuevos.descartar();
              }}
              onDescartar={nuevos.descartar}
            />
            {!celular && <AvisoSinPedidos onRegistrar={onRegistrarPedido} />}
            <AvisosAveria
              flota={datos.flota}
              onVer={(codigo) => {
                setEnfoque(false);
                nav.elegirEnMapa({ tipo: 'vehiculo', codigo });
                const unidad = datos.flota.find((u) => u.codigo === codigo);
                if (unidad) mapaRef.current?.mostrar(unidad.posicion);
              }}
            />
            {objetos && <PildoraResaltado etiqueta={objetos.etiqueta} onQuitar={() => setFoco(null)} />}
            {siguiendo && <PildoraSiguiendo codigo={siguiendo} onDejar={() => setSiguiendo(null)} />}
            {enfoque && (
              <Pildora>
                <span>Solo mapa</span>
                <button type="button" onClick={() => setEnfoque(false)} className="min-h-6 rounded-full px-2 font-medium text-primary-700 hover:bg-primary-50">
                  Mostrar paneles
                </button>
              </Pildora>
            )}
          </ColumnaAvisos>
          {celular && (
            // El aviso va en la franja libre de arriba, bajo el buscador, para no tapar los almacenes.
            <div className="pointer-events-none absolute inset-x-2 top-14 z-10 flex justify-center">
              <AvisoSinPedidos onRegistrar={onRegistrarPedido} />
            </div>
          )}
        </ProveedorAnuncios>
      )}
      panel={
        <PanelLateral
          variante="columna"
          {...trabajo.propsDelPanel}
          seleccion={nav.seleccionPanel}
          onSeleccionar={nav.seleccionar}
          onCerrar={cerrarPanel}
          onCentrar={(punto) => mapaRef.current?.centrarEn(punto)}
          onMostrar={(punto) => mapaRef.current?.mostrar(punto)}
          onVolver={nav.volver}
          etiquetaVolver={nav.etiquetaVolver}
          resaltado={nav.resaltado}
          onResaltar={nav.resaltar}
        />
      }
    >
      {ayudaAbierta && (
        <DialogoAyudaOperacion
          onCerrar={() => setAyudaAbierta(false)}
          atajosActivos={!sinAtajos}
          onCambiarAtajos={(activos) => {
            setSinAtajos(!activos);
            guardarPreferencia(CLAVE_SIN_ATAJOS, !activos);
          }}
        />
      )}
    </AreaMapaPanel>
    </div>
  );
};
