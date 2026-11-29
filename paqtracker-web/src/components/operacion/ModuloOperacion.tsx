import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, Focus } from 'lucide-react';
import { useAtajosOperacion } from '../../hooks/useAtajosOperacion';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useCriticosNuevos } from '../../hooks/useCriticosNuevos';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useNavegacionPanel } from '../../hooks/useNavegacionPanel';
import { alertasOperacion } from '../../lib/atencion';
import { listaDelFoco, mismoFoco, objetosDelFoco, type FocoOperacion } from '../../lib/focoOperacion';
import { fueraDelAlmacen, resumenRiesgo } from '../../lib/operacion';
import { guardarPreferencia, leerPreferencia } from '../../lib/preferencias';
import type { Coordenada } from '../../types/domain';
import type { PestanaPanel, SubvistaOperacion } from '../../types/operacion';
import { GridMap, type DestinoMapa, type GridMapHandle } from '../map/GridMap';
import { AvisoCriticos } from './AvisoCriticos';
import { AvisoDatoAtrasado } from './AvisoDatoAtrasado';
import { BarraPaneles } from './BarraPaneles';
import { DialogoAyudaOperacion } from './DialogoAyudaOperacion';
import { PanelEstado } from './PanelEstado';
import { PanelLateral } from './PanelLateral';
import { VersionApp } from './VersionApp';

// Operación día a día. A la izquierda, el estado de la operación (cuánto); al centro, el mapa de la ejecución
// que difunde paqtracker-api (dónde); a la derecha, Incidencias, Flota, Almacenes, Pedidos y Eventos (cuál).
// El mapa conserva la proporción 70:50 de la malla y llena el alto; los paneles se reparten el ancho restante.
// Cada dato vive en un solo lugar y los dos paneles arrancan cerrados.

const PESTANAS_OPERACION: PestanaPanel[] = ['incidencias', 'flota', 'almacenes', 'pedidos', 'bitacora'];
const CLAVE_SIN_ATAJOS = 'paqtracker.atajosDesactivados';

/** Anchos en px: franjas cerradas y mínimos de los paneles abiertos. */
const ANCHO = { franjaEstado: 68, barraTrabajo: 64, estado: 212, trabajo: 264 };

