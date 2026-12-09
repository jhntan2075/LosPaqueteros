import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronDown, ChevronsLeft, ChevronsRight, Clock, ChevronUp, FileText, Info, Pause, Play, Square, TriangleAlert } from 'lucide-react';
import { VELOCIDADES } from '../../config/velocidad';
import { guardarPreferencia } from '../../lib/preferencias';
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

// Controles de la corrida (Figma "Corrida de Simulación" y "· Hasta el colapso"): el regreso al listado, el título y
// el estado, pausar o reanudar, el avance, la velocidad y detener. Dos disposiciones:
//  · columna (desde 640 px): una tarjeta vertical a la izquierda del mapa, a todo el alto, para que el mapa gane la
//    altura que antes ocupaba la franja de arriba. Lleva también los dos pares de tiempos (C12–C16), así el mapa
//    queda despejado. Se pliega a un riel angosto; plegada, los tiempos vuelven a flotar sobre el mapa.
//  · franja (celular): una línea sobre el mapa, plegable; los tiempos van en línea debajo de ella.
// La velocidad (factor k), pausar y detener se cambian en el servidor y valen para todos los que observan.

const DIA_MS = 24 * 3600 * 1000;
/** La simulación de periodo debe correr en 30–60 min reales (DA-08). */
const VENTANA_EJECUCION_MIN = { minima: 30, maxima: 60 };
/** Rótulos de día como máximo en el eje; con más días se rotula uno de cada varios. */
const ROTULOS_MAXIMOS = 10;
/** En la columna el eje mide unos 210 px: caben menos rótulos. */
const ROTULOS_MAXIMOS_COLUMNA = 7;

export type DisposicionCorrida = 'franja' | 'columna';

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
  /** Franja: sin hueco sobre el mapa (pantalla completa), los tiempos van en línea bajo la franja. */
  relojesEnLinea?: boolean;
  /** Columna a la izquierda del mapa (escritorio y tableta) o franja arriba (celular, por defecto). */
  disposicion?: DisposicionCorrida;
  /** Columna: si arranca plegada cuando el navegador no recuerda nada (tableta). */
  plegadaPorDefecto?: boolean;
}

/** Preferencia del navegador: la franja (o columna) de la corrida plegada. */
const CLAVE_FRANJA_PLEGADA = 'paqtracker.franjaCorridaPlegada';

/** Preferencia del navegador: el detalle de la corrida abierto en la columna. */
const CLAVE_DETALLE_ABIERTO = 'paqtracker.detalleCorridaAbierto';
/** Alto de ventana (px) desde el que la columna tiene lugar para el detalle abierto sin desplazarse. */
const ALTO_DETALLE_ABIERTO_PX = 760;

const leerBooleano = (clave: string, porDefecto: boolean) => {
  try {
    const guardada = localStorage.getItem(clave);
    if (guardada !== null) return guardada === '1';
  } catch {
    // Sin almacenamiento: vale la disposición por defecto.
  }
  return porDefecto;
};

/** Bloque de la columna: título en versalitas y una línea suave arriba que lo separa del anterior. */
const BloqueColumna: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <section aria-label={titulo} className="flex flex-col gap-1.5 border-t border-sobre-color/20 py-3">
    <span className="text-overline uppercase text-sobre-color/90">{titulo}</span>
    {children}
  </section>
);

