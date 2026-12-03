import React, { useRef, useState } from 'react';
import { ArrowRight, Play, RefreshCw } from 'lucide-react';
import { UNIDADES } from '../../config/dominio';
import { NOMBRE_HOLGURA, RANGO_HOLGURA } from '../../config/glosario';
import { VELOCIDAD_POR_DEFECTO, VELOCIDADES, minutosReales } from '../../config/velocidad';
import { mensajeDeError, useEjecuciones } from '../../hooks/useEjecuciones';
import { cn } from '../../lib/clases';
import { formatearFechaLarga, formatearMiles } from '../../lib/formato';
import { ARCHIVO_POR_MES, NOMBRE_REGISTRO, mesDeArchivo, subirArchivo } from '../../services/servicioArchivos';
import type { ComposicionFlotaApi, EjecucionApi, EstadoEjecucionApi } from '../../types/api';
import { IndicadorRadio } from '../layout/IndicadorRadio';
import { SelectorVelocidad } from './SelectorVelocidad';
import { Aviso, Boton, Campo, EncabezadoPagina, Entrada, FilaDato, Insignia, Pestanas, Tarjeta, type Tono } from '../ui';
import type { ArchivoCargado, EscenarioSimulacion, TipoArchivo } from '../../types/simulacion';

// Configuración de escenario (Figma "Configuración de escenario · vacío / completado"). Crea una
// simulación en paqtracker-api o abre una existente: cualquier dispositivo puede ver cualquier corrida.

const DIAS_PERIODO = 5;

const ESCENARIOS: { valor: EscenarioSimulacion; titulo: string; descripcion: string }[] = [
  { valor: 'SIMULACION_PERIODO', titulo: 'Simulación 5 días', descripcion: 'Comprime 5 días de operación; la duración depende de la velocidad.' },
  { valor: 'COLAPSO_LOGISTICO', titulo: 'Hasta el colapso', descripcion: 'Corre hasta el primer pedido imposible de entregar en plazo.' },
];

const ARCHIVOS: { tipo: TipoArchivo; etiqueta: string }[] = [
  { tipo: 'pedidos', etiqueta: 'Pedidos (ventas.AAAAMM.txt)' },
  { tipo: 'bloqueos', etiqueta: 'Bloqueos (bloqueo.AAMM.txt)' },
  { tipo: 'mantenimiento', etiqueta: 'Mantenimiento preventivo (mant.preventivo*.txt)' },
];

const FLOTA = [
  { clave: 'autos', etiqueta: 'Autos' },
  { clave: 'motos', etiqueta: 'Motos' },
  { clave: 'bicicletas', etiqueta: 'Bicicletas' },
] as const;

const ESTADO_EJECUCION: Record<EstadoEjecucionApi, { texto: string; tono: Tono; contorno?: boolean }> = {
  CONFIGURADA: { texto: 'Configurada', tono: 'neutral' },
  EN_CURSO: { texto: 'En curso', tono: 'primary' },
  PAUSADA: { texto: 'Pausada', tono: 'warn' },
  FINALIZADA: { texto: 'Finalizada', tono: 'ok' },
  COLAPSADA: { texto: 'Colapsada', tono: 'critical', contorno: true },
};

const Seccion: React.FC<{ numero?: string; titulo: string; resumen: React.ReactNode; resumenPendiente?: boolean; children: React.ReactNode }> = ({
  numero,
  titulo,
  resumen,
  resumenPendiente = false,
  children,
}) => (
  <Tarjeta
    titulo={
      <>
        {numero && (
          <span aria-hidden="true" className="mr-3 text-body-sm font-normal tabular-nums text-neutral-600">
            {numero}
          </span>
        )}
        {titulo}
      </>
    }
    acciones={
      resumen ? <span className={cn('text-body-sm tabular-nums', resumenPendiente ? 'text-neutral-600' : 'text-neutral-900')}>{resumen}</span> : undefined
    }
    cuerpoClassName="flex flex-col gap-3"
  >
    {children}
  </Tarjeta>
);

const VACIO_POR_TIPO: Record<TipoArchivo, string> = {
  pedidos: 'Sube un archivo por mes del periodo',
  bloqueos: 'Opcional · sin archivo la simulación no tiene bloqueos',
  mantenimiento: 'Opcional · sin archivo se usa el plan del sistema',
};

/** "mes 202603" o "meses 202603, 202604", para los avisos. */
const textoMeses = (meses: string[]) => (meses.length === 1 ? `mes ${meses[0]}` : `meses ${meses.join(', ')}`);

