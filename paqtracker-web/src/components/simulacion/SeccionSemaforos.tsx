import React, { useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useRangosGlobales } from '../../hooks/useRangosSemaforo';
import type { RangosSemaforoApi } from '../../types/api';
import { Aviso, Boton, FilaDato, Insignia } from '../ui';
import { EditorRangosSemaforo } from '../semaforo/EditorRangosSemaforo';
import { mismosRangos, useFormularioRangos } from '../semaforo/formularioRangos';
import { SeccionConfiguracion } from './SeccionConfiguracion';
import { filasRangos } from './textoRangos';

// Sección "Semáforos" de una simulación nueva. Cada simulación lleva sus propios rangos, fijados al crearla:
// por defecto copia los globales vigentes (los de Configuración) y el operador puede ajustarlos solo para
// esta corrida. Colapsada, muestra los que se usarán; expandida, los edita con la misma vista que Configuración.

export interface EstadoSemaforos {
  /** Rangos propios que se envían al crear la simulación; null para que el servidor copie los globales. */
  rangos: RangosSemaforoApi | null;
  /** Falso mientras los rangos escritos están incompletos o fuera de orden: no deja ejecutar. */
  valido: boolean;
  /** Verdadero si se envían rangos distintos de los globales. */
  personalizados: boolean;
}

interface SeccionSemaforosProps {
  /** Rangos con los que arrancar personalizando (al duplicar una simulación); null para partir de los globales. */
  iniciales: RangosSemaforoApi | null;
  onCambio: (estado: EstadoSemaforos) => void;
  className?: string;
}

export const SeccionSemaforos: React.FC<SeccionSemaforosProps> = ({ iniciales, onCambio, className }) => {
  const globales = useRangosGlobales();
  const [personalizando, setPersonalizando] = useState(iniciales !== null);
  const [tocado, setTocado] = useState(false);
  const { formulario, rangos, errores, hayErrores, cambiar, reemplazar } = useFormularioRangos(iniciales ?? globales);

  const distintos = personalizando && !mismosRangos(rangos, globales);
  const valido = !personalizando || !hayErrores;
  useEffect(() => {
    onCambio({ rangos: distintos && valido ? rangos : null, valido, personalizados: distintos });
  }, [distintos, valido, rangos, onCambio]);

  const personalizar = () => {
    reemplazar(globales);
    setTocado(false);
    setPersonalizando(true);
  };
  const volverALosGlobales = () => {
    reemplazar(globales);
    setPersonalizando(false);
  };

  return (
    <SeccionConfiguracion
      id="seccion-semaforos"
      numero="06"
      titulo="Semáforos"
      className={className}
      descripcion="Rangos con los que esta simulación colorea pedidos, unidades y almacenes. Se fijan al crearla y no cambian después."
      acciones={<Insignia tono={distintos ? 'primary' : 'neutral'}>{distintos ? 'Personalizados' : 'Globales'}</Insignia>}
    >
      {personalizando ? (
        <>
          <div onBlur={() => setTocado(true)}>
            <EditorRangosSemaforo
              idBase="simulacion"
              formulario={formulario}
              rangos={rangos}
              onCambiar={cambiar}
              errores={tocado ? errores : undefined}
              enColumnas
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Boton variante="fantasma" tamano="sm" onClick={volverALosGlobales}>
              Volver a los globales
            </Boton>
            <span className="text-body-sm text-neutral-600">Solo valen para esta simulación: los globales no cambian.</span>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col">
            {filasRangos(globales).map(([etiqueta, valor]) => (
              <FilaDato key={etiqueta} separador texto etiqueta={etiqueta} valor={valor} />
            ))}
          </div>
          <Aviso tono="neutral" compacto>
            Son los globales vigentes (Configuración). Esta simulación los copia al crearse.
          </Aviso>
          <Boton variante="secundario" icono={SlidersHorizontal} onClick={personalizar} aria-expanded={false} className="self-start">
            Personalizar rangos
          </Boton>
        </>
      )}
    </SeccionConfiguracion>
  );
};
