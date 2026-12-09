import { formatearDiaMesHora, formatearHolgura, formatearHora } from '../lib/formato';
import { longitudRecorrido, puntoEnRecorrido } from '../lib/malla';
import { nivelDeStock } from '../lib/semaforo';
import type {
  BloqueoEnMapaApi,
  CoordenadaApi,
  FraccionEnvioApi,
  MensajeEstadoApi,
  MensajeEventoApi,
  PedidoEnMapaApi,
  TipoEventoApi,
  TramoEnCursoApi,
  UnidadEnMapaApi,
} from '../types/api';
import type { Coordenada } from '../types/domain';
import type {
  AlmacenOperacion,
  BloqueoOperacion,
  CategoriaEvento,
  DatosOperacion,
  EventoBitacora,
  Fraccion,
  Parada,
  PedidoOperacion,
  RescateUnidad,
  ResumenPedidos,
  SituacionUnidad,
  UnidadOperacion,
} from '../types/operacion';

// Adapta el estado que difunde paqtracker-api a los modelos de vista que ya usan los componentes.
// La posición de las unidades se interpola en el cliente sobre el camino del tramo en curso a partir
// del reloj simulado interpolado, así se mueven de forma continua entre dos instantáneas.

const MS_POR_MINUTO = 60_000;
const MS_POR_HORA = 3_600_000;

const ESTADO_PEDIDO: Record<PedidoEnMapaApi['estado'], PedidoOperacion['estado']> = {
  REGISTRADO: 'En espera',
  EN_TRANSITO: 'En tránsito',
  ENTREGADO: 'Entregado',
};

/** EstadoVehiculo del planificador → estado de la vista. Un estado desconocido se muestra como disponible. */
const ESTADO_UNIDAD: Record<string, UnidadOperacion['estado']> = {
  EN_RUTA: 'EN_RUTA',
  EN_ENTREGA: 'EN_RUTA',
  EN_REFRIGERIO: 'EN_REFRIGERIO',
  DISPONIBLE_EN_ALMACEN: 'DISPONIBLE',
  FUERA_DE_TURNO: 'FUERA_DE_TURNO',
  AVERIADA: 'AVERIADA',
  EN_MANTENIMIENTO: 'EN_MANTENIMIENTO',
};

/** Situación de una unidad en ruta según el tramo que recorre. */
const SITUACION_POR_TRAMO: Record<NonNullable<UnidadEnMapaApi['tramoEnCurso']>['tipo'], SituacionUnidad> = {
  VIAJE_A_ENTREGA: 'A_ENTREGA',
  SERVICIO: 'ENTREGANDO',
  RETORNO: 'RETORNANDO',
  VIAJE_A_TRASBORDO: 'A_TRASBORDO',
  TRASVASE: 'RECIBIENDO_CARGA',
  AVERIA: 'AVERIADA',
};

/** Qué hace la unidad: su estado fuera de ruta o, en ruta, el tramo en curso; sin tramo, espera su salida. */
function situacionDe(unidad: UnidadEnMapaApi, estado: UnidadOperacion['estado']): SituacionUnidad {
  if (estado === 'AVERIADA' || estado === 'EN_REFRIGERIO' || estado === 'FUERA_DE_TURNO' || estado === 'EN_MANTENIMIENTO') return estado;
  if (estado === 'DISPONIBLE') return 'EN_ALMACEN';
  if (unidad.estado === 'EN_ENTREGA') return 'ENTREGANDO';
  return unidad.tramoEnCurso ? (SITUACION_POR_TRAMO[unidad.tramoEnCurso.tipo] ?? 'EN_ESPERA') : 'EN_ESPERA';
}

