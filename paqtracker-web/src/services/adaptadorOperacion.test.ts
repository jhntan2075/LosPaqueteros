import { describe, expect, it } from 'vitest';
import { INICIO_MS, datosOperacion, mensajeEstado, pedidoApi, unidadApi } from '../test/fabricas';
import type { MensajeEventoApi, TramoEnCursoApi } from '../types/api';
import { adaptarEvento, construirDatosOperacion, fraccionRecorrida } from './adaptadorOperacion';

describe('avance de una unidad en su tramo', () => {
  const MIN = 60_000;
  // 100 min de marcha con el refrigerio de 40 a 100: sale en INICIO_MS y llega 160 min después.
  const tramo: TramoEnCursoApi = {
    tipo: 'VIAJE_A_ENTREGA',
    origen: { x: 0, y: 0 },
    destino: { x: 10, y: 0 },
    tiempoSalidaSimulado: INICIO_MS,
    tiempoLlegadaEstimado: INICIO_MS + 160 * MIN,
    codigoPedido: null,
    camino: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
    pausas: [{ inicioMs: INICIO_MS + 40 * MIN, finMs: INICIO_MS + 100 * MIN }],
  };

  it('se queda quieta durante el refrigerio y reparte el resto a velocidad constante', () => {
    expect(fraccionRecorrida(tramo, INICIO_MS + 20 * MIN)).toBeCloseTo(0.2);
    expect(fraccionRecorrida(tramo, INICIO_MS + 40 * MIN)).toBeCloseTo(0.4);
    expect(fraccionRecorrida(tramo, INICIO_MS + 90 * MIN)).toBeCloseTo(0.4);
    expect(fraccionRecorrida(tramo, INICIO_MS + 130 * MIN)).toBeCloseTo(0.7);
    expect(fraccionRecorrida(tramo, INICIO_MS + 200 * MIN)).toBe(1);
  });

  it('sin pausas reparte el tramo entero, como antes', () => {
    expect(fraccionRecorrida({ ...tramo, pausas: undefined }, INICIO_MS + 80 * MIN)).toBeCloseTo(0.5);
  });
});

const evento = (sobrescribir: Partial<MensajeEventoApi>): MensajeEventoApi => ({
  id: 'ev-1',
  ejecucionId: 'ej-1',
  tipo: 'NUEVO_PEDIDO',
  mensaje: 'mensaje del servidor',
  timestampSimuladoMs: INICIO_MS + 65_000,
  detalle: {},
  ...sobrescribir,
});

describe('adaptador de pedidos', () => {
  it('calcula holgura, plazo y estado desde la instantánea', () => {
    const datos = datosOperacion({
      pedidos: [
        pedidoApi({
          estado: 'EN_TRANSITO',
          etaMs: INICIO_MS + 3 * 3_600_000,
          horaLimiteMs: INICIO_MS + 4 * 3_600_000,
          unidad: 'A-01',
          nivelHolgura: 'AMBAR',
        }),
      ],
    });
    const pedido = datos.pedidos['#1001'];
    expect(pedido.estado).toBe('En tránsito');
    expect(pedido.plazoHoras).toBe(4);
    expect(pedido.holguraMinutos).toBe(60);
    expect(pedido.holgura).toBe('01:00');
    expect(pedido.nivel).toBe('AMBAR');
    expect(pedido.unidad).toBe('A-01');
    expect(pedido.eta).toBe('03/03 11:00');
  });

  it('trae el registro del pedido como fecha', () => {
    const pedido = datosOperacion({ pedidos: [pedidoApi({ registroMs: INICIO_MS + 5 * 60_000 })] }).pedidos['#1001'];
    expect(pedido.registroFecha.getTime()).toBe(INICIO_MS + 5 * 60_000);
  });

  it('sin ETA mide la holgura contra el reloj y muestra "—"', () => {
    const pedido = datosOperacion({ pedidos: [pedidoApi()] }).pedidos['#1001'];
    expect(pedido.eta).toBe('—');
    expect(pedido.unidad).toBe('—');
    expect(pedido.estado).toBe('En espera');
    expect(pedido.holguraMinutos).toBe(240);
  });

  it('una holgura vencida es negativa', () => {
    const datos = datosOperacion({ pedidos: [pedidoApi({ horaLimiteMs: INICIO_MS - 36 * 60_000 })] });
    expect(datos.pedidos['#1001'].holgura).toBe('-00:36');
  });
});

