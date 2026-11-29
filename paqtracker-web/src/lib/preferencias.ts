// Preferencias de la interfaz que se recuerdan por navegador ('1' = verdadero). Sin almacenamiento
// (modo privado, bloqueado), se leen como falso y no se guardan: la pantalla funciona igual.

export function leerPreferencia(clave: string): boolean {
  try {
    return localStorage.getItem(clave) === '1';
  } catch {
    return false;
  }
}

export function guardarPreferencia(clave: string, valor: boolean): void {
  try {
    localStorage.setItem(clave, valor ? '1' : '0');
  } catch {
    // Sin almacenamiento la preferencia no se recuerda, pero la pantalla sigue funcionando.
  }
}
