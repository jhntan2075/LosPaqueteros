import React, { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, FolderOpen, Loader2, Upload, X } from 'lucide-react';
import type { ColaArchivos } from '../../hooks/useColaArchivos';
import { cn } from '../../lib/clases';
import { filtrarPorTipo, mesesTexto, textoAvance, type ItemArchivo } from '../../lib/archivosSimulacion';
import { formatearMiles } from '../../lib/formato';
import { ARCHIVO_POR_MES, NOMBRE_REGISTRO } from '../../services/servicioArchivos';
import type { TipoArchivo } from '../../types/simulacion';
import { Aviso, Boton } from '../ui';

// Archivos de un tipo (pedidos, bloqueos o mantenimiento) de una simulación: se arrastran o se eligen (también una
// carpeta), cada uno tiene su fila con su estado y se puede quitar o reintentar uno solo. La subida corre en segundo
// plano (useColaArchivos); aquí solo se muestra.

const ESTADO_FILA = {
  'en-cola': { icono: Clock, clase: 'text-neutral-500', texto: 'En cola' },
  subiendo: { icono: Loader2, clase: 'animate-spin text-primary-600', texto: 'Guardando…' },
  listo: { icono: CheckCircle2, clase: 'text-ok-600', texto: 'Listo' },
  error: { icono: AlertTriangle, clase: 'text-critical-600', texto: 'Con error' },
} as const;

const VACIO_POR_TIPO: Record<TipoArchivo, string> = {
  pedidos: 'Aún no subes ningún archivo',
  bloqueos: 'Sin archivo, no habrá bloqueos',
  mantenimiento: 'Sin archivo, no habrá mantenimientos',
};

const Fila: React.FC<{ tipo: TipoArchivo; item: ItemArchivo; onQuitar: () => void; onReintentar: () => void }> = ({ tipo, item, onQuitar, onReintentar }) => {
  const estado = ESTADO_FILA[item.estado];
  const Icono = estado.icono;
  const nombres = NOMBRE_REGISTRO[tipo];
  const enCurso = item.estado === 'en-cola' || item.estado === 'subiendo';
  return (
    <li className="flex flex-col gap-0.5 border-b border-neutral-200 px-2.5 py-1.5 text-body-sm last:border-b-0">
      <div className="flex items-center gap-2">
        <Icono className={cn('size-4 shrink-0', estado.clase)} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate tabular-nums text-neutral-900" title={item.nombre}>
          {item.nombre}
        </span>
        <span className="whitespace-nowrap tabular-nums text-neutral-600">
          {item.quitando
            ? 'Quitando…'
            : item.estado === 'listo'
              ? `${formatearMiles(item.registros)} ${item.registros === 1 ? nombres.singular : nombres.plural}${item.mes ? ` · ${item.mes}` : ''}`
              : estado.texto}
        </span>
        {item.estado === 'error' && item.reintentable && (
          <Boton variante="fantasma" tamano="sm" onClick={onReintentar} className="text-primary-600 hover:text-primary-700">
            Reintentar
          </Boton>
        )}
        <Boton
          variante="fantasma"
          tamano="sm"
          disabled={item.quitando}
          onClick={onQuitar}
          icono={X}
          aria-label={`${enCurso ? 'Cancelar' : 'Quitar'} ${item.nombre}`}
          title={enCurso ? 'Cancelar' : 'Quitar'}
          className="text-neutral-600"
        />
      </div>
      {item.estado === 'error' && item.motivo && <p className="pl-6 text-critical-700">{item.motivo}</p>}
    </li>
  );
};