const FilaArchivo: React.FC<{ tipo: TipoArchivo; archivo: ArchivoCargado }> = ({ tipo, archivo }) => {
  const nombres = NOMBRE_REGISTRO[tipo];
  return (
    <div className="flex h-8 w-full max-w-md items-center gap-2.5 rounded-control border border-neutral-300 bg-superficie px-2.5 text-body-sm">
      <span className="truncate tabular-nums text-neutral-900">"{archivo.nombre}"</span>
      <span className="ml-auto whitespace-nowrap tabular-nums text-neutral-600">
        {formatearMiles(archivo.registros)} {archivo.registros === 1 ? nombres.singular : nombres.plural} · {archivo.mes}
      </span>
    </div>
  );
};

const RanuraArchivo: React.FC<{
  tipo: TipoArchivo;
  etiqueta: string;
  archivos: ArchivoCargado[];
  rechazado?: ArchivoCargado;
  subiendo: boolean;
  onCargar: (archivos: File[]) => void;
  onQuitar: () => void;
}> = ({ tipo, etiqueta, archivos, rechazado, subiendo, onCargar, onQuitar }) => {
  const entrada = useRef<HTMLInputElement>(null);
  const id = `archivo-${tipo}`;
  const hayArchivos = archivos.length > 0;
  const porMes = ARCHIVO_POR_MES[tipo];
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-body-sm font-medium text-neutral-700">
        {etiqueta}
      </label>
      {archivos.map((archivo) => (
        <FilaArchivo key={`${archivo.nombre}-${archivo.mes}`} tipo={tipo} archivo={archivo} />
      ))}
      <div className="flex h-8 w-full max-w-md items-center gap-2.5 rounded-control border border-dashed border-neutral-400 bg-neutral-50 pl-2.5 pr-0.5 text-body-sm">
        <span className="tabular-nums text-neutral-600">
          {subiendo
            ? 'Validando en el servidor…'
            : hayArchivos
              ? `Puedes agregar otros ${porMes ? 'meses' : 'archivos'}`
              : VACIO_POR_TIPO[tipo]}
        </span>
        {hayArchivos && (
          <Boton variante="fantasma" tamano="sm" disabled={subiendo} onClick={onQuitar} className="ml-auto text-neutral-600">
            Quitar
          </Boton>
        )}
        <Boton
          variante="fantasma"
          tamano="sm"
          disabled={subiendo}
          onClick={() => entrada.current?.click()}
          className={cn('text-primary-600 hover:text-primary-700', !hayArchivos && 'ml-auto')}
        >
          {hayArchivos ? (porMes ? 'Agregar mes' : 'Agregar archivo') : 'Subir archivos'}
        </Boton>
        <input
          ref={entrada}
          id={id}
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
          {rechazado.lineasInvalidas.length === 1 ? 'línea no respeta' : 'líneas no respetan'} el formato (línea{' '}
          {rechazado.lineasInvalidas.slice(0, 5).join(', ')}
          {rechazado.lineasInvalidas.length > 5 ? '…' : ''}): el archivo no se guardó. Corrígelo y vuelve a subirlo.
        </Aviso>
      )}
      {hayArchivos && (
        <Aviso tono="ok" compacto>
          {porMes
            ? `Guardado en la base para esta simulación (${textoMeses(archivos.map((a) => a.mes))}).`
            : `Guardado en la base para esta simulación (${archivos.length} ${archivos.length === 1 ? 'archivo' : 'archivos'}).`}
        </Aviso>
      )}
    </div>
  );
};

const FilaResumen: React.FC<{ etiqueta: string; valor?: string }> = ({ etiqueta, valor }) => (
  <FilaDato separador etiqueta={etiqueta} valor={valor ?? <span className="font-normal text-neutral-600">—</span>} />
);