/** Texto de un botón: siempre visible, oculto (solo ícono, con nombre accesible) o oculto en pantallas angostas. */
type TextoBoton = 'visible' | 'oculto' | 'adaptable';
const claseTexto = (texto: TextoBoton, angosta: string) => (texto === 'visible' ? undefined : texto === 'oculto' ? 'sr-only' : angosta);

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
  disposicion = 'franja',
  plegadaPorDefecto = false,
}) => {
  const columna = disposicion === 'columna';
  const ranuraDeLaBarra = useContext(ContextoRanuraRelojes);
  // En la columna el hueco sobre el mapa está dentro del módulo, así que sirve también en pantalla completa.
  const ranuraRelojes = relojesEnLinea && !columna ? null : ranuraDeLaBarra;
  const [confirmandoDetener, setConfirmandoDetener] = useState(false);
  const [deteniendo, setDeteniendo] = useState(false);
  const [cambiandoVelocidad, setCambiandoVelocidad] = useState(false);
  const [alternandoPausa, setAlternandoPausa] = useState(false);
  // En la columna sobra alto: el detalle arranca abierto si cabe, y se recuerda si la persona lo pliega.
  const [detalleAbierto, setDetalleAbierto] = useState(
    () => columna && leerBooleano(CLAVE_DETALLE_ABIERTO, typeof window !== 'undefined' && window.innerHeight >= ALTO_DETALLE_ABIERTO_PX),
  );
  // Se puede plegar para dar más espacio al mapa; se recuerda por navegador.
  const [plegada, setPlegada] = useState(() => leerBooleano(CLAVE_FRANJA_PLEGADA, columna && plegadaPorDefecto));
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
  const pasoRotulo = Math.max(1, Math.ceil(diasTotales / (columna ? ROTULOS_MAXIMOS_COLUMNA : ROTULOS_MAXIMOS)));
  const titulo = colapso ? 'Simulación — colapso' : escenario === 'COLAPSO_LOGISTICO' ? 'Simulación — hasta el colapso' : `Simulación ${diasTotales} días`;
  const estadoCorrida = ESTADO_CORRIDA[estado];
  /** Color del contorno del cursor: el de la franja, para que se vea sobre la pista clara. */
  const contornoCursor = colapso ? 'ring-critical-600' : 'ring-primary-600';
  const fondo = colapso ? 'bg-critical-600' : 'bg-primary-600';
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
  // El detalle (emergente en la franja) se cierra con Esc y al hacer clic fuera, como cualquier menú emergente.
  useEffect(() => {
    if (!detalleAbierto || columna) return;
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
  }, [detalleAbierto, columna]);

  // En el hueco sobre el mapa (o en la columna) son una tarjeta vertical con la conexión al final del bloque simulado,
  // como en Operación; en línea, una fila con la conexión al final. Se muestra también con la corrida terminada: es el
  // estado real del enlace.
  const relojes = (enLinea: boolean, className?: string) => (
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
      className={className}
    />
  );

  // --- Piezas comunes a las dos disposiciones ---

  const puntoEstado = <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full bg-sobre-color', estado === 'EJECUCION' && 'motion-safe:animate-pulse')} />;

  const botonPausa = (conTexto = false) => activa && onAlternarPausa && (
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
    >
      {conTexto ? (pausada ? 'Reanudar' : 'Pausar') : undefined}
    </Boton>
  );

  // Avance de la corrida: la pista lleva los días, las marcas de incidencias y del planificador, y el cursor.
  const pista = (className: string) =>
    sinHorizonteFijo ? (
      <div className={cn('relative h-9', className)} role="status" aria-label="Avance de la corrida: sin horizonte fijo, corre hasta el colapso">
        <div className="absolute inset-x-0 top-3.5 h-1 rounded-full bg-sobre-color/35" />
        <div className={cn('absolute top-3.5 h-1 rounded-full bg-sobre-color', colapso || terminada ? 'inset-x-0' : 'left-0 w-1/3 motion-safe:animate-pulse')} />
      </div>
    ) : (
      <div className={cn('relative h-9', className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje} aria-label="Avance de la corrida">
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
        {/* El cursor no lleva rótulo propio: el día y la hora están en los relojes y el % al lado. */}
        <div className={cn('absolute top-[7px] h-3.5 w-[3px] -translate-x-1/2 rounded-sm bg-sobre-color ring-1', contornoCursor)} style={{ left: `${progreso * 100}%` }} />
      </div>
    );

  const textoSinHorizonte = colapso ? `Colapsó en el día simulado ${dia}` : estado === 'DETENIDA' ? `Detenida en el día simulado ${dia}` : `Día simulado ${dia} · sin horizonte fijo`;

  const filasDetalle = (
    <>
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
    </>
  );

  const velocidad = (className?: string, compacto = true) =>
    conVelocidad && (
      <SelectorVelocidad
        compacto={compacto}
        valor={factorAceleracion}
        etiqueta="Velocidad de la simulación, para todos los que observan"
        deshabilitado={!conectado || cambiandoVelocidad}
        className={className}
        onCambiar={async (factor) => {
          setCambiandoVelocidad(true);
          await onCambiarVelocidad?.(factor);
          setCambiandoVelocidad(false);
        }}
      />
    );

  const errorAccion = (className: string) =>
    activa &&
    errorDetener &&
    !confirmandoDetener && (
      <span role="alert" className={cn('font-semibold', className)}>
        {errorDetener}
      </span>
    );

  /** Detener (irreversible y para todos: pasa por una confirmación) o, terminada, ver el informe. */
  const accionFinal = (texto: TextoBoton, className?: string) =>
    activa ? (
      <Boton
        variante="peligro-secundario"
        tamano="sm"
        icono={Square}
        onClick={() => setConfirmandoDetener(true)}
        disabled={!conectado}
        aria-label="Detener simulación"
        title={conectado ? 'Detener simulación' : 'Sin conexión con el servidor: espera a reconectar'}
        className={cn(BOTON_FRANJA, className)}
      >
        <span className={claseTexto(texto, 'max-sm:sr-only')}>Detener</span>
      </Boton>
    ) : (
      <Boton
        variante="secundario"
        tamano="sm"
        icono={FileText}
        onClick={onVerInforme}
        aria-label="Ver informe de la corrida"
        title="Ver informe de la corrida"
        className={cn('font-semibold', BOTON_FRANJA, className)}
      >
        <span className={claseTexto(texto, 'max-sm:sr-only')}>Ver informe</span>
      </Boton>
    );

  const botonVolver = (texto: TextoBoton, className?: string) => (
    // Regreso al listado: es navegación, no un control de la corrida (esta sigue en curso para los demás).
    <Boton
      variante="secundario"
      tamano="sm"
      icono={ArrowLeft}
      onClick={onSalir}
      aria-label="Volver al listado de simulaciones"
      title="Volver al listado de simulaciones (la corrida sigue en curso)"
      className={cn('shrink-0 font-semibold', BOTON_FRANJA, className)}
    >
      <span className={claseTexto(texto, 'max-lg:sr-only')}>Simulaciones</span>
    </Boton>
  );

  // Tiempos en el hueco sobre el mapa: tarjeta plegable a una píldora.
  const relojesSobreElMapa = (ranura: HTMLElement) =>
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
      ranura,
    );

  const dialogoDetener = (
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
  );

  // --- Columna a la izquierda del mapa ---
  if (columna) {
    const ritmo = VELOCIDADES.find((v) => v.factor === factorAceleracion)?.ritmo;
    return (
      <div className="flex h-full shrink-0 py-3 pl-3">
        {plegada ? (
          // Riel: lo esencial en 56 px (estado, avance, pausa y detener); los tiempos vuelven a flotar sobre el mapa.
          <section
            data-franja="modo"
            data-disposicion="columna"
            data-plegada
            aria-label="Controles de la simulación"
            className={cn('flex w-14 flex-col items-center gap-2 overflow-y-auto rounded-card py-2 text-body-sm text-sobre-color shadow-xs', fondo)}
          >
            <button
              type="button"
              onClick={() => alternarPlegada(false)}
              aria-label="Mostrar la barra de la simulación"
              title="Mostrar la barra de la simulación"
              className={cn('grid size-8 shrink-0 place-items-center rounded-control hover:bg-sobre-color/15', BOTON_FRANJA)}
            >
              <ChevronsRight className="size-4" aria-hidden="true" />
            </button>
            {botonVolver('oculto')}
            <span className="flex flex-col items-center gap-1" title={`${titulo} · ${estadoCorrida.texto}`}>
              {puntoEstado}
              <span className="sr-only">
                {titulo}: {estadoCorrida.texto}
              </span>
            </span>
            {botonPausa()}
            {!sinHorizonteFijo && (
              <>
                {/* Avance vertical: se llena de arriba hacia abajo, como el tiempo en la columna. */}
                <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje} aria-label="Avance de la corrida" className="relative h-20 w-1.5 rounded-full bg-sobre-color/35">
                  <div className="absolute inset-x-0 top-0 rounded-full bg-sobre-color" style={{ height: `${progreso * 100}%` }} />
                </div>
                <span className="font-semibold tabular-nums">{porcentaje} %</span>
              </>
            )}
            <span className="mt-auto" />
            {accionFinal('oculto')}
          </section>
        ) : (
          <section
            data-franja="modo"
            data-disposicion="columna"
            aria-label="Controles de la simulación"
            className={cn('flex w-60 flex-col overflow-y-auto rounded-card p-3 text-body-sm text-sobre-color shadow-xs', fondo)}
          >
            <div className="mb-3 flex items-center gap-2">
              {botonVolver('visible')}
              <button
                type="button"
                onClick={() => alternarPlegada(true)}
                aria-label="Ocultar la barra de la simulación"
                title="Plegar (más espacio para el mapa)"
                className={cn('ml-auto grid size-7 shrink-0 place-items-center rounded-control hover:bg-sobre-color/15', BOTON_FRANJA)}
              >
                <ChevronsLeft className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col gap-1 pb-3">
              <h1 className="text-title-sm font-semibold">{titulo}</h1>
              <span className="flex items-center gap-1.5">
                {puntoEstado}
                <span className="font-semibold">{estadoCorrida.texto}</span>
              </span>
              {!activa && <span className="text-sobre-color/90">{detalleEstado}</span>}
            </div>

            {/* Bloques con título y separados por una línea: avance, velocidad, tiempo y detalle. */}
            <BloqueColumna titulo="Avance">
              {sinHorizonteFijo ? (
                <>
                  <div className="flex items-center gap-2">
                    {botonPausa(true)}
                    <span className="text-kpi font-semibold tabular-nums">Día {dia}</span>
                  </div>
                  <span className="text-sobre-color/90">
                    {colapso ? 'Colapsó en este día simulado' : estado === 'DETENIDA' ? 'Detenida en este día simulado' : 'Sin horizonte fijo · corre hasta el colapso'}
                  </span>
                  {/* No es un avance: una franja recorre la pista mientras corre (quieta con movimiento reducido). */}
                  {!colapso && !terminada && (
                    <div role="status" aria-label="Avance de la corrida: sin horizonte fijo, corre hasta el colapso" className="relative mt-1 h-1 overflow-hidden rounded-full bg-sobre-color/35">
                      <div className={cn('absolute inset-y-0 left-0 w-1/3 rounded-full bg-sobre-color/85', !pausada && 'motion-safe:animate-deslizar')} />
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    {botonPausa(true)}
                    <span className="ml-auto text-kpi font-semibold tabular-nums">
                      {porcentaje} %<span className="sr-only"> completado</span>
                    </span>
                  </div>
                  {pista('w-full')}
                </>
              )}
            </BloqueColumna>

            {conVelocidad && (
              <BloqueColumna titulo="Velocidad">
                {velocidad('grid w-full grid-cols-2 [&>button]:w-full', false)}
                {ritmo && <span className="text-sobre-color/90">{ritmo} · aplica a todos los que la ven</span>}
              </BloqueColumna>
            )}

            {/* Los tiempos (C12–C16) dentro de la columna: el mapa queda despejado. */}
            <BloqueColumna titulo="Tiempo">
              <div className="text-neutral-900">{relojes(false, 'w-full shadow-none')}</div>
            </BloqueColumna>

            <div className="border-t border-sobre-color/20 py-3">
              <button
                type="button"
                aria-expanded={detalleAbierto}
                aria-label={duracionFueraDeVentana ? `Detalle de la corrida: la duración estimada se sale de ${ventana}` : 'Detalle de la corrida'}
                onClick={() => {
                  setDetalleAbierto(!detalleAbierto);
                  guardarPreferencia(CLAVE_DETALLE_ABIERTO, !detalleAbierto);
                }}
                className={cn('flex w-full items-center gap-1.5 rounded-control py-1 text-left text-overline uppercase hover:underline', BOTON_FRANJA)}
              >
                {duracionFueraDeVentana ? <TriangleAlert className="size-3.5" aria-hidden="true" /> : <Info className="size-3.5" aria-hidden="true" />}
                Detalle de la corrida
                {detalleAbierto ? <ChevronUp className="ml-auto size-3.5" aria-hidden="true" /> : <ChevronDown className="ml-auto size-3.5" aria-hidden="true" />}
              </button>
              {detalleAbierto && (
                <div className="mt-1.5 flex flex-col gap-1.5 rounded-card bg-superficie p-3 text-body-sm text-neutral-900 [&_p]:flex-wrap">{filasDetalle}</div>
              )}
            </div>

            <div className="mt-auto flex flex-col gap-2 border-t border-sobre-color/20 pt-3">
              {errorAccion('')}
              {accionFinal('visible', 'w-full')}
            </div>
          </section>
        )}

        {plegada && ranuraRelojes && relojesSobreElMapa(ranuraRelojes)}
        {dialogoDetener}
      </div>
    );
  }

  // --- Franja arriba del mapa (celular) ---
  const franja = plegada ? (
    // Plegada: una línea delgada que sigue diciendo qué es, en qué estado está y cuánto avanzó.
    <div data-franja="modo" data-plegada className={cn('flex items-center gap-2 text-body-sm text-sobre-color', 'h-8 rounded-card px-3 shadow-xs max-sm:px-2', fondo)}>
      <span className="truncate font-semibold">{titulo}</span>
      {puntoEstado}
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
    <div data-franja="modo" className={cn('flex items-center text-body-sm text-sobre-color', 'min-h-10 flex-wrap gap-x-2.5 gap-y-1 rounded-card px-3 py-0.5 shadow-xs max-sm:px-2', fondo)}>
      {botonVolver('adaptable')}
      <h1 className="truncate text-body-sm font-semibold">{titulo}</h1>
      <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        {puntoEstado}
        <span className="font-semibold">{estadoCorrida.texto}</span>
        {!activa && <span className="max-xl:hidden">· {detalleEstado}</span>}
      </span>

      {botonPausa()}

      {pista('min-w-24 flex-1 basis-40')}
      {sinHorizonteFijo ? (
        <span className="whitespace-nowrap font-semibold tabular-nums max-md:hidden">{textoSinHorizonte}</span>
      ) : (
        <span className="min-w-11 whitespace-nowrap text-right font-semibold tabular-nums">
          {porcentaje} %<span className="sr-only"> completado</span>
        </span>
      )}

      {/* Detalle: lo que no cabe en la franja (periodo, leyenda de marcas, duración estimada y los tiempos que salen). */}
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
            {filasDetalle}
            {/* Los tiempos que la franja deja fuera al estrecharse. */}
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

      {conVelocidad && <span className="flex shrink-0 items-center whitespace-nowrap max-md:order-last max-md:basis-full max-md:justify-center">{velocidad()}</span>}
      {errorAccion('max-md:order-last max-md:basis-full')}
      {accionFinal('adaptable')}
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
  );

  return (
    <div className="shrink-0 px-3 pt-3 max-sm:px-2 max-sm:pt-2">
      {franja}

      {/* Tiempos (C12–C16) y conexión: flotan en la fila de arriba del mapa; sin hueco allí, en línea debajo de la barra. */}
      {ranuraRelojes ? (
        relojesSobreElMapa(ranuraRelojes)
      ) : (
        <div data-tiempos="en-linea" className="flex flex-wrap items-center gap-2 px-1 pt-2">
          {relojes(true)}
          <IndicadorConexion conectado={conectado} />
        </div>
      )}

      {dialogoDetener}
    </div>
  );
};
