import { ALMACENES, UMBRAL_ESPERA_UNIDAD_MIN } from '../config/dominio';
import { alertaStockBajo, nombreAveria } from '../config/glosario';
import type { Coordenada } from '../types/domain';
import type { DatosOperacion, PedidoOperacion } from '../types/operacion';
import { minutosEntre, type SeleccionResaltable } from './envios';
import { formatearHora, formatearMomento } from './formato';
import { nombreUnidad, pedidosEnRiesgo } from './operacion';

// "Requiere atención" de Operación: lo que el operador debería mirar ahora, ordenado por gravedad. Función
// pura sobre DatosOperacion; el panel de estado cuenta las críticas y la lista las muestra con filtros.

export type GrupoAlerta = 'pedidos' | 'flota' | 'almacenes' | 'vias';

export interface AlertaOperacion {
  id: string;
  grupo: GrupoAlerta;
  gravedad: 'critica' | 'aviso';
  titulo: string;
  detalle: string;
  /** Dato que se muestra a la derecha de la fila (la holgura de un pedido en riesgo). */
  momento?: string;
  accion: { tipo: 'seleccionar'; seleccion: SeleccionResaltable } | { tipo: 'centrar'; punto: Coordenada };
}

const enteros = (c: Coordenada) => `(${Math.round(c.x)},${Math.round(c.y)})`;

const alertaDePedido = (p: PedidoOperacion, gravedad: AlertaOperacion['gravedad']): AlertaOperacion => ({
  id: `pedido-${p.codigo}`,
  grupo: 'pedidos',
  gravedad,
  titulo: `${p.codigo} · ${p.unidad}`,
  detalle: `holgura ${p.holgura} · llega ${p.eta}`,
  momento: p.holgura,
  accion: { tipo: 'seleccionar', seleccion: { tipo: 'pedido', codigo: p.codigo } },
});

const alertasDeAverias = (datos: DatosOperacion): AlertaOperacion[] =>
  datos.flota
    .filter((u) => u.estado === 'AVERIADA')
    .map((u) => ({
      id: `averia-${u.codigo}`,
      grupo: 'flota',
      gravedad: 'critica',
      titulo: nombreUnidad(u),
      detalle: `${
        u.averia ? `${nombreAveria(u.averia.tipo)} · vuelve ${formatearMomento(u.averia.vuelve, datos.reloj)}` : 'Fuera de servicio'
      } · ${enteros(u.posicion)}`,
      accion: { tipo: 'seleccionar', seleccion: { tipo: 'vehiculo', codigo: u.codigo } },
    }));

const alertasDeStockBajo = (datos: DatosOperacion): AlertaOperacion[] =>
  ALMACENES.flatMap((a) => {
    const estado = datos.almacenes.find((x) => x.id === a.id);
    if (!estado?.stockBajo) return [];
    return [
      {
        id: `stock-${a.id}`,
        grupo: 'almacenes',
        gravedad: 'critica',
        titulo: a.nombre,
        detalle: `${estado.stock}/${estado.capacidad} · ${alertaStockBajo()}`,
        accion: { tipo: 'seleccionar', seleccion: { tipo: 'almacen', codigo: a.id } },
      } satisfies AlertaOperacion,
    ];
  });

const alertasDeEspera = (datos: DatosOperacion): AlertaOperacion[] =>
  Object.values(datos.pedidos)
    .filter((p) => p.estado === 'En espera' && minutosEntre(p.registroFecha, datos.reloj) >= UMBRAL_ESPERA_UNIDAD_MIN)
    .sort((a, b) => a.registroFecha.getTime() - b.registroFecha.getTime())
    .map((p) => ({
      id: `espera-${p.codigo}`,
      grupo: 'pedidos',
      gravedad: 'aviso',
      titulo: `${p.codigo} espera unidad`,
      detalle: `desde ${formatearHora(p.registroFecha)} · ${p.cantidad} paq.`,
      accion: { tipo: 'seleccionar', seleccion: { tipo: 'pedido', codigo: p.codigo } },
    }));