export const RanuraArchivos: React.FC<{
  tipo: TipoArchivo;
  etiqueta: string;
  ayuda: string;
  cola: ColaArchivos;
  /** Mes (YYYYMM) que toma un único archivo sin mes en el nombre. */
  respaldoMes: string | null;
}> = ({ tipo, etiqueta, ayuda, cola, respaldoMes }) => {
  const entrada = useRef<HTMLInputElement>(null);
  const carpeta = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [ignorados, setIgnorados] = useState(0);
  const id = `archivo-${tipo}`;
  const { items, resumen, hayEnCurso } = cola;
  const hayArchivos = items.length > 0;
  const nombres = NOMBRE_REGISTRO[tipo];
  const porMes = ARCHIVO_POR_MES[tipo];
  const terminado = hayArchivos && !hayEnCurso && resumen.errores === 0;

  const elegir = (archivos: File[], filtrar: boolean) => {
    if (archivos.length === 0) return;
    if (filtrar) {
      const { coinciden, ignorados: fuera } = filtrarPorTipo(tipo, archivos);
      setIgnorados(fuera);
      cola.agregar(coinciden, respaldoMes);
    } else {
      setIgnorados(0);
      cola.agregar(archivos, respaldoMes);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Etiqueta y ayuda van juntas; el espacio mayor las separa de lo que se sube. */}
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="text-body-sm font-medium text-neutral-700">
          {etiqueta}
        </label>
        <p id={`${id}-ayuda`} className="text-caption text-neutral-600">
          {ayuda}
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => {
          e.preventDefault();
          setEncima(false);
          elegir(Array.from(e.dataTransfer.files), true);
        }}
        className={cn(
          'flex min-h-14 w-full flex-wrap items-center gap-x-2.5 gap-y-1 rounded-control border border-dashed px-2.5 py-1.5 text-body-sm transition-colors',
          encima ? 'border-primary-600 bg-primary-50' : 'border-neutral-400 bg-neutral-50',
        )}
      >
        <span className="min-w-0 flex-1 text-neutral-600">
          {encima ? 'Suelta los archivos aquí' : hayArchivos ? 'Arrastra más archivos aquí o' : `${VACIO_POR_TIPO[tipo]}. Arrástralos aquí o`}
        </span>
        <Boton variante="fantasma" tamano="sm" icono={Upload} onClick={() => entrada.current?.click()} className="text-primary-600 hover:text-primary-700">
          Elegir archivos
        </Boton>
        {tipo !== 'mantenimiento' && (
          <Boton variante="fantasma" tamano="sm" icono={FolderOpen} onClick={() => carpeta.current?.click()} className="text-primary-600 hover:text-primary-700">
            Elegir carpeta
          </Boton>
        )}
        <input
          ref={entrada}
          id={id}
          aria-describedby={`${id}-ayuda`}
          type="file"
          accept=".txt"
          multiple
          className="sr-only"
          onChange={(evento) => {
            elegir(Array.from(evento.target.files ?? []), false);
            evento.target.value = '';
          }}
        />
        <input
          ref={carpeta}
          type="file"
          aria-label={`Carpeta de ${nombres.plural}`}
          // webkitdirectory no está en los tipos de React, pero lo entienden todos los navegadores actuales.
          {...({ webkitdirectory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
          tabIndex={-1}
          className="sr-only"
          onChange={(evento) => {
            elegir(Array.from(evento.target.files ?? []), true);
            evento.target.value = '';
          }}
        />
      </div>

      {ignorados > 0 && (
        <Aviso tono="neutral" compacto>
          Se {ignorados === 1 ? 'ignoró 1 archivo' : `ignoraron ${ignorados} archivos`} que no {ignorados === 1 ? 'es' : 'son'} de {nombres.plural}.
        </Aviso>
      )}

      {hayArchivos && (
        <>
          <div className="flex items-center gap-2 text-body-sm">
            <p role="status" aria-live="polite" className="tabular-nums text-neutral-700">
              {textoAvance(resumen)}
              {resumen.pendientes > 0 ? ` · ${resumen.pendientes} por terminar` : ''}
            </p>
            <div className="h-1 min-w-12 flex-1 overflow-hidden rounded-full bg-neutral-200" aria-hidden="true">
              <div className="h-full bg-primary-600 transition-[width]" style={{ width: `${(resumen.listos / resumen.total) * 100}%` }} />
            </div>
            {items.length > 1 && (
              <Boton variante="fantasma" tamano="sm" onClick={cola.quitarTodos} className="text-neutral-600">
                Quitar todos
              </Boton>
            )}
          </div>
          <ul className="max-h-72 overflow-y-auto rounded-control border border-neutral-300 bg-superficie">
            {items.map((item) => (
              <Fila key={item.id} tipo={tipo} item={item} onQuitar={() => cola.quitar(item.id)} onReintentar={() => cola.reintentar(item.id)} />
            ))}
          </ul>
        </>
      )}

      {cola.errorAlQuitar && (
        <Aviso tono="critical" compacto role="alert">
          {cola.errorAlQuitar}
        </Aviso>
      )}
      {terminado && (
        <Aviso tono="ok" compacto>
          {porMes
            ? `Guardado para esta simulación (${mesesTexto(items.map((i) => i.mes))}).`
            : `Guardado para esta simulación (${items.length} ${items.length === 1 ? 'archivo' : 'archivos'}).`}
        </Aviso>
      )}
    </div>
  );
};
