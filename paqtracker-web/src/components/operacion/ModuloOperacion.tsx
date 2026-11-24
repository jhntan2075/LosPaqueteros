import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleHelp, Focus } from 'lucide-react';
import { CONSULTA_BARRA_ANGOSTA, CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useAtajosOperacion } from '../../hooks/useAtajosOperacion';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useNavegacionPanel } from '../../hooks/useNavegacionPanel';
import { estadoFlota, fueraDelAlmacen, resumenRiesgo } from '../../lib/operacion';
import { guardarPreferencia, leerPreferencia } from '../../lib/preferencias';
import type { Coordenada } from '../../types/domain';
import type { PestanaPanel, SeleccionPanel, SubvistaOperacion } from '../../types/operacion';
import { EnBarraSuperior } from '../layout/RanuraBarraSuperior';
import { GridMap, type DestinoMapa, type GridMapHandle } from '../map/GridMap';
import { BarraPaneles } from './BarraPaneles';
import { DialogoAyudaOperacion } from './DialogoAyudaOperacion';
import { PanelEstado } from './PanelEstado';
import { PanelLateral } from './PanelLateral';
import { PulsoOperacion } from './PulsoOperacion';

// Operación día a día: mapa en vivo de la ejecución que difunde paqtracker-api. Arriba, en la barra
// superior, el pulso del día; a la izquierda, el estado de la operación; al centro, el mapa; a la derecha,
// el panel de Flota, Pedidos, Almacenes y Bitácora con su barra vertical. El mapa conserva la proporción de
// la malla y toma el ancho que dejan los paneles; el modo enfoque los oculta.

/** Pestañas de la barra vertical; Resumen e Incidencias viven en el panel de estado. */
const PESTANAS_OPERACION: PestanaPanel[] = ['flota', 'pedidos', 'almacenes', 'bitacora'];
/** Subvistas de enlaces viejos (?panel=…) que ahora abren el panel de estado. */
const SUBVISTAS_DE_ESTADO: SubvistaOperacion[] = ['resumen', 'incidencias'];
/** Ancho reservado junto al mapa (px): el mapa toma el resto hasta llenar el alto. */
const RESERVA = { estadoAbierto: 264, estadoCerrado: 44, panel: 300, barraPaneles: 64, separacion: 8 };
const CLAVE_ESTADO = 'paqtracker.estadoAbierto';

// Con poco ancho los paneles se superponen al mapa en vez de quitarle ancho.
const FLOTANTE =
  'max-lg:absolute max-lg:inset-y-2 max-lg:z-30 max-lg:w-[min(360px,calc(100%-96px))] max-lg:max-w-none max-lg:shadow-overlay max-sm:inset-x-2 max-sm:w-auto';
const CLASES_FLOTANTE_DER = `${FLOTANTE} max-lg:right-[80px]`;
const CLASES_FLOTANTE_IZQ = `${FLOTANTE} max-lg:left-2`;

const claseBotonMapa =
  'w-8 h-8 flex items-center justify-center rounded-control transition cursor-pointer hover:bg-neutral-100 hover:text-neutral-900';

interface ModuloOperacionProps {
  subvista: SubvistaOperacion;
  onCambiarSubvista: (subvista: SubvistaOperacion) => void;
  onHoverCoordenada?: (coord: Coordenada) => void;
  /** Pedido que otra pantalla pidió ubicar (p. ej. "Ubicar en el mapa" desde Pedidos). */
  pedidoAEnfocar?: string | null;
  /** Avisa que el pedido solicitado ya se abrió, para no reabrirlo al volver a Operación. */
  onPedidoEnfocado?: () => void;
  /** Falso mientras la pantalla está montada pero oculta: sin atajos ni pulso en la barra superior. */
  visible?: boolean;
}

