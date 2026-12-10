import { formatearDiaMesHora, formatearMiles, formatearPorcentaje } from '../../lib/formato';
import type {
  AlertaPdf,
  AlmacenPdf,
  DatosInformePdf,
  KpiPdf,
  OperacionDetallePdf,
  RepartoPdf,
  TardioPdf,
} from '../../lib/informePdf';
import { clienteApi } from '../../services/clienteApi';
import type { AlmacenCierreApi, ColapsoGuardadoApi, InformeEjecucionApi, PedidoTardioApi } from '../../types/api';
import { barraHolgura, barrasRangos } from './textoRangos';

const fechaIso = (iso: string | null) => (iso ? formatearDiaMesHora(new Date(iso)) : '-');
const duracionMin = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`;

function mapearColapso(colapso: ColapsoGuardadoApi): DatosInformePdf['colapsoDetalle'] {
  const causaTxt =
    colapso.causa === 'ENTREGA_TARDIA' ? 'Entrega fuera de plazo' : 'Plazo vencido sin despacho';
  const campos: [string, string][] = [
    ['Causa', causaTxt],
    ['Pedido', colapso.pedido],
    ['Unidad', colapso.unidad ?? 'Sin asignar'],
    ['Hora límite', fechaIso(colapso.horaLimite)],
    ['Llegada estimada', colapso.llegadaEstimada ? fechaIso(colapso.llegadaEstimada) : 'No salió'],
  ];
  const explica = colapso.llegadaEstimada
    ? `Con las unidades disponibles, el pedido ${colapso.pedido} no llega antes de su hora límite, así que la simulación se detuvo.`
    : `El pedido ${colapso.pedido} venció sin poder despacharse a tiempo, así que la simulación se detuvo.`;
  return { cuando: fechaIso(colapso.fecha), campos, explica };
}

function mapearTardio(t: PedidoTardioApi): TardioPdf {
  const entrega = t.entregado
    ? fechaIso(t.entrega)
    : `No entregado${t.entrega ? ` · llegada estimada ${fechaIso(t.entrega)}` : ''}`;
  return {
    pedido: t.codigo,
    destino: `(${t.destinoX}, ${t.destinoY})`,
    paquetes: t.paquetes,
    horaLimite: fechaIso(t.horaLimite),
    entrega,
    retraso: `${formatearMiles(t.retrasoMin)} min`,
    unidad: t.unidad ?? '-',
    noEntregado: !t.entregado,
  };
}

function mapearAlmacen(a: AlmacenCierreApi): AlmacenPdf {
  if (a.ilimitado || a.stock === null || a.capacidad === null) {
    return { nombre: a.nombre, stock: 'sin tope', estado: 'Abastecido' };
  }
  const pct = a.capacidad === 0 ? 0 : Math.round((a.stock / a.capacidad) * 100);
  const critico = a.nivel === 'ROJO';
  return {
    nombre: a.nombre,
    stock: `${formatearMiles(a.stock)} / ${formatearMiles(a.capacidad)}`,
    estado: `${pct} % · ${critico ? 'bajo' : a.nivel === 'AMBAR' ? 'justo' : 'OK'}`,
    critico,
  };
}

function construirAlertas(informe: InformeEjecucionApi, sinAsignar: number): AlertaPdf[] {
  const m = informe.metricas;
  const alertas: AlertaPdf[] = [];
  const tardios = m.entregasTarde || informe.pedidosTardios.length;
  if (tardios > 0) {
    const mayor = informe.pedidosTardios[0];
    alertas.push({
      tono: 'crit',
      titulo: `${formatearMiles(tardios)} pedidos fuera de plazo`,
      detalle: `Retraso acumulado de ${duracionMin(m.retrasoTotalMin)}.${mayor ? ` El mayor, ${mayor.retrasoMin} min (${mayor.codigo}).` : ''}`,
    });
  }
  const enEspera = m.pedidosEnEspera ?? 0;
  if (enEspera > 0 || sinAsignar > 0) {
    alertas.push({
      tono: 'warn',
      titulo: `${formatearMiles(enEspera)} pedidos en espera al cierre`,
      detalle: sinAsignar > 0 ? `${sinAsignar} sin unidad asignada en el último plan.` : 'Pendientes de despacho al cierre.',
    });
  }
  const averiadas = m.unidadesAveriadas ?? 0;
  if (averiadas > 0 || m.averiasAtendidas > 0) {
    alertas.push({
      tono: 'warn',
      titulo: `${averiadas} ${averiadas === 1 ? 'unidad averiada' : 'unidades averiadas'} al cierre`,
      detalle: `Se atendieron ${formatearMiles(m.averiasAtendidas)} averías en la simulación.`,
    });
  }
  const bajos = informe.almacenes.filter((a) => !a.ilimitado && a.nivel === 'ROJO');
  if (bajos.length > 0) {
    alertas.push({
      tono: 'warn',
      titulo: `${bajos.length} ${bajos.length === 1 ? 'almacén' : 'almacenes'} con stock bajo`,
      detalle: bajos
        .map((a) => `${a.nombre}: ${a.capacidad ? Math.round(((a.stock ?? 0) / a.capacidad) * 100) : 0} %`)
        .join(' · '),
    });
  }
  return alertas;
}

function construirKpis5(inf: InformeEjecucionApi): { kpis: KpiPdf[]; totalPedidos: number; reparto: RepartoPdf[] } {
  const m = inf.metricas;
  const entregados = m.pedidosEntregados ?? m.entregas;
  const aTiempo = m.pedidosATiempo ?? Math.max(0, m.entregas - m.incumplimientos);
  const tardios = Math.max(0, entregados - aTiempo);
  const enRuta = m.pedidosEnRuta ?? 0;
  const enEspera = m.pedidosEnEspera ?? 0;
  const totalPedidos = entregados + enRuta + enEspera;
  const sinEntregas = entregados === 0;
  const cumplimiento = sinEntregas ? null : (aTiempo / entregados) * 100;
  const pctEntregados = totalPedidos > 0 ? Math.round((entregados / totalPedidos) * 100) : 0;
  const pctTardios = entregados > 0 ? `${((tardios / entregados) * 100).toFixed(1).replace('.', ',')} % de los entregados` : 'ningún pedido tardío';

  const kpis: KpiPdf[] = [
    {
      etiqueta: 'Cumplimiento en plazo',
      valor: cumplimiento === null ? 'Sin entregas aún' : formatearPorcentaje(cumplimiento),
      detalle: sinEntregas ? 'se calcula con los entregados' : `${formatearMiles(aTiempo)} de ${formatearMiles(entregados)} a tiempo`,
      tono: cumplimiento === null ? undefined : tardios > 0 ? 'warn' : 'ok',
    },
    {
      etiqueta: 'Entregados',
      valor: formatearMiles(entregados),
      detalle: totalPedidos > 0 ? `de ${formatearMiles(totalPedidos)} pedidos (${pctEntregados} %)` : `${formatearMiles(m.productosEntregados)} paquetes`,
    },
    {
      etiqueta: 'Fuera de plazo',
      valor: formatearMiles(tardios),
      detalle: tardios === 0 ? 'ningún pedido tardío' : pctTardios,
      tono: tardios > 0 ? 'critical' : 'ok',
    },
    {
      etiqueta: 'Tiempo medio de entrega',
      valor: sinEntregas ? 'Sin entregas aún' : duracionMin(m.tiempoPromedioEntregaMin ?? 0),
      detalle: sinEntregas ? 'se calcula con los entregados' : 'desde registro del pedido',
    },
    {
      etiqueta: 'Distancia recorrida',
      valor: `${formatearMiles(Math.round(m.distanciaKm))} km`,
      detalle: `pico de ${formatearMiles(m.picoUnidades)} en ruta`,
    },
  ];

  const reparto: RepartoPdf[] = [
    { nombre: 'entregados a tiempo', cantidad: aTiempo, tono: 'ok' },
    { nombre: 'fuera de plazo', cantidad: tardios, tono: 'critical' },
    { nombre: 'en ruta al cierre', cantidad: enRuta, tono: 'primary' },
    { nombre: 'en espera al cierre', cantidad: enEspera, tono: 'neutral' },
  ];

  return { kpis, totalPedidos, reparto };
}

function construirOperacion(inf: InformeEjecucionApi): OperacionDetallePdf {
  const m = inf.metricas;
  const entregados = m.pedidosEntregados ?? m.entregas;
  const aTiempo = m.pedidosATiempo ?? Math.max(0, m.entregas - m.incumplimientos);
  const tardios = Math.max(0, entregados - aTiempo);
  const enRuta = m.pedidosEnRuta ?? 0;
  const enEspera = m.pedidosEnEspera ?? 0;

  const saltoTxt = inf.parametros
    ? `${inf.parametros.saltoAlgoritmoSaMinutos} min simulados (×${inf.parametros.factorAceleracionK})`
    : 'No disponible';
  const saltoRealMs = inf.parametros
    ? (inf.parametros.saltoAlgoritmoSaMinutos * 60_000) / Math.max(1, inf.parametros.factorAceleracionK)
    : 0;
  const peorPct = saltoRealMs > 0 ? `${Math.round((m.tiempoComputoMaxMs / saltoRealMs) * 100)} % del tiempo disponible` : 'No disponible';

  const computoStr =
    inf.tiempoComputoUltimoMs !== null
      ? `${formatearMiles(inf.tiempoComputoUltimoMs)} ms · ${formatearMiles(Math.round(inf.tiempoComputoPromedioMs))} ms · ${formatearMiles(m.tiempoComputoMaxMs)} ms`
      : `${formatearMiles(Math.round(inf.tiempoComputoPromedioMs))} ms · ${formatearMiles(m.tiempoComputoMaxMs)} ms`;

  return {
    entregas: [
      { etiqueta: 'Entregados a tiempo', valor: formatearMiles(aTiempo) },
      { etiqueta: 'Entregados fuera de plazo', valor: formatearMiles(tardios), critico: tardios > 0 },
      { etiqueta: 'Paquetes fuera de plazo', valor: formatearMiles(m.productosFueraPlazo), critico: m.productosFueraPlazo > 0 },
      { etiqueta: 'Retraso acumulado', valor: duracionMin(m.retrasoTotalMin) },
      { etiqueta: 'Tiempo medio de entrega', valor: entregados === 0 ? 'Sin entregas aún' : duracionMin(m.tiempoPromedioEntregaMin ?? 0) },
      { etiqueta: 'En ruta · en espera al cierre', valor: `${formatearMiles(enRuta)} · ${formatearMiles(enEspera)}` },
    ],
    flota: [
      { etiqueta: 'Flota', valor: `${inf.flota.autos} A · ${inf.flota.motos} M · ${inf.flota.bicicletas} B (${inf.flota.autos + inf.flota.motos + inf.flota.bicicletas})` },
      { etiqueta: 'Pico de unidades en ruta', valor: formatearMiles(m.picoUnidades) },
      { etiqueta: 'Distancia recorrida', valor: `${formatearMiles(Math.round(m.distanciaKm))} km` },
      { etiqueta: 'Costo de operación', valor: formatearMiles(Math.round(m.costoTotal)) },
      { etiqueta: 'Averías atendidas', valor: formatearMiles(m.averiasAtendidas) },
      { etiqueta: 'Unidades averiadas al cierre', valor: formatearMiles(m.unidadesAveriadas ?? 0) },
    ],
    rutasTipo: [
      { tipo: 'Autos', unidades: String(inf.flota.autos), rutas: formatearMiles(m.usoAutos) },
      { tipo: 'Motos', unidades: String(inf.flota.motos), rutas: formatearMiles(m.usoMotos) },
      { tipo: 'Bicicletas', unidades: String(inf.flota.bicicletas), rutas: formatearMiles(m.usoBicicletas) },
    ],
    almacenes:
      inf.almacenes.length > 0
        ? inf.almacenes.map(mapearAlmacen)
        : [{ nombre: 'Sin datos', stock: '-', estado: '-' }],
    planificador: [
      { etiqueta: 'Planificaciones', valor: formatearMiles(m.replanificaciones) },
      {
        etiqueta: inf.tiempoComputoUltimoMs !== null ? 'Cómputo · última · promedio · máximo' : 'Cómputo · promedio · máximo',
        valor: computoStr,
      },
      { etiqueta: 'Salto de planificación', valor: saltoTxt },
      { etiqueta: 'Peor caso frente al salto', valor: peorPct },
    ],
  };
}

/**
 * Consulta GET /api/ejecuciones/{id}/informe para enriquecer el PDF con los 5 KPIs,
 * reparto, colapso (B4), pedidos tardíos (B3), operación en detalle y almacenes (B2).
 */
export async function extrasInformeBackend(
  ejecucionId: string,
  sinAsignarEnPlan = 0,
): Promise<Partial<DatosInformePdf>> {
  try {
    const inf = await clienteApi.informe(ejecucionId);
    const alertas = construirAlertas(inf, sinAsignarEnPlan);
    const totalTardios = Math.max(inf.metricas.entregasTarde, inf.pedidosTardios.length);
    const { kpis, totalPedidos, reparto } = construirKpis5(inf);
    return {
      datosAl: inf.relojAlcanzado ? fechaIso(inf.relojAlcanzado) : undefined,
      kpis,
      totalPedidos,
      reparto,
      colapsoDetalle: inf.colapso ? mapearColapso(inf.colapso) : undefined,
      alertas,
      sinAlertasTxt: alertas.length === 0 ? 'sin pedidos fuera de plazo, unidades averiadas ni almacenes con stock bajo.' : undefined,
      tardios:
        inf.pedidosTardios.length > 0
          ? {
              total: totalTardios,
              retrasoAcumulado: duracionMin(inf.metricas.retrasoTotalMin),
              items: inf.pedidosTardios.slice(0, inf.colapso ? 5 : 10).map(mapearTardio),
            }
          : undefined,
      operacion: construirOperacion(inf),
      semaforos: inf.rangosSemaforo
        ? barrasRangos(inf.rangosSemaforo)
        : inf.parametros
          ? [barraHolgura(inf.parametros.fraccionSemaforoRojo, inf.parametros.fraccionSemaforoAmbar)]
          : undefined,
    };
  } catch {
    return {};
  }
}
