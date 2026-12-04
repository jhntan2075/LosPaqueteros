import React, { useCallback, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Minus, Play } from 'lucide-react';
import { UNIDADES } from '../../config/dominio';
import { VELOCIDAD_POR_DEFECTO, VELOCIDADES, minutosReales } from '../../config/velocidad';
import { crearEIniciarSimulacion, mensajeDeError } from '../../hooks/useEjecuciones';
import { cn } from '../../lib/clases';
import { formatearFechaLarga, formatearMiles } from '../../lib/formato';
import { ARCHIVO_POR_MES, NOMBRE_REGISTRO, mesDeArchivo, subirArchivo } from '../../services/servicioArchivos';
import type { ComposicionFlotaApi, EjecucionApi } from '../../types/api';
import { IndicadorRadio } from '../layout/IndicadorRadio';
import { SelectorVelocidad } from './SelectorVelocidad';
import { Aviso, Boton, Campo, EncabezadoPagina, Entrada, FilaDato } from '../ui';
import type { ArchivoCargado, EscenarioSimulacion, TipoArchivo } from '../../types/simulacion';
import { SeccionConfiguracion } from './SeccionConfiguracion';
import { SeccionSemaforos, type EstadoSemaforos } from './SeccionSemaforos';

// Nueva simulación (Figma "Configuración de escenario · vacío / completado"). Crea una simulación en
// paqtracker-api con su escenario, periodo, datos, flota, velocidad y semáforos. Es una página de formulario:
// las simulaciones que ya existen se abren desde la lista (ListaSimulaciones), no desde aquí.

const DIAS_PERIODO = 5;

const ESCENARIOS: { valor: EscenarioSimulacion; titulo: string; descripcion: string }[] = [
  { valor: 'SIMULACION_PERIODO', titulo: 'Simulación 5 días', descripcion: 'Comprime 5 días de operación; la duración depende de la velocidad.' },
  { valor: 'COLAPSO_LOGISTICO', titulo: 'Hasta el colapso', descripcion: 'Corre hasta el primer pedido imposible de entregar en plazo.' },
];

// Qué es cada archivo, dicho en palabras del operador. El nombre del archivo queda en la etiqueta porque es lo que
// el usuario busca en su carpeta; la ayuda va aparte, bajo la etiqueta, y dice si es obligatorio y para qué sirve.
const ARCHIVOS: { tipo: TipoArchivo; etiqueta: string; ayuda: string }[] = [
  { tipo: 'pedidos', etiqueta: 'Pedidos (ventas.AAAAMM.txt)', ayuda: 'Obligatorio · los pedidos a entregar. Un archivo por mes; puedes elegir varios a la vez.' },
  { tipo: 'bloqueos', etiqueta: 'Bloqueos (bloqueo.AAMM.txt)', ayuda: 'Opcional · tramos de calle cerrados durante el periodo.' },
  {
    tipo: 'mantenimiento',
    etiqueta: 'Mantenimiento (mant.preventivo*.txt)',
    ayuda: 'Opcional · días en que una unidad no está disponible.',
  },
];

const FLOTA = [
  { clave: 'autos', etiqueta: 'Autos' },
  { clave: 'motos', etiqueta: 'Motos' },
  { clave: 'bicicletas', etiqueta: 'Bicicletas' },
] as const;

const VACIO_POR_TIPO: Record<TipoArchivo, string> = {
  pedidos: 'Aún no subes ningún archivo',
  bloqueos: 'Sin archivo, no habrá bloqueos',
  mantenimiento: 'Sin archivo, no habrá mantenimientos',
};

/** "mes 202603" o "meses 202603, 202604", para los avisos. */
const textoMeses = (meses: string[]) => (meses.length === 1 ? `mes ${meses[0]}` : `meses ${meses.join(', ')}`);

