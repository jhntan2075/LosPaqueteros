package pe.pucp.paqtracker.simulacion;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.EstadoVehiculo;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.util.Malla;
import org.junit.jupiter.api.Test;
import java.util.ArrayList;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas del reposicionamiento: una unidad libre en un intermedio cuyo stock ya no alcanza para
 * llenarla vuelve en vacio al central, salvo que la recarga de medianoche llegue antes que ella.
 */
class OrquestadorReposicionamientoTest {

    private static final int SA_MINUTOS = 30;
    private static final long SEMILLA = 7L;
    private static final int PLAZO_REGULAR = 2160;
    private static final int CINCO_AM = 300;
    private static final int ONCE_Y_MEDIA_PM = 1410;
    private static final int STOCK_ESCASO = 10;
    /** Del intermedio 2 (57,27) al central (27,14): 30 + 13 km. */
    private static final int KM_INTERMEDIO_A_CENTRAL = 43;

    private final List<Almacen> almacenes = ConfiguracionDominio.crearAlmacenes();
    private final Almacen central = almacenes.get(0);
    private final Almacen intermedio = almacenes.get(2);

    @Test
    void reposicionarVaradas_intermedioSinStock_mandaLaUnidadAlCentral() {
        intermedio.descontar(ConfiguracionDominio.STOCK_INTERMEDIO);
        Vehiculo auto = unidadEnIntermedio(0, TipoVehiculo.AUTO);
        List<UnidadEnTransito> enRuta = new ArrayList<>();
        ResultadoSimulacion resultado = new ResultadoSimulacion();

        orquestador(List.of(auto)).reposicionarVaradas(enRuta, CINCO_AM, resultado);

        assertEquals(1, enRuta.size());
        assertSame(central, enRuta.get(0).getDestino());
        assertEquals(EstadoVehiculo.EN_RUTA, auto.getEstado());
        assertEquals(1, resultado.getReposicionamientos());
        assertEquals(KM_INTERMEDIO_A_CENTRAL, resultado.getDistanciaReposicionamiento());
    }

    @Test
    void reposicionarVaradas_intermedioConStockParaLlenarla_noMueveLaUnidad() {
        Vehiculo auto = unidadEnIntermedio(0, TipoVehiculo.AUTO);
        List<UnidadEnTransito> enRuta = new ArrayList<>();

        orquestador(List.of(auto)).reposicionarVaradas(enRuta, CINCO_AM, new ResultadoSimulacion());

        assertTrue(enRuta.isEmpty());
        assertEquals(EstadoVehiculo.DISPONIBLE_EN_ALMACEN, auto.getEstado());
    }

    @Test
    void reposicionarVaradas_stockAlcanzaParaLaBicicletaPeroNoParaElAuto_soloMueveElAuto() {
        intermedio.descontar(ConfiguracionDominio.STOCK_INTERMEDIO - STOCK_ESCASO);
        Vehiculo auto = unidadEnIntermedio(0, TipoVehiculo.AUTO);
        Vehiculo bicicleta = unidadEnIntermedio(1, TipoVehiculo.BICICLETA);
        List<UnidadEnTransito> enRuta = new ArrayList<>();

        orquestador(List.of(auto, bicicleta)).reposicionarVaradas(enRuta, CINCO_AM, new ResultadoSimulacion());

        assertEquals(1, enRuta.size());
        assertSame(auto, enRuta.get(0).getVehiculo());
        assertEquals(EstadoVehiculo.DISPONIBLE_EN_ALMACEN, bicicleta.getEstado());
    }

    @Test
    void reposicionarVaradas_recargaLlegaAntesQueLaUnidadAlCentral_esperaEnElIntermedio() {
        intermedio.descontar(ConfiguracionDominio.STOCK_INTERMEDIO);
        Vehiculo auto = unidadEnIntermedio(0, TipoVehiculo.AUTO);
        List<UnidadEnTransito> enRuta = new ArrayList<>();

        orquestador(List.of(auto)).reposicionarVaradas(enRuta, ONCE_Y_MEDIA_PM, new ResultadoSimulacion());

        assertTrue(enRuta.isEmpty());
    }

    private Vehiculo unidadEnIntermedio(int id, TipoVehiculo tipo) {
        Vehiculo vehiculo = new Vehiculo(id, tipo, central);
        vehiculo.setPosicion(intermedio);
        return vehiculo;
    }

    private Orquestador orquestador(List<Vehiculo> flota) {
        return new Orquestador(almacenes, flota, List.of(), List.of(), new Malla(), SA_MINUTOS,
                ConfiguracionDominio.TIEMPO_SERVICIO_MINUTOS, PLAZO_REGULAR, 0, SEMILLA);
    }
}
