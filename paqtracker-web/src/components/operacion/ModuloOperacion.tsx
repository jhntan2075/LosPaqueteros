import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, Focus } from 'lucide-react';
import { useAtajosOperacion } from '../../hooks/useAtajosOperacion';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useCriticosNuevos } from '../../hooks/useCriticosNuevos';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useTamanoElemento } from '../../hooks/useTamanoElemento';
import { PESTANAS_OPERACION, TITULO_OPERACION, useNavegacionPanel } from '../../hooks/useNavegacionPanel';
import { alertasOperacion } from '../../lib/atencion';
import { columnasOperacion, solapeDelPanel } from '../../lib/columnasOperacion';
import { listaDelFoco, mismoFoco, objetosDelFoco, type FocoOperacion } from '../../lib/focoOperacion';
import { fueraDelAlmacen, resumenRiesgo } from '../../lib/operacion';
import { guardarPreferencia, leerPreferencia } from '../../lib/preferencias';
import type { Coordenada } from '../../types/domain';
import type { PestanaPanel, SubvistaOperacion } from '../../types/operacion';
import { GridMap, type DestinoMapa, type GridMapHandle } from '../map/GridMap';
import { AvisoCriticos } from './AvisoCriticos';
import { AvisoDatoAtrasado } from './AvisoDatoAtrasado';
import { AvisoSinPedidos } from './AvisoSinPedidos';
import { BarraInstrumentos } from './BarraInstrumentos';
import { DialogoAyudaOperacion } from './DialogoAyudaOperacion';
import { LenguetaPanel } from './LenguetaPanel';
import { PanelLateral } from './PanelLateral';
import { VersionApp } from './VersionApp';

// Operación día a día: el mapa de la ejecución que difunde paqtracker-api (dónde) y un solo panel a la derecha,
// con Estado, Pedidos, Flota, Almacenes y Eventos. La barra cerrada ya dice cuánto; Estado reúne los totales y lo
// que requiere atención; las otras pestañas nombran cuál. El mapa conserva la proporción 70:50 de la malla y llena
// el alto; el ancho que sobra es del lienzo, con el mapa al centro. El panel arranca cerrado.

const CLAVE_SIN_ATAJOS = 'paqtracker.atajosDesactivados';


const claseBotonMapa =
  'w-8 h-8 max-sm:size-11 flex items-center justify-center rounded-control transition cursor-pointer hover:bg-neutral-100 hover:text-neutral-900';
const clasePildora =
  'pointer-events-auto flex h-7 items-center gap-1.5 rounded-full border border-neutral-200 bg-superficie pl-3 pr-1 text-body-sm text-neutral-900 shadow-xs whitespace-nowrap';