const claseBotonMapa =
  'w-8 h-8 flex items-center justify-center rounded-control transition cursor-pointer hover:bg-neutral-100 hover:text-neutral-900';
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
}) => {
  const datos = useDatosOperacion();
  // Con poco ancho los paneles se superponen al mapa y se taparían entre sí: uno abierto a la vez.
  const flotantes = useConsultaMedios(CONSULTA_PANELES_FLOTANTES);
  // En celular todo se apila: mapa, franja del estado y pestañas; un panel abierto ocupa toda el área.
  const celular = useConsultaMedios(CONSULTA_CELULAR);
  const mapaRef = useRef<GridMapHandle>(null);
  // `?panel=resumen` (enlaces viejos) es el estado de la operación; el resto son pestañas del panel derecho.
  const esEnlaceDeEstado = subvista === 'resumen';
  // No se guarda: la pantalla siempre arranca con el mapa libre (C11, E01).
  const [estadoAbierto, setEstadoAbierto] = useState(esEnlaceDeEstado);
  const [enfoque, setEnfoque] = useState(false);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  const [sinAtajos, setSinAtajos] = useState(() => leerPreferencia(CLAVE_SIN_ATAJOS));
  // Unidad que la cámara sigue; mover el mapa a mano, Esc o cerrar el panel lo cancelan.
  const [siguiendo, setSiguiendo] = useState<string | null>(null);
  // Total resaltado y filtro con el que se abrió su lista.
  const [foco, setFoco] = useState<FocoOperacion | null>(null);
  const [filtros, setFiltros] = useState<NonNullable<React.ComponentProps<typeof PanelLateral>['filtros']>>({ version: 0 });

  const pestanaPanel = subvista === 'vivo' || esEnlaceDeEstado ? null : subvista;
  const nav = useNavegacionPanel({
    pestana: pestanaPanel,
    abrirPestana: onCambiarSubvista,
    cerrarPanel: () => onCambiarSubvista('vivo'),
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
  const criticas = alertas.filter((a) => a.gravedad === 'critica').length;
  const incidenciasALaVista = !enfoque && panelAbierto && nav.seleccionPanel.tipo === 'incidencias';
  const nuevos = useCriticosNuevos(alertas, visible && !incidenciasALaVista);

  // Abrir o cerrar un panel quita del documento el control pulsado y el foco cae en <body>: se devuelve a la
  // misma zona (WCAG 2.4.3). Solo si se perdió: los atajos usados desde fuera no lo mueven.
  const refArea = useRef<HTMLDivElement>(null);
  const zonaConFoco = useRef<'estado' | 'mapa' | 'trabajo' | null>(null);
  const buscarEnArea = (selector: string) => refArea.current?.querySelector<HTMLElement>(selector);
  useEffect(() => {
    if (document.activeElement !== document.body || zonaConFoco.current !== 'estado') return;
    buscarEnArea('[data-zona="estado"] button')?.focus();
  }, [estadoAbierto, enfoque]);
  useEffect(() => {
    const zona = zonaConFoco.current;
    if (document.activeElement !== document.body || zona === null || zona === 'estado') return;
    const pestana = buscarEnArea(`[data-zona="trabajo"] [data-pestana="${nav.pestanaActiva}"]`);
    // Desde el mapa sin panel abierto (p. ej. "Mostrar paneles") el foco queda en su botón de Solo mapa.
    (zona === 'mapa' && !panelAbierto ? buscarEnArea('[aria-label="Solo mapa"]') : pestana)?.focus();
  }, [panelAbierto, enfoque, nav.pestanaActiva]);

  const cerrarPanel = () => {
    setSiguiendo(null);
    nav.cerrar();
  };
  const alternarEstado = () => {
    // En modo enfoque, pedir un panel sale del enfoque y lo muestra.
    const abrir = enfoque || !estadoAbierto;
    setEnfoque(false);
    setEstadoAbierto(abrir);
    if (abrir && flotantes && panelAbierto) cerrarPanel();
  };
  const olvidarFiltros = () => setFiltros(({ version }) => ({ version }));
  /** Elegir una pestaña a mano abre su lista sin el filtro de un total anterior. */
  const abrirPestana = (tipo: PestanaPanel) => {
    setEnfoque(false);
    olvidarFiltros();
    nav.seleccionar({ tipo } as Parameters<typeof nav.seleccionar>[0]);
  };
  const alternarPanel = () => (panelAbierto && !enfoque ? cerrarPanel() : abrirPestana(nav.pestanaActiva));

  const elegirTotal = (elegido: FocoOperacion) => {
    if (mismoFoco(foco, elegido)) {
      setFoco(null);
      return;
    }
    setFoco(elegido);
    const lista = listaDelFoco(elegido);
    setFiltros(({ version }) => ({ version: version + 1, [lista.pestana]: lista.filtro }));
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
      alternarEstado,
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

  // Un enlace viejo (?panel=resumen) abre el estado y deja la URL sin panel.
  useEffect(() => {
    if (!esEnlaceDeEstado) return;
    // oxlint-disable-next-line react/set-state-in-effect
    setEstadoAbierto(true);
    onCambiarSubvista('vivo');
  }, [esEnlaceDeEstado, onCambiarSubvista]);

  // Con paneles flotantes, al abrirse el de trabajo (desde donde sea) el estado se repliega.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (flotantes && panelAbierto) setEstadoAbierto(false);
  }, [flotantes, panelAbierto]);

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

  const conteos = { incidencias: criticas };
  const anchoEstado = enfoque ? 0 : estadoAbierto ? ANCHO.estado : ANCHO.franjaEstado;
  const anchoTrabajo = enfoque ? 0 : panelAbierto ? ANCHO.trabajo : ANCHO.barraTrabajo;
  const columnas = flotantes
    ? `${enfoque ? 0 : ANCHO.franjaEstado}px minmax(0,1fr) ${enfoque ? 0 : ANCHO.barraTrabajo}px`
    : `minmax(${anchoEstado}px,.8fr) minmax(0,calc(100cqh*70/50)) minmax(${anchoTrabajo}px,1fr)`;

  const zonaEstado = (
    <div key="estado" data-zona="estado" onFocus={() => (zonaConFoco.current = 'estado')} className={`flex min-h-0 min-w-0 ${celular ? 'shrink-0' : 'justify-start'} ${flotantes ? '' : 'relative'}`}>
      {!enfoque && (
        <PanelEstado
          abierto={estadoAbierto}
          onAlternar={alternarEstado}
          foco={foco}
          onElegir={elegirTotal}
          onAbrirFlota={() => abrirPestana('flota')}
          onAbrirAlmacenes={() => abrirPestana('almacenes')}
          segundosDesdeActualizacion={segundosDesdeActualizacion}
          className={
            !estadoAbierto
              ? celular
                ? 'h-auto flex-row items-center justify-center border-r-0 border-t [&>button]:flex-row [&_section]:flex-row [&_section]:items-center [&_section]:border-t-0 [&_section]:pt-0'
                : 'w-[68px] shrink-0'
              : celular
                ? 'absolute inset-0 z-30'
                : flotantes
                  ? 'absolute inset-y-0 left-0 z-30 w-[min(320px,calc(100%-72px))] shadow-overlay'
                  : 'max-w-[440px]'
          }
        />
      )}
    </div>
  );
  const zonaMapa = (
    <div key="mapa" data-zona="mapa" onFocus={() => (zonaConFoco.current = 'mapa')} className={`relative grid min-h-0 min-w-0 place-items-center overflow-hidden [container-type:size] ${celular ? 'flex-1' : ''}`}>
      <div
        data-columna="mapa"
        className="relative flex h-[min(100cqh,calc(100cqw*50/70))] w-[min(100cqw,calc(100cqh*70/50))] overflow-hidden bg-lienzo-mapa outline outline-1 -outline-offset-1 outline-neutral-200"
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
          mostrarCoordenadas
          // Sin nada que dibujar, el mapa no se atenúa.
          foco={objetos && objetos.dibujados > 0 ? objetos : null}
          // En celular el recuadro es bajo y sus controles taparían la versión: va debajo del mapa.
          pie={celular ? undefined : <VersionApp />}
          onSeleccionar={nav.elegirEnMapa}
          onAbrirIncidencias={() => abrirPestana('incidencias')}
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
        {/* Una sola columna, por prioridad: dato atrasado, críticos, resaltado, seguimiento. Nunca se superponen. */}
        <div className="pointer-events-none absolute left-1/2 top-14 z-10 flex max-w-[calc(100%-96px)] -translate-x-1/2 flex-col items-center gap-1.5">
          <AvisoDatoAtrasado conectado={conectado} segundos={segundosDesdeActualizacion} />
          <AvisoCriticos
            alertas={nuevos.nuevas}
            onVer={() => {
              abrirPestana('incidencias');
              nuevos.descartar();
            }}
            onDescartar={nuevos.descartar}
          />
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
        <div className="absolute bottom-1 right-1">
          <VersionApp />
        </div>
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
                  : 'w-full max-w-[440px]'
            }`}
          >
            <BarraPaneles
              integrada
              pestanas={PESTANAS_OPERACION}
              activa={nav.pestanaActiva}
              onSeleccionar={abrirPestana}
              conteos={conteos}
              onOcultar={cerrarPanel}
            />
            <PanelLateral
              variante="columna"
              filtros={filtros}
              siguiendo={siguiendo}
              onSeguir={setSiguiendo}
              seleccion={nav.seleccionPanel}
              onSeleccionar={nav.seleccionar}
              onCerrar={cerrarPanel}
              onCentrar={(punto) => mapaRef.current?.centrarEn(punto)}
              onVolver={nav.volver}
              etiquetaVolver={nav.etiquetaVolver}
              resaltado={nav.resaltado}
              onResaltar={nav.resaltar}
            />
          </div>
        ) : (
          <BarraPaneles
            pestanas={PESTANAS_OPERACION}
            orientacion={celular ? 'horizontal' : 'vertical'}
            activa={null}
            onSeleccionar={abrirPestana}
            conteos={conteos}
            className={celular ? 'w-full flex-row border-l-0 border-t [&>button]:flex-1 [&>button]:border-l-0 [&>button]:border-t-2' : 'h-full'}
          />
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
        {celular ? [zonaMapa, zonaEstado, zonaTrabajo] : [zonaEstado, zonaMapa, zonaTrabajo]}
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
