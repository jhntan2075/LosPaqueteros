import { createContext } from 'react';

/**
 * Hueco de la barra superior donde la corrida de Simulación pinta sus relojes (C12–C16), junto a la conexión.
 * `null`: no hay hueco (celular, pruebas que montan la corrida sola) y los relojes van en línea bajo la franja.
 */
export const ContextoRanuraRelojes = createContext<HTMLElement | null>(null);