describe('adaptador de unidades', () => {
  it('un estado desconocido se muestra como disponible y EN_ENTREGA como en ruta', () => {
    const { flota } = datosOperacion({
      unidades: [unidadApi({ estado: 'ALGO_NUEVO' }), unidadApi({ id: 2, codigo: 'A-02', estado: 'EN_ENTREGA' })],
    });
    expect(flota.map((u) => u.estado)).toEqual(['DISPONIBLE', 'EN_RUTA']);
  });

  it('sin tramo en curso usa la ubicación y la ruta restante de la API', () => {
    const [unidad] = datosOperacion({
      unidades: [unidadApi({ ubicacionActual: { x: 3, y: 4 }, rutaRestante: [{ x: 3, y: 4 }, { x: 9, y: 4 }] })],
    }).flota;
    expect(unidad.posicion).toEqual({ x: 3, y: 4 });
    expect(unidad.ruta).toEqual([{ x: 3, y: 4 }, { x: 9, y: 4 }]);
  });

  it('interpola la posición sobre el camino del tramo con el reloj simulado', () => {
    const tramo = {
      tipo: 'VIAJE_A_ENTREGA' as const,
      origen: { x: 0, y: 0 },
      destino: { x: 10, y: 0 },
      tiempoSalidaSimulado: INICIO_MS,
      tiempoLlegadaEstimado: INICIO_MS + 600_000,
      codigoPedido: '#1001',
      camino: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
    };
    const unidad = unidadApi({
      estado: 'EN_RUTA',
      tramoEnCurso: tramo,
      rutaRestante: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }],
    });
    const [mitad] = datosOperacion({ unidades: [unidad] }, INICIO_MS + 300_000).flota;
    expect(mitad.posicion).toEqual({ x: 5, y: 0 });
    // Parte de la posición interpolada, termina el tramo y conserva los tramos posteriores.
    expect(mitad.ruta).toEqual([{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
    const [llegada] = datosOperacion({ unidades: [unidad] }, INICIO_MS + 9_999_999).flota;
    expect(llegada.posicion).toEqual({ x: 10, y: 0 });
  });

  it('en ruta o entregando se muestra en refrigerio solo mientras dura la pausa de su tramo', () => {
    const MIN = 60_000;
    const servicio: TramoEnCursoApi = {
      tipo: 'SERVICIO',
      origen: { x: 4, y: 4 },
      destino: { x: 4, y: 4 },
      tiempoSalidaSimulado: INICIO_MS,
      tiempoLlegadaEstimado: INICIO_MS + 120 * MIN,
      codigoPedido: '#1001',
      camino: [{ x: 4, y: 4 }],
      pausas: [{ inicioMs: INICIO_MS + 30 * MIN, finMs: INICIO_MS + 90 * MIN }],
    };
    const unidad = unidadApi({ estado: 'EN_ENTREGA', tramoEnCurso: servicio });
    const [comiendo] = datosOperacion({ unidades: [unidad] }, INICIO_MS + 60 * MIN).flota;
    expect(comiendo.estado).toBe('EN_REFRIGERIO');
    expect(comiendo.situacion).toBe('EN_REFRIGERIO');
    expect(comiendo.alimentacion.hora).toBe('ahora');
    const [entregando] = datosOperacion({ unidades: [unidad] }, INICIO_MS + 90 * MIN).flota;
    expect(entregando.estado).toBe('EN_RUTA');
    expect(entregando.situacion).toBe('ENTREGANDO');
  });

  it('incluye la avería vigente con sus instantes como fechas', () => {
    const [unidad] = datosOperacion({
      unidades: [
        unidadApi({
          estado: 'AVERIADA',
          averia: { tipo: 2, desdeMs: INICIO_MS, reincorporacionMs: INICIO_MS + 7_200_000, trasladoCentralMs: INICIO_MS + 3_600_000 },
        }),
      ],
    }).flota;
    expect(unidad.estado).toBe('AVERIADA');
    expect(unidad.averia?.tipo).toBe(2);
    expect(unidad.averia?.vuelve.getTime()).toBe(INICIO_MS + 7_200_000);
    expect(unidad.averia?.trasladoCentral?.getTime()).toBe(INICIO_MS + 3_600_000);
  });

  it('la avería de tipo 1 no tiene traslado al almacén central', () => {
    const [unidad] = datosOperacion({
      unidades: [
        unidadApi({ estado: 'AVERIADA', averia: { tipo: 1, desdeMs: INICIO_MS, reincorporacionMs: INICIO_MS + 3_600_000, trasladoCentralMs: null } }),
      ],
    }).flota;
    expect(unidad.averia?.trasladoCentral).toBeNull();
  });

  it('una unidad no averiada no trae avería', () => {
    expect(datosOperacion({ unidades: [unidadApi()] }).flota[0].averia).toBeUndefined();
  });
});

describe('adaptador de la instantánea', () => {
  it('divide un bloqueo en tramos de calle con id por segmento', () => {
    const { bloqueos } = datosOperacion({
      bloqueos: [
        { id: 7, inicioMs: INICIO_MS, finMs: INICIO_MS + 3_600_000, puntos: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }] },
        { id: 8, inicioMs: INICIO_MS, finMs: INICIO_MS + 3_600_000, puntos: [{ x: 1, y: 1 }, { x: 2, y: 1 }] },
      ],
    });
    expect(bloqueos.map((b) => b.id)).toEqual(['BQ-7.1', 'BQ-7.2', 'BQ-8']);
    expect(bloqueos[0].fin).toBe('09:00');
  });

  it('prende y apaga cada bloqueo con el reloj interpolado, no con el de la instantánea', () => {
    const mensaje = {
      bloqueos: [
        { id: 1, inicioMs: INICIO_MS + 10 * 60_000, finMs: INICIO_MS + 20 * 60_000, puntos: [{ x: 0, y: 0 }, { x: 5, y: 0 }] },
      ],
    };
    const visibles = (ahoraMs: number) => datosOperacion(mensaje, ahoraMs).bloqueos.map((b) => b.id);

    expect(visibles(INICIO_MS + 9 * 60_000)).toEqual([]);
    expect(visibles(INICIO_MS + 10 * 60_000)).toEqual(['BQ-1']);
    // El minuto de fin sigue bloqueado: el planificador recién deja pasar al minuto siguiente.
    expect(visibles(INICIO_MS + 20 * 60_000 + 59_000)).toEqual(['BQ-1']);
    expect(visibles(INICIO_MS + 21 * 60_000)).toEqual([]);
  });

  it('calcula porcentaje de stock y deja null el almacén sin tope', () => {
    const { almacenes } = datosOperacion({
      almacenes: [
        { id: 1, codigo: 'CENTRAL', nombre: 'Central', ubicacion: { x: 12, y: 8 }, capacidadMaxima: null, stockActual: null, esPrincipal: true, nivelInventario: null },
        { id: 2, codigo: 'INTERMEDIO_1', nombre: 'Norte', ubicacion: { x: 42, y: 42 }, capacidadMaxima: 160, stockActual: 40, esPrincipal: false, nivelInventario: 'VERDE' },
      ],
    });
    expect(almacenes[0].porcentajeStock).toBeNull();
    expect(almacenes[1].porcentajeStock).toBe(25);
  });

  it('resume los pedidos desde los indicadores y la próxima entrega', () => {
    const base = mensajeEstado();
    const datos = construirDatosOperacion(
      {
        ...base,
        unidades: [unidadApi(), unidadApi({ id: 2, codigo: 'A-02' })],
        pedidos: [
          pedidoApi({ estado: 'EN_TRANSITO', etaMs: INICIO_MS + 20 * 60_000 }),
          pedidoApi({ id: 2, codigo: '#1002', estado: 'EN_TRANSITO', etaMs: INICIO_MS + 8 * 60_000 }),
          pedidoApi({ id: 3, codigo: '#1003', estado: 'EN_TRANSITO', etaMs: INICIO_MS - 60_000 }),
        ],
        indicadores: {
          ...base.indicadores,
          pedidosRegistrados: 10,
          pedidosEntregadosATiempo: 4,
          pedidosEntregadosConRetraso: 1,
          pedidosEnTransito: 3,
          pedidosPendientes: 2,
          unidadesEnRuta: 1,
        },
      },
      INICIO_MS,
      [],
    );
    expect(datos.resumen).toMatchObject({ total: 10, entregados: 5, enPlazo: 4, fueraDePlazo: 1, enRuta: 3, enEspera: 2, proximaEntregaMin: 8, saturacion: 0.5 });
  });

  it('sin pedidos en tránsito ni flota no hay próxima entrega ni saturación', () => {
    const { resumen } = datosOperacion();
    expect(resumen.proximaEntregaMin).toBeNull();
    expect(resumen.saturacion).toBe(0);
  });

  it('el tiempo real corre solo en curso; detenida usa el valor del servidor', () => {
    const enCurso = datosOperacion({ estado: 'EN_CURSO', relojRealInicioMs: Date.now() - 5_000 });
    expect(enCurso.transcurridoRealMs).toBeGreaterThanOrEqual(5_000);
    const pausada = datosOperacion({ estado: 'PAUSADA', relojRealInicioMs: Date.now() - 5_000, tiempoRealTranscurridoMs: 777 });
    expect(pausada.transcurridoRealMs).toBe(777);
  });
});

