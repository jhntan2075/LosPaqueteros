import React from 'react';
import type { IdAlmacen, TipoUnidad } from '../../config/dominio';
import type { NivelHolgura } from '../../types/pedidos';
import { cn } from '../../lib/clases';
import { COLOR_SEMAFORO, COLOR_STOCK } from '../../lib/semaforo';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { AlmacenCentral, AlmacenIntermedio, MarcaSemaforo, MarcadorDestino } from '../map/simbolos';
import { iconoVehiculo } from '../map/iconosVehiculo';
import { useTemaOscuro } from '../../hooks/useTemaOscuro';

/** Marca del semáforo de holgura, en color y forma: círculo, triángulo o cuadrado; cerrado, círculo hueco. */
export const PuntoHolgura: React.FC<{ nivel: NivelHolgura }> = ({ nivel }) => (
  <MarcaSemaforo nivel={nivel === 'CERRADO' ? 'VACIO' : nivel} />
);

/**
 * Almacén en un minimapa (dentro de un <svg>), con los símbolos del mapa de Operación: el central relleno;
 * el intermedio con la barra y el color del semáforo de su stock (gris si aún no hay dato).
 */
export const SimboloAlmacen: React.FC<{ almacen: IdAlmacen; x: number; y: number; escala?: number; opacidad?: number }> = ({
  almacen,
  x,
  y,
  escala = 1,
  opacidad,
}) => {
  const estado = useDatosOperacion().almacenes.find((a) => a.id === almacen);
  const stock = estado?.porcentajeStock ?? undefined;
  const color = stock === undefined || !estado?.nivelStock ? COLOR_SEMAFORO.VACIO : COLOR_STOCK[estado.nivelStock];
  return (
    <g transform={`translate(${x}, ${y})${escala === 1 ? '' : ` scale(${escala})`}`} opacity={opacidad}>
      {almacen === 'CENTRAL' ? <AlmacenCentral /> : <AlmacenIntermedio color={color} fraccionStock={stock === undefined ? undefined : stock / 100} />}
    </g>
  );
};

/** Unidad en un minimapa (dentro de un <svg>), con el ícono y el color de carga que tiene en el mapa de Operación. */
export const SimboloUnidad: React.FC<{ tipo: TipoUnidad; color: string; hueco?: boolean; x: number; y: number }> = ({
  tipo,
  color,
  hueco = false,
  x,
  y,
}) => {
  useTemaOscuro(); // los íconos de unidad se dibujan según el tema
  const icono = iconoVehiculo(tipo, color, hueco);
  return <image href={icono.href} x={x - icono.centroX} y={y - icono.centroY} width={icono.ancho} height={icono.alto} />;
};

/** Marcador de destino en un minimapa (dentro de un <svg>), centrado en (x, y). */
export const SimboloDestino: React.FC<{ color: string; critico?: boolean; x: number; y: number }> = ({ color, critico, x, y }) => (
  <g transform={`translate(${x}, ${y})`}>
    <MarcadorDestino color={color} critico={critico} />
  </g>
);

/** Rótulo de un minimapa centrado en x, que se desplaza lo necesario para no salirse del ancho del mapa. */
export const RotuloMapa: React.FC<{ x: number; y: number; anchoMapa: number; className?: string; children: React.ReactNode }> = ({
  x,
  y,
  anchoMapa,
  className,
  children,
}) => {
  const MEDIO_ANCHO_ESTIMADO = 40;
  const centro = Math.min(Math.max(x, MEDIO_ANCHO_ESTIMADO + 4), anchoMapa - MEDIO_ANCHO_ESTIMADO - 4);
  return (
    <p
      className={cn('pointer-events-none absolute -translate-x-1/2 whitespace-nowrap text-body-sm font-medium', className)}
      style={{ left: centro, top: y }}
    >
      {children}
    </p>
  );
};
