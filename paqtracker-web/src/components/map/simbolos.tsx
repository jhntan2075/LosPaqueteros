import React, { useId } from 'react';
import { COLOR_SEMAFORO, COLOR_STOCK, type NivelCarga } from '../../lib/semaforo';
import { useTemaOscuro } from '../../hooks/useTemaOscuro';
import { COLOR_AVERIA, COLOR_ICONO_OSCURO } from './iconosVehiculo';

// Símbolos del mapa como elementos SVG, con la geometría de los frames de Figma (pin de destino,
// depósito central e intermedio). Los usan el mapa y su leyenda, para que la leyenda muestre
// exactamente lo que se ve en el mapa. Cada símbolo se dibuja respecto de su punto de anclaje (0, 0).

const SOMBRA = 'drop-shadow(0px 1px 1.5px rgba(0,0,0,0.24))';

/** Tamaño de los íconos dentro del mapa respecto de su dibujo; la leyenda los ajusta a su propia caja. */
export const ESCALA_ICONO = 0.75;
/** Radio (px) del área de clic de un objeto del mapa: 24 px aunque el dibujo sea más chico (WCAG 2.5.8). */
export const RADIO_CLIC = 12;

/** Área de clic invisible bajo el dibujo de un objeto del mapa. */
export const AreaClic: React.FC<{ y?: number }> = ({ y = 0 }) => <circle data-area-clic cx="0" cy={y} r={RADIO_CLIC} fill="transparent" />;

/** Marcador del pedido que una unidad está entregando en este momento: distinto de los colores de holgura. */
export const COLOR_EN_ENTREGA = '#7C3AED';

/**
 * Bloqueo (D2–D3): magenta frambuesa, fuera de la paleta del semáforo (ΔE00 ≥ 19 con su rojo). Aspa
 * 6,04:1 sobre el fondo y 4,90:1 sobre la malla. La línea del tramo es translúcida, para ver lo que
 * pasa debajo; con OPACIDAD_LINEA_BLOQUEO queda en 4,06:1 sobre blanco y 3,56:1 sobre la malla (≥ 3:1).
 */
export const COLOR_BLOQUEO = '#BE185D';
/** Fondo del aspa: claro del mismo tono; el aspa contrasta 5,14:1 sobre él. */
export const FONDO_BLOQUEO = '#FCE7F3';
export const OPACIDAD_LINEA_BLOQUEO = 0.85;
/**
 * Rutas (C34): lo recorrido en gris sólido y lo pendiente punteado, ambos a 3:1 o más sobre el lienzo. El
 * pendiente se colorea por holgura en el mapa (lib/rutasMapa.ts); este gris queda para el regreso al almacén.
 */
export const COLOR_RUTA_RECORRIDA = '#7B8AA1';
export const COLOR_RUTA_PENDIENTE = '#5B6B84';
/** Grosor (px) de la cinta rayada del tramo bloqueado: se ve aun con muchas rutas encima. */
export const GROSOR_LINEA_BLOQUEO = 4.5;

/** Radio (px, sin escala) del marcador de destino. */
export const RADIO_MARCADOR_DESTINO = 10;

/** Marca blanca del marcador: la holgura no se distingue solo por el color (WCAG 1.4.1). */
const MarcaHolgura: React.FC<{ color: string }> = ({ color }) => {
  if (color === COLOR_SEMAFORO.VERDE) {
    return <rect data-marca="cuadrado" x="-3" y="-3" width="6" height="6" rx="0.5" fill="#FFFFFF" />;
  }
  if (color === COLOR_SEMAFORO.AMBAR) {
    return <path data-marca="triangulo" d="M0 -4.5L4.5 3.2H-4.5Z" fill="#FFFFFF" />;
  }
  return <circle r="3" fill="#FFFFFF" />;
};

/**
 * Marcador de destino: un círculo centrado en el nodo de entrega, así que las rutas llegan a su centro y el
 * anillo de selección es concéntrico. El color es la holgura del pedido; el crítico lleva además un signo de
 * admiración.
 */
export const MarcadorDestino: React.FC<{ color: string; critico?: boolean }> = ({ color, critico = false }) => (
  <>
    <circle r={RADIO_MARCADOR_DESTINO} fill={color} stroke="#FFFFFF" strokeWidth="1.5" filter={SOMBRA} />
    {critico ? (
      <g data-marca="exclamacion">
        <rect x="-1" y="-5.5" width="2" height="5.5" rx="1" fill="#FFFFFF" />
        <circle cy="2.9" r="1.2" fill="#FFFFFF" />
      </g>
    ) : (
      <MarcaHolgura color={color} />
    )}
  </>
);

