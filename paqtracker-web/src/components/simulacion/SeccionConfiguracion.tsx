import React from 'react';
import { cn } from '../../lib/clases';
import { Tarjeta } from '../ui';

/**
 * Sección numerada del formulario de una simulación nueva. Lleva `id` para que la lista de preparación del
 * costado pueda llevar a ella, y `acciones` para un estado breve a la derecha del título.
 */
export const SeccionConfiguracion: React.FC<{
  id: string;
  numero: string;
  titulo: string;
  descripcion?: React.ReactNode;
  acciones?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ id, numero, titulo, descripcion, acciones, className, children }) => (
  <Tarjeta
    id={id}
    className={cn('scroll-mt-4', className)}
    titulo={
      <>
        <span aria-hidden="true" className="mr-3 text-body-sm font-normal tabular-nums text-neutral-600">
          {numero}
        </span>
        {titulo}
      </>
    }
    descripcion={descripcion}
    titularClassName="gap-1.5"
    acciones={acciones}
    // pt-2: el encabezado ya deja 12 px; con 20 px el contenido no queda pegado a su título.
    cuerpoClassName="flex flex-col gap-3 pt-2"
  >
    {children}
  </Tarjeta>
);
