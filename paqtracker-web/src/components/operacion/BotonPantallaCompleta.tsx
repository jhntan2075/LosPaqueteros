import React from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useAnuncio } from '../../hooks/useAnuncio';

// Botón de pantalla completa del mapa, el mismo en Operación y en la corrida de Simulación. Va en los controles del
// mapa, junto a "Solo mapa". Su nombre dice qué hará al pulsarlo (como el de los reproductores de video), así que
// no lleva `aria-pressed`: un nombre que cambia y un estado pulsado a la vez se leerían al revés.

export const claseBotonMapa =
  'w-8 h-8 max-sm:size-11 flex items-center justify-center rounded-control transition cursor-pointer hover:bg-neutral-100 hover:text-neutral-900';

interface BotonPantallaCompletaProps {
  activa: boolean;
  onAlternar: () => void;
  /** Tecla del atajo, si la pantalla lo tiene: se anuncia en el título. */
  atajo?: string;
}

export const BotonPantallaCompleta: React.FC<BotonPantallaCompletaProps> = ({ activa, onAlternar, atajo }) => {
  // Entrar es un cambio grande de la pantalla: se anuncia a los lectores. Salir se nota por el nombre del botón.
  useAnuncio('pantalla-completa', activa ? 'Pantalla completa activada' : null);
  const nombre = activa ? 'Salir de pantalla completa' : 'Pantalla completa';
  const Icono = activa ? Minimize2 : Maximize2;
  return (
    <button
      type="button"
      onClick={onAlternar}
      aria-label={nombre}
      title={atajo ? `${nombre} (${atajo})` : nombre}
      className={`${claseBotonMapa} ${activa ? 'bg-primary-50 text-primary-600' : 'text-neutral-600'}`}
    >
      <Icono aria-hidden="true" className="size-4" />
    </button>
  );
};