/** Un bloqueo con varios tramos es una sola alerta, y solo si afecta alguna ruta. */
const alertasDeBloqueos = (datos: DatosOperacion): AlertaOperacion[] => {
  const porBloqueo = new Map<number, DatosOperacion['bloqueos']>();
  for (const tramo of datos.bloqueos) porBloqueo.set(tramo.idOriginal, [...(porBloqueo.get(tramo.idOriginal) ?? []), tramo]);
  return [...porBloqueo.entries()].flatMap(([idOriginal, tramos]) => {
    const afectadas = Math.max(...tramos.map((t) => t.rutasAfectadas));
    if (afectadas <= 0) return [];
    const desde = tramos[0].desde;
    const hasta = tramos[tramos.length - 1].hasta;
    return [
      {
        id: `bloqueo-${idOriginal}`,
        grupo: 'vias',
        gravedad: 'aviso',
        titulo: `Bloqueo ${enteros(desde)}–${enteros(hasta)}`,
        detalle: `hasta ${tramos[0].fin} · ${afectadas} ruta${afectadas > 1 ? 's' : ''} afectada${afectadas > 1 ? 's' : ''}`,
        accion: { tipo: 'centrar', punto: { x: (desde.x + hasta.x) / 2, y: (desde.y + hasta.y) / 2 } },
      } satisfies AlertaOperacion,
    ];
  });
};

export interface BloqueoActivo {
  id: number;
  titulo: string;
  detalle: string;
  /** Punto medio del tramo, para ubicarlo en el mapa. */
  punto: { x: number; y: number };
}

/** Bloqueos vigentes, uno por polilínea, afecten o no una ruta. */
export function bloqueosActivos(datos: DatosOperacion): BloqueoActivo[] {
  const porBloqueo = new Map<number, DatosOperacion['bloqueos']>();
  for (const tramo of datos.bloqueos) porBloqueo.set(tramo.idOriginal, [...(porBloqueo.get(tramo.idOriginal) ?? []), tramo]);
  return [...porBloqueo.entries()].map(([id, tramos]) => {
    const desde = tramos[0].desde;
    const hasta = tramos[tramos.length - 1].hasta;
    return {
      id,
      titulo: `Bloqueo ${enteros(desde)}–${enteros(hasta)}`,
      detalle: `hasta ${tramos[0].fin}`,
      punto: { x: (desde.x + hasta.x) / 2, y: (desde.y + hasta.y) / 2 },
    };
  });
}

/** Qué suma la cifra de urgentes: "4 urgentes: 1 avería · 1 almacén con stock bajo · 2 pedidos críticos". */
export function desgloseUrgentes(alertas: AlertaOperacion[]): string {
  const urgentes = alertas.filter((a) => a.gravedad === 'critica');
  const parte = (grupo: AlertaOperacion['grupo'], uno: string, varios: string) => {
    const n = urgentes.filter((a) => a.grupo === grupo).length;
    return n === 0 ? null : `${n} ${n === 1 ? uno : varios}`;
  };
  const partes = [
    parte('flota', 'avería', 'averías'),
    parte('almacenes', 'almacén con stock bajo', 'almacenes con stock bajo'),
    parte('pedidos', 'pedido crítico', 'pedidos críticos'),
  ].filter(Boolean);
  return `${urgentes.length} ${urgentes.length === 1 ? 'urgente' : 'urgentes'}: ${partes.join(' · ')}`;
}

/** Alertas de la ejecución: primero las críticas y luego los avisos, cada bloque en el orden de su fila. */
export function alertasOperacion(datos: DatosOperacion): AlertaOperacion[] {
  const riesgo = pedidosEnRiesgo(datos);
  return [
    ...alertasDeAverias(datos),
    ...riesgo.filter((p) => p.nivel === 'ROJO').map((p) => alertaDePedido(p, 'critica')),
    ...alertasDeStockBajo(datos),
    ...alertasDeEspera(datos),
    ...riesgo.filter((p) => p.nivel === 'AMBAR').map((p) => alertaDePedido(p, 'aviso')),
    ...alertasDeBloqueos(datos),
  ];
}

/** Cantidad de alertas críticas: lo que el panel de estado muestra como "requiere atención". */
export const conteoAtencion = (datos: DatosOperacion) => alertasOperacion(datos).filter((a) => a.gravedad === 'critica').length;
