import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAnuncio } from '../../hooks/useAnuncio';
import { ContextoRanuraAvisos } from '../../hooks/useAvisos';
import { motivoRescate, textoRescate } from '../../lib/operacion';
import type { UnidadOperacion } from '../../types/operacion';
import { Aviso, BotonCerrar } from '../ui';

// Lo que flota sobre un mapa, en Operación y en la corrida: una sola columna centrada bajo el buscador, para que
// los avisos y las píldoras nunca se superpongan. Dos formas, cada una con su significado:
//  · tarjeta (`Aviso flotante`): un estado que pide atención y dura mientras exista (dato atrasado, críticos,
//    sin pedidos, averías); solo cambia el tono.
//  · píldora (`Pildora`): un modo de la vista, neutro y sin alerta (resaltado, seguimiento, solo mapa).

// En el celular las píldoras (`order-1`) van después de las tarjetas y del botón «+N avisos más» (`order-0`).
const CLASE_PILDORA =
  'pointer-events-auto flex min-h-7 max-w-full items-center gap-1.5 rounded-full border border-neutral-200 bg-superficie pl-3 pr-1 text-body-sm text-neutral-900 shadow-xs whitespace-nowrap max-sm:order-1';

/** Tarjetas que se ven a la vez en el celular; las demás quedan tras «+N avisos más». */
const TARJETAS_EN_CELULAR = 2;

/**
 * `solape`: ancho que tapa el panel flotante; la columna se centra en lo que queda libre.
 * `celular`: en pantalla chica la columna usa casi todo el ancho y solo muestra las dos primeras tarjetas (van por
 * prioridad); el resto se despliega con un botón, para que los avisos no se coman el mapa.
 */
export const ColumnaAvisos: React.FC<{ solape: number; celular?: boolean; children: React.ReactNode }> = ({ solape, celular = false, children }) => {
  const columna = useRef<HTMLDivElement>(null);
  const ranura = useRef<HTMLDivElement>(null);
  const registrarRanura = useContext(ContextoRanuraAvisos);
  // El snackbar global (confirmaciones con «Deshacer») se apila aquí, primero, con las tarjetas del mapa.
  useLayoutEffect(() => {
    registrarRanura(ranura.current);
    return () => registrarRanura(null);
  }, [registrarRanura]);
  const [desplegada, setDesplegada] = useState(false);
  const [sobran, setSobran] = useState(0);

  // Cada tarjeta es un hijo directo y decide por sí misma si existe: se cuentan en el DOM, en el orden en que se ven,
  // y se ocultan las que pasan del límite. El observador reacciona a que aparezcan o se cierren.
  useLayoutEffect(() => {
    const el = columna.current;
    if (!el) return;
    const aplicar = () => {
      const tarjetas = Array.from(el.children).filter((hijo): hijo is HTMLElement => hijo instanceof HTMLElement && hijo.hasAttribute('data-aviso-flotante'));
      const exceso = celular ? Math.max(0, tarjetas.length - TARJETAS_EN_CELULAR) : 0;
      tarjetas.forEach((tarjeta, i) => {
        tarjeta.style.display = celular && !desplegada && i >= TARJETAS_EN_CELULAR ? 'none' : '';
      });
      setSobran(exceso);
      if (exceso === 0) setDesplegada(false);
    };
    aplicar();
    const observador = new MutationObserver(aplicar);
    observador.observe(el, { childList: true });
    return () => observador.disconnect();
  }, [celular, desplegada]);

  return (
    <div
      ref={columna}
      className="pointer-events-none absolute left-1/2 top-14 z-10 flex w-max max-w-[calc(100%-96px)] -translate-x-1/2 flex-col items-center gap-1.5 max-sm:max-w-[calc(100%-16px)]"
      style={solape > 0 ? { left: `calc(50% - ${solape / 2}px)` } : undefined}
    >
      {/* Vacía no debe sumar el espacio entre avisos: lo descuenta y el snackbar, cuando está, lo repone. Sus
          regiones (status/alert) quedan siempre montadas para que el lector de pantalla anuncie lo que aparece. */}
      <div ref={ranura} data-ranura-snackbar className="pointer-events-none -mb-1.5 flex flex-col items-center [&>div>*]:mb-1.5" />
      {children}
      {sobran > 0 && (
        <button
          type="button"
          aria-expanded={desplegada}
          onClick={() => setDesplegada((v) => !v)}
          className="pointer-events-auto order-0 min-h-7 rounded-full border border-neutral-200 bg-superficie px-3 text-body-sm font-medium text-primary-700 shadow-xs hover:bg-primary-50"
        >
          {desplegada ? 'Ver menos avisos' : `+${sobran} ${sobran === 1 ? 'aviso' : 'avisos'} más`}
        </button>
      )}
    </div>
  );
};