/** Depósito central (28 × 26, centrado en el nodo): silueta rellena con puerta. */
export const AlmacenCentral: React.FC = () => (
  <>
    <path d="M0 -13L14 -4V13H-14V-4L0 -13Z" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" filter={SOMBRA} />
    <rect x="-4" y="3" width="8" height="10" rx="1" fill="#FFFFFF" />
  </>
);

/** Interior de la silueta del depósito intermedio (el contorno de 2 px queda fuera): de y = -9,8 a y = 10. */
const INTERIOR_ALMACEN = 'M0 -9.8L11 -2.47V10H-11V-2.47Z';
const TOP_INTERIOR = -9.8;
const ALTO_INTERIOR = 19.8;

/**
 * Depósito intermedio (24 × 22, centrado en el nodo): misma silueta sin rellenar. Todo el interior es el
 * medidor de stock: se llena de abajo hacia arriba hasta el nivel y, lleno, queda por completo del color
 * del semáforo, que es también el del contorno.
 */
export const AlmacenIntermedio: React.FC<{ color: string; fraccionStock?: number }> = ({ color, fraccionStock }) => {
  const idRecorte = `almacen-interior-${useId().replace(/:/g, '')}`;
  const alto = ALTO_INTERIOR * Math.min(1, Math.max(0, fraccionStock ?? 0));
  return (
    <>
      <path d="M0 -11L12 -3V11H-12V-3L0 -11Z" fill="#FFFFFF" stroke={color} strokeWidth="2" strokeLinejoin="round" filter={SOMBRA} />
      <clipPath id={idRecorte}>
        <path d={INTERIOR_ALMACEN} />
      </clipPath>
      <g clipPath={`url(#${idRecorte})`} data-medidor-stock>
        <rect x="-11" y={TOP_INTERIOR} width="22" height={ALTO_INTERIOR} fill="#E2E8F0" />
        {fraccionStock !== undefined && alto > 0 && <rect x="-11" y={TOP_INTERIOR + ALTO_INTERIOR - alto} width="22" height={alto} fill={color} />}
      </g>
    </>
  );
};

/**
 * Marca de 9 px del semáforo + vacío: la forma también distingue el nivel (anillo vacío, cuadrado verde,
 * triángulo ámbar, círculo rojo), para no depender solo del color (WCAG 1.4.1).
 */
