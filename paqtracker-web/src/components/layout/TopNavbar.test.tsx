// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ID_RANURA_BARRA_SUPERIOR } from './RanuraBarraSuperior';
import { TopNavbar } from './TopNavbar';

afterEach(cleanup);

describe('TopNavbar', () => {
  it('incluye la ranura', () => {
    render(<TopNavbar tabActiva="operacion" onCambiarTab={() => {}} />);
    expect(document.getElementById(ID_RANURA_BARRA_SUPERIOR)).toBeTruthy();
  });

  it('a 1920 los módulos inactivos van solo con ícono: el nombre aparece desde 2200 px y se conserva como nombre accesible', () => {
    render(<TopNavbar tabActiva="operacion" onCambiarTab={() => {}} />);
    expect(screen.getByRole('button', { name: 'Pedidos' }).querySelector('span')!.className).toContain('hidden min-[2200px]:inline');
    expect(screen.getByRole('button', { name: 'Operación' }).querySelector('span')!.className).toContain('hidden 2xl:inline');
    expect(screen.getByRole('button', { name: 'Pedidos' }).getAttribute('title')).toBe('Pedidos');
  });

  it('presupuesto de ancho: el grupo izquierdo no se encoge desde sm y en celular se desplaza (sin tapar al derecho)', () => {
    render(<TopNavbar tabActiva="operacion" onCambiarTab={() => {}} />);
    const izquierdo = screen.getByRole('navigation', { name: 'Navegación principal' }).parentElement!;
    expect(izquierdo.className).toContain('sm:shrink-0');
    expect(izquierdo.className).toContain('min-w-0');
    expect(izquierdo.className).toContain('max-sm:overflow-x-auto');
    expect(izquierdo.className).toContain('no-scrollbar');
    // El separador vertical y el relleno de los botones ceden espacio en el celular.
    expect(izquierdo.querySelector('div.h-5.w-px')!.className).toContain('hidden sm:block');
    expect(screen.getByRole('button', { name: 'Pedidos' }).className).toContain('px-2 sm:px-2.5');
  });

  it('avisa cuando no llegan instantáneas hace 10 s o más', () => {
    render(<TopNavbar tabActiva="operacion" onCambiarTab={() => {}} segundosDesdeActualizacion={15} />);
    expect(screen.getByText('Sin datos hace 15 s')).toBeTruthy();
  });

  it('el aviso de sin datos sigue accesible aunque el texto no se vea en pantallas chicas', () => {
    render(<TopNavbar tabActiva="operacion" onCambiarTab={() => {}} segundosDesdeActualizacion={15} />);
    const texto = screen.getByText('Sin datos hace 15 s');
    expect(texto.className).toContain('sr-only');
    expect(texto.className).not.toMatch(/(^|\s)hidden(\s|$)/);
  });

  it('pasa los tiempos transcurridos a los relojes', () => {
    render(
      <TopNavbar
        tabActiva="operacion"
        onCambiarTab={() => {}}
        relojSimulado="28 oct 2026 · 15:04:05"
        transcurridoOperacionMs={3_600_000}
      />,
    );
    expect(screen.getByRole('group', { name: 'Reloj de la operación día a día' }).textContent).toContain('+0 d 01 h 00 m');
  });
});