/** Simulaciones de la API, para abrir una ya creada (por este u otro dispositivo). */
const ListaEjecuciones: React.FC<{
  simulaciones: EjecucionApi[];
  cargando: boolean;
  error: string | null;
  onRecargar: () => void;
  onAbrir: (ejecucion: EjecucionApi) => void;
}> = ({ simulaciones, cargando, error, onRecargar, onAbrir }) => (
  <Seccion titulo="Simulaciones existentes" resumen={`${simulaciones.length} en el servidor`} resumenPendiente={simulaciones.length === 0}>
    <div className="flex items-center gap-3 text-body-sm">
      <span className="text-neutral-600">Ábrelas desde cualquier dispositivo; todos ven la misma corrida.</span>
      <Boton variante="fantasma" tamano="sm" icono={RefreshCw} onClick={onRecargar} className="ml-auto">
        Actualizar
      </Boton>
    </div>
    {error && (
      <Aviso tono="critical" role="alert">
        {error}
      </Aviso>
    )}
    {!error && !cargando && simulaciones.length === 0 && <p className="text-body-sm text-neutral-600">Aún no hay simulaciones.</p>}
    {simulaciones.length > 0 && (
      <div className="flex flex-col">
        {simulaciones.map((e) => (
          <div key={e.id} className="flex h-10 items-center gap-2.5 border-b border-dashed border-neutral-200 text-body-sm last:border-0">
            <Insignia tono={ESTADO_EJECUCION[e.estado].tono} contorno={ESTADO_EJECUCION[e.estado].contorno}>
              {ESTADO_EJECUCION[e.estado].texto}
            </Insignia>
            <span className="truncate text-neutral-900">{e.nombre}</span>
            <span className="whitespace-nowrap tabular-nums text-neutral-600">{e.relojSimulado ?? ''}</span>
            <Boton variante="secundario" tamano="sm" iconoDerecha={ArrowRight} onClick={() => onAbrir(e)} className="ml-auto">
              {e.historica ? 'Ver resultado' : 'Ver corrida'}
            </Boton>
          </div>
        ))}
      </div>
    )}
  </Seccion>
);

interface ConfiguracionEscenarioProps {
  onAbrir: (ejecucion: EjecucionApi) => void;
}

