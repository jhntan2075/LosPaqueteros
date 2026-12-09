const dosDigitos = (n: number) => String(n).padStart(2, '0');

/** 1305 → "1 305" (separador de miles con espacio, como en el diseño). */
export const formatearMiles = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Antigüedad de un dato en segundos: "12 s" o, desde un minuto, "3 min". */
export const formatearAntiguedad = (segundos: number) => (segundos < 60 ? `${segundos} s` : `${Math.floor(segundos / 60)} min`);

/** 94.25 → "94,3 %"; recibe un porcentaje de 0 a 100. */
export const formatearPorcentaje = (valor: number) => `${valor.toFixed(1).replace('.', ',')} %`;

/** "12 km", "3,5 km". */
export const formatearKm = (km: number) => `${(Math.round(km * 10) / 10).toString().replace('.', ',')} km`;

/** "HH:MM" de una fecha. */
export const formatearHora = (fecha: Date) => `${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`;

/** "dd/MM" de una fecha. */
export const formatearDiaMes = (fecha: Date) => `${dosDigitos(fecha.getDate())}/${dosDigitos(fecha.getMonth() + 1)}`;

/** "04/03 22:30": un plazo de hasta 36 h cruza de día, así que la hora sola no basta. */
export const formatearDiaMesHora = (fecha: Date) => `${formatearDiaMes(fecha)} ${formatearHora(fecha)}`;

const inicioDelDia = (fecha: Date) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()).getTime();

/** Días calendario entre dos fechas (0 = mismo día). */
export const diasDeDiferencia = (desde: Date, hasta: Date) =>
  Math.round((inicioDelDia(hasta) - inicioDelDia(desde)) / 86_400_000);

/** "23:15 +1d" cuando la hora cae en otro día que la referencia, "15:15" si es el mismo. */
export const formatearHoraRelativa = (fecha: Date, referencia: Date) => {
  const dias = diasDeDiferencia(referencia, fecha);
  return dias === 0 ? formatearHora(fecha) : `${formatearHora(fecha)} +${dias}d`;
};

/** Momento respecto del reloj de la ejecución: "hoy 14:32", "mañana 23:00" o "24/10 15:00". */
export const formatearMomento = (fecha: Date, referencia: Date) => {
  const dias = diasDeDiferencia(referencia, fecha);
  const dia = dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : formatearDiaMes(fecha);
  return `${dia} ${formatearHora(fecha)}`;
};

/** 240 → "4 h 00 min"; 38 → "38 min". */
export const formatearDuracion = (minutos: number) => {
  const total = Math.max(0, Math.round(minutos));
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  return horas === 0 ? `${resto} min` : `${horas} h ${dosDigitos(resto)} min`;
};

/** "en 35 min" / "hace 2 h 10 min" de una fecha respecto de la referencia (el reloj simulado). */
export const formatearRelativo = (fecha: Date, referencia: Date) => {
  const minutos = Math.round((fecha.getTime() - referencia.getTime()) / 60_000);
  return minutos >= 0 ? `en ${formatearDuracion(minutos)}` : `hace ${formatearDuracion(-minutos)}`;
};

/** Holgura en "HH:MM", con signo negativo si ya venció: 56 → "00:56", -36 → "-00:36". */
export const formatearHolgura = (minutos: number) => {
  const absoluto = Math.abs(Math.round(minutos));
  const texto = `${dosDigitos(Math.floor(absoluto / 60))}:${dosDigitos(absoluto % 60)}`;
  return minutos < 0 ? `-${texto}` : texto;
};

/** "HH:MM" o "-HH:MM" (como lo da formatearHolgura) → minutos; null si no se puede leer. */
export const minutosDeHolgura = (texto: string): number | null => {
  const m = /^(-)?(\d+):(\d{2})$/.exec(texto.trim());
  if (!m) return null;
  const minutos = Number(m[2]) * 60 + Number(m[3]);
  return m[1] ? -minutos : minutos;
};

/** Tiempo restante en palabras: 145 → "2 h 25 min", 36 → "36 min", 120 → "2 h" (se usa el valor absoluto). */
export const formatearTiempoRestante = (minutos: number) => {
  const total = Math.abs(Math.round(minutos));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
};

