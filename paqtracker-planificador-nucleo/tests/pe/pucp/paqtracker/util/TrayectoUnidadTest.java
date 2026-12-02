package pe.pucp.paqtracker.util;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.EscenarioOperativo;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Pruebas del recorrido tramo a tramo: la media vuelta al salir de una entrega que cae sobre un
 * tramo bloqueado (LE-055).
 */
class TrayectoUnidadTest {

    private static final int INICIO = 1000;
    private static final int FIN = 2000;
    private static final int TIEMPO_SERVICIO = 60;

    @Test
    void viajarA_entregaSobreBloqueoVigente_siguienteTramoDaMediaVuelta() {
        TrayectoUnidad trayecto = new TrayectoUnidad(escenario(), bicicleta(), new Nodo(25, 10));

        int primero = trayecto.viajarA(new Nodo(25, 20), INICIO);
        trayecto.salirEn(INICIO + TIEMPO_SERVICIO * 2);
        int segundo = trayecto.viajarA(new Nodo(25, 30), INICIO + TIEMPO_SERVICIO * 2);

        assertEquals(10, primero);
        assertEquals(24, segundo);
    }

    @Test
    void viajarA_bloqueoLevantadoTrasEntregar_siguienteTramoSaleLibre() {
        TrayectoUnidad trayecto = new TrayectoUnidad(escenario(), bicicleta(), new Nodo(25, 10));

        trayecto.viajarA(new Nodo(25, 20), INICIO);
        trayecto.salirEn(FIN + 1);
        int segundo = trayecto.viajarA(new Nodo(25, 30), FIN + 1);

        assertEquals(10, segundo);
    }

    private static EscenarioOperativo escenario() {
        Malla malla = new Malla(List.of(new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(20, 20, 30, 20))));
        return new EscenarioOperativo(List.of(), List.of(), List.of(), INICIO, 0, malla, TIEMPO_SERVICIO);
    }

    private static Vehiculo bicicleta() {
        return new Vehiculo(0, TipoVehiculo.BICICLETA, new Almacen(0, new Nodo(27, 14), true, 0));
    }
}