export const ConfiguracionEscenario: React.FC<ConfiguracionEscenarioProps> = ({ onAbrir }) => {
  const { ejecuciones, cargando: cargandoLista, error: errorLista, recargar, crearEIniciar } = useEjecuciones();
  const simulaciones = ejecuciones.filter((e) => e.tipoEscenario !== 'DIA_A_DIA').reverse();
  const [modo, setModo] = useState<'nueva' | 'lista'>('nueva');
  const [escenario, setEscenario] = useState<EscenarioSimulacion>('SIMULACION_PERIODO');
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('00:00');
  // Archivos guardados por tipo, uno por mes; todos los de un tipo comparten el lote del primero.
  const [archivos, setArchivos] = useState<Record<TipoArchivo, ArchivoCargado[]>>({ pedidos: [], bloqueos: [], mantenimiento: [] });
  // Último archivo rechazado por líneas inválidas: impide ejecutar hasta subir uno válido o quitarlo.
  const [rechazados, setRechazados] = useState<Partial<Record<TipoArchivo, ArchivoCargado>>>({});
  const [subiendo, setSubiendo] = useState<TipoArchivo | null>(null);
  // Texto de cada entrada tal como se escribe (sin ceros a la izquierda): un input numérico controlado
  // con valor 0 mostraba "01" al teclear 1, porque el número no cambiaba de 1 a 1 y React no lo reescribía.
  const [textoFlota, setTextoFlota] = useState<Record<keyof ComposicionFlotaApi, string>>({
    autos: String(UNIDADES.AUTO.cantidad),
    motos: String(UNIDADES.MOTO.cantidad),
    bicicletas: String(UNIDADES.BICICLETA.cantidad),
  });
  const flota: ComposicionFlotaApi = {
    autos: Number(textoFlota.autos) || 0,
    motos: Number(textoFlota.motos) || 0,
    bicicletas: Number(textoFlota.bicicletas) || 0,
  };
  const [velocidad, setVelocidad] = useState(VELOCIDAD_POR_DEFECTO);
  const opcionVelocidad = VELOCIDADES.find((v) => v.factor === velocidad) ?? VELOCIDADES[0];
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inicio = fecha && hora ? new Date(`${fecha}T${hora}`) : null;
  const inicioValido = inicio !== null && !Number.isNaN(inicio.getTime());
  const totalFlota = flota.autos + flota.motos + flota.bicicletas;
  const flotaValida = totalFlota > 0;
  const archivosValidos = Object.values(rechazados).every((rechazado) => rechazado === undefined);
  const listo = inicioValido && flotaValida && archivosValidos && subiendo === null && !enviando;

  const faltantes = [
    !inicioValido && 'la fecha de inicio',
    !flotaValida && 'una flota de al menos 1 unidad',
    !archivosValidos && 'archivos sin errores',
  ].filter(Boolean) as string[];

  /** Mes de cada archivo elegido, o un mensaje de error si falta alguno o se repite. */
  const mesesElegidos = (tipo: TipoArchivo, elegidos: File[]): { archivo: File; mes: string }[] | string => {
    // El mantenimiento trae la fecha en cada línea: cada archivo se distingue por su nombre.
    if (!ARCHIVO_POR_MES[tipo]) {
      const nombres = new Set(archivos[tipo].map((a) => a.nombre));
      const ordenados = [...elegidos].sort((a, b) => a.name.localeCompare(b.name));
      const repetido = ordenados.find((archivo) => nombres.has(archivo.name));
      if (repetido) return `"${repetido.name}" ya se subió para esta simulación.`;
      return ordenados.map((archivo) => ({ archivo, mes: '' }));
    }
    // Solo un archivo suelto, sin otros meses cargados, puede tomar el mes de la fecha de inicio.
    const respaldo = elegidos.length === 1 && archivos[tipo].length === 0 && fecha ? fecha.slice(0, 7).replace('-', '') : null;
    const conMes: { archivo: File; mes: string }[] = [];
    const vistos = new Set(archivos[tipo].map((a) => a.mes));
    for (const archivo of [...elegidos].sort((a, b) => a.name.localeCompare(b.name))) {
      const mes = mesDeArchivo(archivo.name, respaldo);
      if (!mes) return `"${archivo.name}" no indica su mes en el nombre (por ejemplo ventas.202603.txt o bloqueo.2603.txt).`;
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
      setError(mensajeDeError(e, `No se pudieron subir los archivos de ${NOMBRE_REGISTRO[tipo].plural}`));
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
      const ejecucion = await crearEIniciar({
        tipoEscenario: escenario,
        fechaInicio: fecha,
        horaInicio: hora,
        dias: escenario === 'SIMULACION_PERIODO' ? DIAS_PERIODO : undefined,
        flota,
        lotePedidos: archivos.pedidos[0]?.lote ?? undefined,
        loteBloqueos: archivos.bloqueos[0]?.lote ?? undefined,
        loteMantenimiento: archivos.mantenimiento[0]?.lote ?? undefined,
        factorAceleracion: velocidad,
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
    if (lista.length === 0) return 'sin archivo';
    if (lista.length === 1) return `${lista[0].registros} · ${lista[0].nombre}`;
    const total = lista.reduce((suma, a) => suma + a.registros, 0);
    if (!ARCHIVO_POR_MES[tipo]) return `${total} · ${lista.length} archivos`;
    return `${total} · ${lista.length} meses (${lista[0].mes} a ${lista[lista.length - 1].mes})`;
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EncabezadoPagina titulo="Configuración de escenario" descripcion="Abre una simulación que ya esté en el servidor o configura una nueva." />

      <div className="min-h-0 flex-1 overflow-y-auto bg-superficie">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-stretch gap-4 p-4 sm:p-6 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <Pestanas
              variante="segmentado"
              etiqueta="Simulaciones"
              activa={modo}
              onCambiar={setModo}
              className="self-start"
              opciones={[
                { id: 'nueva', etiqueta: 'Nueva simulación' },
                { id: 'lista', etiqueta: `Simulaciones existentes (${simulaciones.length})` },
              ]}
            />

            {modo === 'lista' ? (
              <ListaEjecuciones simulaciones={simulaciones} cargando={cargandoLista} error={errorLista} onRecargar={recargar} onAbrir={onAbrir} />
            ) : (
              <>
                <Seccion numero="01" titulo="Escenario" resumen="">
                  <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                </Seccion>

                <Seccion
                  numero="02"
                  titulo="Periodo"
                  resumen={inicioValido ? formatearFechaLarga(inicio, false) : 'Sin definir'}
                  resumenPendiente={!inicioValido}
                >
                  <div className="flex flex-wrap gap-4">
                    <Campo htmlFor="inicio-fecha" etiqueta="Fecha de inicio">
                      <Entrada id="inicio-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-44 tabular-nums" />
                    </Campo>
                    <Campo htmlFor="inicio-hora" etiqueta="Hora de inicio">
                      <Entrada id="inicio-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="w-32 tabular-nums" />
                    </Campo>
                  </div>
                </Seccion>

                <Seccion
                  numero="03"
                  titulo="Datos de la simulación"
                  resumen={`${ARCHIVOS.filter(({ tipo }) => archivos[tipo].length > 0).length}/${ARCHIVOS.length} con archivos`}
                  resumenPendiente={ARCHIVOS.every(({ tipo }) => archivos[tipo].length === 0)}
                >
                  {ARCHIVOS.map(({ tipo, etiqueta }) => (
                    <RanuraArchivo
                      key={tipo}
                      tipo={tipo}
                      etiqueta={etiqueta}
                      archivos={archivos[tipo]}
                      rechazado={rechazados[tipo]}
                      subiendo={subiendo === tipo}
                      onCargar={(elegidos) => cargar(tipo, elegidos)}
                      onQuitar={() => quitar(tipo)}
                    />
                  ))}
                  <Aviso tono="neutral">
                    El sistema no trae pedidos ni bloqueos precargados: sube un archivo por cada mes que cubra la
                    simulación (puedes elegir varios a la vez). El servidor valida cada línea con el mismo lector del
                    planificador y guarda sus registros en la base solo para esta simulación. El mantenimiento
                    preventivo es opcional: puedes subir varios archivos y, sin ninguno, se usa el plan del sistema.
                  </Aviso>
                </Seccion>

                <Seccion numero="04" titulo="Flota" resumen={`${totalFlota} unidades`}>
                  <div className="flex flex-wrap gap-6">
                    {FLOTA.map(({ clave, etiqueta }) => (
                      <Campo key={clave} htmlFor={`flota-${clave}`} etiqueta={etiqueta}>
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
                </Seccion>

                <Seccion numero="05" titulo="Velocidad" resumen={opcionVelocidad.etiqueta}>
                  <SelectorVelocidad valor={velocidad} onCambiar={setVelocidad} className="self-start" />
                  <p className="text-body-sm text-neutral-600">
                    {opcionVelocidad.ritmo} de simulación.{' '}
                    {escenario === 'SIMULACION_PERIODO'
                      ? `Los ${DIAS_PERIODO} días tardan unos ${Math.round(minutosReales(DIAS_PERIODO, velocidad))} min reales.`
                      : 'Corre hasta el colapso: a más velocidad, antes llega.'}{' '}
                    Puedes cambiarla mientras corre.
                  </p>
                </Seccion>
              </>
            )}
          </div>

          {modo === 'nueva' && (
            <aside className="w-full shrink-0 lg:sticky lg:top-0 lg:w-96">
              <Tarjeta titulo="Resumen de la corrida" divisor cuerpoClassName="flex flex-col px-5 pb-5 pt-2">
                <FilaResumen etiqueta="Escenario" valor={ESCENARIOS.find((e) => e.valor === escenario)!.titulo} />
                <FilaResumen etiqueta="Inicio" valor={inicioValido ? formatearFechaLarga(inicio, false) : undefined} />
                <FilaResumen etiqueta="Pedidos" valor={resumenArchivo('pedidos')} />
                <FilaResumen etiqueta="Bloqueos" valor={resumenArchivo('bloqueos')} />
                <FilaResumen
                  etiqueta="Mantenimiento"
                  valor={archivos.mantenimiento.length === 0 ? 'plan del sistema' : resumenArchivo('mantenimiento')}
                />
                <FilaResumen etiqueta="Flota" valor={`${flota.autos} autos · ${flota.motos} motos · ${flota.bicicletas} bicis`} />
                <FilaResumen etiqueta="Velocidad" valor={`${opcionVelocidad.etiqueta} · ${opcionVelocidad.ritmo}`} />
                <FilaResumen
                  etiqueta="Semáforo de holgura"
                  valor={`${NOMBRE_HOLGURA.ROJO} ${RANGO_HOLGURA.ROJO} · ${NOMBRE_HOLGURA.AMBAR} ${RANGO_HOLGURA.AMBAR}`}
                />
                <Boton
                  variante="primario"
                  tamano="lg"
                  icono={Play}
                  onClick={ejecutar}
                  disabled={!listo}
                  cargando={enviando}
                  textoCargando="Creando simulación…"
                  className="mt-6 w-full"
                >
                  Ejecutar simulación
                </Boton>
                {error && (
                  <Aviso tono="critical" role="alert" className="mt-3">
                    {error}
                  </Aviso>
                )}
                {!listo && !enviando && faltantes.length > 0 && (
                  <Aviso tono="neutral" className="mt-3">
                    Define {faltantes.join(', ').replace(/, ([^,]*)$/, ' y $1')} para continuar.
                  </Aviso>
                )}
              </Tarjeta>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};
