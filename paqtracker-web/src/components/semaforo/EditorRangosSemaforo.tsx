import React from 'react';
import { NOMBRE_RANGO, type GrupoRango } from '../../config/rangosSemaforo';
import { cn } from '../../lib/clases';
import { COLOR_SEMAFORO, COLOR_STOCK } from '../../lib/semaforo';
import type { RangosSemaforoApi } from '../../types/api';
import { MarcaSemaforo } from '../map/simbolos';
import { Entrada } from '../ui';
import { GRUPOS, bandasDe, type Formulario, type Grupo, type Umbral } from './formularioRangos';

// Editor de los rangos del semáforo: un grupo por semáforo, con sus umbrales en porcentaje y una barra que
// muestra cómo queda el 0–100 % partido en bandas. Lo comparten el diálogo de Configuración (rangos globales)
// y la sección "Semáforos" de una simulación nueva (rangos propios de esa corrida). Es un formulario sin
// estado de guardado: quien lo usa decide qué hacer con los valores (`useFormularioRangos`).

const VACIO_HUECO = 'repeating-linear-gradient(45deg, #FFFFFF 0 3px, #CBD5E1 3px 5px)';

/**
 * Barra del 0 al 100 %: cada banda con su color y, debajo, su nombre y rango en texto con la misma forma que
 * en el mapa, para no depender solo del color. Cambia mientras se escribe.
 */
const VistaPreviaBandas: React.FC<{ grupo: GrupoRango; rangos: RangosSemaforoApi }> = ({ grupo, rangos }) => {
  const bandas = bandasDe(grupo, rangos);
  if (!bandas) {
    return (
      <p className="rounded-control border border-dashed border-neutral-300 px-2 py-1.5 text-caption text-neutral-600">
        La vista previa aparece cuando los umbrales están completos y en orden.
      </p>
    );
  }
  const colores = grupo === 'inventario' ? COLOR_STOCK : COLOR_SEMAFORO;
  const visibles = bandas.filter((b) => b.hasta > b.desde);
  return (
    <div className="flex flex-col gap-1.5">
      <div aria-hidden="true" className="flex h-2.5 w-full overflow-hidden rounded-full border border-neutral-200">
        {visibles.map((b) => (
          <span
            key={b.nivel}
            style={{
              width: `${(b.hasta - b.desde) * 100}%`,
              background: b.nivel === 'VACIO' && grupo === 'ocupacionUnidad' ? VACIO_HUECO : colores[b.nivel],
            }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-0.5 text-caption text-neutral-700" aria-label={`Bandas de ${NOMBRE_RANGO[grupo].toLowerCase()}`}>
        {visibles.map((b) => (
          <li key={b.nivel} className="flex items-center gap-1.5">
            <MarcaSemaforo nivel={b.nivel} stock={grupo === 'inventario'} />
            <span>{b.nombre}</span>
            <span className="ml-auto tabular-nums text-neutral-600">{b.texto}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

// ── Editor ────────────────────────────────────────────────────────────────────────────────────────────

interface EditorRangosSemaforoProps {
  formulario: Formulario;
  rangos: RangosSemaforoApi;
  onCambiar: (grupo: Grupo, umbral: Umbral, valor: string) => void;
  /** Prefijo de los ids de los campos, para no repetirlos si hay dos editores en pantalla. */
  idBase: string;
  /** Errores de cada grupo, junto a sus campos; sin ellos, quien lo usa los muestra por su cuenta. */
  errores?: Record<GrupoRango, string[]>;
  /** Los tres grupos en una fila (pantalla ancha) con los campos apilados, en vez de uno bajo otro. */
  enColumnas?: boolean;
  disabled?: boolean;
  /** Para dar el foco al primer campo al abrir un diálogo. */
  primerCampo?: React.Ref<HTMLInputElement>;
}

export const EditorRangosSemaforo: React.FC<EditorRangosSemaforoProps> = ({
  formulario,
  rangos,
  onCambiar,
  idBase,
  errores,
  enColumnas = false,
  disabled = false,
  primerCampo,
}) => (
  <div className={cn('grid gap-3', enColumnas && 'lg:grid-cols-3')}>
    {GRUPOS.map(({ grupo, mide, campos }, indiceGrupo) => {
      const mensajes = errores?.[grupo] ?? [];
      const idError = `${idBase}-${grupo}-error`;
      return (
        <fieldset key={grupo} className="flex min-w-0 flex-col gap-2 rounded-card border border-neutral-200 px-3 pb-3 pt-1.5">
          <legend className="px-1 text-body font-semibold text-neutral-900">{NOMBRE_RANGO[grupo]}</legend>
          <p className="text-body-sm text-neutral-600">{mide}</p>
          <div className={cn('grid gap-2', enColumnas ? 'grid-cols-1' : 'grid-cols-3')}>
            {campos.map(({ umbral, etiqueta }, indiceCampo) => (
              <label key={umbral} className="flex flex-col gap-0.5 text-body-sm font-medium text-neutral-700">
                {etiqueta}
                <span className="flex items-center gap-1">
                  <Entrada
                    ref={indiceGrupo === 0 && indiceCampo === 0 ? primerCampo : undefined}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="any"
                    value={formulario[grupo][umbral] ?? ''}
                    onChange={(evento) => onCambiar(grupo, umbral, evento.target.value)}
                    disabled={disabled}
                    aria-label={`${NOMBRE_RANGO[grupo]}: ${etiqueta.toLowerCase()} (%)`}
                    aria-invalid={mensajes.length > 0 || undefined}
                    aria-describedby={mensajes.length > 0 ? idError : undefined}
                    className="font-normal tabular-nums"
                  />
                  <span aria-hidden="true">%</span>
                </span>
              </label>
            ))}
          </div>
          <VistaPreviaBandas grupo={grupo} rangos={rangos} />
          {mensajes.length > 0 && (
            <p id={idError} className="text-caption text-critical-600">
              {mensajes.join(' ')}
            </p>
          )}
        </fieldset>
      );
    })}
  </div>
);