export const ModuloOperacion: React.FC<ModuloOperacionProps> = ({
  subvista,
  onCambiarSubvista,
  onHoverCoordenada,
  pedidoAEnfocar,
  onPedidoEnfocado,
  visible = true,
}) => {
  const datos = useDatosOperacion();
  const esCelular = useConsultaMedios(CONSULTA_CELULAR);
  // El pulso va en la barra superior solo si cabe; si no, lo muestra el panel de estado.
  const barraAngosta = useConsultaMedios(CONSULTA_BARRA_ANGOSTA);
  // Bajo lg los paneles flotan sobre el mapa y se taparían entre sí: solo uno abierto a la vez.
  const panelesFlotantes = useConsultaMedios(CONSULTA_PANELES_FLOTANTES);
  const mapaRef = useRef<GridMapHandle>(null);
  const esSubvistaDeEstado = SUBVISTAS_DE_ESTADO.includes(subvista);
  const [estadoAbierto, setEstadoAbierto] = useState(() => esSubvistaDeEstado || leerPreferencia(CLAVE_ESTADO));
  const [enfoque, setEnfoque] = useState(false);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  // Código de la unidad que la cámara sigue; mover el mapa a mano, Esc/limpiar o cerrar el panel lo cancelan.
  const [siguiendo, setSiguiendo] = useState<string | null>(null);

  // La subvista es la pestaña abierta del panel derecho; 'vivo' es sin panel y las de estado no son pestañas.
  // El detalle abierto, lo resaltado y la pila de "Volver" los lleva la navegación del panel.
  const pestanaPanel = subvista === 'vivo' || esSubvistaDeEstado ? null : subvista;
  const nav = useNavegacionPanel({
    pestana: pestanaPanel,
    abrirPestana: onCambiarSubvista,
    cerrarPanel: () => onCambiarSubvista('vivo'),
    pestanaInicial: 'flota',
  });
  // Destino por centrar: se reintenta con cada instantánea hasta que el mapa midió su contenedor.
  const porCentrarRef = useRef<Coordenada | null>(null);
  // Último pedidoAEnfocar ya abierto: evita reabrirlo en cada render mientras la prop sigue viva.
  const [ultimoPedidoAEnfocar, setUltimoPedidoAEnfocar] = useState<string | null>(null);

  const flota = estadoFlota(datos);
  const riesgo = resumenRiesgo(datos);
  const almacenesConStockBajo = datos.almacenes.filter((a) => a.stockBajo).length;
  const destinos: DestinoMapa[] = useMemo(
    () => datos.flota.flatMap((u) => u.paradas.map((p) => ({ pedido: p.pedido, destino: p.destino, nivel: p.nivel, holgura: p.holgura, unidad: u.codigo }))),
    [datos.flota],
  );
  const unidadesEnMapa = datos.flota.filter(fueraDelAlmacen);
  const { panelAbierto } = nav;

  const fijarEstadoAbierto = (abierto: boolean) => {
    setEstadoAbierto(abierto);
    guardarPreferencia(CLAVE_ESTADO, abierto);
    if (abierto && panelesFlotantes && panelAbierto) nav.cerrar();
  };
  // Cerrar el panel derecho (✕, ] o Esc) también suelta la unidad que se seguía.
  const cerrarPanel = () => {
    setSiguiendo(null);
    nav.cerrar();
  };
  // Resumen e Incidencias no tienen pestaña: lo que las pide (un enlace viejo, el mapa) abre el estado.
  const seleccionar = (seleccion: SeleccionPanel) => {
    if (seleccion.tipo === 'resumen' || seleccion.tipo === 'incidencias') fijarEstadoAbierto(true);
    else nav.seleccionar(seleccion);
  };
  const alternarPanel = () => (panelAbierto ? cerrarPanel() : nav.seleccionar({ tipo: nav.pestanaActiva }));
  // Último fijarEstadoAbierto: el efecto del enlace viejo lo llama sin depender de su identidad (cambia en cada render).
  const fijarEstadoAbiertoRef = useRef(fijarEstadoAbierto);
  useEffect(() => {
    fijarEstadoAbiertoRef.current = fijarEstadoAbierto;
  });
  // Bajo lg, al abrirse el panel derecho (desde donde sea) el estado se repliega sin tocar la preferencia guardada.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (panelesFlotantes && panelAbierto) setEstadoAbierto(false);
  }, [panelesFlotantes, panelAbierto]);
  const limpiar = () => {
    setSiguiendo(null);
    nav.limpiar();
  };

  useAtajosOperacion(visible, {
    alternarEstado: () => fijarEstadoAbierto(!estadoAbierto),
    alternarPanel,
    alternarEnfoque: () => setEnfoque((activo) => !activo),
    alternarLeyenda: () => mapaRef.current?.alternarLeyenda(),
    buscar: () => mapaRef.current?.enfocarBuscador(),
    ayuda: () => setAyudaAbierta(true),
    limpiar,
  });

  // Un enlace viejo (?panel=incidencias) abre el estado y deja la URL sin panel.
  useEffect(() => {
    if (!esSubvistaDeEstado) return;
    fijarEstadoAbiertoRef.current(true);
    onCambiarSubvista('vivo');
  }, [esSubvistaDeEstado, onCambiarSubvista]);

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

  // Pedido pedido desde otra pantalla ("Ubicar en el mapa"): se abre en cuanto cambia la prop, no solo
  // al montar (Operación ahora queda montada entre pestañas, para no perder el zoom, el panel y las
  // capas). El detalle se ajusta aquí mismo, durante el render, como recomienda React para derivar
  // estado de una prop que cambia (evita el repintado extra de hacerlo en un efecto).
  const pedidoAEnfocarActual = pedidoAEnfocar ?? null;
  if (pedidoAEnfocarActual !== ultimoPedidoAEnfocar) {
    setUltimoPedidoAEnfocar(pedidoAEnfocarActual);
    const pedido = pedidoAEnfocarActual ? datos.pedidos[pedidoAEnfocarActual] : undefined;
    if (pedido) nav.seleccionar({ tipo: 'pedido', codigo: pedido.codigo });
  }

  // Centrar el mapa y avisar al padre que ya se abrió sí son efectos: el primero toca un ref que otro
  // efecto lee más abajo, y el segundo sincroniza con el estado de otro componente.
  useEffect(() => {
    if (!pedidoAEnfocar) return;
    const pedido = datos.pedidos[pedidoAEnfocar];
    if (pedido) porCentrarRef.current = pedido.destino;
    onPedidoEnfocado?.();
  }, [pedidoAEnfocar, datos, onPedidoEnfocado]);

  useEffect(() => {
    if (porCentrarRef.current && panelAbierto && mapaRef.current?.centrarEn(porCentrarRef.current)) porCentrarRef.current = null;
  }, [datos, panelAbierto]);

  const reserva = enfoque
    ? 0
    : (estadoAbierto ? RESERVA.estadoAbierto : RESERVA.estadoCerrado) +
      (panelAbierto ? RESERVA.panel : 0) +
      RESERVA.barraPaneles +
      // Hay un hueco entre cada columna: estado | mapa | barra, y uno más con el panel derecho abierto.
      (panelAbierto ? 3 : 2) * RESERVA.separacion;

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-fondo">
      <EnBarraSuperior visible={visible && !barraAngosta}>
        <PulsoOperacion onSeleccionar={nav.seleccionar} />
      </EnBarraSuperior>
      {/* En celular (bajo sm) todo se apila: el mapa toma el ancho completo y la franja del estado y la barra de pestañas van debajo. */}
      <div className="relative flex-1 flex justify-center gap-2 p-2 min-h-0 min-w-0 max-sm:flex-col">
        {!enfoque && (
          <PanelEstado
            abierto={estadoAbierto}
            onAlternar={() => fijarEstadoAbierto(!estadoAbierto)}
            onSeleccionar={seleccionar}
            onCentrar={(punto) => mapaRef.current?.centrarEn(punto)}
            className={estadoAbierto ? CLASES_FLOTANTE_IZQ : 'max-sm:order-2'}
          />
        )}
        <div
          data-columna="mapa"
          className="relative h-full min-w-0 shrink aspect-[74/54] max-w-[calc(100%-var(--reserva))] bg-lienzo-mapa border border-neutral-200 rounded-card shadow-xs overflow-hidden flex max-lg:flex-1 max-lg:aspect-auto max-lg:max-w-none max-sm:h-auto max-sm:order-1"
          style={{ '--reserva': `${reserva}px` } as React.CSSProperties}
        >
          <GridMap
            ref={mapaRef}
            unidades={unidadesEnMapa}
            destinos={destinos}
            bloqueos={datos.bloqueos}
            almacenes={datos.almacenes}
            seleccion={nav.seleccionMapa}
            anchoPanelDerecho={0}
            riesgo={riesgo}
            indicadoresEnMapa={false}
            mostrarCoordenadas
            onSeleccionar={nav.elegirEnMapa}
            onAbrirIncidencias={() => fijarEstadoAbierto(true)}
            onAbrirAverias={() => nav.seleccionar({ tipo: 'flota' })}
            onAbrirFlota={() => nav.seleccionar({ tipo: 'flota' })}
            onAbrirAlmacenes={() => nav.seleccionar({ tipo: 'almacenes' })}
            onHoverCoordenada={onHoverCoordenada}
            onVistaMovida={() => setSiguiendo(null)}
            controlesExtra={
              <>
                <button
                  type="button"
                  onClick={() => setEnfoque((activo) => !activo)}
                  aria-pressed={enfoque}
                  aria-label="Modo enfoque"
                  title="Modo enfoque (F)"
                  className={`${claseBotonMapa} ${enfoque ? 'bg-primary-50 text-primary-600' : 'text-neutral-600'}`}
                >
                  <Focus aria-hidden="true" className="size-4" />
                </button>
                <button type="button" onClick={() => setAyudaAbierta(true)} aria-label="Ayuda y atajos" title="Ayuda (?)" className={`${claseBotonMapa} text-neutral-600`}>
                  <CircleHelp aria-hidden="true" className="size-4" />
                </button>
              </>
            }
          />
          {siguiendo && (
            <>
              {/* El estado va aparte de la píldora (un role=status con un botón dentro no se lee bien): lleva el texto
                  para que el lector lo anuncie y el aria-label para su nombre; la píldora visible lo oculta al lector. */}
              <span role="status" aria-label={`Siguiendo ${siguiendo}`} className="sr-only">
                Siguiendo {siguiendo}
              </span>
              <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 h-7 pl-3 pr-1 rounded-full bg-superficie border border-neutral-200 shadow-xs flex items-center gap-1.5 font-sans text-body-sm text-neutral-900 whitespace-nowrap">
                <span aria-hidden="true">Siguiendo {siguiendo}</span>
                <button
                  type="button"
                  onClick={() => setSiguiendo(null)}
                  aria-label="Dejar de seguir"
                  className="size-5 rounded-full text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                >
                  ✕
                </button>
              </div>
            </>
          )}
        </div>
        {!enfoque && panelAbierto && (
          <div className={`flex-1 min-w-[300px] max-w-[440px] h-full ${CLASES_FLOTANTE_DER}`}>
            <PanelLateral
              variante="columna"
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
        )}
        {!enfoque && (
          <BarraPaneles
            pestanas={PESTANAS_OPERACION}
            orientacion={esCelular ? 'horizontal' : 'vertical'}
            className="h-full rounded-card border border-neutral-200 overflow-hidden max-sm:order-3 max-sm:h-auto max-sm:w-full max-sm:flex-row max-sm:border-l-0 max-sm:[&>button]:flex-1 max-sm:[&>button]:border-l-0 max-sm:[&>button]:border-t-2"
            activa={panelAbierto ? nav.pestanaActiva : null}
            onSeleccionar={(tipo) => nav.seleccionar({ tipo })}
            conteos={{ flota: flota.averiadas.length, pedidos: riesgo.rojo, almacenes: almacenesConStockBajo }}
          />
        )}
      </div>
      {ayudaAbierta && <DialogoAyudaOperacion onCerrar={() => setAyudaAbierta(false)} />}
    </div>
  );
};
