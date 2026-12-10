package pe.pucp.paqtracker.modulos.ejecucion.dominio;

import java.time.Instant;

/**
 * Pedido entregado fuera de plazo (o que provoco un colapso antes de entregarse), para el bloque
 * "Pedidos fuera de plazo" del informe.
 *
 * @param codigo     codigo visible del pedido (P-NNNNN)
 * @param destinoX   coordenada X del destino
 * @param destinoY   coordenada Y del destino
 * @param paquetes   cantidad de paquetes
 * @param horaLimite hora limite del pedido
 * @param entrega    hora real de entrega, o llegada estimada si aun no se entrega
 * @param retrasoMin minutos de retraso respecto a la hora limite
 * @param unidad     codigo de la unidad asignada, o null si no salio
 * @param entregado  verdadero si ya se entrego; falso si corresponde al pedido del colapso en ruta
 */
public record PedidoTardio(String codigo, int destinoX, int destinoY, int paquetes, Instant horaLimite,
                           Instant entrega, int retrasoMin, String unidad, boolean entregado) {
}