/** Frase del tiempo que le queda a un pedido: "Quedan 2 h 25 min para la hora límite" o "Venció hace 36 min". */
export const fraseTiempoRestante = (minutos: number) =>
  minutos < 0 ? `Venció hace ${formatearTiempoRestante(minutos)}` : `Quedan ${formatearTiempoRestante(minutos)} para la hora límite`;

/**
 * La holgura de un pedido con unidad asignada se mide contra su llegada estimada, no contra el reloj: es el
 * margen con el que llega ("16 min antes"), no lo que falta para la hora límite. Confundirlos hacía decir
 * "quedan 16 min" a un pedido al que le quedaban 40.
 */
export const textoMargen = (minutos: number) => {
  const redondeado = Math.round(minutos);
  if (redondeado === 0) return 'justo a la hora límite';
  return `${formatearTiempoRestante(redondeado)} ${redondeado > 0 ? 'antes' : 'tarde'}`;
};

/** Frase de la holgura: con llegada estimada, "Llega 16 min antes de la hora límite"; sin ella, la de fraseTiempoRestante. */
export const fraseHolgura = (minutos: number, alLlegar: boolean) => {
  if (!alLlegar) return fraseTiempoRestante(minutos);
  const redondeado = Math.round(minutos);
  if (redondeado === 0) return 'Llega justo a la hora límite';
  return redondeado > 0
    ? `Llega ${formatearTiempoRestante(redondeado)} antes de la hora límite`
    : `Llegaría ${formatearTiempoRestante(redondeado)} tarde`;
};

/** Lo que de verdad falta para la hora límite desde ahora: "en 40 min" o "venció hace 5 min". */
export const faltaParaLimite = (horaLimite: Date, ahora: Date) => {
  const minutos = (horaLimite.getTime() - ahora.getTime()) / 60_000;
  return minutos < 0 ? `venció hace ${formatearTiempoRestante(minutos)}` : `en ${formatearTiempoRestante(minutos)}`;
};

export const sumarMinutos =(fecha: Date, minutos: number) => new Date(fecha.getTime() + minutos * 60_000);

/** "moto o auto" → "Moto o auto". */
export const capitalizar = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** ["bicicleta", "moto"] → "bicicleta o moto". */
export const unirAlternativas = (partes: string[], conector = 'o') =>
  partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} ${conector} ${partes[partes.length - 1]}`;

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "28 ago 2026 · 14:37:20" (sin segundos: "28 ago 2026 · 14:37"). */
export const formatearFechaLarga = (fecha: Date, conSegundos = true) =>
  `${fecha.getDate()} ${MESES_CORTOS[fecha.getMonth()]} ${fecha.getFullYear()} · ${formatearHora(fecha)}` +
  (conSegundos ? `:${dosDigitos(fecha.getSeconds())}` : '');

/** "28 ago 2026". */
export const formatearFechaCorta = (fecha: Date) => `${fecha.getDate()} ${MESES_CORTOS[fecha.getMonth()]} ${fecha.getFullYear()}`;

/** "03/09/2026 · 00:00" (con segundos: "03/09/2026 · 00:00:00"). */
export const formatearFechaNumerica = (fecha: Date, conSegundos = false) =>
  `${dosDigitos(fecha.getDate())}/${dosDigitos(fecha.getMonth() + 1)}/${fecha.getFullYear()} · ${formatearHora(fecha)}` +
  (conSegundos ? `:${dosDigitos(fecha.getSeconds())}` : '');

/** Duración real como cronómetro: "21:14" o "1:05:09". */
export const formatearCronometro = (ms: number) => {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${dosDigitos(m)}:${dosDigitos(s)}` : `${dosDigitos(m)}:${dosDigitos(s)}`;
};

/** Duración simulada larga: "4 d 09 h 12 m" (con segundos: "4 d 09 h 12 m 05 s"). */
export const formatearDiasHoras = (ms: number, conSegundos = false) => {
  const minutos = Math.floor(ms / 60_000);
  return (
    `${Math.floor(minutos / 1440)} d ${dosDigitos(Math.floor((minutos % 1440) / 60))} h ${dosDigitos(minutos % 60)} m` +
    (conSegundos ? ` ${dosDigitos(Math.floor(ms / 1000) % 60)} s` : '')
  );
};
