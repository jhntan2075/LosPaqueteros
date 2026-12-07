import { CORTE_OCUPACION, CORTE_STOCK } from '../config/dominio';

// Semáforo + vacío de unidades y almacenes sobre su capacidad. Se leen en sentidos opuestos, porque lo que
// preocupa es distinto: en una UNIDAD importa que ya no le quepa más (verde = con espacio, rojo = casi llena)
// y en un ALMACÉN que se quede sin stock (verde = abastecido, rojo = bajo o vacío).
// Mapa, panel, leyenda y filtros lo toman de aquí para que nunca muestren colores distintos.

export type NivelCarga = 'VACIO' | 'VERDE' | 'AMBAR' | 'ROJO';

/** De menos a más lleno: el orden de la leyenda y de los filtros. */
export const NIVELES_CARGA: NivelCarga[] = ['VACIO', 'VERDE', 'AMBAR', 'ROJO'];

interface Cortes {
  /** Fracción hasta la que se considera vacío (0 = solo sin carga). */
  vacio: number;
  ambar: number;
  rojo: number;
}

function nivelSegun(cantidad: number, capacidad: number, cortes: Cortes): NivelCarga {
  if (cantidad <= 0 || capacidad <= 0) return 'VACIO';
  const fraccion = cantidad / capacidad;
  if (fraccion <= cortes.vacio) return 'VACIO';
  if (fraccion >= cortes.rojo) return 'ROJO';
  if (fraccion >= cortes.ambar) return 'AMBAR';
  return 'VERDE';
}

/** Carga de una unidad sobre su capacidad (CF-02). */
export const nivelDeOcupacion = (carga: number, capacidad: number) => nivelSegun(carga, capacidad, CORTE_OCUPACION);

/**
 * Stock de un almacén intermedio sobre su capacidad. Mismos cortes y bordes que `nivelInventario` de la API
 * (LE-078): rojo por debajo de `rojo`, ámbar por debajo de `ambar`, verde desde ahí.
 */
export function nivelDeStock(stock: number, capacidad: number): NivelCarga {
  if (stock <= 0 || capacidad <= 0) return 'VACIO';
  const fraccion = stock / capacidad;
  if (fraccion <= CORTE_STOCK.vacio) return 'VACIO';
  if (fraccion < CORTE_STOCK.rojo) return 'ROJO';
  return fraccion < CORTE_STOCK.ambar ? 'AMBAR' : 'VERDE';
}

/**
 * Vacío en gris pizarra (contraste 4,8:1 sobre blanco): se dibuja hueco, no relleno. El ámbar usa dos tonos del
 * mismo matiz: `#C77700` en íconos, bordes y rellenos (3,46:1 sobre blanco, ≥ 3:1 para gráficos) y `#A16207` en
 * texto (4,92:1, ≥ 4,5:1).
 */
export const COLOR_SEMAFORO: Record<NivelCarga, string> = {
  VACIO: '#64748B',
  VERDE: '#15803D',
  AMBAR: '#C77700',
  ROJO: '#B91C1C',
};

export const TEXTO_SEMAFORO: Record<NivelCarga, string> = {
  VACIO: 'text-[#64748B]',
  VERDE: 'text-[#15803D]',
  AMBAR: 'text-[#A16207]',
  ROJO: 'text-[#B91C1C]',
};

export const BORDE_SEMAFORO: Record<NivelCarga, string> = {
  VACIO: 'border-[#CBD5E1]',
  VERDE: 'border-[#15803D]',
  AMBAR: 'border-[#C77700]',
  ROJO: 'border-[#B91C1C]',
};

export const FONDO_SEMAFORO: Record<NivelCarga, string> = {
  VACIO: 'bg-[#64748B]',
  VERDE: 'bg-[#15803D]',
  AMBAR: 'bg-[#C77700]',
  ROJO: 'bg-[#B91C1C]',
};

// En un almacén, vacío también es rojo; se distingue de "bajo" porque se dibuja hueco.
export const COLOR_STOCK: Record<NivelCarga, string> = { ...COLOR_SEMAFORO, VACIO: COLOR_SEMAFORO.ROJO };
export const TEXTO_STOCK: Record<NivelCarga, string> = { ...TEXTO_SEMAFORO, VACIO: TEXTO_SEMAFORO.ROJO };
export const BORDE_STOCK: Record<NivelCarga, string> = { ...BORDE_SEMAFORO, VACIO: BORDE_SEMAFORO.ROJO };
export const FONDO_STOCK: Record<NivelCarga, string> = { ...FONDO_SEMAFORO, VACIO: FONDO_SEMAFORO.ROJO };
