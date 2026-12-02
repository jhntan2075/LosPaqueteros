package pe.pucp.paqtracker.util;

import pe.pucp.paqtracker.modelo.EscenarioOperativo;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import java.util.List;

/**
 * Recorrido de una unidad tramo a tramo, para los bucles que avanzan por una ruta. Ademas de la
 * posicion, recuerda por que vecino entro la unidad al ultimo nodo visitado: si una entrega cae sobre
 * un tramo bloqueado y el bloqueo sigue vigente cuando la unidad termina de entregar, esta no puede
 * atravesar el nodo ni girar a los lados, y el tramo siguiente empieza con media vuelta (LE-055). Si
 * el bloqueo ya se levanto, sale libre.
 *
 * Uso: {@link #viajarA} por cada tramo y {@link #salirEn} cuando la unidad deja el destino tras el
 * acondicionamiento. No es segura entre hilos.
 */
public final class TrayectoUnidad {

    private final EscenarioOperativo escenario;
    private final Vehiculo vehiculo;
    private Nodo actual;
    private Nodo entrada;
    private Nodo destinoTramo;
    private int salidaTramo;

    /**
     * @param escenario escenario con la malla vigente
     * @param vehiculo  unidad que recorre
     * @param inicio    nodo de partida; se asume que la unidad puede salir de el por cualquier lado
     */
    public TrayectoUnidad(EscenarioOperativo escenario, Vehiculo vehiculo, Nodo inicio) {
        this.escenario = escenario;
        this.vehiculo = vehiculo;
        this.actual = inicio;
        this.destinoTramo = inicio;
    }

    /**
     * Distancia del tramo desde la posicion actual hasta el destino, con la media vuelta si toca.
     *
     * @param destino nodo de llegada
     * @param salida  minuto absoluto en que la unidad sale de la posicion actual
     * @return distancia del tramo
     */
    public int viajarA(Nodo destino, int salida) {
        destinoTramo = destino;
        salidaTramo = salida;
        if (escenario.getMalla() == null) {
            return actual.distanciaManhattan(destino);
        }
        return escenario.getMalla().distancia(actual, destino, salida, vehiculo, entrada);
    }

    /**
     * Camino del ultimo tramo pedido con {@link #viajarA}, con el mismo criterio que su distancia.
     *
     * @return vertices del camino
     */
    public List<Nodo> caminoDelTramo() {
        if (escenario.getMalla() == null) {
            return Malla.caminoEnL(actual, destinoTramo);
        }
        return escenario.getMalla().camino(actual, destinoTramo, salidaTramo, vehiculo, entrada);
    }

    /**
     * Deja a la unidad en el destino del ultimo tramo, lista para el siguiente.
     *
     * @param instante minuto en que la unidad sale del destino, tras el acondicionamiento
     */
    public void salirEn(int instante) {
        if (escenario.getMalla() != null) {
            entrada = escenario.getMalla().entradaParaMediaVuelta(actual, destinoTramo, salidaTramo, vehiculo,
                    entrada, instante);
        }
        actual = destinoTramo;
    }

    /**
     * @return nodo donde esta la unidad
     */
    public Nodo getActual() {
        return actual;
    }
}