const EVENTO: Record<TipoEventoApi, { titulo: string; categoria: CategoriaEvento; color: EventoBitacora['color'] }> = {
  NUEVO_PEDIDO: { titulo: 'Pedido registrado', categoria: 'PEDIDO', color: 'gris' },
  PLAN_ACTUALIZADO: { titulo: 'Replanificación', categoria: 'PLANIFICADOR', color: 'azul' },
  PEDIDO_ENTREGADO: { titulo: 'Entrega realizada', categoria: 'ENTREGA', color: 'gris' },
  BLOQUEO_INICIADO: { titulo: 'Bloqueo iniciado', categoria: 'INCIDENCIA', color: 'ambar' },
  BLOQUEO_LEVANTADO: { titulo: 'Bloqueo levantado', categoria: 'INCIDENCIA', color: 'gris' },
  BLOQUEO_REGISTRADO: { titulo: 'Bloqueo registrado', categoria: 'INCIDENCIA', color: 'ambar' },
  RUTA_RECALCULADA: { titulo: 'Ruta recalculada', categoria: 'PLANIFICADOR', color: 'azul' },
  ALERTA_COLAPSO: { titulo: 'Colapso logístico', categoria: 'INCIDENCIA', color: 'rojo' },
  UNIDAD_AVERIADA: { titulo: 'Unidad averiada', categoria: 'INCIDENCIA', color: 'rojo' },
  TRASBORDO: { titulo: 'Trasbordo de carga', categoria: 'INCIDENCIA', color: 'ambar' },
  DESVIO: { titulo: 'Desvío de unidad', categoria: 'PLANIFICADOR', color: 'azul' },
  UNIDAD_REINCORPORADA: { titulo: 'Unidad reincorporada', categoria: 'INCIDENCIA', color: 'gris' },
  VELOCIDAD_CAMBIADA: { titulo: 'Velocidad cambiada', categoria: 'OPERACION', color: 'gris' },
  EJECUCION_FINALIZADA: { titulo: 'Ejecución finalizada', categoria: 'OPERACION', color: 'gris' },
};

const dosDigitos = (n: number) => String(n).padStart(2, '0');
const horaConSegundos = (fecha: Date) => `${formatearHora(fecha)}:${dosDigitos(fecha.getSeconds())}`;
const coordenada = ({ x, y }: CoordenadaApi): Coordenada => ({ x, y });
const fechaYHora = (ms: number) => formatearDiaMesHora(new Date(ms));

/** Separador del código de una fracción: "P-00042·2". */
export const SEPARADOR_FRACCION = '·';

/**
 * Fracción de la API como modelo de vista. Si sigue activa, su estado se recalcula con el reloj interpolado
 * del cliente: entre dos instantáneas (3 min simulados con k = 180) una unidad puede haber salido.
 */
export function adaptarFraccion(pedido: string, fraccion: FraccionEnvioApi, ahoraMs: number): Fraccion {
  const activa = fraccion.estado === 'PROGRAMADA' || fraccion.estado === 'EN_CAMINO';
  return {
    codigo: `${pedido}${SEPARADOR_FRACCION}${fraccion.indice}`,
    pedido,
    indice: fraccion.indice,
    unidad: fraccion.unidad,
    origen: fraccion.almacenOrigen,
    cantidad: fraccion.cantidad,
    salida: new Date(fraccion.salidaMs),
    llegada: new Date(fraccion.llegadaMs),
    estado: activa ? (fraccion.salidaMs > ahoraMs ? 'PROGRAMADA' : 'EN_CAMINO') : fraccion.estado,
  };
}

export function adaptarPedido(pedido: PedidoEnMapaApi, ahoraMs: number): PedidoOperacion {
  const referencia = pedido.etaMs ?? ahoraMs;
  const holguraMinutos = Math.round((pedido.horaLimiteMs - referencia) / MS_POR_MINUTO);
  return {
    codigo: pedido.codigo,
    cliente: pedido.cliente ?? '—',
    cantidad: pedido.cantidad,
    plazoHoras: Math.round((pedido.horaLimiteMs - pedido.registroMs) / MS_POR_HORA),
    registrado: fechaYHora(pedido.registroMs),
    registroFecha: new Date(pedido.registroMs),
    horaLimite: fechaYHora(pedido.horaLimiteMs),
    eta: pedido.etaMs === null ? '—' : fechaYHora(pedido.etaMs),
    holgura: formatearHolgura(holguraMinutos),
    holguraMinutos,
    margenAlLlegar: pedido.etaMs !== null,
    nivel: pedido.nivelHolgura,
    estado: ESTADO_PEDIDO[pedido.estado],
    destino: coordenada(pedido.destino),
    unidad: pedido.unidad ?? '—',
    trazabilidad: [],
    horaLimiteFecha: new Date(pedido.horaLimiteMs),
    entrega: pedido.entregaMs == null ? null : new Date(pedido.entregaMs),
    fracciones: (pedido.fracciones ?? []).map((f) => adaptarFraccion(pedido.codigo, f, ahoraMs)),
  };
}

