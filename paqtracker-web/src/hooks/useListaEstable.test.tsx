// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useListaEstable } from './useListaEstable';

type Item = { id: string; v?: number };
const clave = (x: Item) => x.id;

const montar = (items: Item[]) => renderHook(({ items }) => useListaEstable(items, clave), { initialProps: { items } });

afterEach(cleanup);

describe('useListaEstable', () => {
  it('congela el orden mientras se interactúa y lo libera al salir', () => {
    const { result, rerender } = renderHook(({ items }) => useListaEstable(items, clave), { initialProps: { items: [{ id: 'a' }, { id: 'b' }] } });
    act(() => result.current.propsContenedor.onPointerEnter());
    rerender({ items: [{ id: 'c' }, { id: 'b' }, { id: 'a' }] });
    expect(result.current.items.map(clave)).toEqual(['a', 'b', 'c']);
    act(() => result.current.propsContenedor.onPointerLeave());
    expect(result.current.items.map(clave)).toEqual(['c', 'b', 'a']);
  });

  it('sin interacción devuelve los ítems tal cual', () => {
    const items = [{ id: 'a' }, { id: 'b' }];
    const { result, rerender } = montar(items);
    expect(result.current.items).toBe(items);
    const siguientes = [{ id: 'b' }, { id: 'a' }];
    rerender({ items: siguientes });
    expect(result.current.items).toBe(siguientes);
  });

  it('congelada, quita los que desaparecen y entrega los objetos frescos', () => {
    const { result, rerender } = montar([{ id: 'a', v: 1 }, { id: 'b', v: 1 }, { id: 'c', v: 1 }]);
    act(() => result.current.propsContenedor.onPointerEnter());
    rerender({ items: [{ id: 'c', v: 2 }, { id: 'a', v: 2 }] });
    expect(result.current.items).toEqual([{ id: 'a', v: 2 }, { id: 'c', v: 2 }]);
  });

  it('el foco dentro también congela, y onBlur solo libera si el foco sale del contenedor', () => {
    const { result, rerender } = montar([{ id: 'a' }, { id: 'b' }]);
    act(() => result.current.propsContenedor.onFocus());
    rerender({ items: [{ id: 'b' }, { id: 'a' }] });
    expect(result.current.items.map(clave)).toEqual(['a', 'b']);

    const contenedor = document.createElement('div');
    const dentro = document.createElement('button');
    contenedor.appendChild(dentro);
    const fuera = document.createElement('button');
    const blur = (relatedTarget: EventTarget | null) =>
      ({ currentTarget: contenedor, relatedTarget }) as unknown as React.FocusEvent;

    act(() => result.current.propsContenedor.onBlur(blur(dentro)));
    expect(result.current.items.map(clave)).toEqual(['a', 'b']);
    act(() => result.current.propsContenedor.onBlur(blur(fuera)));
    expect(result.current.items.map(clave)).toEqual(['b', 'a']);
  });

  it('con el puntero fuera pero el foco dentro sigue congelada', () => {
    const { result, rerender } = montar([{ id: 'a' }, { id: 'b' }]);
    act(() => {
      result.current.propsContenedor.onPointerEnter();
      result.current.propsContenedor.onFocus();
    });
    rerender({ items: [{ id: 'b' }, { id: 'a' }] });
    act(() => result.current.propsContenedor.onPointerLeave());
    expect(result.current.items.map(clave)).toEqual(['a', 'b']);
  });

  it('M-6 · si se quita la fila enfocada, el foco se libera y la lista deja de estar congelada', () => {
    const Lista: React.FC<{ ids: string[] }> = ({ ids }) => {
      const { items, propsContenedor } = useListaEstable(ids.map((id) => ({ id })), clave);
      return (
        <ul {...propsContenedor}>
          {items.map((x) => (
            <li key={x.id}>
              <button type="button">{x.id}</button>
            </li>
          ))}
        </ul>
      );
    };
    const orden = () => screen.getAllByRole('button').map((b) => b.textContent);
    const { rerender } = render(<Lista ids={['a', 'b']} />);
    act(() => screen.getByRole('button', { name: 'a' }).focus());
    // Con el foco dentro la lista no se reordena: los nuevos van al final.
    rerender(<Lista ids={['b', 'a', 'c']} />);
    expect(orden()).toEqual(['a', 'b', 'c']);
    // La fila enfocada desaparece (no hay blur): la lista debe soltarse y mostrar el orden real.
    rerender(<Lista ids={['c', 'b']} />);
    expect(orden()).toEqual(['c', 'b']);
    rerender(<Lista ids={['b', 'c']} />);
    expect(orden()).toEqual(['b', 'c']);
  });
});
