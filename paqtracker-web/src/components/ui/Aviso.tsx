import React from 'react';
import { AlertTriangle, CheckCircle2, Info, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/clases';
import { BotonCerrar, type TonoBotonCerrar } from './BotonCerrar';

// Mensaje con ícono (los mismos de layout/Avisos.tsx: AlertTriangle y CheckCircle2). Reemplaza los bordes
// izquierdos de 3 px, las cajas de color sueltas y los errores en rojo sin ícono. En línea por defecto; con
// `flotante` es la tarjeta de estado que se apila sobre el mapa (dato atrasado, críticos, sin pedidos, averías).

export type TonoAviso = 'info' | 'ok' | 'warn' | 'critical' | 'neutral';

const CAJA: Record<TonoAviso, string> = {
  info: 'bg-info-50 border-info-600/25 text-info-700',
  ok: 'bg-ok-50 border-ok-600/25 text-ok-700',
  warn: 'bg-warn-50 border-warn-500/40 text-warn-700',
  critical: 'bg-critical-50 border-critical-600/25 text-critical-600',
  neutral: 'bg-neutral-50 border-neutral-200 text-neutral-700',
};

// Sobre el mapa la tarjeta necesita más borde para despegarse del fondo, y la neutra va en superficie blanca.
const CAJA_FLOTANTE: Partial<Record<TonoAviso, string>> = {
  warn: 'border-warn-500',
  critical: 'border-critical-600/40',
  neutral: 'bg-superficie text-neutral-900',
};

const TEXTO: Record<TonoAviso, string> = {
  info: 'text-info-700',
  ok: 'text-ok-700',
  warn: 'text-warn-700',
  critical: 'text-critical-600',
  neutral: 'text-neutral-600',
};

const ICONO: Record<TonoAviso, LucideIcon> = {
  info: Info,
  ok: CheckCircle2,
  warn: AlertTriangle,
  critical: AlertTriangle,
  neutral: Info,
};

const CERRAR: Record<TonoAviso, TonoBotonCerrar> = {
  info: 'neutro',
  ok: 'neutro',
  warn: 'advertencia',
  critical: 'critico',
  neutral: 'neutro',
};

interface AvisoProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'role' | 'title'> {
  tono?: TonoAviso;
  titulo?: React.ReactNode;
  /** Botón de la acción siguiente, a la derecha. */
  accion?: React.ReactNode;
  /** Solo ícono y texto, sin caja: para mensajes bajo un formulario o un botón. */
  compacto?: boolean;
  /** `alert` para errores que aparecen tras una acción; `status` para avisos que cambian solos. */
  role?: 'alert' | 'status';
  icono?: LucideIcon | null;
  /** Marca propia en lugar del ícono (p. ej. la del semáforo). */
  marca?: React.ReactNode;
  /** Tarjeta que flota sobre el mapa: con sombra, que se puede tocar y que entra con una subida corta. */
  flotante?: boolean;
  /** Muestra el botón de cerrar a la derecha, después de la acción. */
  onCerrar?: () => void;
  /** Qué se cierra: «Cerrar aviso de conexión». */
  etiquetaCerrar?: string;
  tituloCerrar?: string;
}

export const Aviso: React.FC<AvisoProps> = ({
  tono = 'info',
  titulo,
  accion,
  compacto = false,
  role,
  icono,
  marca,
  flotante = false,
  onCerrar,
  etiquetaCerrar = 'Cerrar aviso',
  tituloCerrar,
  className,
  children,
  ...resto
}) => {
  const Icono = icono === null ? null : (icono ?? ICONO[tono]);
  return (
    <div
      role={role}
      {...resto}
      // Marca para que la columna del mapa pueda contar las tarjetas (ver `ColumnaAvisos`).
      data-aviso-flotante={flotante ? '' : undefined}
      className={cn(
        'flex items-start gap-2 text-body-sm',
        compacto ? TEXTO[tono] : cn('rounded-card border px-3 py-2.5', CAJA[tono], flotante && CAJA_FLOTANTE[tono], onCerrar && 'pr-1.5'),
        // `self-stretch`: apiladas en la columna del mapa, todas las tarjetas miden lo que la más ancha (las píldoras no).
        flotante && 'pointer-events-auto max-w-full self-stretch shadow-overlay motion-safe:animate-subir',
        className,
      )}
    >
      {marca ? (
        <span className="flex size-4 shrink-0 items-center justify-center">{marca}</span>
      ) : (
        Icono && <Icono className="mt-px size-4 shrink-0" aria-hidden="true" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children && <div className={cn(!compacto && titulo ? 'text-neutral-700' : undefined)}>{children}</div>}
      </div>
      {(accion || onCerrar) && (
        <div className="flex shrink-0 items-center gap-1 self-center">
          {accion}
          {onCerrar && <BotonCerrar etiqueta={etiquetaCerrar} titulo={tituloCerrar} tono={CERRAR[tono]} onClick={onCerrar} />}
        </div>
      )}
    </div>
  );
};