/**
 * Fracción del camino recorrida: la unidad avanza a velocidad constante y se queda quieta durante sus pausas
 * (refrigerio), igual que el reloj del planificador. Repartir el tramo entero, pausa incluida, la dibujaba
 * hasta una hora adelantada o atrasada, y parecía cruzar bloqueos que en realidad esquivaba.
 */
export function fraccionRecorrida(tramo: TramoEnCursoApi, ahoraMs: number): number {
  const { tiempoSalidaSimulado: salida, tiempoLlegadaEstimado: llegada } = tramo;
  if (ahoraMs >= llegada) return 1;
  if (ahoraMs <= salida) return 0;
  const detenida = (hasta: number) =>
    (tramo.pausas ?? []).reduce((total, p) => total + Math.max(0, Math.min(hasta, p.finMs) - p.inicioMs), 0);
  const enMarcha = llegada - salida - detenida(llegada);
  return enMarcha <= 0 ? 0 : (ahoraMs - salida - detenida(ahoraMs)) / enMarcha;
}

/**
 * Indica si la unidad está en su refrigerio en el reloj interpolado: dentro de una pausa del tramo en curso.
 * El servidor solo marca EN_REFRIGERIO a las unidades en un almacén; en ruta o entregando la pausa va en el tramo.
 */
export const enPausa = (tramo: TramoEnCursoApi | null | undefined, ahoraMs: number): boolean =>
  (tramo?.pausas ?? []).some((p) => p.inicioMs <= ahoraMs && ahoraMs < p.finMs);

/**
 * Posición y ruta pendiente de una unidad en el instante simulado: se interpola sobre el camino del
 * tramo en curso y se le añade lo que la API indica que queda después de ese tramo.
 */
function moverUnidad(
  unidad: UnidadEnMapaApi,
  ahoraMs: number,
): { posicion: Coordenada; ruta: Coordenada[]; kmTramo: { desdeOrigen: number; alDestino: number } | null } {
  const tramo = unidad.tramoEnCurso;
  if (!tramo || tramo.camino.length < 2) {
    const posicion = coordenada(unidad.ubicacionActual);
    // Tramo sin camino (servicio, detención): está sobre su destino o va en línea recta hacia él.
    const kmTramo = tramo
      ? {
          desdeOrigen: longitudRecorrido([coordenada(tramo.origen), posicion]),
          alDestino: longitudRecorrido([posicion, coordenada(tramo.destino)]),
        }
      : null;
    return { posicion, ruta: unidad.rutaRestante.map(coordenada), kmTramo };
  }
  const { punto, tramo: segmento } = puntoEnRecorrido(tramo.camino, fraccionRecorrida(tramo, ahoraMs));
  // La ruta restante de la API empieza en la posición de la instantánea y pasa por el destino del
  // tramo en curso: lo que sigue a ese destino son los tramos posteriores.
  const finTramo = unidad.rutaRestante.findIndex((p, i) => i > 0 && p.x === tramo.destino.x && p.y === tramo.destino.y);
  const posteriores = finTramo < 0 ? [] : unidad.rutaRestante.slice(finTramo + 1);
  const alDestino = longitudRecorrido([punto, ...tramo.camino.slice(segmento + 1)]);
  return {
    posicion: punto,
    ruta: [punto, ...tramo.camino.slice(segmento + 1), ...posteriores].map(coordenada),
    kmTramo: { desdeOrigen: Math.max(0, longitudRecorrido(tramo.camino) - alDestino), alDestino },
  };
}

