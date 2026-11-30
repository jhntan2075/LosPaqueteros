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
import java.util.Map;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas del almacen de retorno en el reparador: un intermedio solo recibe a una unidad si su stock
 * proyectado alcanza para llenarla; si no, la unidad vuelve al central y no queda varada sin carga.
 */
class ReparadorTest {

    private static final int CAPACIDAD_INTERMEDIO = 1000;
    private static final int PLAZO_MAXIMO = 2160;
    private static final int TIEMPO_SERVICIO = 60;
    private static final int CAPACIDAD_AUTO = 24;
    private static final int CAPACIDAD_BICICLETA = 4;
    private static final int STOCK_ESCASO = 10;

    private final Almacen central = new Almacen(0, new Nodo(27, 14), true, Integer.MAX_VALUE);
    private final Almacen intermedio = new Almacen(2, new Nodo(57, 27), false, CAPACIDAD_INTERMEDIO);
    private final Nodo junto = new Nodo(58, 28);

    @Test
    void esRetornoValido_intermedioConStockMenorQueLaCapacidad_retornaFalso() {
        Map<Integer, Integer> stock = Map.of(central.getId(), Integer.MAX_VALUE, intermedio.getId(), STOCK_ESCASO);

        boolean valido = Reparador.esRetornoValido(intermedio, stock, CAPACIDAD_AUTO);

        assertFalse(valido);
    }

    @Test
    void esRetornoValido_centralSinImportarElStock_retornaVerdadero() {
        Map<Integer, Integer> stock = Map.of(central.getId(), 0, intermedio.getId(), 0);

        boolean valido = Reparador.esRetornoValido(central, stock, CAPACIDAD_AUTO);

        assertTrue(valido);
    }

    @Test
    void almacenValido_intermedioCercanoNoAlcanzaParaElAuto_eligeElCentral() {
        Map<Integer, Integer> stock = Map.of(central.getId(), Integer.MAX_VALUE, intermedio.getId(), STOCK_ESCASO);

        Almacen elegido = reparador().almacenValido(junto, stock, CAPACIDAD_AUTO);

        assertSame(central, elegido);
    }

    @Test
    void almacenValido_intermedioCercanoAlcanzaParaLaBicicleta_eligeElIntermedio() {
        Map<Integer, Integer> stock = Map.of(central.getId(), Integer.MAX_VALUE, intermedio.getId(), STOCK_ESCASO);

        Almacen elegido = reparador().almacenValido(junto, stock, CAPACIDAD_BICICLETA);

        assertSame(intermedio, elegido);
    }

    @Test
    void reparar_rutaQueVuelveAUnIntermedioCasiVacio_cambiaSuDestinoAlCentral() {
        intermedio.descontar(CAPACIDAD_INTERMEDIO - STOCK_ESCASO);
        Ruta ruta = new Ruta(new Vehiculo(0, TipoVehiculo.AUTO, central), central);
        ruta.getSecuencia().add(new Entrega(0, 0, junto, 5, 0, PLAZO_MAXIMO));
        ruta.setDestino(intermedio);
        SolucionRuteo solucion = new SolucionRuteo();
        solucion.getRutas().add(ruta);

        reparador().reparar(solucion);

        assertSame(central, ruta.getDestino());
    }

    private Reparador reparador() {
        return new Reparador(new EscenarioOperativo(List.of(central, intermedio), List.of(), List.of(), 0,
                PLAZO_MAXIMO, null, TIEMPO_SERVICIO));
    }
}
