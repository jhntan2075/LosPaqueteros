import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronDown, Clock, ChevronUp, FileText, Info, Pause, Play, Square, TriangleAlert } from 'lucide-react';
import { guardarPreferencia, leerPreferencia } from '../../lib/preferencias';
import { ContextoRanuraRelojes } from '../layout/ranuraRelojes';
import { IndicadorConexion } from '../layout/IndicadorConexion';
import { TarjetaTiempos } from '../layout/TarjetaTiempos';
import { DialogoConfirmacion } from '../modals/DialogoConfirmacion';
import { Boton } from '../ui';
import { cn } from '../../lib/clases';
import { ESTADO_CORRIDA } from './estadoCorrida';
import { RelojesCorrida } from './RelojesCorrida';
import { SelectorVelocidad } from './SelectorVelocidad';
import { formatearCronometro, formatearDiasHoras, formatearFechaLarga } from '../../lib/formato';
import type { EscenarioSimulacion, EstadoCorrida, MarcaAvance } from '../../types/simulacion';

// Barra de modo de la corrida (Figma "Corrida de Simulación" y "· Hasta el colapso"): un header flotante, es decir, una
// tarjeta con margen, bordes redondeados y sombra que ocupa casi todo el ancho, pero en la página y encima del mapa, para
// no taparlo. Una sola línea de 40 px con el regreso al listado, el título y estado, pausar o reanudar, el avance,
// la velocidad y detener. Los dos pares de tiempos (C12–C16) suben a la barra superior, como los relojes de
// Operación (ver RelojesCorrida); sin hueco allí (celular) van en línea debajo de esta franja.
// La velocidad (factor k), pausar y detener se cambian en el servidor y valen para todos los que observan.

const DIA_MS = 24 * 3600 * 1000;
/** La simulación de periodo debe correr en 30–60 min reales (DA-08). */
const VENTANA_EJECUCION_MIN = { minima: 30, maxima: 60 };
/** Rótulos de día como máximo en el eje; con más días se rotula uno de cada varios. */
const ROTULOS_MAXIMOS = 10;

interface EncabezadoCorridaProps {
  escenario: EscenarioSimulacion;
  estado: EstadoCorrida;
  inicio: Date;
  relojSimulado: Date;
  simuladoMs: number;
  diasTotales: number;
  transcurridoRealMs: number;
  factorAceleracion: number;
  marcas: MarcaAvance[];
  /** Detiene la corrida en el servidor; devuelve si lo aceptó. */
  onDetener: () => Promise<boolean>;
  /** Motivo por el que el servidor rechazó detenerla, pausarla o cambiar su velocidad. */
  errorDetener?: string | null;
  /** Vuelve al listado de simulaciones; la corrida sigue en curso en el servidor. */
  onSalir: () => void;
  onVerInforme: () => void;
  /** Sin conexión con el servidor, detener la corrida no tiene efecto: el botón se deshabilita. */
  conectado?: boolean;
  /** Cambia la velocidad k en el servidor; sin él no se muestra el control. */
  onCambiarVelocidad?: (factor: number) => Promise<void>;
  /** Pausa la corrida en curso o reanuda la pausada; sin él no se muestra el botón. */
  onAlternarPausa?: () => Promise<void>;
  /** La barra superior de la app no se ve (pantalla completa): los tiempos van en línea bajo la franja. */
  relojesEnLinea?: boolean;
}

/** Preferencia del navegador: la franja de la corrida plegada. */
const CLAVE_FRANJA_PLEGADA = 'paqtracker.franjaCorridaPlegada';

/** Botones sobre la franja de color: el foco se dibuja en el color del texto de la franja. */
const BOTON_FRANJA = 'focus-visible:outline-sobre-color';
const FILA_DETALLE = 'flex justify-between gap-3';