export const Pildora: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className={CLASE_PILDORA}>{children}</div>;

/** Total de Estado que el mapa está resaltando. */
export const PildoraResaltado: React.FC<{ etiqueta: string; onQuitar: () => void; conEsc?: boolean }> = ({ etiqueta, onQuitar, conEsc = true }) => (
  <Pildora>
    {/* Lo provoca la persona al pulsar un total: no necesita el anunciador de los avisos que aparecen solos. */}
    {/* Las etiquetas pueden ser largas («3 envíos por salir de Intermedio 1 en las próximas 4 h · …»): se recortan con «…» y el título las completa. */}
    <span role="status" title={`Resaltado: ${etiqueta}`} className="min-w-0 truncate">
      Resaltado: {etiqueta}
    </span>
    <BotonCerrar etiqueta="Quitar resaltado" titulo={conEsc ? 'Quitar (Esc)' : 'Quitar'} onClick={onQuitar} />
  </Pildora>
);

/** Avisos de avería que se nombran sobre el mapa; el resto se resume en una tarjeta "+N avisos más". */
const MAX_AVISOS_AVERIA = 2;
const enMinuscula = (texto: string) => texto.charAt(0).toLowerCase() + texto.slice(1);

interface AvisoAveria {
  /** Identifica el aviso para descartarlo: unidad, qué hace y desde cuándo (una avería nueva vuelve a avisar). */
  clave: string;
  /** Unidad que se abre al tocar el aviso. */
  codigo: string;
  texto: string;
  detalle: string;
}

/** Lo que el operador debe entender de las averías en curso: quién rescata a quién, o quién espera y sigue sola. */
function avisosDeAveria(flota: UnidadOperacion[]): AvisoAveria[] {
  const rescates = flota.flatMap((u): AvisoAveria[] => {
    if (!u.rescate) return [];
    const tipo = u.rescate.tipoAveria ? ` (avería tipo ${u.rescate.tipoAveria})` : '';
    return [{ clave: `rescate:${u.codigo}:${u.rescate.unidadAveriada}`, codigo: u.codigo, texto: `${enMinuscula(textoRescate(u.rescate))}${tipo}`, detalle: motivoRescate(u.rescate) }];
  });
  // Tipo 1 con carga y sin trasbordo ni respaldo: la misma unidad entregará cuando la reparen.
  const esperas = flota.flatMap((u): AvisoAveria[] => {
    if (u.estado !== 'AVERIADA' || u.averia?.tipo !== 1 || u.paradas.length === 0 || u.rescatadaPor || u.respaldadaPor) return [];
    const pedidos = [...new Set(u.paradas.map((p) => p.pedido))];
    return [
      {
        clave: `espera:${u.codigo}:${u.averia.desde.getTime()}`,
        codigo: u.codigo,
        texto: `avería tipo 1 · espera la reparación y entrega ella misma ${pedidos.length === 1 ? pedidos[0] : `${pedidos.length} pedidos`}`,
        detalle: `Conserva su carga (${pedidos.join(', ')}): no hace falta otra unidad`,
      },
    ];
  });
  return [...rescates, ...esperas];
}