describe('adaptarEvento (bitácora)', () => {
  it('traduce el tipo a título, categoría y color', () => {
    expect(adaptarEvento(evento({ tipo: 'PLAN_ACTUALIZADO' }))).toMatchObject({ titulo: 'Replanificación', categoria: 'PLANIFICADOR', color: 'azul', hora: '08:01:05' });
  });

  it('un tipo desconocido no rompe y conserva el mensaje', () => {
    const e = adaptarEvento(evento({ tipo: 'TIPO_FUTURO' as MensajeEventoApi['tipo'] }));
    expect(e).toMatchObject({ titulo: 'Evento', categoria: 'OPERACION', detalle: 'mensaje del servidor' });
  });

  it('una entrega fuera de plazo se marca con retraso en rojo', () => {
    expect(adaptarEvento(evento({ tipo: 'PEDIDO_ENTREGADO', detalle: { aTiempo: false } }))).toMatchObject({ titulo: 'Entrega con retraso', color: 'rojo' });
    expect(adaptarEvento(evento({ tipo: 'PEDIDO_ENTREGADO', detalle: { aTiempo: true } }))).toMatchObject({ titulo: 'Entrega realizada', color: 'gris' });
  });

  describe('averías', () => {
    it('unidad averiada que conserva su carga y la recoge otra unidad', () => {
      const e = adaptarEvento(
        evento({ tipo: 'UNIDAD_AVERIADA', detalle: { unidad: 'M-03', tipo: 1, conservaCarga: true, unidadesReceptoras: ['A-01', 'A-02'] } }),
      );
      expect(e.detalle).toBe('M-03 · tipo 1 · conserva su carga; la recoge A-01, A-02');
      expect(e.color).toBe('rojo');
    });

    it('unidad averiada sin receptoras conserva su carga', () => {
      const e = adaptarEvento(evento({ tipo: 'UNIDAD_AVERIADA', detalle: { unidad: 'M-03', tipo: 1, conservaCarga: true, unidadesReceptoras: [] } }));
      expect(e.detalle).toBe('M-03 · tipo 1 · conserva su carga');
    });

    it('unidad averiada que libera pedidos los devuelve a planificación (singular y plural)', () => {
      const una = adaptarEvento(evento({ tipo: 'UNIDAD_AVERIADA', detalle: { unidad: 'A-01', tipo: 2, conservaCarga: false, pedidosLiberados: ['#1'] } }));
      const varias = adaptarEvento(evento({ tipo: 'UNIDAD_AVERIADA', detalle: { unidad: 'A-01', tipo: 2, conservaCarga: false, pedidosLiberados: ['#1', '#2'] } }));
      expect(una.detalle).toBe('A-01 · tipo 2 · 1 pedido vuelve a planificarse');
      expect(varias.detalle).toBe('A-01 · tipo 2 · 2 pedidos vuelven a planificarse');
    });

    it('unidad averiada sin pedidos', () => {
      const e = adaptarEvento(evento({ tipo: 'UNIDAD_AVERIADA', detalle: { unidad: 'A-01', tipo: 3, conservaCarga: false } }));
      expect(e.detalle).toBe('A-01 · tipo 3 · no llevaba pedidos');
    });

    it('trasbordo con ubicación y hora de recojo', () => {
      const e = adaptarEvento(
        evento({
          tipo: 'TRASBORDO',
          detalle: { unidadReceptora: 'A-02', unidadAveriada: 'M-03', pedidos: ['#1', '#2'], ubicacion: { x: 5, y: 7 }, recojoMs: INICIO_MS + 600_000 },
        }),
      );
      expect(e.detalle).toBe('A-02 recoge 2 pedidos de M-03 en (5,7) · 08:10');
    });

    it('trasbordo sin ubicación ni recojo', () => {
      const e = adaptarEvento(evento({ tipo: 'TRASBORDO', detalle: { unidadReceptora: 'A-02', unidadAveriada: 'M-03', pedidos: ['#1'] } }));
      expect(e.detalle).toBe('A-02 recoge 1 pedido de M-03');
    });

    it('desvío de una unidad en ruta que cede pedidos', () => {
      const e = adaptarEvento(
        evento({ tipo: 'DESVIO', detalle: { unidad: 'A-05', codigoPedido: 'P-00101', pedidosCedidos: ['P-00001', 'P-00002'] } }),
      );
      expect(e.titulo).toBe('Desvío de unidad');
      expect(e.detalle).toBe('A-05 va al pedido urgente P-00101 · cede 2 pedidos');
    });

    it('bloqueo registrado en vivo', () => {
      const e = adaptarEvento(evento({ tipo: 'BLOQUEO_REGISTRADO', detalle: { bloqueoId: 3, puntos: '23,17,28,17' } }));
      expect(e.titulo).toBe('Bloqueo registrado');
      expect(e.detalle).toBe('tramo 23,17,28,17');
    });

    it('ruta recalculada por un bloqueo nuevo', () => {
      const e = adaptarEvento(evento({ tipo: 'RUTA_RECALCULADA', detalle: { unidad: 'A-07' } }));
      expect(e.titulo).toBe('Ruta recalculada');
      expect(e.detalle).toBe('A-07 rodea un bloqueo nuevo');
    });

    it('unidad reincorporada', () => {
      expect(adaptarEvento(evento({ tipo: 'UNIDAD_REINCORPORADA', detalle: { unidad: 'M-03' } })).detalle).toBe('M-03 vuelve a operar tras su avería');
    });

    it('si el detalle no trae lo necesario usa el mensaje del servidor', () => {
      expect(adaptarEvento(evento({ tipo: 'UNIDAD_AVERIADA', detalle: {} })).detalle).toBe('mensaje del servidor');
      expect(adaptarEvento(evento({ tipo: 'TRASBORDO', detalle: {} })).detalle).toBe('mensaje del servidor');
    });
  });
});