const FilaArchivo: React.FC<{ tipo: TipoArchivo; archivo: ArchivoCargado }> = ({ tipo, archivo }) => {
  const nombres = NOMBRE_REGISTRO[tipo];
  return (
    <div className="flex min-h-8 w-full flex-wrap items-center gap-x-2.5 rounded-control border border-neutral-300 bg-superficie px-2.5 py-1 text-body-sm">
      <span className="min-w-0 truncate tabular-nums text-neutral-900">"{archivo.nombre}"</span>
      <span className="ml-auto whitespace-nowrap tabular-nums text-neutral-600">
        {formatearMiles(archivo.registros)} {archivo.registros === 1 ? nombres.singular : nombres.plural} · {archivo.mes}
      </span>
    </div>
  );
};

const RanuraArchivo: React.FC<{
  tipo: TipoArchivo;
  etiqueta: string;
  ayuda: string;
  archivos: ArchivoCargado[];
  rechazado?: ArchivoCargado;
  subiendo: boolean;
  onCargar: (archivos: File[]) => void;
  onQuitar: () => void;
}> = ({ tipo, etiqueta, ayuda, archivos, rechazado, subiendo, onCargar, onQuitar }) => {
  const entrada = useRef<HTMLInputElement>(null);
  const id = `archivo-${tipo}`;
  const hayArchivos = archivos.length > 0;
  const porMes = ARCHIVO_POR_MES[tipo];
  return (
    <div className="flex flex-col gap-2">
      {/* Etiqueta y ayuda van juntas; el espacio mayor las separa de lo que se sube. */}
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="text-body-sm font-medium text-neutral-700">
          {etiqueta}
        </label>
        <p id={`${id}-ayuda`} className="text-caption text-neutral-600">
          {ayuda}
        </p>
      </div>
      {archivos.map((archivo) => (
        <FilaArchivo key={`${archivo.nombre}-${archivo.mes}`} tipo={tipo} archivo={archivo} />
      ))}
      <div className="flex min-h-8 w-full flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-control border border-dashed border-neutral-400 bg-neutral-50 py-0.5 pl-2.5 pr-0.5 text-body-sm">
        <span className="min-w-0 flex-1 tabular-nums text-neutral-600">
          {subiendo
            ? 'Revisando el archivo…'
            : hayArchivos
              ? `Puedes agregar otros ${porMes ? 'meses' : 'archivos'}`
              : VACIO_POR_TIPO[tipo]}
        </span>
        {hayArchivos && (
          <Boton variante="fantasma" tamano="sm" disabled={subiendo} onClick={onQuitar} className="text-neutral-600">
            Quitar
          </Boton>
        )}
        <Boton
          variante="fantasma"
          tamano="sm"
          disabled={subiendo}
          onClick={() => entrada.current?.click()}
          className="text-primary-600 hover:text-primary-700"
        >
          {hayArchivos ? (porMes ? 'Agregar mes' : 'Agregar archivo') : 'Elegir archivos'}
        </Boton>
        <input
          ref={entrada}
          id={id}
          aria-describedby={`${id}-ayuda`}
          type="file"
          accept=".txt"
          multiple
          className="sr-only"
          onChange={(evento) => {
            const elegidos = Array.from(evento.target.files ?? []);
            if (elegidos.length > 0) onCargar(elegidos);
            evento.target.value = '';
          }}
        />
      </div>
      {rechazado && rechazado.lineasInvalidas.length > 0 && (
        <Aviso tono="critical" compacto role="alert">
          "{rechazado.nombre}": {rechazado.lineasInvalidas.length}{' '}
          {rechazado.lineasInvalidas.length === 1 ? 'línea no respeta' : 'líneas no respetan'} el formato (
          {rechazado.lineasInvalidas.length === 1 ? 'línea' : 'líneas'} {rechazado.lineasInvalidas.slice(0, 5).join(', ')}
          {rechazado.lineasInvalidas.length > 5 ? '…' : ''}). No se subió el archivo: corrige esas líneas y vuélvelo a subir.
        </Aviso>
      )}
      {hayArchivos && (
        <Aviso tono="ok" compacto>
          {porMes
            ? `Guardado para esta simulación (${textoMeses(archivos.map((a) => a.mes))}).`
            : `Guardado para esta simulación (${archivos.length} ${archivos.length === 1 ? 'archivo' : 'archivos'}).`}
        </Aviso>
      )}
    </div>
  );
};