export const EncabezadoCorrida: React.FC<EncabezadoCorridaProps> = ({
  escenario,
  estado,
  inicio,
  relojSimulado,
  simuladoMs,
  diasTotales,
  transcurridoRealMs,
  factorAceleracion,
  marcas,
  onDetener,
  errorDetener,
  onSalir,
  onVerInforme,
  conectado = true,
  onCambiarVelocidad,
  onAlternarPausa,
  relojesEnLinea = false,
}) => {
  const ranuraDeLaBarra = useContext(ContextoRanuraRelojes);
  const ranuraRelojes = relojesEnLinea ? null : ranuraDeLaBarra;
  const [confirmandoDetener, setConfirmandoDetener] = useState(false);
  const [deteniendo, setDeteniendo] = useState(false);
  const [cambiandoVelocidad, setCambiandoVelocidad] = useState(false);
  const [alternandoPausa, setAlternandoPausa] = useState(false);
  const [detalleAbierto, setDetalleAbierto] = useState(false);
  // La franja se puede plegar para dar más alto al mapa; se recuerda por navegador.
  const [plegada, setPlegada] = useState(() => leerPreferencia(CLAVE_FRANJA_PLEGADA));
  const alternarPlegada = (valor: boolean) => {
    setPlegada(valor);
    guardarPreferencia(CLAVE_FRANJA_PLEGADA, valor);
  };
  const contenedorDetalle = useRef<HTMLSpanElement>(null);
  const colapso = estado === 'COLAPSO';
  const pausada = estado === 'PAUSADA';
  /** En marcha o pausada: el reloj puede seguir, así que se ofrecen velocidad, pausa y detener. */
  const activa = estado === 'EJECUCION' || pausada;
  /** Completada o detenida: la corrida ya no avanza. */
  const terminada = estado === 'COMPLETADA' || estado === 'DETENIDA';
  /** "Hasta el colapso" no tiene una duración fijada de antemano: un % de avance sobre ella no tendría sentido. */
  const sinHorizonteFijo = escenario === 'COLAPSO_LOGISTICO';
  const duracionMs = diasTotales * DIA_MS;
  const fin = new Date(inicio.getTime() + duracionMs);
  const progreso = duracionMs === 0 ? 0 : Math.min(1, simuladoMs / duracionMs);
  const estimadoTotalRealMs = duracionMs / factorAceleracion;
  const restanteRealMs = Math.max(0, (duracionMs - simuladoMs) / factorAceleracion);
  const estimadoMin = estimadoTotalRealMs / 60_000;
  const enVentana = estimadoMin >= VENTANA_EJECUCION_MIN.minima && estimadoMin <= VENTANA_EJECUCION_MIN.maxima;
  const porcentaje = Math.round(progreso * 100);
  // Sin horizonte fijo el día no se acota a los días cargados al inicio: la corrida sigue cargando datos.
  const diaSimulado = Math.floor(simuladoMs / DIA_MS) + 1;
  const dia = sinHorizonteFijo ? diaSimulado : Math.min(diasTotales, diaSimulado);
  const pasoRotulo = Math.max(1, Math.ceil(diasTotales / ROTULOS_MAXIMOS));
  const titulo = colapso ? 'Simulación — colapso' : escenario === 'COLAPSO_LOGISTICO' ? 'Simulación — hasta el colapso' : `Simulación ${diasTotales} días`;
  const estadoCorrida = ESTADO_CORRIDA[estado];
  /** Color del contorno del cursor: el de la franja, para que se vea sobre la pista clara. */
  const contornoCursor = colapso ? 'ring-critical-600' : 'ring-primary-600';
  /** Lo que acompaña al estado cuando la corrida ya terminó. */
  const detalleEstado = colapso
    ? 'simulación finalizada por colapso logístico'
    : estado === 'COMPLETADA'
      ? 'llegó al final del periodo'
      : 'antes de terminar';
  /** Mientras la corrida sigue (en marcha o pausada), quien observa puede cambiar la velocidad. */
  const conVelocidad = activa && onCambiarVelocidad !== undefined;
  const ventana = `${VENTANA_EJECUCION_MIN.minima}–${VENTANA_EJECUCION_MIN.maxima} min`;
  const duracion = `Duración estimada ${formatearCronometro(estimadoTotalRealMs)}${enVentana ? '' : `, fuera de ${ventana}`}`;
  const duracionFueraDeVentana = escenario === 'SIMULACION_PERIODO' && !colapso && !enVentana;
  // El detalle se cierra con Esc y al hacer clic fuera, como cualquier menú emergente.
  useEffect(() => {
    if (!detalleAbierto) return;
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && setDetalleAbierto(false);
    const alPulsar = (e: PointerEvent) => {
      if (!contenedorDetalle.current?.contains(e.target as Node)) setDetalleAbierto(false);
    };
    document.addEventListener('keydown', alTeclear);
    document.addEventListener('pointerdown', alPulsar);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      document.removeEventListener('pointerdown', alPulsar);
    };
  }, [detalleAbierto]);

  // En el hueco sobre el mapa son una tarjeta vertical con la conexión al final del bloque simulado (como en Operación); en línea,
  // una fila con la conexión al final. Se muestra también con la corrida terminada: es el estado real del enlace.
  const relojes = (enLinea: boolean) => (
    <RelojesCorrida
      apilado={!enLinea}
      conexion={!enLinea && <IndicadorConexion conectado={conectado} />}
      colapso={colapso}
      terminada={terminada}
      sinHorizonteFijo={sinHorizonteFijo}
      relojSimulado={relojSimulado}
      simuladoMs={simuladoMs}
      dia={dia}
      diasTotales={diasTotales}
      transcurridoRealMs={transcurridoRealMs}
      restanteRealMs={restanteRealMs}
      enLinea={enLinea}
    />
  );

  const franja = (
      plegada ? (
        // Plegada: una línea delgada que sigue diciendo qué es, en qué estado está y cuánto avanzó.
        <div
          data-franja="modo"
          data-plegada
          className={cn(
            'flex items-center gap-2 text-body-sm text-sobre-color',
            'h-8 rounded-card px-3 shadow-xs max-sm:px-2',
            colapso ? 'bg-critical-600' : 'bg-primary-600',
          )}
        >
          <span className="truncate font-semibold">{titulo}</span>
          <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full bg-sobre-color', estado === 'EJECUCION' && 'motion-safe:animate-pulse')} />
          <span className="shrink-0 font-semibold">{estadoCorrida.texto}</span>
          {!sinHorizonteFijo && <span className="shrink-0 tabular-nums">· {porcentaje} %</span>}
          <button
            type="button"
            onClick={() => alternarPlegada(false)}
            aria-label="Mostrar la barra de la simulación"
            title="Mostrar la barra de la simulación"
            className={cn('ml-auto inline-flex h-6 shrink-0 items-center gap-1 rounded-control px-1.5 hover:bg-sobre-color/15', BOTON_FRANJA)}
          >
            <ChevronDown className="size-3.5" aria-hidden="true" />
            <span className="max-sm:sr-only">Mostrar controles</span>
          </button>
        </div>
      ) : (
      /* Franja de modo: dice que es una simulación y en qué estado está; reúne el avance, la velocidad y las acciones. */
      <div
        data-franja="modo"
        className={cn(
          'flex items-center text-body-sm text-sobre-color',
          'min-h-10 flex-wrap gap-x-2.5 gap-y-1 rounded-card px-3 py-0.5 shadow-xs max-sm:px-2',
          colapso ? 'bg-critical-600' : 'bg-primary-600',
        )}
      >
        {/* Regreso al listado: es navegación, no un control de la corrida (esta sigue en curso para los demás).
            Lleva la caja de los demás botones de la franja: como texto suelto se confundía con el título. */}
        <Boton
          variante="secundario"
          tamano="sm"
          icono={ArrowLeft}
          onClick={onSalir}
          aria-label="Volver al listado de simulaciones"
          title="Volver al listado de simulaciones (la corrida sigue en curso)"
          className={cn('shrink-0 font-semibold', BOTON_FRANJA)}
        >
          <span className="max-lg:sr-only">Simulaciones</span>
        </Boton>
        <h1 className="truncate text-body-sm font-semibold">{titulo}</h1>
        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full bg-sobre-color', estado === 'EJECUCION' && 'motion-safe:animate-pulse')} />
          <span className="font-semibold">{estadoCorrida.texto}</span>
          {!activa && <span className="max-xl:hidden">· {detalleEstado}</span>}
        </span>

        {activa && onAlternarPausa && (
          <Boton
            variante="secundario"
            tamano="sm"
            icono={pausada ? Play : Pause}
            disabled={!conectado || alternandoPausa}
            aria-label={pausada ? 'Reanudar la simulación' : 'Pausar la simulación'}
            title={conectado ? (pausada ? 'Reanudar (vale para todos los que observan)' : 'Pausar (vale para todos los que observan)') : 'Sin conexión con el servidor: espera a reconectar'}
            onClick={async () => {
              setAlternandoPausa(true);
              await onAlternarPausa();
              setAlternandoPausa(false);
            }}
            className={BOTON_FRANJA}
          />
        )}

        {/* Avance de la corrida: la pista lleva los días, las marcas de incidencias y del planificador, y el cursor. */}
        {sinHorizonteFijo ? (
          <>
            <div className="relative h-9 min-w-24 flex-1 basis-40" role="status" aria-label="Avance de la corrida: sin horizonte fijo, corre hasta el colapso">
              <div className="absolute inset-x-0 top-3.5 h-1 rounded-full bg-sobre-color/35" />
              <div
                className={cn(
                  'absolute top-3.5 h-1 rounded-full bg-sobre-color',
                  colapso || terminada ? 'inset-x-0' : 'left-0 w-1/3 motion-safe:animate-pulse',
                )}
              />
            </div>
            <span className="whitespace-nowrap font-semibold tabular-nums max-md:hidden">
              {colapso ? `Colapsó en el día simulado ${dia}` : estado === 'DETENIDA' ? `Detenida en el día simulado ${dia}` : `Día simulado ${dia} · sin horizonte fijo`}
            </span>
          </>
        ) : (
          <>
            <div className="relative h-9 min-w-24 flex-1 basis-40" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje} aria-label="Avance de la corrida">
              <div className="absolute inset-x-0 top-3 h-1 rounded-full bg-sobre-color/35" />
              <div className="absolute left-0 top-3 h-1 rounded-full bg-sobre-color" style={{ width: `${progreso * 100}%` }} />
              {Array.from({ length: diasTotales }, (_, i) => i)
                .filter((i) => i % pasoRotulo === 0)
                .map((i) => (
                  <div key={i} className="absolute top-[11px]" style={{ left: `${(i / diasTotales) * 100}%` }}>
                    <div className="h-1.5 w-px bg-sobre-color/70" />
                    <span className="absolute left-0.5 top-2 text-caption tabular-nums text-sobre-color/90">D{i + 1}</span>
                  </div>
                ))}
              {/* Marcas de incidencias y del planificador ya ocurridas */}
              {marcas
                .filter((m) => m.minuto * 60_000 <= simuladoMs)
                .map((m) => (
                  <span
                    key={m.id}
                    title={m.tipo === 'INCIDENCIA' ? 'Incidencia' : 'Planificador'}
                    className={cn('absolute', m.tipo === 'INCIDENCIA' ? 'top-1 size-1 bg-sobre-color/85' : 'top-0.5 h-1.5 w-px bg-sobre-color/70')}
                    style={{ left: `${Math.min(100, ((m.minuto * 60_000) / duracionMs) * 100)}%` }}
                  />
                ))}
              {/* El cursor no lleva rótulo propio: el día y la hora están en la barra superior y el % a la derecha. */}
              <div className={cn('absolute top-[7px] h-3.5 w-[3px] -translate-x-1/2 rounded-sm bg-sobre-color ring-1', contornoCursor)} style={{ left: `${progreso * 100}%` }} />            </div>
            <span className="min-w-11 whitespace-nowrap text-right font-semibold tabular-nums">
              {porcentaje} %<span className="sr-only"> completado</span>
            </span>
          </>
        )}

        {/* Detalle: lo que no cabe en la franja (periodo, leyenda de marcas, duración estimada y los tiempos que salen de la barra). */}
        <span ref={contenedorDetalle} className="group relative shrink-0">
          <button
            type="button"
            aria-expanded={detalleAbierto}
            aria-haspopup="dialog"
            aria-label={duracionFueraDeVentana ? `Detalle de la corrida: la duración estimada se sale de ${ventana}` : 'Detalle de la corrida'}
            title={duracionFueraDeVentana ? undefined : 'Detalle de la corrida'}
            onClick={() => setDetalleAbierto((abierto) => !abierto)}
            className={cn('grid size-7 place-items-center rounded-full border border-sobre-color/60 hover:bg-sobre-color/15', BOTON_FRANJA)}
          >
            {duracionFueraDeVentana ? <TriangleAlert className="size-3.5" aria-hidden="true" /> : <Info className="size-3.5" aria-hidden="true" />}
          </button>
          {/* El aviso se ve al pasar el mouse o con foco, sin esperar el globo del navegador (el lector ya lo lee en aria-label). */}
          {duracionFueraDeVentana && !detalleAbierto && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-9 z-20 hidden w-60 rounded-control bg-inverso px-2.5 py-1.5 text-body-sm text-sobre-inverso shadow-overlay group-focus-within:block group-hover:block"
            >
              A esta velocidad la corrida dura {duracion}: la simulación de periodo debe durar entre {ventana}.
            </span>
          )}
          {detalleAbierto && (
            <div
              role="dialog"
              aria-label="Detalle de la corrida"
              className="absolute right-0 top-9 z-20 flex w-72 flex-col gap-1.5 rounded-card border border-neutral-200 bg-superficie p-3 text-body-sm text-neutral-900 shadow-overlay"
            >
              <p className={FILA_DETALLE}>
                <span className="text-neutral-600">Periodo</span>
                <span className="tabular-nums">
                  {formatearFechaLarga(inicio, false)} →{' '}
                  {colapso
                    ? `Colapso ${formatearFechaLarga(relojSimulado, false)}`
                    : sinHorizonteFijo
                      ? terminada
                        ? formatearFechaLarga(relojSimulado, false)
                        : 'sin fecha de fin'
                      : formatearFechaLarga(fin, false)}
                </span>
              </p>
              {escenario === 'SIMULACION_PERIODO' && !colapso && (
                <p className={cn(FILA_DETALLE, !enVentana && 'font-semibold')}>
                  <span className="text-neutral-600">Duración</span>
                  <span className="tabular-nums">{duracion}</span>
                </p>
              )}
              {!sinHorizonteFijo && (
                <p className="flex items-center gap-3 text-neutral-600">
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-1 bg-neutral-600" /> Incidencia
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-2 w-px bg-neutral-400" /> Planificador
                  </span>
                </p>
              )}
              {/* Los tiempos que la barra superior deja fuera al estrecharse. */}
              <p className={cn(FILA_DETALLE, 'lg:hidden')}>
                <span className="text-neutral-600">Transcurrido simulado</span>
                <span className="tabular-nums">{formatearDiasHoras(simuladoMs, true)}</span>
              </p>
              <p className={cn(FILA_DETALLE, 'min-[1440px]:hidden')}>
                <span className="text-neutral-600">Transcurrido real</span>
                <span className="tabular-nums">
                  {formatearCronometro(transcurridoRealMs)}
                  {!terminada && !colapso && !sinHorizonteFijo && ` · ~${formatearCronometro(restanteRealMs)} restante`}
                </span>
              </p>
            </div>
          )}
        </span>

        {conVelocidad && (
          <span className="flex shrink-0 items-center whitespace-nowrap max-md:order-last max-md:basis-full max-md:justify-center">
            <SelectorVelocidad
              compacto
              valor={factorAceleracion}
              etiqueta="Velocidad de la simulación, para todos los que observan"
              deshabilitado={!conectado || cambiandoVelocidad}
              onCambiar={async (factor) => {
                setCambiandoVelocidad(true);
                await onCambiarVelocidad?.(factor);
                setCambiandoVelocidad(false);
              }}
            />
          </span>
        )}
        {activa && errorDetener && !confirmandoDetener && (
          <span role="alert" className="font-semibold max-md:order-last max-md:basis-full">
            {errorDetener}
          </span>
        )}
        {activa ? (
          // Detener va solo y al extremo: es irreversible y afecta a todos, por eso pasa por una confirmación.
          <Boton
            variante="peligro-secundario"
            tamano="sm"
            icono={Square}
            onClick={() => setConfirmandoDetener(true)}
            disabled={!conectado}
            aria-label="Detener simulación"
            title={conectado ? 'Detener simulación' : 'Sin conexión con el servidor: espera a reconectar'}
            className={BOTON_FRANJA}
          >
            <span className="max-sm:sr-only">Detener</span>
          </Boton>
        ) : (
          <Boton variante="secundario" tamano="sm" icono={FileText} onClick={onVerInforme} aria-label="Ver informe de la corrida" title="Ver informe de la corrida" className={cn('font-semibold', BOTON_FRANJA)}>
            <span className="max-sm:sr-only">Ver informe</span>
          </Boton>
        )}
        <button
          type="button"
          onClick={() => alternarPlegada(true)}
          aria-label="Ocultar la barra de la simulación"
          title="Ocultar la barra (más espacio para el mapa)"
          className={cn('grid size-7 shrink-0 place-items-center rounded-control hover:bg-sobre-color/15', BOTON_FRANJA)}
        >
          <ChevronUp className="size-3.5" aria-hidden="true" />
        </button>
      </div>
      )
  );

  return (
    <div className="shrink-0 px-3 pt-3 max-sm:px-2 max-sm:pt-2">
      {franja}

      {/* Tiempos (C12–C16) y conexión: flotan en la fila de arriba del mapa; sin hueco allí, en línea debajo de la barra. */}
      {ranuraRelojes ? (
        createPortal(
          <TarjetaTiempos
            resumen={
              <>
                <Clock aria-hidden="true" className="size-3.5 shrink-0 text-primary-600" />
                {formatearFechaLarga(relojSimulado)}
                <IndicadorConexion conectado={conectado} compacto />
              </>
            }
          >
            {relojes(false)}
          </TarjetaTiempos>,
          ranuraRelojes,
        )
      ) : (
        <div data-tiempos="en-linea" className="flex flex-wrap items-center gap-2 px-1 pt-2">
          {relojes(true)}
          <IndicadorConexion conectado={conectado} />
        </div>
      )}

      <DialogoConfirmacion
        abierto={confirmandoDetener}
        titulo="¿Detener la simulación?"
        descripcion={
          <>
            <p>La corrida se detendrá para todas las personas que la están viendo y no se podrá reanudar.</p>
            <p>El informe conservará los resultados hasta este momento.</p>
          </>
        }
        textoConfirmar="Detener simulación"
        textoEnCurso="Deteniendo…"
        enCurso={deteniendo}
        error={errorDetener}
        onCancelar={() => setConfirmandoDetener(false)}
        onConfirmar={async () => {
          setDeteniendo(true);
          const detenida = await onDetener();
          setDeteniendo(false);
          if (detenida) setConfirmandoDetener(false);
        }}
      />
    </div>
  );
};
