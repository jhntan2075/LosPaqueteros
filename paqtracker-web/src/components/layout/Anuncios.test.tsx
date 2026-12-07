// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useAnuncio } from '../../hooks/useAnuncio';
import { ProveedorAnuncios } from './Anuncios';

afterEach(cleanup);

const Aviso: React.FC<{ clave: string; texto: string | null }> = ({ clave, texto }) => {
  useAnuncio(clave, texto);
  return <span>visible</span>;
};
const region = () => document.querySelector('[data-anuncios]')!;
const dicho = () => [...region().querySelectorAll('p')].map((p) => p.textContent);

describe('ProveedorAnuncios', () => {
  it('la región existe antes de que haya nada que decir, es aria-live y no se ve', () => {
    render(<ProveedorAnuncios>nada</ProveedorAnuncios>);
    expect(region().getAttribute('aria-live')).toBe('polite');
    expect(region().className).toContain('sr-only');
    expect(dicho()).toEqual([]);
  });
  it('dice cada aviso una vez, lo cambia si cambia el texto y lo quita al irse', () => {
    const { rerender } = render(
      <ProveedorAnuncios>
        <Aviso clave="a" texto="uno" />
        <Aviso clave="b" texto="dos" />
      </ProveedorAnuncios>,
    );
    expect(dicho()).toEqual(['uno', 'dos']);
    rerender(
      <ProveedorAnuncios>
        <Aviso clave="a" texto="uno, actualizado" />
        <Aviso clave="b" texto="dos" />
      </ProveedorAnuncios>,
    );
    expect(dicho()).toEqual(['dos', 'uno, actualizado']);
    rerender(
      <ProveedorAnuncios>
        <Aviso clave="b" texto="dos" />
      </ProveedorAnuncios>,
    );
    expect(dicho()).toEqual(['dos']);
  });
  it('un texto nulo no anuncia nada; fuera de un proveedor no falla', () => {
    render(
      <ProveedorAnuncios>
        <Aviso clave="a" texto={null} />
      </ProveedorAnuncios>,
    );
    expect(dicho()).toEqual([]);
    expect(() => render(<Aviso clave="suelto" texto="x" />)).not.toThrow();
  });
});