interface ConfiguracionEscenarioProps {
  onAbrir: (ejecucion: EjecucionApi) => void;
  /** Vuelve a la lista de simulaciones; sin él, el formulario no muestra el enlace de regreso. */
  onVolver?: () => void;
  /** Simulación de la que se parte ("Duplicar configuración"): trae escenario, inicio, flota, velocidad y semáforos. */
  base?: EjecucionApi | null;
}

type EstadoPreparacion = 'ok' | 'pendiente' | 'aviso' | 'opcional' | 'error';

const ICONO_PREPARACION = {
  ok: { icono: CheckCircle2, clase: 'text-ok-600', texto: 'Listo' },
  pendiente: { icono: Minus, clase: 'text-neutral-500', texto: 'Falta' },
  aviso: { icono: AlertTriangle, clase: 'text-warn-700', texto: 'Revisar' },
  opcional: { icono: Minus, clase: 'text-neutral-500', texto: 'Opcional' },
  error: { icono: AlertTriangle, clase: 'text-critical-600', texto: 'Con errores' },
} as const;

interface ItemPreparacion {
  id: string;
  etiqueta: string;
  valor: string;
  estado: EstadoPreparacion;
  /** Por qué conviene mirar el elemento (se lee al pasar el cursor). */
  ayuda?: string;
}

/** Lleva el foco a la sección elegida: la lista de preparación es también un índice del formulario. */
const irASeccion = (id: string) => {
  const seccion = document.getElementById(id);
  seccion?.scrollIntoView?.({ block: 'start' });
  seccion?.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled])')?.focus({ preventScroll: true });
};

const velocidadDe = (base: EjecucionApi | null | undefined) => {
  const factor = base?.parametros?.factorAceleracionK;
  return VELOCIDADES.some((v) => v.factor === factor) ? (factor as number) : VELOCIDAD_POR_DEFECTO;
};

