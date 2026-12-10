package pe.pucp.paqtracker.modulos.ejecucion.dominio;

/**
 * Estado de un almacen al cierre (o instante de consulta) de una ejecucion.
 *
 * @param codigo    codigo visible (ALM-CENTRAL, ALM-INTERMEDIO-1…)
 * @param nombre    nombre legible
 * @param stock     stock disponible al cierre; null si es ilimitado
 * @param capacidad capacidad maxima; null si es ilimitado
 * @param ilimitado verdadero para el almacen central
 * @param nivel     VERDE, AMBAR o ROJO segun rangos de inventario; null si es ilimitado
 */
public record AlmacenCierre(String codigo, String nombre, Integer stock, Integer capacidad, boolean ilimitado,
                            String nivel) {
}