/** Una avería explicada: la primera línea abre la unidad; el motivo se ve debajo (ya no solo en un tooltip). */
const AvisoDeAveria: React.FC<{ aviso: AvisoAveria; onVer: (codigo: string) => void; onCerrar: () => void }> = ({ aviso, onVer, onCerrar }) => {
  // El anuncio es corto y distinto del texto visible: dice dónde mirar, no lo repite.
  useAnuncio(`averia:${aviso.clave}`, `Aviso de avería en ${aviso.codigo}`);
  return (
    <Aviso flotante tono="warn" onCerrar={onCerrar} etiquetaCerrar={`Cerrar aviso de ${aviso.codigo}`}>
      <button type="button" onClick={() => onVer(aviso.codigo)} className="block text-left font-medium hover:underline">
        <span className="font-semibold">{aviso.codigo}</span> · {aviso.texto}
      </button>
      <p className="text-neutral-700">{aviso.detalle}</p>
    </Aviso>
  );
};

/**
 * Averías en curso explicadas sobre el mapa (revisión 5D): un trasbordo (una unidad se desvía hacia otra) o una
 * avería tipo 1 en que la misma unidad sigue con sus pedidos. Tocar el aviso abre la unidad; la ✕ lo descarta.
 */
export const AvisosAveria: React.FC<{ flota: UnidadOperacion[]; onVer: (codigo: string) => void }> = ({ flota, onVer }) => {
  const [descartados, setDescartados] = useState<ReadonlySet<string>>(new Set());
  const avisos = avisosDeAveria(flota).filter((a) => !descartados.has(a.clave));
  if (avisos.length === 0) return null;
  const resto = avisos.length - MAX_AVISOS_AVERIA;
  const descartar = (claves: string[]) => setDescartados((previos) => new Set([...previos, ...claves]));
  return (
    <>
      {avisos.slice(0, MAX_AVISOS_AVERIA).map((a) => (
        <AvisoDeAveria key={a.clave} aviso={a} onVer={onVer} onCerrar={() => descartar([a.clave])} />
      ))}
      {resto > 0 && (
        <Aviso
          flotante
          tono="neutral"
          icono={null}
          className="items-center py-1.5 font-medium"
          onCerrar={() => descartar(avisos.map((a) => a.clave))}
          etiquetaCerrar="Cerrar todos los avisos de avería"
          tituloCerrar="Cerrar todos"
        >
          {`+${resto} ${resto === 1 ? 'aviso' : 'avisos'} de avería más`}
        </Aviso>
      )}
    </>
  );
};

/** Unidad que la cámara sigue. */
export const PildoraSiguiendo: React.FC<{ codigo: string; onDejar: () => void }> = ({ codigo, onDejar }) => (
  <Pildora>
    <span role="status" aria-label={`Siguiendo ${codigo}`}>
      Siguiendo {codigo}
    </span>
    <BotonCerrar etiqueta="Dejar de seguir" titulo="Dejar de seguir" onClick={onDejar} />
  </Pildora>
);

/** Tiempo que la píldora de "Solo mapa" se queda a la vista antes de apartarse sola. */
export const ESPERA_OCULTAR_SOLO_MAPA_MS = 6000;

/**
 * Modo "Solo mapa": recuerda cómo volver a los paneles. Para que no tape el mapa se aparta sola a los pocos
 * segundos o con su ✕; el modo sigue activo (el botón "Solo mapa" del mapa queda marcado y lo desactiva).
 * Se monta al entrar al modo, así que cada vez que se entra vuelve a aparecer.
 */
export const PildoraSoloMapa: React.FC<{ onMostrarPaneles: () => void }> = ({ onMostrarPaneles }) => {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const espera = setTimeout(() => setVisible(false), ESPERA_OCULTAR_SOLO_MAPA_MS);
    return () => clearTimeout(espera);
  }, []);
  if (!visible) return null;
  return (
    <Pildora>
      <span>Solo mapa</span>
      <button type="button" onClick={onMostrarPaneles} className="min-h-6 rounded-full px-2 font-medium text-primary-700 hover:bg-primary-50">
        Mostrar paneles
      </button>
      <BotonCerrar etiqueta="Ocultar aviso de solo mapa" titulo="Ocultar aviso (sigue en solo mapa)" onClick={() => setVisible(false)} />
    </Pildora>
  );
};