function adaptarUnidad(unidad: UnidadEnMapaApi, pedidos: Record<string, PedidoOperacion>, ahoraMs: number): UnidadOperacion {
  const { posicion, ruta, kmTramo } = moverUnidad(unidad, ahoraMs);
  const kmPorRecorrer = longitudRecorrido(ruta);
  const paradas: Parada[] = unidad.paradas.map((parada) => {
    const pedido = pedidos[parada.codigoPedido];
    return {
      pedido: parada.codigoPedido,
      destino: coordenada(parada.destino),
      cantidad: parada.cantidad,
      eta: fechaYHora(parada.etaMs),
      holgura: formatearHolgura(pedido?.holguraMinutos ?? 0),
      nivel: pedido?.nivel ?? 'VERDE',
    };
  });
  const enRuta = unidad.estado === 'EN_RUTA' || unidad.estado === 'EN_ENTREGA';
  const estado = enRuta && enPausa(unidad.tramoEnCurso, ahoraMs)
    ? 'EN_REFRIGERIO'
    : (ESTADO_UNIDAD[unidad.estado] ?? 'DISPONIBLE');
  const situacion = situacionDe(unidad, estado);
  const pausa = (unidad.tramoEnCurso?.pausas ?? []).find((p) => p.inicioMs <= ahoraMs && ahoraMs < p.finMs);
  return {
    codigo: unidad.codigo,
    tipo: unidad.tipo,
    estado,
    situacion,
    pedidoEnEntrega: situacion === 'ENTREGANDO' ? (unidad.tramoEnCurso?.codigoPedido ?? undefined) : undefined,
    posicion,
    origen: unidad.almacenOrigen,
    carga: unidad.cargaActual,
    capacidad: unidad.capacidadMaxima,
    averia: unidad.averia
      ? {
          tipo: unidad.averia.tipo,
          desde: new Date(unidad.averia.desdeMs),
          vuelve: new Date(unidad.averia.reincorporacionMs),
          trasladoCentral: unidad.averia.trasladoCentralMs === null ? null : new Date(unidad.averia.trasladoCentralMs),
        }
      : undefined,
    refrigerio: estado === 'EN_REFRIGERIO' && pausa ? { desde: new Date(pausa.inicioMs), vuelve: new Date(pausa.finMs) } : undefined,
    ruta,
    tramo: unidad.tramoEnCurso
      ? {
          origen: coordenada(unidad.tramoEnCurso.origen),
          destino: coordenada(unidad.tramoEnCurso.destino),
          salida: new Date(unidad.tramoEnCurso.tiempoSalidaSimulado),
          llegada: new Date(unidad.tramoEnCurso.tiempoLlegadaEstimado),
          kmDesdeOrigen: kmTramo?.desdeOrigen ?? 0,
          kmAlDestino: kmTramo?.alDestino ?? 0,
        }
      : undefined,
    paradas,
    paradaActual: paradas.length > 0 ? 1 : 0,
    totalParadas: paradas.length,
    kmPorRecorrer,
    // Lo recorrido es la ruta total menos lo que falta: avanza suave entre instantáneas, como la posición.
    distanciaRecorridaKm: Math.max(0, (unidad.distanciaRutaKm ?? 0) - kmPorRecorrer),
    conductor: '—',
    alimentacion: { hora: estado === 'EN_REFRIGERIO' ? 'ahora' : '—', cumplida: estado !== 'EN_REFRIGERIO' },
  };
}

/** El último minuto de la vigencia cuenta entero: el planificador recién deja pasar al minuto siguiente. */
const MINUTO_MS = 60_000;

/**
 * Indica si un bloqueo está vigente en el reloj interpolado. La API también envía los que empiezan pronto,
 * para que cada bloqueo se prenda y se apague con el mismo reloj con el que se mueven las unidades, y no
 * recién al llegar la instantánea siguiente.
 */
