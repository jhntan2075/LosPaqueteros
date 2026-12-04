package pe.pucp.paqtracker.modulos.pedidos.dominio;

/**
 * De donde salio un pedido guardado.
 */
public enum OrigenPedido {

    /** Registrado por el operador durante el dia a dia (CU-01). */
    MANUAL,

    /** Archivo subido para una sola simulacion (CU-02). */
    ARCHIVO_CORRIDA
}