export const MarcaSemaforo: React.FC<{ nivel: NivelCarga; titulo?: string; stock?: boolean; tam?: number }> = ({
  nivel,
  titulo,
  stock = false,
  tam = 9,
}) => (
  <svg width={tam} height={tam} viewBox="0 0 9 9" className="shrink-0" role={titulo ? 'img' : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
    {nivel === 'VACIO' && <circle cx="4.5" cy="4.5" r="3.5" fill="#FFFFFF" stroke={(stock ? COLOR_STOCK : COLOR_SEMAFORO).VACIO} strokeWidth="1.5" />}
    {nivel === 'VERDE' && <rect x="0.5" y="0.5" width="8" height="8" rx="1" fill={COLOR_SEMAFORO.VERDE} />}
    {nivel === 'AMBAR' && <path d="M4.5 0.5L8.6 8H0.4L4.5 0.5Z" fill={COLOR_SEMAFORO.AMBAR} />}
    {nivel === 'ROJO' && <circle cx="4.5" cy="4.5" r="4" fill={COLOR_SEMAFORO.ROJO} />}
  </svg>
);

/**
 * Alerta de stock bajo (LE-078) sobre la esquina del almacén intermedio: insignia oscura con "!",
 * fuera de los colores del semáforo para no confundirse con la ocupación.
 */
export const InsigniaStockBajo: React.FC = () => (
  <g aria-hidden="true">
    <circle r="6" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.5" />
    <path d="M0 -3V0.8" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
    <circle cy="3" r="0.9" fill="#FFFFFF" />
  </g>
);

const OCTAGONO = 'M-2.9 -7L2.9 -7L7 -2.9L7 2.9L2.9 7L-2.9 7L-7 2.9L-7 -2.9Z';
const RADIO_ANILLO = 10;

/**
 * Insignias (avería, refrigerio): disco del anillo, su borde y lo que va sobre el cuerpo de color (número, tazón),
 * según el tema. En oscuro el disco y los trazos usan el color del lienzo y el cuerpo, la variante clara del color
 * (la misma que el ícono de la unidad, ≥ 3:1 sobre el lienzo): el número pasa a oscuro para seguir legible.
 */
const PIEL_INSIGNIA = {
  claro: { disco: '#FFFFFF', borde: '#E2E8F0', sobreColor: '#FFFFFF' },
  oscuro: { disco: '#0F1729', borde: '#3C4A64', sobreColor: '#0F1729' },
};
/** El color de una insignia en el tema vigente. */
const colorEnTema = (color: string, oscuro: boolean) => (oscuro && COLOR_ICONO_OSCURO[color]) || color;

/**
 * Insignia de avería (D10–D13) centrada en (0, 0): número del tipo sobre una forma propia de cada tipo
 * (1 círculo, 2 rombo, 3 octágono) y con su color. Con `restante` (0–1), un anillo alrededor se vacía a
 * medida que se acerca la reincorporación.
 */
export const InsigniaAveria: React.FC<{ tipo: 1 | 2 | 3; restante?: number }> = ({ tipo, restante }) => {
  const oscuro = useTemaOscuro() === 'oscuro';
  const piel = PIEL_INSIGNIA[oscuro ? 'oscuro' : 'claro'];
  const color = colorEnTema(COLOR_AVERIA[tipo], oscuro);
  const perimetro = 2 * Math.PI * RADIO_ANILLO;
  return (
    <g>
      {restante !== undefined && (
        <>
          <circle r={RADIO_ANILLO} fill={piel.disco} stroke={piel.borde} strokeWidth="2.5" filter={SOMBRA} />
          <circle
            r={RADIO_ANILLO}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeDasharray={`${perimetro * Math.min(1, Math.max(0, restante))} ${perimetro}`}
            transform="rotate(-90)"
          />
        </>
      )}
      {tipo === 1 && <circle r="6.5" fill={color} />}
      {tipo === 2 && <path d="M0 -7.5L7.5 0L0 7.5L-7.5 0Z" fill={color} />}
      {tipo === 3 && <path d={OCTAGONO} fill={color} />}
      <text y="3.9" textAnchor="middle" fontSize="11" fontWeight="600" fill={piel.sobreColor}>
        {tipo}
      </text>
    </g>
  );
};

/** Gris pizarra del refrigerio: algo planificado, no una incidencia (slate-600, 7,6:1 sobre blanco). */
export const COLOR_REFRIGERIO = '#475569';

/**
 * Insignia de refrigerio centrada en (0, 0): tazón humeante blanco sobre círculo gris pizarra. Con `restante`
 * (0–1), un anillo alrededor se vacía a medida que se acerca la hora en que la unidad vuelve a moverse.
 */
export const InsigniaRefrigerio: React.FC<{ restante?: number }> = ({ restante }) => {
  const oscuro = useTemaOscuro() === 'oscuro';
  const piel = PIEL_INSIGNIA[oscuro ? 'oscuro' : 'claro'];
  // Gris pizarra más claro en oscuro (slate-400, 7:1 sobre el lienzo).
  const color = oscuro ? '#94A3B8' : COLOR_REFRIGERIO;
  const perimetro = 2 * Math.PI * RADIO_ANILLO;
  return (
    <g>
      {restante !== undefined && (
        <>
          <circle r={RADIO_ANILLO} fill={piel.disco} stroke={piel.borde} strokeWidth="2.5" filter={SOMBRA} />
          <circle
            r={RADIO_ANILLO}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeDasharray={`${perimetro * Math.min(1, Math.max(0, restante))} ${perimetro}`}
            transform="rotate(-90)"
          />
        </>
      )}
      <circle r="7" fill={color} />
      {/* Vapor, palillos y tazón con su base. */}
      <g fill="none" stroke={piel.sobreColor} strokeWidth="0.9" strokeLinecap="round">
        <path d="M-2.4 -4.6Q-3.2 -3.6 -2.4 -2.6M-0.6 -4.8Q-1.4 -3.8 -0.6 -2.8" />
        <path d="M2.2 -5L1.2 -1.4M3.6 -4.6L2.4 -1.2" />
      </g>
      <path d="M-4.4 -1H4.4Q4.2 2.6 0 3.1Q-4.2 2.6 -4.4 -1Z" fill={piel.sobreColor} />
      <rect x="-1.6" y="3.3" width="3.2" height="1" rx="0.5" fill={piel.sobreColor} />
    </g>
  );
};

/**
 * Tramo bloqueado: aspa magenta sobre fondo claro con borde, centrada en el punto medio del tramo. Con `pulso`
 * (en el mapa), un anillo se expande y desvanece para llamar la atención (sin movimiento con reduced-motion).
 */
export const MarcaBloqueo: React.FC<{ pulso?: boolean }> = ({ pulso = false }) => (
  <>
    {pulso && <circle data-pulso-bloqueo className="bloqueo-pulso" r="9" fill={COLOR_BLOQUEO} pointerEvents="none" />}
    <circle r="9" fill={FONDO_BLOQUEO} stroke={COLOR_BLOQUEO} strokeWidth="2" filter={SOMBRA} />
    <path d="M -4 -4 L 4 4 M -4 4 L 4 -4" stroke={COLOR_BLOQUEO} strokeWidth="2.5" strokeLinecap="round" />
  </>
);

/** Largo (px) de cada barrera perpendicular en los extremos del tramo bloqueado. */
const LARGO_BARRERA = 11;

/**
 * Tramo bloqueado como cinta de obra: franja rayada magenta/blanco de GROSOR_LINEA_BLOQUEO px con contorno
 * blanco, y una barrera perpendicular en cada extremo. `a` y `z` son los extremos en píxeles.
 */
export const TramoBloqueado: React.FC<{ a: { x: number; y: number }; z: { x: number; y: number } }> = ({ a, z }) => {
  const idRayado = `bloqueo-rayado-${useId().replace(/:/g, '')}`;
  const largo = Math.hypot(z.x - a.x, z.y - a.y) || 1;
  // Normal unitaria al tramo, para orientar las barreras.
  const n = { x: -(z.y - a.y) / largo, y: (z.x - a.x) / largo };
  const barrera = (p: { x: number; y: number }) => ({
    x1: p.x - (n.x * LARGO_BARRERA) / 2,
    y1: p.y - (n.y * LARGO_BARRERA) / 2,
    x2: p.x + (n.x * LARGO_BARRERA) / 2,
    y2: p.y + (n.y * LARGO_BARRERA) / 2,
  });
  return (
    <g data-tramo-bloqueado pointerEvents="none">
      <defs>
        <pattern id={idRayado} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill={COLOR_BLOQUEO} />
          <rect width="2.5" height="10" fill="#FFFFFF" />
        </pattern>
      </defs>
      <line x1={a.x} y1={a.y} x2={z.x} y2={z.y} stroke="#FFFFFF" strokeWidth={GROSOR_LINEA_BLOQUEO + 2.5} strokeLinecap="butt" />
      <line
        data-cinta-bloqueo
        x1={a.x}
        y1={a.y}
        x2={z.x}
        y2={z.y}
        stroke={`url(#${idRayado})`}
        strokeWidth={GROSOR_LINEA_BLOQUEO}
        strokeLinecap="butt"
        opacity={OPACIDAD_LINEA_BLOQUEO}
      />
      {[a, z].map((p, i) => (
        <g key={i}>
          <line {...barrera(p)} stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <line {...barrera(p)} stroke={COLOR_BLOQUEO} strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
};

/** Tramo bloqueado, como en el mapa, para la leyenda y la lista de atención. */
export const LineaBloqueo: React.FC = () => <TramoBloqueado a={{ x: -11, y: 0 }} z={{ x: 11, y: 0 }} />;

/** Radio (px) del círculo de un marcador de unidades juntas. */
export const RADIO_MARCADOR_PX = 13;

/**
 * Marcador de unidades juntas: círculo blanco con el borde del color de la peor carga y la cantidad de
 * unidades; con averiadas lleva además un anillo punteado.
 */
export const MarcadorGrupo: React.FC<{ color: string; cantidad: number; averiadas?: boolean }> = ({ color, cantidad, averiadas = false }) => (
  <>
    <circle r={RADIO_MARCADOR_PX} fill="#FFFFFF" stroke={color} strokeWidth="4" />
    {averiadas && <circle r={RADIO_MARCADOR_PX + 4} fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="2 2" />}
    <text textAnchor="middle" y="4.5" fill="#1E293B" fontSize="13" fontWeight="600" className="tabular-nums" pointerEvents="none">
      {cantidad}
    </text>
  </>
);