export const bloqueoVigenteEn = (bloqueo: BloqueoEnMapaApi, ahoraMs: number) =>
  bloqueo.inicioMs <= ahoraMs && ahoraMs < bloqueo.finMs + MINUTO_MS;

/** Cada segmento de la polilínea de un bloqueo se dibuja como un tramo de calle cortado. */
function adaptarBloqueo(bloqueo: BloqueoEnMapaApi): BloqueoOperacion[] {
  const fin = formatearHora(new Date(bloqueo.finMs));
  return bloqueo.puntos.slice(1).map((hasta, i) => ({
    id: `BQ-${bloqueo.id}${bloqueo.puntos.length > 2 ? `.${i + 1}` : ''}`,
    idOriginal: bloqueo.id,
    desde: coordenada(bloqueo.puntos[i]),
    hasta: coordenada(hasta),
    fin,
    rutasAfectadas: 0,
  }));
}

const plural = (n: number, singular: string, pluralTexto: string) => `${n} ${n === 1 ? singular : pluralTexto}`;
const lista = (valor: unknown) => (Array.isArray(valor) ? (valor as string[]) : []);

/**
 * Texto de la bitácora para los eventos de averías, armado con su detalle (el mensaje del servidor no lleva
 * tildes ni la ubicación). Devuelve null si el detalle no trae lo necesario y se usa el mensaje original.
 */
function detalleDeAveria(evento: MensajeEventoApi): string | null {
  const d = evento.detalle;
  if (evento.tipo === 'UNIDAD_AVERIADA' && typeof d.unidad === 'string') {
    const liberados = lista(d.pedidosLiberados).length;
    const receptoras = lista(d.unidadesReceptoras);
    const efecto = d.conservaCarga
      ? receptoras.length > 0
        ? `conserva su carga; la recoge ${receptoras.join(', ')}`
        : 'conserva su carga'
      : liberados > 0
        ? `${plural(liberados, 'pedido vuelve', 'pedidos vuelven')} a planificarse`
        : 'no llevaba pedidos';
    return `${d.unidad} · tipo ${d.tipo} · ${efecto}`;
  }
  if (evento.tipo === 'TRASBORDO' && typeof d.unidadReceptora === 'string') {
    const ubicacion = d.ubicacion as { x: number; y: number } | undefined;
    const recojo = typeof d.recojoMs === 'number' ? ` · ${horaConSegundos(new Date(d.recojoMs)).slice(0, 5)}` : '';
    return `${d.unidadReceptora} recoge ${plural(lista(d.pedidos).length, 'pedido', 'pedidos')} de ${d.unidadAveriada}${
      ubicacion ? ` en (${ubicacion.x},${ubicacion.y})` : ''
    }${recojo}`;
  }
  if (evento.tipo === 'DESVIO' && typeof d.unidad === 'string' && typeof d.codigoPedido === 'string') {
    const cedidos = lista(d.pedidosCedidos).length;
    const cesion = cedidos > 0 ? ` · cede ${plural(cedidos, 'pedido', 'pedidos')}` : '';
    return `${d.unidad} va al pedido urgente ${d.codigoPedido}${cesion}`;
  }
  if (evento.tipo === 'BLOQUEO_REGISTRADO' && typeof d.puntos === 'string') {
    return `tramo ${d.puntos}`;
  }
  if (evento.tipo === 'RUTA_RECALCULADA' && typeof d.unidad === 'string') {
    const regreso = typeof d.regresoMs === 'number' ? ` · vuelve ${horaConSegundos(new Date(d.regresoMs)).slice(0, 5)}` : '';
    return `${d.unidad} rodea un bloqueo nuevo${regreso}`;
  }
  if (evento.tipo === 'UNIDAD_REINCORPORADA' && typeof d.unidad === 'string') {
    return `${d.unidad} vuelve a operar tras su avería`;
  }
  return null;
}

/**
 * Replanificación que no hizo salir a ninguna unidad (no había unidades libres o pedidos en espera). Se omite de la
 * bitácora: el planificador corre cada Sa y ante cada evento, y estas entradas tapaban las que sí cambian algo.
 */
