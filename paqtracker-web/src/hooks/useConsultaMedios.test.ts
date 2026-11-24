// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONSULTA_CELULAR, useConsultaMedios } from './useConsultaMedios';

afterEach(() => vi.unstubAllGlobals());

describe('useConsultaMedios', () => {
  it('sin matchMedia, devuelve false', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result } = renderHook(() => useConsultaMedios(CONSULTA_CELULAR));
    expect(result.current).toBe(false);
  });

  it('con matchMedia que coincide, devuelve true', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    const { result } = renderHook(() => useConsultaMedios(CONSULTA_CELULAR));
    expect(result.current).toBe(true);
  });
});
