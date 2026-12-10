import React, { useRef, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '../../lib/clases';
import { ALMACENES, UNIDADES } from '../../config/dominio';
import { alertaStockBajo, NOMBRE_CARGA, NOMBRE_STOCK, SITUACION_UNIDAD, etiquetaPlazo, nombreAveria } from '../../config/glosario';
import { admisionDeAverias, useAveriaPendiente } from '../../hooks/useAverias';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useFocoDeDetalle } from '../../hooks/useFocoDeDetalle';
import { useTrazabilidadPedido } from '../../hooks/useTrazabilidadPedido';
import { capitalizar, faltaParaLimite, formatearHora, formatearKm, formatearMomento } from '../../lib/formato';
import { destinoCargaAveriada, distanciaDesdeOrigen, fueraDelAlmacen, motivoRescate, nombreUnidad, textoRescate, unidadPorCodigo } from '../../lib/operacion';
import { BORDE_SEMAFORO, BORDE_STOCK, FONDO_SEMAFORO, FONDO_STOCK, TEXTO_SEMAFORO, TEXTO_STOCK, nivelDeOcupacion } from '../../lib/semaforo';
import { turnoVigente } from '../../lib/turnos';
import type { Coordenada } from '../../types/domain';
import type { EstadoUnidad, ListaEnvios, PedidoOperacion, RescateUnidad, SeleccionPanel, UnidadOperacion } from '../../types/operacion';
import { TITULO_OPERACION, TITULO_PESTANA } from '../../hooks/useNavegacionPanel';
import { buscarPedido, type FiltroPedidos, type SeleccionResaltable } from '../../lib/envios';
import { BarraAvance, Boton } from '../ui';
import { FilaFraccion } from './FilaFraccion';
import { EnviosAlmacen, ListaAlmacenes } from './ListaAlmacenes';
import { ListaPedidos } from './ListaPedidos';
import type { NivelHolgura } from '../../types/pedidos';
import { iconoDeUnidad } from '../map/iconosVehiculo';
import { MarcaSemaforo } from '../map/simbolos';
import { COLOR_HOLGURA } from '../pedidos/estilos';
import { PuntoHolgura } from '../pedidos/iconos';
import { BitacoraEventos } from './BitacoraEventos';
import { useVistaBitacora } from '../../hooks/useVistaBitacora';
import { Trazabilidad } from './Trazabilidad';
import { RecuadroHolgura } from '../pedidos/RecuadroHolgura';
import { Subpestanas, TituloSeccion } from './comunes';
import { useRegistroAveria, type AbrirRegistroAveria } from '../../hooks/useRegistroAveria';
import { ListaIncidencias } from './ListaIncidencias';
import { PestanaEstado } from './PestanaEstado';
import type { FocoOperacion } from '../../lib/focoOperacion';
import { EstadoFlota } from './EstadoFlota';
import { ResumenOperacion } from './ResumenOperacion';
import { useTemaOscuro } from '../../hooks/useTemaOscuro';

// Panel derecho del mapa (Figma 1:4793 detalle de pedido, 1:5300 detalle de vehículo), el mismo en
// Operación y en la corrida: Resumen, Incidencias, Flota y Bitácora se eligen desde la barra vertical
// de paneles (fuera de este componente); aquí solo vive el contenido de la pestaña activa y el detalle
// del objeto seleccionado. Implementado sobre las capturas de los frames: el contexto de diseño no
// estuvo disponible (límite de llamadas de Figma).

export type { SeleccionPanel };

interface PanelLateralProps {
  seleccion: SeleccionPanel;
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCerrar: () => void;
  onCentrar: (punto: Coordenada) => void;
  /** Elegir una fila de lista: deja su objeto a la vista sin cambiar el zoom. Sin valor, centra con `onCentrar`. */
  onMostrar?: (punto: Coordenada) => void;
  /** "‹ Volver" de un detalle (pedido, vehículo o almacén); sin valor, vuelve a Incidencias. */
  onVolver?: () => void;
  /** Adónde lleva "‹": la pestaña o el detalle anterior ("Flota", "Almacén Central"). */
  etiquetaVolver?: string;
  /** Objeto marcado en el mapa y en las listas (F01, F05). */
  resaltado?: SeleccionResaltable | null;
  /** Marca un objeto desde una fila de lista, sin salir de la lista. */
  onResaltar?: (objeto: SeleccionResaltable) => void;
  /** 'flotante' (por defecto) se superpone al mapa; 'columna' llena la columna que lo contiene. */
  variante?: 'flotante' | 'columna';
  /** Código de la unidad que la cámara está siguiendo, si hay una. */
  siguiendo?: string | null;
  /** Sigue (código) o deja de seguir (null) una unidad; sin él no se ofrece seguir. */
  onSeguir?: (codigo: string | null) => void;
  /** Filtro con el que abrir Pedidos o Flota; una `version` nueva reabre la lista con él. */
  filtros?: { version: number; pedidos?: FiltroPedidos; flota?: EstadoUnidad };
  /** En columna: total resaltado de la pestaña Estado y cómo elegirlo. */
  foco?: FocoOperacion | null;
  onElegir?: (foco: FocoOperacion) => void;
  /** Con la lista abierta desde un total: vuelve a Estado. */
  volverAEstado?: () => void;
  /** En columna: nombre del panel para el lector de pantalla. */
  etiqueta?: string;
  /** En columna: Flota abre con su resumen en número y porcentaje (la corrida). */
  resumenDeFlota?: boolean;
}