describe('rescates por avería (trasbordo)', () => {
  const averiada = unidadApi({
    id: 2,
    codigo: 'B-03',
    tipo: 'BICICLETA',
    estado: 'AVERIADA',
    ubicacionActual: { x: 20, y: 10 },
    averia: { tipo: 3, desdeMs: INICIO_MS, reincorporacionMs: INICIO_MS + 3_600_000, trasladoCentralMs: null },
  });
  const tramo = (tipo: 'VIAJE_A_TRASBORDO' | 'TRASVASE', desde: { x: number; y: number }) => ({
    tipo,
    origen: desde,
    destino: { x: 20, y: 10 },
    tiempoSalidaSimulado: INICIO_MS,
    tiempoLlegadaEstimado: INICIO_MS + 600_000,
    codigoPedido: null,
    camino: tipo === 'TRASVASE' ? [] : [desde, { x: 20, y: 10 }],
  });
  const receptora = (tipoTramo: 'VIAJE_A_TRASBORDO' | 'TRASVASE') =>
    unidadApi({
      id: 1,
      codigo: 'A-06',
      estado: 'EN_RUTA',
      ubicacionActual: tipoTramo === 'TRASVASE' ? { x: 20, y: 10 } : { x: 12, y: 10 },
      tramoEnCurso: tramo(tipoTramo, tipoTramo === 'TRASVASE' ? { x: 20, y: 10 } : { x: 12, y: 10 }),
      rutaRestante: [{ x: 12, y: 10 }, { x: 20, y: 10 }],
    });
  const trasbordo = evento({
    tipo: 'TRASBORDO',
    detalle: { unidadReceptora: 'A-06', unidadAveriada: 'B-03', pedidos: ['#1023', '#1024'], ubicacion: { x: 20, y: 10 } },
  });

  it('la unidad que va al trasbordo sabe a quién rescata, por qué avería y para qué pedidos', () => {
    const datos = construirDatosOperacion(mensajeEstado({ unidades: [receptora('VIAJE_A_TRASBORDO'), averiada] }), INICIO_MS, [trasbordo]);
    const a06 = datos.flota.find((u) => u.codigo === 'A-06')!;
    expect(a06.rescate).toEqual({ unidadAveriada: 'B-03', tipoAveria: 3, pedidos: ['#1023', '#1024'], recibiendo: false });
    expect(datos.flota.find((u) => u.codigo === 'B-03')!.rescatadaPor).toEqual(['A-06']);
  });

  it('sin el evento (vista abierta a mitad de la corrida) reconoce a la averiada por el punto del trasbordo', () => {
    const datos = construirDatosOperacion(mensajeEstado({ unidades: [receptora('TRASVASE'), averiada] }), INICIO_MS, []);
    expect(datos.flota.find((u) => u.codigo === 'A-06')!.rescate).toEqual({ unidadAveriada: 'B-03', tipoAveria: 3, pedidos: [], recibiendo: true });
  });

  it('una unidad que no rescata no lleva datos de rescate', () => {
    const datos = construirDatosOperacion(mensajeEstado({ unidades: [unidadApi(), averiada] }), INICIO_MS, [trasbordo]);
    expect(datos.flota.every((u) => !u.rescate && !u.rescatadaPor)).toBe(true);
  });
});

