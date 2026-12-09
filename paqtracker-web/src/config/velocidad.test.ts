import { describe, expect, it } from 'vitest';
import { describirFactor, equivalenciaFactor } from './velocidad';

describe('equivalencia del factor de aceleración', () => {
  it('traduce k a cuánto avanza el reloj simulado en un segundo real', () => {
    expect(equivalenciaFactor(180)).toBe('1 s real = 3 min simulados');
    expect(equivalenciaFactor(600)).toBe('1 s real = 10 min simulados');
    expect(equivalenciaFactor(1440)).toBe('1 s real = 24 min simulados');
    expect(equivalenciaFactor(3600)).toBe('1 s real = 1 h simulados');
    expect(equivalenciaFactor(30)).toBe('1 s real = 30 s simulados');
  });

  it('agrega el ritmo por minuto de las velocidades conocidas', () => {
    expect(describirFactor(180)).toBe('×180 · 1 s real = 3 min simulados (3 h por minuto)');
    expect(describirFactor(90)).toBe('×90 · 1 s real = 1,5 min simulados');
  });
});