export const ConfiguracionEscenario: React.FC<ConfiguracionEscenarioProps> = ({ onAbrir, onVolver, base = null }) => {
  const [escenario, setEscenario] = useState<EscenarioSimulacion>(base?.tipoEscenario === 'COLAPSO_LOGISTICO' ? 'COLAPSO_LOGISTICO' : 'SIMULACION_PERIODO');
  const [fecha, setFecha] = useState(base?.fechaInicio ?? '');
  const [hora, setHora] = useState(base?.horaInicio ? base.horaInicio.slice(0, 5) : '00:00');
  // Archivos guardados por tipo, uno por mes; todos los de un tipo comparten el lote del primero.
  const [archivos, setArchivos] = useState<Record<TipoArchivo, ArchivoCargado[]>>({ pedidos: [], bloqueos: [], mantenimiento: [] });
  // Último archivo rechazado por líneas inválidas: impide ejecutar hasta subir uno válido o quitarlo.
  const [rechazados, setRechazados] = useState<Partial<Record<TipoArchivo, ArchivoCargado>>>({});
  const [subiendo, setSubiendo] = useState<TipoArchivo | null>(null);
  // Texto de cada entrada tal como se escribe (sin ceros a la izquierda): un input numérico controlado
  // con valor 0 mostraba "01" al teclear 1, porque el número no cambiaba de 1 a 1 y React no lo reescribía.
  const [textoFlota, setTextoFlota] = useState<Record<keyof ComposicionFlotaApi, string>>({
    autos: String(base?.flota.autos ?? UNIDADES.AUTO.cantidad),
    motos: String(base?.flota.motos ?? UNIDADES.MOTO.cantidad),
    bicicletas: String(base?.flota.bicicletas ?? UNIDADES.BICICLETA.cantidad),
  });
  const flota: ComposicionFlotaApi = {
    autos: Number(textoFlota.autos) || 0,
    motos: Number(textoFlota.motos) || 0,
    bicicletas: Number(textoFlota.bicicletas) || 0,
  };
  const [velocidad, setVelocidad] = useState(() => velocidadDe(base));
  const opcionVelocidad = VELOCIDADES.find((v) => v.factor === velocidad) ?? VELOCIDADES[0];
  const [semaforos, setSemaforos] = useState<EstadoSemaforos>({ rangos: null, valido: true, personalizados: false });
  const alCambiarSemaforos = useCallback((estado: EstadoSemaforos) => setSemaforos(estado), []);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inicio = fecha && hora ? new Date(`${fecha}T${hora}`) : null;
  const inicioValido = inicio !== null && !Number.isNaN(inicio.getTime());
  const totalFlota = flota.autos + flota.motos + flota.bicicletas;
  const flotaValida = totalFlota > 0;
  const archivosValidos = Object.values(rechazados).every((rechazado) => rechazado === undefined);
  const listo = inicioValido && flotaValida && archivosValidos && semaforos.valido && subiendo === null && !enviando;

  const faltantes = [
    !inicioValido && 'la fecha de inicio',
    !flotaValida && 'una flota de al menos 1 unidad',
    !archivosValidos && 'archivos sin errores',
    !semaforos.valido && 'rangos del semáforo completos y en orden',
  ].filter(Boolean) as string[];

  /** Mes de cada archivo elegido, o un mensaje de error si falta alguno o se repite. */
  const mesesElegidos = (tipo: TipoArchivo, elegidos: File[]): { archivo: File; mes: string }[] | string => {
    // El mantenimiento trae la fecha en cada línea: cada archivo se distingue por su nombre.
    if (!ARCHIVO_POR_MES[tipo]) {
      const nombres = new Set(archivos[tipo].map((a) => a.nombre));
      const ordenados = [...elegidos].sort((a, b) => a.name.localeCompare(b.name));
      const repetido = ordenados.find((archivo) => nombres.has(archivo.name));
      if (repetido) return `Ya subiste "${repetido.name}" para esta simulación.`;
      return ordenados.map((archivo) => ({ archivo, mes: '' }));
    }
    // Solo un archivo suelto, sin otros meses cargados, puede tomar el mes de la fecha de inicio.
    const respaldo = elegidos.length === 1 && archivos[tipo].length === 0 && fecha ? fecha.slice(0, 7).replace('-', '') : null;
    const conMes: { archivo: File; mes: string }[] = [];
    const vistos = new Set(archivos[tipo].map((a) => a.mes));
    for (const archivo of [...elegidos].sort((a, b) => a.name.localeCompare(b.name))) {
      const mes = mesDeArchivo(archivo.name, respaldo);
      if (!mes) {
        const ejemplo = tipo === 'pedidos' ? 'ventas.202603.txt' : 'bloqueo.2603.txt';
        return `No se reconoce el mes de "${archivo.name}". Ponle el mes al nombre del archivo, por ejemplo ${ejemplo}.`;
      }
      if (vistos.has(mes)) return `Ya hay un archivo de ${NOMBRE_REGISTRO[tipo].plural} del mes ${mes} para esta simulación.`;
      vistos.add(mes);
      conMes.push({ archivo, mes });
    }
    return conMes;
  };

  /** Sube los archivos uno tras otro: el primero crea el lote (si no hay) y los demás agregan su mes. */
  const cargar = async (tipo: TipoArchivo, elegidos: File[]) => {
    const conMes = mesesElegidos(tipo, elegidos);
    if (typeof conMes === 'string') {
      setError(conMes);
      return;
    }
    setError(null);
    setRechazados((previos) => ({ ...previos, [tipo]: undefined }));
    setSubiendo(tipo);
    let lote = archivos[tipo][0]?.lote ?? null;
    try {
      for (const { archivo, mes } of conMes) {
        const resultado = await subirArchivo(tipo, archivo, mes, lote);
        if (!resultado.guardado) {
          setRechazados((previos) => ({ ...previos, [tipo]: resultado }));
          break;
        }
        lote = resultado.lote;
        setArchivos((previos) => ({ ...previos, [tipo]: [...previos[tipo], resultado] }));
      }
    } catch (e) {
      setError(mensajeDeError(e, `No se pudieron subir los archivos de ${NOMBRE_REGISTRO[tipo].plural}. Inténtalo de nuevo.`));
    } finally {
      setSubiendo(null);
    }
  };

  /** Empieza de nuevo: el próximo archivo crea otro lote; el anterior se borra al reiniciar la API. */
  const quitar = (tipo: TipoArchivo) => {
    setArchivos((previos) => ({ ...previos, [tipo]: [] }));
    setRechazados((previos) => ({ ...previos, [tipo]: undefined }));
  };

  const ejecutar = async () => {
    if (!listo || !fecha) return;
    setEnviando(true);
    setError(null);
    try {
      const ejecucion = await crearEIniciarSimulacion({
        tipoEscenario: escenario,
        fechaInicio: fecha,
        horaInicio: hora,
        dias: escenario === 'SIMULACION_PERIODO' ? DIAS_PERIODO : undefined,
        flota,
        lotePedidos: archivos.pedidos[0]?.lote ?? undefined,
        loteBloqueos: archivos.bloqueos[0]?.lote ?? undefined,
        loteMantenimiento: archivos.mantenimiento[0]?.lote ?? undefined,
        factorAceleracion: velocidad,
        rangosSemaforo: semaforos.rangos ?? undefined,
      });
      onAbrir(ejecucion);
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo crear la simulación'));
      setEnviando(false);
    }
  };

  const cambiarFlota = (clave: keyof ComposicionFlotaApi, valor: string) =>
    setTextoFlota((previa) => ({ ...previa, [clave]: valor.replace(/\D/g, '').replace(/^0+(?=\d)/, '') }));

  const resumenArchivo = (tipo: TipoArchivo) => {
    const lista = archivos[tipo];
    const total = lista.reduce((suma, a) => suma + a.registros, 0);
    const nombres = NOMBRE_REGISTRO[tipo];
    const registros = `${formatearMiles(total)} ${total === 1 ? nombres.singular : nombres.plural}`;
    return `${registros} en ${lista.length} ${lista.length === 1 ? 'archivo' : 'archivos'}`;
  };

  // Lista de preparación: el estado de cada parte de la simulación y, al elegirla, el salto a su sección.
  const preparacion: ItemPreparacion[] = [
    { id: 'seccion-escenario', etiqueta: 'Escenario', valor: ESCENARIOS.find((e) => e.valor === escenario)!.titulo, estado: 'ok' },
    {
      id: 'seccion-periodo',
      etiqueta: 'Inicio',
      valor: inicioValido ? formatearFechaLarga(inicio, false) : 'Sin definir',
      estado: inicioValido ? 'ok' : 'pendiente',
    },
    {
      id: 'seccion-datos',
      etiqueta: 'Pedidos',
      valor: archivos.pedidos.length > 0 ? resumenArchivo('pedidos') : 'Sin archivo',
      estado: rechazados.pedidos ? 'error' : archivos.pedidos.length > 0 ? 'ok' : 'aviso',
      ayuda: archivos.pedidos.length > 0 ? undefined : 'Sin pedidos no se puede ejecutar la simulación.',
    },
    {
      id: 'seccion-datos',
      etiqueta: 'Bloqueos',
      valor: archivos.bloqueos.length > 0 ? resumenArchivo('bloqueos') : 'Sin archivo',
      estado: rechazados.bloqueos ? 'error' : archivos.bloqueos.length > 0 ? 'ok' : 'opcional',
    },
    {
      id: 'seccion-datos',
      etiqueta: 'Mantenimiento',
      valor: archivos.mantenimiento.length > 0 ? resumenArchivo('mantenimiento') : 'Sin archivo',
      estado: rechazados.mantenimiento ? 'error' : archivos.mantenimiento.length > 0 ? 'ok' : 'opcional',
    },
    {
      id: 'seccion-flota',
      etiqueta: 'Flota',
      valor: flotaValida ? `${flota.autos} autos · ${flota.motos} motos · ${flota.bicicletas} bicis` : 'Sin unidades',
      estado: flotaValida ? 'ok' : 'pendiente',
    },
    { id: 'seccion-velocidad', etiqueta: 'Velocidad', valor: `${opcionVelocidad.etiqueta} · ${opcionVelocidad.ritmo}`, estado: 'ok' },
    {
      id: 'seccion-semaforos',
      etiqueta: 'Semáforos',
      valor: !semaforos.valido ? 'Revisar rangos' : semaforos.personalizados ? 'Personalizados' : 'Globales',
      estado: semaforos.valido ? 'ok' : 'error',
    },
  ];
  const duracion =
    escenario === 'SIMULACION_PERIODO' ? `≈ ${Math.round(minutosReales(DIAS_PERIODO, velocidad))} min reales` : 'Hasta el primer colapso';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EncabezadoPagina
        titulo="Nueva simulación"
        descripcion="Elige el escenario, sube los datos y ejecútala. Cada simulación guarda su propia configuración."
        volver={onVolver ? { texto: 'Simulaciones', onClick: onVolver, title: 'Volver a la lista de simulaciones' } : undefined}
      />

      <div className="min-h-0 flex-1 overflow-y-auto bg-superficie">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-stretch gap-4 p-4 sm:p-6 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            {base && (
              <Aviso tono="info" icono={Info}>
                Partes de «{base.nombre}»: se copian el escenario, el inicio, la flota, la velocidad y los semáforos. Los archivos no se
                copian: súbelos de nuevo para esta simulación.
              </Aviso>
            )}
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <SeccionConfiguracion id="seccion-escenario" numero="01" titulo="Escenario">
                <fieldset className="grid grid-cols-1 gap-3">
                  <legend className="sr-only">Escenario</legend>
                  {ESCENARIOS.map((opcion) => {
                    const activo = opcion.valor === escenario;
                    return (
                      <label
                        key={opcion.valor}
                        className={cn(
                          'flex min-h-16 cursor-pointer flex-col justify-center gap-1.5 rounded-control px-3 py-2.5 text-left transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600/40',
                          activo ? 'border-2 border-primary-600 bg-primary-50' : 'border border-neutral-200 bg-neutral-50 hover:border-neutral-300',
                        )}
                      >
                        <input
                          type="radio"
                          name="escenario"
                          value={opcion.valor}
                          checked={activo}
                          onChange={() => setEscenario(opcion.valor)}
                          className="sr-only"
                        />
                        <span className={cn('flex items-center gap-2 text-title-sm', activo ? 'text-primary-700' : 'text-neutral-900')}>
                          <IndicadorRadio marcado={activo} />
                          {opcion.titulo}
                        </span>
                        <span className="text-body-sm text-neutral-600">{opcion.descripcion}</span>
                      </label>
                    );
                  })}
                </fieldset>
              </SeccionConfiguracion>

              <SeccionConfiguracion
                id="seccion-periodo"
                numero="02"
                titulo="Periodo"
                descripcion="Desde cuándo corre el reloj simulado. Los archivos de pedidos deben cubrir ese periodo."
              >
                <div className="flex flex-wrap gap-4">
                  <Campo htmlFor="inicio-fecha" etiqueta="Fecha de inicio" className="gap-1.5">
                    <Entrada id="inicio-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-44 tabular-nums" />
                  </Campo>
                  <Campo htmlFor="inicio-hora" etiqueta="Hora de inicio" className="gap-1.5">
                    <Entrada id="inicio-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="w-32 tabular-nums" />
                  </Campo>
                </div>
              </SeccionConfiguracion>

              <SeccionConfiguracion
                id="seccion-datos"
                numero="03"
                titulo="Datos de la simulación"
                descripcion="Sube los archivos con los que correrá. Solo se usan en esta simulación."
                className="lg:col-span-2"
              >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {ARCHIVOS.map(({ tipo, etiqueta, ayuda }) => (
                    <RanuraArchivo
                      key={tipo}
                      tipo={tipo}
                      etiqueta={etiqueta}
                      ayuda={ayuda}
                      archivos={archivos[tipo]}
                      rechazado={rechazados[tipo]}
                      subiendo={subiendo === tipo}
                      onCargar={(elegidos) => cargar(tipo, elegidos)}
                      onQuitar={() => quitar(tipo)}
                    />
                  ))}
                </div>
              </SeccionConfiguracion>

              <SeccionConfiguracion id="seccion-flota" numero="04" titulo="Flota" descripcion={`${totalFlota} ${totalFlota === 1 ? 'unidad' : 'unidades'} en total`}>
                <div className="flex flex-wrap gap-4">
                  {FLOTA.map(({ clave, etiqueta }) => (
                    <Campo key={clave} htmlFor={`flota-${clave}`} etiqueta={etiqueta} className="gap-1.5">
                      <Entrada
                        id={`flota-${clave}`}
                        inputMode="numeric"
                        value={textoFlota[clave]}
                        onChange={(e) => cambiarFlota(clave, e.target.value)}
                        className="w-24 tabular-nums"
                      />
                    </Campo>
                  ))}
                </div>
              </SeccionConfiguracion>

              <SeccionConfiguracion id="seccion-velocidad" numero="05" titulo="Velocidad">
                <SelectorVelocidad valor={velocidad} onCambiar={setVelocidad} className="self-start" />
                <p className="text-body-sm text-neutral-600">
                  {opcionVelocidad.ritmo} de simulación.{' '}
                  {escenario === 'SIMULACION_PERIODO'
                    ? `Los ${DIAS_PERIODO} días tardan unos ${Math.round(minutosReales(DIAS_PERIODO, velocidad))} min reales.`
                    : 'Corre hasta el colapso: a más velocidad, antes llega.'}{' '}
                  Puedes cambiarla mientras corre.
                </p>
              </SeccionConfiguracion>

              <SeccionSemaforos
                iniciales={base?.rangosSemaforo ?? null}
                onCambio={alCambiarSemaforos}
                className="lg:col-span-2"
              />
            </div>
          </div>

          <aside className="w-full shrink-0 lg:sticky lg:top-0 lg:w-96" aria-label="Preparación de la simulación">
            <section className="flex flex-col rounded-card border border-neutral-200 bg-superficie shadow-xs">
              <h2 className="border-b border-neutral-200 px-5 py-3 text-title-sm text-neutral-900">Preparación</h2>
              <ul className="flex flex-col px-2 py-1">
                {preparacion.map((item) => {
                  const { icono: Icono, clase, texto } = ICONO_PREPARACION[item.estado];
                  return (
                    <li key={item.etiqueta}>
                      <button
                        type="button"
                        onClick={() => irASeccion(item.id)}
                        title={item.ayuda ?? `Ir a la sección de ${item.etiqueta.toLowerCase()}`}
                        className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-control px-3 text-left text-body-sm hover:bg-neutral-50"
                      >
                        <Icono className={cn('size-4 shrink-0', clase)} aria-hidden="true" />
                        <span className="sr-only">{texto}: </span>
                        <span className="w-28 shrink-0 text-neutral-600">{item.etiqueta}</span>
                        <span className="min-w-0 flex-1 truncate text-right font-medium tabular-nums text-neutral-900">{item.valor}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-col gap-3 border-t border-neutral-200 px-5 pb-5 pt-3">
                <FilaDato etiqueta="Duración estimada" valor={duracion} texto />
                <Boton
                  variante="primario"
                  tamano="lg"
                  icono={Play}
                  onClick={ejecutar}
                  disabled={!listo}
                  cargando={enviando}
                  textoCargando="Creando simulación…"
                  className="w-full"
                >
                  Ejecutar simulación
                </Boton>
                {error && (
                  <Aviso tono="critical" role="alert">
                    {error}
                  </Aviso>
                )}
                {!listo && !enviando && faltantes.length > 0 && (
                  <Aviso tono="neutral">Define {faltantes.join(', ').replace(/, ([^,]*)$/, ' y $1')} para continuar.</Aviso>
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
};
