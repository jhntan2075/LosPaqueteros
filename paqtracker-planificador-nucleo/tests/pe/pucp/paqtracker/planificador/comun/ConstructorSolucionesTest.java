package pe.pucp.paqtracker.planificador.comun;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Entrega;
import pe.pucp.paqtracker.modelo.EscenarioOperativo;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Ruta;
import pe.pucp.paqtracker.modelo.SolucionRuteo;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Random;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas de la construccion golosa ante un intermedio con poco stock: las entregas de su zona que el
 * stock no cubre se agrupan en el central, que tiene unidades libres, en vez de ir a la cola de espera.
 * Semilla fija.
 */
class ConstructorSolucionesTest {

    private static final int CAPACIDAD_INTERMEDIO = 1000;
    private static final int PLAZO = 2160;
    private static final int TIEMPO_SERVICIO = 60;
    private static final long SEMILLA = 7L;
    private static final int CANTIDAD = 5;

    private final Almacen central = new Almacen(0, new Nodo(27, 14), true, Integer.MAX_VALUE);
    private final Almacen intermedio = new Almacen(2, new Nodo(57, 27), false, CAPACIDAD_INTERMEDIO);

    @Test
    void construirGoloso_intermedioSinStock_atiendeSuZonaDesdeElCentral() {
        intermedio.descontar(CAPACIDAD_INTERMEDIO);
        List<Entrega> entregas = List.of(entrega(0, new Nodo(58, 28)));

        SolucionRuteo solucion = construir(entregas);

        assertTrue(solucion.getEspera().isEmpty(), "la entrega no debe quedar en espera");
        assertEquals(1, solucion.getRutas().size());
        assertEquals(central.getId(), solucion.getRutas().get(0).getOrigen().getId());
    }

    @Test
    void construirGoloso_stockDelIntermedioAlcanzaParaUnaEntrega_laOtraSaleDelCentral() {
        intermedio.descontar(CAPACIDAD_INTERMEDIO - CANTIDAD);
        List<Entrega> entregas = List.of(entrega(0, new Nodo(58, 28)), entrega(1, new Nodo(56, 26)));

        SolucionRuteo solucion = construir(entregas);

        assertTrue(solucion.getEspera().isEmpty(), "ninguna entrega debe quedar en espera");
        int desdeIntermedio = 0;
        for (Ruta ruta : solucion.getRutas()) {
            if (ruta.getOrigen().getId() == intermedio.getId()) {
                desdeIntermedio += ruta.getCarga();
            }
        }
        assertEquals(CANTIDAD, desdeIntermedio);
    }

    private SolucionRuteo construir(List<Entrega> entregas) {
        List<Vehiculo> flota = List.of(new Vehiculo(0, TipoVehiculo.AUTO, intermedio),
                new Vehiculo(1, TipoVehiculo.AUTO, central));
        EscenarioOperativo escenario = new EscenarioOperativo(List.of(central, intermedio), flota, entregas, 0,
                PLAZO, null, TIEMPO_SERVICIO);
        ConstructorSoluciones constructor = new ConstructorSoluciones(escenario, new Reparador(escenario),
                new Random(SEMILLA));
        return constructor.construirGoloso();
    }

    private static Entrega entrega(int id, Nodo destino) {
        return new Entrega(id, id, destino, CANTIDAD, 0, PLAZO);
    }
}