export function esReplanificacionSinDespacho(evento: MensajeEventoApi): boolean {
  return evento.tipo === 'PLAN_ACTUALIZADO' && evento.detalle.unidadesDespachadas === 0;
}

/** Evento de la API como entrada de la bitácora. */
export function adaptarEvento(evento: MensajeEventoApi): EventoBitacora {
  // Un tipo que el servidor agregue después no rompe la bitácora: se muestra con su mensaje.
  const formato = EVENTO[evento.tipo] ?? { titulo: 'Evento', categoria: 'OPERACION', color: 'gris' };
  const tarde = evento.tipo === 'PEDIDO_ENTREGADO' && evento.detalle.aTiempo === false;
  return {
    id: evento.id,
    instanteMs: evento.timestampSimuladoMs,
    hora: horaConSegundos(new Date(evento.timestampSimuladoMs)),
    titulo: tarde ? 'Entrega con retraso' : formato.titulo,
    detalle: detalleDeAveria(evento) ?? evento.mensaje,
    categoria: formato.categoria,
    color: tarde ? 'rojo' : formato.color,
  };
}

function resumir(mensaje: MensajeEstadoApi, pedidos: PedidoEnMapaApi[], ahoraMs: number): ResumenPedidos {
  const i = mensaje.indicadores;
  const proximas = pedidos
    .filter((p) => p.estado === 'EN_TRANSITO' && p.etaMs !== null)
    .map((p) => ((p.etaMs as number) - ahoraMs) / MS_POR_MINUTO)
    .filter((minutos) => minutos >= 0);
  return {
    total: i.pedidosRegistrados,
    entregados: i.pedidosEntregadosATiempo + i.pedidosEntregadosConRetraso,
    enPlazo: i.pedidosEntregadosATiempo,
    fueraDePlazo: i.pedidosEntregadosConRetraso,
    enRuta: i.pedidosEnTransito,
    enEspera: i.pedidosPendientes,
    sinRuta: i.pedidosPendientes,
    proximaEntregaMin: proximas.length === 0 ? null : Math.round(Math.min(...proximas)),
    saturacion: mensaje.unidades.length === 0 ? 0 : i.unidadesEnRuta / mensaje.unidades.length,
  };
}

const mismoPunto = (a: Coordenada, b: Coordenada) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;

/**
 * Enlaza cada unidad que va a un trasbordo (o recibe la carga) con la averiada que rescata, para que el
 * operador entienda por qué se desvía y por qué dos unidades quedan una sobre otra. La averiada se reconoce
 * porque está en el destino del tramo del trasbordo; el evento TRASBORDO, si llegó a esta vista, aporta los
 * pedidos y confirma el código.
 */
function enlazarRescates(flota: UnidadOperacion[], eventos: MensajeEventoApi[]): UnidadOperacion[] {
  const rescates = new Map<string, RescateUnidad>();
  for (const u of flota) {
    if (u.situacion !== 'A_TRASBORDO' && u.situacion !== 'RECIBIENDO_CARGA') continue;
    const punto = u.tramo?.destino ?? u.posicion;
    const enElPunto = flota.find((a) => a.estado === 'AVERIADA' && mismoPunto(a.posicion, punto));
    // Los eventos van del más reciente al más antiguo: el primero de esta receptora es el trasbordo vigente.
    const evento = eventos.find((e) => e.tipo === 'TRASBORDO' && e.detalle.unidadReceptora === u.codigo);
    const delEvento = typeof evento?.detalle.unidadAveriada === 'string' ? evento.detalle.unidadAveriada : null;
    const codigo = enElPunto?.codigo ?? delEvento;
    const averiada = codigo ? flota.find((a) => a.codigo === codigo) : undefined;
    rescates.set(u.codigo, {
      unidadAveriada: codigo,
      tipoAveria: averiada?.averia?.tipo ?? null,
      pedidos: evento && (!enElPunto || delEvento === enElPunto.codigo) ? lista(evento.detalle.pedidos) : [],
      recibiendo: u.situacion === 'RECIBIENDO_CARGA',
    });
  }
  // Respaldo: unidades que salieron de un almacén con los pedidos de la averiada (lo dice su evento de avería).
  const respaldos = new Map<string, string[]>();
  for (const u of flota) {
    if (u.estado !== 'AVERIADA') continue;
    const evento = eventos.find((e) => e.tipo === 'UNIDAD_AVERIADA' && e.detalle.unidad === u.codigo);
    const unidades = evento ? lista(evento.detalle.unidadesRespaldo) : [];
    if (unidades.length > 0) respaldos.set(u.codigo, unidades);
  }
  if (rescates.size === 0 && respaldos.size === 0) return flota;
  return flota.map((u) => {
    const rescate = rescates.get(u.codigo);
    const rescatadaPor = [...rescates].filter(([, r]) => r.unidadAveriada === u.codigo).map(([receptora]) => receptora);
    const respaldadaPor = respaldos.get(u.codigo);
    if (!rescate && rescatadaPor.length === 0 && !respaldadaPor) return u;
    return {
      ...u,
      ...(rescate ? { rescate } : {}),
      ...(rescatadaPor.length > 0 ? { rescatadaPor } : {}),
      ...(respaldadaPor ? { respaldadaPor } : {}),
    };
  });
}

