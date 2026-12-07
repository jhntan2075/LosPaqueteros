import { describe, expect, it } from 'vitest';
import { mensajeDeError } from './errores';

describe('mensajeDeError', () => {
  const respaldo = 'No se pudo deshacer la avería. Intenta de nuevo.';

  it('conserva el mensaje redactado de la API', () => {
    expect(mensajeDeError(new Error('La avería de A-01 ya se aplicó: no se puede deshacer.'), respaldo)).toBe('La avería de A-01 ya se aplicó: no se puede deshacer.');
  });
  it('cambia los mensajes técnicos o vacíos por el de respaldo', () => {
    for (const tecnico of ['Error 500', 'Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Unexpected token < in JSON', '  ']) {
      expect(mensajeDeError(new Error(tecnico), respaldo)).toBe(respaldo);
    }
    expect(mensajeDeError(new TypeError('x is undefined'), respaldo)).toBe(respaldo);
    expect(mensajeDeError('texto suelto', respaldo)).toBe(respaldo);
  });
  it('sin respuesta del servidor agrega qué hacer', () => {
    const sinRed = Object.assign(new Error('No se pudo conectar con el servidor'), { estado: 0 });
    expect(mensajeDeError(sinRed, respaldo)).toBe('No se pudo conectar con el servidor. Revisa la conexión e intenta de nuevo.');
  });
});
