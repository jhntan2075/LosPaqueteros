import React from 'react';
import { LogOut, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useTema, type PreferenciaTema } from '../../hooks/useTema';
import { useSesion } from '../sesion/contextoSesion';
import { Boton, Tarjeta } from '../ui';
import { GrupoSegmentado, OpcionSegmentada } from '../ui/Filtros';

// Preferencias de esta persona en este navegador: tema (claro, oscuro o el del sistema) y cierre de sesión.
// Salieron de la barra superior: se usan poco y no deben ocupar sitio donde se mira el mapa.

const OPCIONES: { valor: PreferenciaTema; etiqueta: string; icono: LucideIcon }[] = [
  { valor: 'claro', etiqueta: 'Claro', icono: Sun },
  { valor: 'oscuro', etiqueta: 'Oscuro', icono: Moon },
  { valor: 'automatico', etiqueta: 'Automático', icono: Monitor },
];

export const SeccionApariencia: React.FC = () => {
  const [tema, fijarTema] = useTema();
  const sesion = useSesion();
  return (
    <Tarjeta
      id="config-apariencia"
      titulo="Apariencia y sesión"
      descripcion="Solo afectan a este navegador. «Automático» sigue el tema del sistema operativo."
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span id="etiqueta-tema" className="min-w-24 text-body font-medium text-neutral-700">
            Tema
          </span>
          <GrupoSegmentado aria-labelledby="etiqueta-tema" className="h-10">
            {OPCIONES.map(({ valor, etiqueta, icono: Icono }) => (
              <OpcionSegmentada
                key={valor}
                seleccionado={tema === valor}
                onClick={() => fijarTema(valor)}
                className="h-10 gap-1.5 px-3 text-body max-sm:h-10"
              >
                <Icono aria-hidden="true" className="size-4" />
                {etiqueta}
              </OpcionSegmentada>
            ))}
          </GrupoSegmentado>
        </div>
        {sesion && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="min-w-24 text-body font-medium text-neutral-700">Sesión</span>
            <Boton variante="secundario" icono={LogOut} onClick={sesion.cerrarSesion}>
              Cerrar sesión
            </Boton>
            <span className="text-body-sm text-neutral-600">Sesión de {sesion.usuario}</span>
          </div>
        )}
      </div>
    </Tarjeta>
  );
};