/**
 * @param mensaje   última instantánea de la ejecución
 * @param ahoraMs   reloj simulado interpolado en el cliente
 * @param eventos   eventos recibidos, el más reciente primero
 */
export function construirDatosOperacion(mensaje: MensajeEstadoApi, ahoraMs: number, eventos: MensajeEventoApi[]): DatosOperacion {
  const pedidos: Record<string, PedidoOperacion> = {};
  mensaje.pedidos.forEach((p) => {
    pedidos[p.codigo] = adaptarPedido(p, ahoraMs);
  });
  const almacenes: AlmacenOperacion[] = mensaje.almacenes.map((a) => ({
    id: a.codigo,
    stock: a.stockActual,
    capacidad: a.capacidadMaxima,
    porcentajeStock: a.stockActual === null || !a.capacidadMaxima ? null : Math.round((a.stockActual / a.capacidadMaxima) * 100),
    nivelStock: a.stockActual === null || !a.capacidadMaxima ? null : nivelDeStock(a.stockActual, a.capacidadMaxima),
    stockBajo: a.nivelInventario === 'ROJO',
  }));
  return {
    ejecucionId: mensaje.ejecucionId,
    tipoEscenario: mensaje.tipoEscenario,
    estadoEjecucion: mensaje.estado,
    reloj: new Date(ahoraMs),
    relojInicio: new Date(mensaje.relojSimuladoInicioMs),
    transcurridoSimuladoMs: ahoraMs - mensaje.relojSimuladoInicioMs,
    relojRealInicio: mensaje.relojRealInicioMs === null ? null : new Date(mensaje.relojRealInicioMs),
    // En curso avanza con el reloj del navegador; detenida, queda el valor que informó el servidor.
    transcurridoRealMs:
      mensaje.estado === 'EN_CURSO' && mensaje.relojRealInicioMs !== null
        ? Math.max(0, Date.now() - mensaje.relojRealInicioMs)
        : mensaje.tiempoRealTranscurridoMs,
    factorAceleracion: mensaje.factorAceleracion,
    flota: enlazarRescates(
      mensaje.unidades.map((u) => adaptarUnidad(u, pedidos, ahoraMs)),
      eventos,
    ),
    pedidos,
    bloqueos: mensaje.bloqueos.filter((b) => bloqueoVigenteEn(b, ahoraMs)).flatMap(adaptarBloqueo),
    eventos: eventos.filter((e) => !esReplanificacionSinDespacho(e)).map(adaptarEvento),
    resumen: resumir(mensaje, mensaje.pedidos, ahoraMs),
    almacenes,
    indicadores: mensaje.indicadores,
    entregadosRecientes: (mensaje.entregadosRecientes ?? []).map((p) => adaptarPedido(p, ahoraMs)),
  };
}