/** Mismo punto de 7 px para los cuatro niveles: la forma del semáforo no cambia de una pantalla a otra. */
const Semaforo: React.FC<{ nivel: NivelHolgura }> = ({ nivel }) => <PuntoHolgura nivel={nivel} />;

const Dato: React.FC<{ etiqueta: string; valor: React.ReactNode }> = ({ etiqueta, valor }) => (
  <div className="min-h-6 px-3 py-0.5 flex items-baseline justify-between gap-3 text-body-sm">
    <span className="font-sans text-neutral-600 whitespace-nowrap shrink-0">{etiqueta}</span>
    <span className="tabular-nums text-neutral-900 text-right min-w-0 break-words">{valor}</span>
  </div>
);

type TonoEstado = 'critico' | 'aviso' | 'neutro';

const CLASE_TONO_ESTADO: Record<TonoEstado, string> = {
  critico: 'border-critical-600/30 bg-critical-50 text-critical-700',
  aviso: 'border-warn-500/30 bg-warn-50 text-warn-700',
  neutro: 'border-neutral-200 bg-neutral-50 text-neutral-900',
};

const EncabezadoObjeto: React.FC<{
  onVolver: () => void;
  onCerrar?: () => void;
  titulo: React.ReactNode;
  estado: string;
  estadoTono?: TonoEstado;
  etiquetaVolver?: string;
}> = ({ onVolver, onCerrar, titulo, estado, estadoTono = 'neutro', etiquetaVolver }) => (
  <div className="px-3 pt-2 pb-2.5 border-b border-neutral-200 bg-superficie flex flex-col gap-1.5 shrink-0">
    <div className="flex items-center justify-between gap-2">
      {/* Miga: dice adónde vuelve (la pestaña o el detalle anterior), no un "Volver" genérico. */}
      <button
        type="button"
        onClick={onVolver}
        aria-label={etiquetaVolver ? `Volver a ${etiquetaVolver}` : 'Volver'}
        className="inline-flex min-h-7 max-sm:min-h-11 items-center gap-0.5 -ml-1 px-1 rounded-control font-sans text-body-sm font-medium text-primary-600 hover:bg-primary-50/60 hover:underline"
      >
        <ChevronLeft className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{etiquetaVolver ?? 'Volver'}</span>
      </button>
      {onCerrar && (
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar panel"
          className="flex size-7 max-sm:size-11 items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
    <div className="flex items-center gap-2">
      <h3 tabIndex={-1} data-titulo-detalle className="tabular-nums text-title-sm text-neutral-900 flex items-center gap-2 rounded-control">
        {titulo}
      </h3>
      <span className={cn('ml-auto border rounded-control px-2 py-0.5 font-sans font-medium text-body-sm whitespace-nowrap', CLASE_TONO_ESTADO[estadoTono])}>
        {estado}
      </span>
    </div>
  </div>
);

/** Lo que recibe un detalle. En la columna de Operación no hay `onCerrar`: se cierra desde la franja de pestañas. */
type PropsDetalle = Omit<PanelLateralProps, 'seleccion' | 'onCerrar'> & { onCerrar?: () => void };

const Acciones: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-10 py-1.5 px-3 bg-superficie flex flex-wrap items-center gap-2 border-t border-neutral-200 text-body-sm shrink-0">{children}</div>
);

const formatoSoles = (monto: number) => `S/ ${monto.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`;

// --- Detalle de pedido ---------------------------------------------------------------------------

const DetallePedido: React.FC<{ pedido: PedidoOperacion; fraccionResaltada?: string } & PropsDetalle> = ({
  pedido,
  fraccionResaltada,
  onSeleccionar,
  onCentrar,
  onCerrar,
  onVolver,
  etiquetaVolver,
}) => {
  const volver = onVolver ?? (() => onSeleccionar({ tipo: 'incidencias' }));
  const datos = useDatosOperacion();
  const hitos = useTrazabilidadPedido(datos.ejecucionId, pedido.codigo, pedido.estado);
  const unidad = unidadPorCodigo(datos, pedido.unidad);
  // Un pedido fraccionado va repartido en varias unidades: se listan todas las que lo llevan a bordo.
  const portadoras = datos.flota.flatMap((u) => {
    const parada = u.paradas.find((p) => p.pedido === pedido.codigo);
    return parada ? [{ unidad: u, parada }] : [];
  });
  const origen = unidad ? ALMACENES.find((a) => a.id === unidad.origen) : undefined;
  const km = distanciaDesdeOrigen(datos, pedido);
  return (
    <>
      <EncabezadoObjeto
        onVolver={volver}
        onCerrar={onCerrar}
        titulo={`Pedido ${pedido.codigo}`}
        estado={pedido.estado}
        estadoTono={pedido.nivel === 'ROJO' ? 'critico' : pedido.nivel === 'AMBAR' ? 'aviso' : 'neutro'}
        etiquetaVolver={etiquetaVolver}
      />
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="p-3 border-b border-neutral-200">
          <RecuadroHolgura
            nivel={pedido.nivel}
            holgura={pedido.holgura}
            holguraMinutos={pedido.holguraMinutos}
            plazoHoras={pedido.plazoHoras}
            alLlegar={pedido.margenAlLlegar}
            faltaLimite={faltaParaLimite(pedido.horaLimiteFecha, datos.reloj)}
          />
        </div>
        <div className="py-1.5 border-b border-neutral-200 flex flex-col gap-0.5">
          <Dato etiqueta="Tipo de entrega" valor={etiquetaPlazo(pedido.plazoHoras)} />
          <Dato etiqueta="Registrado" valor={pedido.registrado} />
          <Dato etiqueta="Entregar antes de" valor={pedido.horaLimite} />
          <Dato etiqueta="Llegada estimada" valor={pedido.eta} />
          <Dato etiqueta="Destino" valor={`(${pedido.destino.x},${pedido.destino.y})`} />
        </div>
        <div className="py-1.5 border-b border-neutral-200 flex flex-col gap-0.5">
          <Dato etiqueta="Cliente" valor={pedido.cliente} />
          <Dato etiqueta="Cantidad" valor={`${pedido.cantidad} paq.`} />
          {pedido.fracciones.length > 0 ? (
            <FraccionesDelPedido pedido={pedido} resaltada={fraccionResaltada} onSeleccionar={onSeleccionar} />
          ) : portadoras.length > 1 ? (
            <div className="px-3 py-1 flex flex-col gap-0.5 text-body-sm">
              <span className="font-sans text-neutral-600">Unidades asignadas · pedido fraccionado en {portadoras.length}</span>
              <ul aria-label="Unidades asignadas" className="flex flex-col">
                {portadoras.map(({ unidad: u, parada }) => (
                  <li key={u.codigo} className="border-b border-neutral-100 last:border-b-0">
                    <button
                      type="button"
                      onClick={() => onSeleccionar({ tipo: 'vehiculo', codigo: u.codigo })}
                      className="w-full min-h-7 py-1 flex items-center gap-2 tabular-nums text-neutral-900 hover:bg-neutral-50 rounded-control px-1 -mx-1"
                    >
                      <span className="font-medium">{nombreUnidad(u)}</span>
                      <span className="text-neutral-600">
                        {parada.cantidad} de {pedido.cantidad} paq.
                      </span>
                      <span className="ml-auto text-neutral-600">llega {parada.eta}</span>
                      <ChevronRight className="size-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <Dato
              etiqueta="Unidad asignada"
              valor={
                unidad ? (
                  <button
                    type="button"
                    onClick={() => onSeleccionar({ tipo: 'vehiculo', codigo: unidad.codigo })}
                    className="inline-flex items-center gap-1 font-medium text-primary-600 hover:underline"
                  >
                    <span>
                      {nombreUnidad(unidad)} · {unidad.carga}/{unidad.capacidad} paq.
                    </span>
                    <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
                  </button>
                ) : (
                  'Sin asignar'
                )
              }
            />
          )}
          {unidad && origen && km !== null && (
            <Dato etiqueta="Origen / distancia" valor={`${origen.nombre} · ${km} km · ${formatoSoles(km * UNIDADES[unidad.tipo].costoKm)}`} />
          )}
        </div>
        <Trazabilidad hitos={hitos} />
      </div>
      <Acciones>
        <Boton variante="secundario" tamano="sm" onClick={() => onCentrar(pedido.destino)}>
          Centrar en el mapa
        </Boton>
      </Acciones>
    </>
  );
};

/**
 * Fracciones del pedido (E31): una fila por unidad con su almacén de origen, salida, llegada y estado. Elegir
 * una resalta en el mapa solo la ruta de su unidad (F02); la que ya está elegida se marca.
 */
const FraccionesDelPedido: React.FC<{ pedido: PedidoOperacion; resaltada?: string; onSeleccionar: PanelLateralProps['onSeleccionar'] }> = ({
  pedido,
  resaltada,
  onSeleccionar,
}) => {
  const { reloj } = useDatosOperacion();
  const total = pedido.fracciones.length;
  return (
    <div className="px-3 py-1 flex flex-col gap-0.5 text-body-sm">
      <span className="font-sans text-neutral-600">
        {total > 1 ? `Fracciones · repartido en ${new Set(pedido.fracciones.map((f) => f.unidad)).size} unidades` : 'Unidad y horarios'}
      </span>
      <ul aria-label="Fracciones del pedido" className="flex flex-col">
        {pedido.fracciones.map((f) => (
          <FilaFraccion
            key={f.codigo}
            fraccion={f}
            total={total}
            contexto="ruta"
            ahora={reloj}
            resaltada={resaltada === f.codigo}
            onElegir={(fraccion) => onSeleccionar({ tipo: 'fraccion', codigo: fraccion.codigo, pedido: fraccion.pedido, unidad: fraccion.unidad })}
          />
        ))}
      </ul>
      {resaltada ? (
        <p className="text-body-sm text-primary-600">En el mapa se resalta solo la ruta de la fracción {resaltada}.</p>
      ) : (
        total > 1 && <p className="text-body-sm text-neutral-600">Toca una fracción para aislar su ruta en el mapa.</p>
      )}
    </div>
  );
};

// --- Detalle de vehículo -------------------------------------------------------------------------


const Paradas: React.FC<{ unidad: UnidadOperacion; onSeleccionar: PanelLateralProps['onSeleccionar'] }> = ({ unidad, onSeleccionar }) => (
  <section className="px-3 pt-2.5 pb-2 flex flex-col gap-1.5">
    <TituloSeccion derecha={unidad.totalParadas > 0 ? `${unidad.totalParadas} ${unidad.totalParadas === 1 ? 'parada' : 'paradas'}` : undefined}>
      Próximas paradas
    </TituloSeccion>
    {unidad.paradas.length === 0 && <p className="font-sans text-body-sm text-neutral-600">Sin paradas asignadas.</p>}
    <div className="flex flex-col">
      {unidad.paradas.map((p) => (
        <button
          key={p.pedido}
          type="button"
          onClick={() => onSeleccionar({ tipo: 'pedido', codigo: p.pedido })}
          className="min-h-8 py-1.5 flex items-center gap-1.5 text-body-sm border-b border-neutral-100 last:border-b-0 hover:bg-neutral-50 -mx-1 px-1 rounded-control"
        >
          <Semaforo nivel={p.nivel} />
          <span className="tabular-nums font-semibold text-neutral-900">{p.pedido}</span>
          <span className="tabular-nums text-neutral-600">
            ({p.destino.x},{p.destino.y})
          </span>
          <span className="tabular-nums text-neutral-900">{p.cantidad} paq.</span>
          <span className="ml-auto tabular-nums text-neutral-600 whitespace-nowrap">llega {p.eta}</span>
          <span className={`tabular-nums font-medium whitespace-nowrap ${COLOR_HOLGURA[p.nivel]}`}>{p.holgura}</span>
          <ChevronRight className="size-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
        </button>
      ))}
    </div>
  </section>
);

/** Recuadro de la avería vigente, con el mismo formato que los recuadros de holgura y ocupación. */
const RecuadroAveria: React.FC<{ unidad: UnidadOperacion; reloj: Date }> = ({ unidad, reloj }) => (
  <div className="border border-critical-600/50 bg-critical-50 rounded-control px-3 py-2 flex flex-col gap-1 text-body-sm">
    <span className="flex items-center gap-1.5 font-semibold text-body text-critical-700">
      <AlertTriangle className="size-4 shrink-0" aria-hidden="true" /> Averiada{unidad.averia && ` · ${nombreAveria(unidad.averia.tipo)}`}
    </span>
    {unidad.averia ? (
      <>
        <span className="text-neutral-900 tabular-nums">
          Desde {formatearMomento(unidad.averia.desde, reloj)} · vuelve a operar {formatearMomento(unidad.averia.vuelve, reloj)}
        </span>
        {unidad.averia.trasladoCentral && (
          <span className="text-neutral-600 tabular-nums">Traslado al almacén central: {formatearMomento(unidad.averia.trasladoCentral, reloj)}</span>
        )}
      </>
    ) : (
      <span className="text-neutral-600">Fuera de servicio hasta su reincorporación.</span>
    )}
    {destinoCargaAveriada(unidad, reloj) && <span className="text-neutral-900">{destinoCargaAveriada(unidad, reloj)}.</span>}
  </div>
);

/** Rescate en curso: explica por qué la unidad se desvió hacia una averiada (trasbordo de carga). */
const RecuadroRescate: React.FC<{ rescate: RescateUnidad }> = ({ rescate }) => (
  <div role="status" className="border border-warn-500 bg-warn-50 rounded-control px-3 py-2 flex flex-col gap-1 text-body-sm">
    <span className="font-semibold text-body text-warn-700">{textoRescate(rescate)}</span>
    <span className="text-neutral-900">{motivoRescate(rescate)}.</span>
  </div>
);

const DetalleVehiculo: React.FC<
  { unidad: UnidadOperacion; onRegistrarAveria: AbrirRegistroAveria; onDeshacerAveria: (unidad: string) => void } & PropsDetalle
> = ({ unidad, onSeleccionar, onCentrar, onCerrar, onRegistrarAveria, onDeshacerAveria, onVolver, etiquetaVolver, siguiendo, onSeguir }) => {
  useTemaOscuro(); // los íconos de unidad se dibujan según el tema
  const volver = onVolver ?? (() => onSeleccionar({ tipo: 'incidencias' }));
  const [pestana, setPestana] = useState<'resumen' | 'ruta'>('resumen');
  const parametros = UNIDADES[unidad.tipo];
  const datos = useDatosOperacion();
  const { reloj } = datos;
  const pendiente = useAveriaPendiente(datos, unidad.codigo);
  const admision = admisionDeAverias(datos);
  const averiada = unidad.estado === 'AVERIADA';
  const turno = turnoVigente(reloj);
  const nivel = nivelDeOcupacion(unidad.carga, unidad.capacidad);
  const fraccion = unidad.capacidad === 0 ? 0 : unidad.carga / unidad.capacidad;
  const enRojo = unidad.paradas.filter((p) => p.nivel === 'ROJO').length;
  const refrigerio = unidad.alimentacion.cumplida ? 'No (en servicio)' : 'En curso ahora';
  const estadoTono: TonoEstado = averiada ? 'critico' : unidad.estado === 'EN_MANTENIMIENTO' || Boolean(unidad.rescate) ? 'aviso' : 'neutro';
  return (
    <>
      <EncabezadoObjeto
        onVolver={volver}
        onCerrar={onCerrar}
        etiquetaVolver={etiquetaVolver}
        titulo={
          <>
            <img src={iconoDeUnidad(unidad).href} alt="" className="block -my-1.5 -ml-1" />
            {nombreUnidad(unidad)}
          </>
        }
        estado={SITUACION_UNIDAD[unidad.situacion]}
        estadoTono={estadoTono}
      />
      <Subpestanas
        etiqueta="Detalle de unidad"
        opciones={[
          { valor: 'resumen', etiqueta: 'Resumen' },
          { valor: 'ruta', etiqueta: 'Ruta' },
        ]}
        activa={pestana}
        onCambiar={setPestana}
        derecha={`Posición (${Math.round(unidad.posicion.x)},${Math.round(unidad.posicion.y)})`}
      />
      <div className="flex-1 min-h-0 overflow-y-auto">
        {pestana === 'resumen' && (
          <>
            <div className="p-3 border-b border-neutral-200 flex flex-col gap-2">
              {averiada && <RecuadroAveria unidad={unidad} reloj={reloj} />}
              {unidad.rescate && <RecuadroRescate rescate={unidad.rescate} />}
              {pendiente && (
                <div className="border border-primary-100 bg-primary-50 rounded-control px-3 py-2 flex items-center gap-2 text-body-sm text-primary-700">
                  <p role="status">
                    Avería registrada ({nombreAveria(pendiente.tipo).toLowerCase()}) · se aplica a las{' '}
                    <span className="tabular-nums">{formatearHora(new Date(pendiente.instanteMs))}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => onDeshacerAveria(unidad.codigo)}
                    className="ml-auto font-medium whitespace-nowrap hover:underline"
                  >
                    Cancelar avería
                  </button>
                </div>
              )}
              <div className={`border rounded-control px-3 pt-2 pb-2.5 flex flex-col gap-2 ${BORDE_SEMAFORO[nivel]}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="flex items-center gap-2 font-sans text-body-sm text-neutral-600">
                      <MarcaSemaforo nivel={nivel} /> ocupación
                    </span>
                    <span className={`tabular-nums text-kpi ${TEXTO_SEMAFORO[nivel]}`}>
                      {unidad.carga}/{unidad.capacidad}
                    </span>
                  </div>
                  <div className="flex flex-col items-end text-body-sm">
                    <span className={`tabular-nums ${TEXTO_SEMAFORO[nivel]}`}>{Math.round(fraccion * 100)} % de capacidad</span>
                    <span className="font-sans text-neutral-600">{NOMBRE_CARGA[nivel]}</span>
                  </div>
                </div>
                <BarraAvance fraccion={fraccion} relleno={FONDO_SEMAFORO[nivel]} />
              </div>
            </div>
            <div className="py-1.5 border-b border-neutral-200 flex flex-col gap-0.5">
              <Dato etiqueta="Tipo / velocidad" valor={`${capitalizar(parametros.nombre)} · ${parametros.velocidadKmH} km/h`} />
              <Dato etiqueta="Turno vigente" valor={`${turno.actual} · prox. ${turno.siguiente}`} />
              <Dato etiqueta="Refrigerio" valor={refrigerio} />
              {unidad.pedidoEnEntrega && (
                <Dato
                  etiqueta="Entregando ahora"
                  valor={
                    <button
                      type="button"
                      onClick={() => onSeleccionar({ tipo: 'pedido', codigo: unidad.pedidoEnEntrega! })}
                      className="inline-flex items-center gap-1 font-medium text-primary-600 hover:underline"
                    >
                      <span>{unidad.pedidoEnEntrega}</span>
                      <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  }
                />
              )}
              <Dato etiqueta="Pedidos a bordo" valor={`${unidad.paradas.length}${enRojo > 0 ? ` · ${enRojo} ${enRojo === 1 ? 'urgente' : 'urgentes'}` : ''}`} />
              <Dato etiqueta="Origen de carga" valor={ALMACENES.find((a) => a.id === unidad.origen)!.nombre} />
            </div>
          </>
        )}
        {pestana === 'ruta' && (
          <section className="px-3 py-2.5 border-b border-neutral-200 flex flex-col gap-1.5" aria-label="Estado de la ruta">
            <TituloSeccion>Estado de la ruta</TituloSeccion>
            <div className="-mx-3 flex flex-col gap-0.5">
              {unidad.tramo ? (
                <>
                  <Dato
                    etiqueta="Tramo actual"
                    valor={`(${Math.round(unidad.tramo.origen.x)},${Math.round(unidad.tramo.origen.y)}) → (${Math.round(unidad.tramo.destino.x)},${Math.round(unidad.tramo.destino.y)})`}
                  />
                  <Dato
                    etiqueta="Horario del tramo"
                    valor={`salió ${formatearHora(unidad.tramo.salida)} · llega ${formatearHora(unidad.tramo.llegada)}`}
                  />
                </>
              ) : (
                <Dato etiqueta="Tramo actual" valor="Sin tramo en curso" />
              )}
              {(unidad.distanciaRecorridaKm > 0 || unidad.kmPorRecorrer > 0) && (
                <Dato
                  etiqueta="Distancia total"
                  valor={`recorrió ${formatearKm(unidad.distanciaRecorridaKm)} · faltan ${formatearKm(unidad.kmPorRecorrer)}`}
                />
              )}
            </div>
          </section>
        )}
        {(pestana === 'resumen' || pestana === 'ruta') && <Paradas unidad={unidad} onSeleccionar={onSeleccionar} />}
        {pestana === 'ruta' && unidad.ruta.length > 0 && (
          <section className="px-3 pt-2.5 pb-3 border-t border-neutral-200 flex flex-col gap-1.5" aria-label="Recorrido planificado">
            <TituloSeccion derecha={`${unidad.ruta.length} ${unidad.ruta.length === 1 ? 'nodo' : 'nodos'}`}>
              Recorrido planificado
            </TituloSeccion>
            <p className="tabular-nums text-body-sm text-neutral-600 leading-relaxed">
              {unidad.ruta.map((p) => `(${p.x},${p.y})`).join(' → ')}
            </p>
          </section>
        )}
      </div>
      <Acciones>
        <Boton variante="secundario" tamano="sm" onClick={() => onCentrar(unidad.posicion)}>
          Centrar en el mapa
        </Boton>
        {onSeguir && fueraDelAlmacen(unidad) && (
          <Boton
            variante={siguiendo === unidad.codigo ? 'primario' : 'secundario'}
            tamano="sm"
            aria-pressed={siguiendo === unidad.codigo}
            onClick={() => onSeguir(siguiendo === unidad.codigo ? null : unidad.codigo)}
          >
            {siguiendo === unidad.codigo ? 'Dejar de seguir' : 'Seguir en el mapa'}
          </Boton>
        )}
        {!averiada &&
          !pendiente &&
          (admision.admite ? (
            <Boton variante="peligro-secundario" tamano="sm" className="ml-auto" onClick={() => onRegistrarAveria(unidad.codigo)}>
              Registrar avería
            </Boton>
          ) : (
            <span className="ml-auto text-neutral-600">{admision.motivo}</span>
          ))}
      </Acciones>
    </>
  );
};

// --- Detalle de almacén --------------------------------------------------------------------------

const DetalleAlmacen: React.FC<{ codigo: string; vista?: ListaEnvios } & PropsDetalle> = ({
  codigo,
  vista,
  onSeleccionar,
  onCentrar,
  onCerrar,
  onVolver,
  etiquetaVolver,
}) => {
  const volver = onVolver ?? (() => onSeleccionar({ tipo: 'incidencias' }));
  const datos = useDatosOperacion();
  const almacen = ALMACENES.find((a) => a.id === codigo);
  if (!almacen) return null;
  const estado = datos.almacenes.find((a) => a.id === almacen.id);
  const central = almacen.id === 'CENTRAL';
  // Los intermedios tienen tope y semáforo + vacío de ocupación; el central no se agota.
  const nivel = estado?.nivelStock ?? null;
  const conStock = !central && estado?.stock != null && estado.capacidad != null && nivel !== null;
  const fraccion = conStock ? (estado.stock as number) / (estado.capacidad as number) : 0;
  const stockBajo = Boolean(estado?.stockBajo);
  const salieron = datos.flota.filter((u) => u.origen === almacen.id && fueraDelAlmacen(u));
  return (
    <>
      <EncabezadoObjeto
        onVolver={volver}
        onCerrar={onCerrar}
        titulo={`Almacén ${almacen.nombre}`}
        estado={central ? 'Central' : 'Intermedio'}
        estadoTono={stockBajo ? 'critico' : 'neutro'}
        etiquetaVolver={etiquetaVolver}
      />
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="p-3 border-b border-neutral-200">
          {conStock && nivel ? (
            <div
              className={cn(
                'border rounded-control px-3 pt-2 pb-2.5 flex flex-col gap-2',
                stockBajo ? 'border-critical-600/40 bg-critical-50' : BORDE_STOCK[nivel],
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <span className="flex items-center gap-2 text-body-sm text-neutral-600">
                    <MarcaSemaforo nivel={nivel} stock /> stock
                  </span>
                  <span className={`tabular-nums text-kpi ${TEXTO_STOCK[nivel]}`}>
                    {estado.stock}/{estado.capacidad}
                  </span>
                </div>
                <div className="flex flex-col items-end text-body-sm">
                  <span className={`tabular-nums ${TEXTO_STOCK[nivel]}`}>{Math.round(fraccion * 100)} % de capacidad</span>
                  <span className="text-neutral-600">{NOMBRE_STOCK[nivel]}</span>
                </div>
              </div>
              <BarraAvance fraccion={fraccion} relleno={FONDO_STOCK[nivel]} />
              {stockBajo && (
                <p role="status" className="text-body-sm font-medium text-critical-700">
                  ! {alertaStockBajo()} · recarga a las 23:59
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-control border border-neutral-200 bg-neutral-50 px-3 py-2 flex flex-col gap-0.5">
              <span className="text-title leading-6 text-neutral-900">{central ? 'Sin tope' : '—'}</span>
              <span className="text-body-sm text-neutral-600">
                {central ? 'Abastece a toda la red y no se agota.' : 'Sin datos de stock en este momento.'}
              </span>
            </div>
          )}
        </div>
        <div className="py-1.5 border-b border-neutral-200 flex flex-col gap-0.5">
          <Dato etiqueta="Ubicación" valor={`(${almacen.ubicacion.x},${almacen.ubicacion.y})`} />
          {!central && <Dato etiqueta="Recarga" valor="Automática a su capacidad (23:59)" />}
          <Dato etiqueta="Unidades en ruta desde aquí" valor={salieron.length} />
        </div>
        <EnviosAlmacen almacen={almacen.id} vistaInicial={vista} onSeleccionar={onSeleccionar} />
        <section className="px-3 pt-2.5 pb-2 flex flex-col gap-1.5">
          <TituloSeccion derecha={salieron.length > 0 ? salieron.length : undefined}>Unidades que salieron de aquí</TituloSeccion>
          {salieron.length === 0 && <p className="text-body-sm text-neutral-600">Ninguna unidad en ruta salió de este almacén.</p>}
          <div className="flex flex-col">
            {salieron.map((u) => (
              <button
                key={u.codigo}
                type="button"
                onClick={() => onSeleccionar({ tipo: 'vehiculo', codigo: u.codigo })}
                className="min-h-8 py-1.5 flex items-center gap-2 text-body-sm border-b border-neutral-100 last:border-b-0 hover:bg-neutral-50 -mx-1 px-1 rounded-control"
              >
                <span className="font-semibold text-neutral-900">{nombreUnidad(u)}</span>
                {u.estado === 'AVERIADA' ? (
                  <span className="font-medium text-critical-700">
                    Averiada{u.averia ? ` · tipo ${u.averia.tipo}` : ''}
                  </span>
                ) : (
                  <span className="tabular-nums text-neutral-600">
                    {u.carga}/{u.capacidad} · {u.paradas.length} {u.paradas.length === 1 ? 'parada' : 'paradas'}
                  </span>
                )}
                <ChevronRight className="ml-auto size-4 shrink-0 text-neutral-400" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      </div>
      <Acciones>
        <Boton variante="secundario" tamano="sm" onClick={() => onCentrar(almacen.ubicacion)}>
          Centrar en el mapa
        </Boton>
      </Acciones>
    </>
  );
};

export const PanelLateral: React.FC<PanelLateralProps> = ({
  seleccion,
  onSeleccionar,
  onCerrar,
  onCentrar,
  onVolver,
  etiquetaVolver,
  resaltado = null,
  onResaltar,
  variante = 'flotante',
  siguiendo,
  onSeguir,
  filtros,
  foco = null,
  onElegir,
  volverAEstado,
  onMostrar,
  etiqueta = 'Panel de la operación',
  resumenDeFlota = false,
}) => {
  const datos = useDatosOperacion();
  // En la columna de Operación los totales viven en la pestaña Estado: la flota va sin resumen.
  const enColumna = variante === 'columna';
  // En columna, la pestaña activa ya nombra la lista y la franja trae "Ocultar": no se repiten aquí.
  const cerrarPropio = enColumna ? undefined : onCerrar;
  const registro = useRegistroAveria((u) => onSeleccionar({ tipo: 'vehiculo', codigo: u }));
  const esDetalle = seleccion.tipo === 'pedido' || seleccion.tipo === 'fraccion' || seleccion.tipo === 'vehiculo' || seleccion.tipo === 'almacen';
  // Un pedido recién entregado ya no está entre los activos: se busca también entre los entregados recientes.
  const pedido =
    seleccion.tipo === 'pedido' ? buscarPedido(datos, seleccion.codigo) : seleccion.tipo === 'fraccion' ? buscarPedido(datos, seleccion.pedido) : undefined;
  // Sin onResaltar (pruebas de un componente suelto), una fila de lista abre el detalle directamente.
  const resaltar = onResaltar ?? ((objeto: SeleccionResaltable) => onSeleccionar(objeto));
  const unidad = seleccion.tipo === 'vehiculo' ? unidadPorCodigo(datos, seleccion.codigo) : undefined;
  const refPanel = useRef<HTMLElement>(null);
  const claveVista = seleccion.tipo === 'fraccion' ? `pedido:${seleccion.pedido}` : `${seleccion.tipo}:${'codigo' in seleccion ? seleccion.codigo : ''}`;
  const manejadoresDeFoco = useFocoDeDetalle(refPanel, claveVista, esDetalle);
  // Abrir un detalle desde Eventos desmonta la lista: su filtro se guarda aquí para encontrarlo al volver.
  const vistaBitacora = useVistaBitacora();
  // Elegir una fila solo muestra su objeto en el mapa; "Centrar en el mapa" sí acerca la cámara.
  const alElegirFila = onMostrar ?? onCentrar;
  return (
    <aside
      ref={refPanel}
      {...manejadoresDeFoco}
      aria-label={enColumna ? etiqueta : 'Incidencias, flota y bitácora'}
      className={cn(
        'bg-superficie flex flex-col overflow-hidden',
        // En columna el borde y la sombra los lleva el bloque que lo contiene (con la franja de pestañas arriba).
        variante === 'columna'
          ? 'relative h-full flex-1 min-h-0 w-full'
          : 'absolute right-3 top-0 bottom-0 z-20 w-[340px] rounded-card border border-neutral-200 shadow-overlay',
      )}
      data-sin-zoom
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!esDetalle && enColumna && <h2 className="sr-only">{TITULO_OPERACION[seleccion.tipo]}</h2>}
      {!esDetalle && enColumna && volverAEstado && seleccion.tipo !== 'resumen' && (
        <button
          type="button"
          onClick={volverAEstado}
          aria-label="Volver a Resumen"
          className="inline-flex min-h-7 max-sm:min-h-11 shrink-0 self-start items-center gap-0.5 px-3 font-sans text-body-sm font-medium text-primary-600 hover:underline"
        >
          <ChevronLeft className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Resumen</span>
        </button>
      )}
      {!esDetalle && !enColumna && (
        <div className="h-9 px-3 flex items-center border-b border-neutral-200 shrink-0">
          <h2 className="font-sans text-title-sm text-neutral-900">{TITULO_PESTANA[seleccion.tipo]}</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar panel"
            className="ml-auto flex size-7 max-sm:size-11 items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {pedido && (
        <DetallePedido
          key={pedido.codigo}
          pedido={pedido}
          fraccionResaltada={seleccion.tipo === 'fraccion' ? seleccion.codigo : undefined}
          onSeleccionar={onSeleccionar}
          onCentrar={onCentrar}
          onCerrar={cerrarPropio}
          onVolver={onVolver}
          etiquetaVolver={etiquetaVolver}
        />
      )}
      {unidad && (
        <DetalleVehiculo
          key={unidad.codigo}
          unidad={unidad}
          onSeleccionar={onSeleccionar}
          onCentrar={onCentrar}
          onCerrar={cerrarPropio}
          onRegistrarAveria={registro.abrir}
          onDeshacerAveria={registro.deshacer}
          siguiendo={siguiendo}
          onSeguir={onSeguir}
          onVolver={onVolver}
          etiquetaVolver={etiquetaVolver}
        />
      )}
      {seleccion.tipo === 'almacen' && (
        <DetalleAlmacen
          key={seleccion.codigo}
          codigo={seleccion.codigo}
          vista={seleccion.vista}
          onSeleccionar={onSeleccionar}
          onCentrar={onCentrar}
          onCerrar={cerrarPropio}
          onVolver={onVolver}
          etiquetaVolver={etiquetaVolver}
        />
      )}
      {seleccion.tipo === 'resumen' && !enColumna && <ResumenOperacion onSeleccionar={onSeleccionar} />}
      {enColumna && (seleccion.tipo === 'resumen' || seleccion.tipo === 'incidencias') && (
        <PestanaEstado
          foco={foco}
          onElegir={onElegir ?? (() => {})}
          onSeleccionar={onSeleccionar}
          onCentrar={onCentrar}
          onRegistrarAveria={registro.abrir}
        />
      )}
      {seleccion.tipo === 'incidencias' && !enColumna && (
        <ListaIncidencias onSeleccionar={onSeleccionar} onCentrar={onCentrar} onRegistrarAveria={registro.abrir} />
      )}
      {seleccion.tipo === 'pedidos' && (
        <ListaPedidos
          key={filtros?.version ?? 0}
          filtroInicial={filtros?.pedidos}
          compacta={enColumna}
          resaltado={resaltado}
          onResaltar={resaltar}
          onSeleccionar={onSeleccionar}
          onCentrar={alElegirFila}
        />
      )}
      {seleccion.tipo === 'flota' && (
        <EstadoFlota
          key={filtros?.version ?? 0}
          filtroInicial={filtros?.flota}
          conResumen={!enColumna || resumenDeFlota}
          compacta={enColumna}
          onSeleccionar={onSeleccionar}
          resaltado={resaltado}
          onResaltar={resaltar}
          onCentrar={alElegirFila}
        />
      )}
      {seleccion.tipo === 'almacenes' && (
        <ListaAlmacenes resaltado={resaltado} onResaltar={resaltar} onSeleccionar={onSeleccionar} onCentrar={alElegirFila} foco={foco} onElegir={onElegir} />
      )}
      {seleccion.tipo === 'bitacora' && <BitacoraEventos onSeleccionar={onSeleccionar} vista={vistaBitacora} />}
      {registro.dialogo}
    </aside>
  );
};
