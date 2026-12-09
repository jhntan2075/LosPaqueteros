import { useSyncExternalStore } from 'react';

// Tema de la interfaz (docs/design-system.md, "Tema oscuro"): claro, oscuro o automático (el del sistema
// operativo). La elección se guarda en el navegador. El script de index.html aplica el tema guardado
// antes de dibujar la página, para que no destelle en blanco: usa la misma clave.
// La preferencia es una sola para toda la aplicación: se cambia desde el interruptor de la navegación y desde
// Configuración, y ambos deben verla al instante, así que vive fuera de los componentes.

export type PreferenciaTema = 'claro' | 'oscuro' | 'automatico';

export const CLAVE_TEMA = 'paqtracker.tema';
const CONSULTA_OSCURO = '(prefers-color-scheme: dark)';

export function leerPreferencia(): PreferenciaTema {
  try {
    const guardada = localStorage.getItem(CLAVE_TEMA);
    if (guardada === 'claro' || guardada === 'oscuro' || guardada === 'automatico') return guardada;
  } catch {
    // Almacenamiento bloqueado (ventana privada, permisos): se usa el automático.
  }
  return 'automatico';
}

const sistemaOscuro = () => typeof window.matchMedia === 'function' && window.matchMedia(CONSULTA_OSCURO).matches;

/** ¿La preferencia resulta en tema oscuro ahora? */
export const resuelveOscuro = (preferencia: PreferenciaTema) =>
  preferencia === 'oscuro' || (preferencia === 'automatico' && sistemaOscuro());

export const aplicarTema = (preferencia: PreferenciaTema) =>
  document.documentElement.classList.toggle('oscuro', resuelveOscuro(preferencia));

const oyentes = new Set<() => void>();
/** Elección de esta sesión cuando no se puede guardar (sin almacenamiento): dura mientras la pestaña esté abierta. */
let sinGuardar: PreferenciaTema | null = null;
const vigente = () => sinGuardar ?? leerPreferencia();
const avisar = () => oyentes.forEach((oyente) => oyente());

/** Cambia el tema, lo recuerda y lo aplica; todo componente que lo muestre se actualiza. */
export function fijarPreferencia(preferencia: PreferenciaTema) {
  try {
    localStorage.setItem(CLAVE_TEMA, preferencia);
    sinGuardar = null;
  } catch {
    sinGuardar = preferencia;
  }
  aplicarTema(preferencia);
  avisar();
}

/** Sigue al sistema (en automático) y a otras pestañas mientras haya algún componente mostrando el tema. */
function conectar() {
  aplicarTema(vigente());
  const consulta = typeof window.matchMedia === 'function' ? window.matchMedia(CONSULTA_OSCURO) : null;
  const alCambiarSistema = () => {
    if (vigente() === 'automatico') aplicarTema('automatico');
  };
  const alCambiarAlmacen = (e: StorageEvent) => {
    if (e.key !== CLAVE_TEMA) return;
    aplicarTema(vigente());
    avisar();
  };
  consulta?.addEventListener?.('change', alCambiarSistema);
  window.addEventListener('storage', alCambiarAlmacen);
  return () => {
    consulta?.removeEventListener?.('change', alCambiarSistema);
    window.removeEventListener('storage', alCambiarAlmacen);
  };
}

let desconectar: (() => void) | null = null;

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  if (oyentes.size === 1) desconectar = conectar();
  return () => {
    oyentes.delete(oyente);
    if (oyentes.size === 0) {
      desconectar?.();
      desconectar = null;
    }
  };
}

/** Preferencia vigente y cómo cambiarla. */
export function useTema(): [PreferenciaTema, (preferencia: PreferenciaTema) => void] {
  return [useSyncExternalStore(suscribir, vigente, () => 'automatico'), fijarPreferencia];
}
