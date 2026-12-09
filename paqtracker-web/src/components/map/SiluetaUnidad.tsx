import React from 'react';
import { vehiculoDeCodigo } from '../../services/servicioPedidos';
import { COLOR_SIN_DATO, iconoVehiculo } from './iconosVehiculo';
import { useTemaOscuro } from '../../hooks/useTemaOscuro';

/**
 * Silueta del tipo de unidad (auto, moto o bicicleta), igual a la de Flota, el mapa y su leyenda. En gris
 * porque en las listas no se codifica la carga. `escala` la reduce para filas apretadas (el tipo sale del código).
 */
export const SiluetaUnidad: React.FC<{ codigo: string; escala?: number }> = ({ codigo, escala = 1 }) => {
  useTemaOscuro(); // los íconos de unidad se dibujan según el tema
  const vehiculo = vehiculoDeCodigo(codigo);
  if (!vehiculo) return null;
  const icono = iconoVehiculo(vehiculo.tipo, COLOR_SIN_DATO);
  return (
    <img
      src={icono.href}
      alt=""
      width={Math.round(icono.ancho * escala)}
      height={Math.round(icono.alto * escala)}
      className="-my-1 block max-w-none shrink-0"
    />
  );
};