const claseCerrarPildora = 'size-6 rounded-full text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900';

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
  // Con poco ancho el panel se superpone al mapa.
  const flotantes = useConsultaMedios(CONSULTA_PANELES_FLOTANTES);
  // En celular todo se apila: mapa y barra de pestañas; el panel abierto ocupa toda el área.
  const celular = useConsultaMedios(CONSULTA_CELULAR);
  const mapaRef = useRef<GridMapHandle>(null);
  const [enfoque, setEnfoque] = useState(false);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  const [sinAtajos, setSinAtajos] = useState(() => leerPreferencia(CLAVE_SIN_ATAJOS));
  // Unidad que la cámara sigue; mover el mapa a mano, Esc o cerrar el panel lo cancelan.
  const [siguiendo, setSiguiendo] = useState<string | null>(null);
  // Total resaltado y filtro con el que se abrió su lista.
  const [foco, setFoco] = useState<FocoOperacion | null>(null);
  const [filtros, setFiltros] = useState<NonNullable<React.ComponentProps<typeof PanelLateral>['filtros']>>({ version: 0 });
  // La lista se abrió desde un total de Estado: ofrece volver.
  const [desdeEstado, setDesdeEstado] = useState(false);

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
  const objetos = foco ? objetosDelFoco(datos, foco) : null;
  const alertas = alertasOperacion(datos);
  const atencionALaVista = !enfoque && panelAbierto && nav.seleccionPanel.tipo === 'resumen';
  const nuevos = useCriticosNuevos(alertas, visible && !atencionALaVista);

  // Abrir o cerrar el panel quita del documento el control pulsado y el foco cae en <body>: se devuelve a la
  // misma zona (WCAG 2.4.3). Solo si se perdió: los atajos usados desde fuera no lo mueven.
  const refArea = useRef<HTMLDivElement>(null);
  const zonaConFoco = useRef<'mapa' | 'trabajo' | null>(null);
  const buscarEnArea = (selector: string) => refArea.current?.querySelector<HTMLElement>(selector);
  useEffect(() => {
    const zona = zonaConFoco.current;
    if (document.activeElement !== document.body || zona === null) return;
    const pestana = buscarEnArea(`[data-zona="trabajo"] [data-pestana="${nav.pestanaActiva}"]`);
    // Desde el mapa sin panel abierto (p. ej. "Mostrar paneles") el foco queda en su botón de Solo mapa.
    (zona === 'mapa' && !panelAbierto ? buscarEnArea('[aria-label="Solo mapa"]') : pestana)?.focus();
  }, [panelAbierto, enfoque, nav.pestanaActiva]);

  const cerrarPanel = () => {
    setSiguiendo(null);
    setDesdeEstado(false);
    nav.cerrar();
  };
  const olvidarFiltros = () => setFiltros(({ version }) => ({ version }));
  /** Elegir una pestaña a mano abre su lista sin el filtro de un total anterior. */
  const abrirPestana = (tipo: PestanaPanel) => {
    setEnfoque(false);
    setDesdeEstado(false);
    olvidarFiltros();
    nav.seleccionar({ tipo } as Parameters<typeof nav.seleccionar>[0]);
  };
  // En modo enfoque, pedir el panel sale del enfoque y lo muestra.
  const alternarPanel = () => (panelAbierto && !enfoque ? cerrarPanel() : abrirPestana(nav.pestanaActiva));

  const elegirTotal = (elegido: FocoOperacion) => {
    if (mismoFoco(foco, elegido)) {
      setFoco(null);
      return;
    }
    setFoco(elegido);
    const lista = listaDelFoco(elegido);
    setFiltros(({ version }) => ({ version: version + 1, [lista.pestana]: lista.filtro }));
    setDesdeEstado(true);
    nav.seleccionar({ tipo: lista.pestana });
  };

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

  // Seguir una unidad: con cada instantánea la cámara va a su posición; si ya no existe o volvió al almacén, se suelta.
  useEffect(() => {
    if (!siguiendo) return;
    const unidad = datos.flota.find((u) => u.codigo === siguiendo);
    if (!unidad || !fueraDelAlmacen(unidad)) {
      // oxlint-disable-next-line react/set-state-in-effect
      setSiguiendo(null);
      return;
    }
    mapaRef.current?.centrarEn(unidad.posicion);
  }, [datos, siguiendo]);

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

  const columnas = columnasOperacion({ panelAbierto: Boolean(panelAbierto), flotantes, enfoque });
  // Bajo 1280 px el panel flota sobre el mapa: el encuadre, sus controles y sus avisos usan lo que queda libre.
  const tamanoArea = useTamanoElemento(refArea);
  const solape = flotantes && !celular && panelAbierto && !enfoque ? solapeDelPanel(tamanoArea.ancho, tamanoArea.alto) : 0;

  const zonaMapa = (
    <div key="mapa" data-zona="mapa" onFocus={() => (zonaConFoco.current = 'mapa')} className={`relative grid min-h-0 min-w-0 place-items-center overflow-hidden bg-margen-mapa [container-type:size] ${celular ? 'flex-1' : ''}`}>
      <div
        data-columna="mapa"
        // En celular el recuadro ocupa todo el alto libre: la ciudad queda al centro y los controles, en las franjas.
        className={`relative flex overflow-hidden bg-fuera-mapa ${
          celular ? 'h-full w-full' : 'h-[min(100cqh,calc((100cqw_-_56px)*50/70_+_56px))] w-[min(100cqw,calc((100cqh_-_56px)*70/50_+_56px))]'
        }`}
      >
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
          mostrarCoordenadas
          // Sin nada que dibujar, el mapa no se atenúa.
          foco={objetos && objetos.dibujados > 0 ? objetos : null}
          // En celular los controles ocupan la franja de abajo: la versión va arriba.
          pie={celular ? undefined : <VersionApp />}
          onSeleccionar={nav.elegirEnMapa}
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
        <div
          className="pointer-events-none absolute left-1/2 top-14 z-10 flex max-w-[calc(100%-96px)] -translate-x-1/2 flex-col items-center gap-1.5"
          style={solape > 0 ? { left: `calc(50% - ${solape / 2}px)` } : undefined}
        >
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
          {objetos && (
            <div className={clasePildora}>
              <span role="status">Resaltado: {objetos.etiqueta}</span>
              <button type="button" onClick={() => setFoco(null)} aria-label="Quitar resaltado" title="Quitar (Esc)" className={claseCerrarPildora}>
                ✕
              </button>
            </div>
          )}
          {siguiendo && (
            <div className={clasePildora}>
              <span role="status" aria-label={`Siguiendo ${siguiendo}`}>
                Siguiendo {siguiendo}
              </span>
              <button type="button" onClick={() => setSiguiendo(null)} aria-label="Dejar de seguir" className={claseCerrarPildora}>
                ✕
              </button>
            </div>
          )}
          {enfoque && (
            <div className={clasePildora}>
              <span>Solo mapa</span>
              <button type="button" onClick={() => setEnfoque(false)} className="min-h-6 rounded-full px-2 font-medium text-primary-700 hover:bg-primary-50">
                Mostrar paneles
              </button>
            </div>
          )}
        </div>
      </div>
      {celular && (
        <>
          {/* El aviso va en la franja libre de arriba, bajo el buscador, para no tapar los almacenes. */}
          <div className="pointer-events-none absolute inset-x-2 top-14 z-10 flex justify-center">
            <AvisoSinPedidos onRegistrar={onRegistrarPedido} />
          </div>
          <div className="absolute right-1 top-1">
            <VersionApp />
          </div>
        </>
      )}
    </div>
  );
  const zonaTrabajo = (
    <div key="trabajo" data-zona="trabajo" onFocus={() => (zonaConFoco.current = 'trabajo')} className={`flex min-h-0 min-w-0 ${celular ? 'shrink-0' : 'justify-end'} ${flotantes ? '' : 'relative'}`}>
      {!enfoque &&
        (panelAbierto ? (
          <div
            className={`flex h-full min-h-0 flex-col border-l border-neutral-200 bg-superficie ${
              celular
                ? 'absolute inset-0 z-40'
                : flotantes
                  ? 'absolute inset-y-0 right-0 z-30 w-[min(360px,calc(100%-72px))] shadow-overlay'
                  : 'relative w-full'
            }`}
          >
            {!celular && <LenguetaPanel etiqueta="Ocultar panel" titulo="Ocultar ( ] )" onClick={cerrarPanel} />}
            <BarraInstrumentos forma="tablero" activa={nav.pestanaActiva} onSeleccionar={abrirPestana} onOcultar={celular ? cerrarPanel : undefined} />
            <PanelLateral
              variante="columna"
              foco={foco}
              onElegir={elegirTotal}
              volverAEstado={desdeEstado ? () => abrirPestana('resumen') : undefined}
              filtros={filtros}
              siguiendo={siguiendo}
              onSeguir={setSiguiendo}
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
          </div>
        ) : (
          <BarraInstrumentos forma={celular ? 'fila' : 'riel'} activa={null} onSeleccionar={abrirPestana} />
        ))}
    </div>
  );

  return (
    <div ref={refArea} data-area className="relative flex-1 min-h-0 min-w-0 bg-fondo [container-type:size]">
      {/* 100cqh es el alto del área, que ya descuenta la barra superior. Las claves conservan el mapa al reordenar. */}
      <div
        className={celular ? 'flex h-full flex-col' : 'grid h-full'}
        style={celular ? undefined : { gridTemplateRows: 'minmax(0,1fr)', gridTemplateColumns: columnas }}
      >
        {[zonaMapa, zonaTrabajo]}
      </div>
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
    </div>
  );
};