describe('respaldo por avería', () => {
  it('la averiada sabe qué unidades salieron del almacén con sus pedidos', () => {
    const averiada = unidadApi({
      codigo: 'B-03',
      estado: 'AVERIADA',
      averia: { tipo: 2, desdeMs: INICIO_MS, reincorporacionMs: INICIO_MS + 3_600_000, trasladoCentralMs: null },
    });
    const avisoAveria = evento({ tipo: 'UNIDAD_AVERIADA', detalle: { unidad: 'B-03', tipo: 2, unidadesRespaldo: ['M-04'], pedidosRespaldados: ['#1'] } });
    const datos = construirDatosOperacion(mensajeEstado({ unidades: [averiada] }), INICIO_MS, [avisoAveria]);
    expect(datos.flota[0].respaldadaPor).toEqual(['M-04']);
  });
});

describe('bitácora: replanificaciones sin despacho', () => {
  it('omite las que no hicieron salir a ninguna unidad y conserva las que sí', () => {
    const sinDespacho = evento({ id: 'ev-0', tipo: 'PLAN_ACTUALIZADO', detalle: { tiempoComputoMs: 3, unidadesDespachadas: 0 } });
    const conDespacho = evento({ id: 'ev-2', tipo: 'PLAN_ACTUALIZADO', detalle: { tiempoComputoMs: 40, unidadesDespachadas: 2 } });
    const pedido = evento({ id: 'ev-3', tipo: 'NUEVO_PEDIDO' });

    const datos = construirDatosOperacion(mensajeEstado({}), INICIO_MS, [sinDespacho, conDespacho, pedido]);

    expect(datos.eventos.map((e) => e.id)).toEqual(['ev-2', 'ev-3']);
  });
});
