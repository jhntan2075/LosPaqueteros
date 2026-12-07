// Texto de un error para mostrárselo a la persona. Los mensajes de la API ya vienen redactados; los del navegador
// o los genéricos ("Error 500", "Failed to fetch") no dicen nada útil y se cambian por el texto de respaldo.

const TECNICO = /^(error \d{3}|failed to fetch|networkerror.*|load failed|unexpected token.*)$/i;

export function mensajeDeError(error: unknown, respaldo: string): string {
  if (!(error instanceof Error) || error instanceof TypeError) return respaldo;
  const mensaje = error.message.trim();
  if (!mensaje || TECNICO.test(mensaje)) return respaldo;
  // Sin respuesta del servidor (estado 0): además de qué pasó, qué hacer.
  if ((error as { estado?: number }).estado === 0) return `${mensaje.replace(/\.$/, '')}. Revisa la conexión e intenta de nuevo.`;
  return mensaje;
}
