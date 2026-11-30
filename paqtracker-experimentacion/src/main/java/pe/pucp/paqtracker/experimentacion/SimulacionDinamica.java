package pe.pucp.paqtracker.experimentacion;

import pe.pucp.paqtracker.lectura.CargadorBloqueos;
import pe.pucp.paqtracker.lectura.CargadorPedidos;
import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Averia;
import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.planificador.AlgoritmoMetaheuristico;
import pe.pucp.paqtracker.planificador.MemoriaFeromonas;
import pe.pucp.paqtracker.planificador.PlanificadorGA;
import pe.pucp.paqtracker.planificador.PlanificadorIACO;
import pe.pucp.paqtracker.simulacion.Orquestador;
import pe.pucp.paqtracker.simulacion.ResultadoSimulacion;
import pe.pucp.paqtracker.util.Malla;
import pe.pucp.paqtracker.util.RangoFechas;
import java.util.ArrayList;
import java.util.List;
import java.util.function.LongFunction;
import java.util.logging.Logger;

/**
 * Punto de entrada de la simulacion dinamica sobre datos reales del proyecto.
 *
 * Uso:
 *   java pe.pucp.paqtracker.experimentacion.SimulacionDinamica ventas bloqueos dias [YYYYMM]
 *   java pe.pucp.paqtracker.experimentacion.SimulacionDinamica ventas bloqueos dd-MM-yyyy dd-MM-yyyy
 *
 * Ambas formas aceptan al final la opcion --algoritmo ga|iaco (por defecto ga)
 * para elegir el planificador que corre en cada ciclo, la bandera
 * --detener-en-colapso para terminar en el primer incumplimiento (CU-17), y
 * cero o mas ocurrencias de --averia diaDhoraHminutoM,idVehiculo,tipo para
 * registrar manualmente averias durante la corrida (el curso no entrega un
 * archivo de averias, a diferencia de pedidos y bloqueos).
 *
 * El archivo de ventas debe tener el instante de registro en minutos absolutos
 * del mes, para casar con las ventanas de vigencia de los bloqueos.
 */
public final class SimulacionDinamica {

    private static final Logger LOGGER = Logger.getLogger(SimulacionDinamica.class.getName());

    private static final int SA_MINUTOS_POR_DEFECTO = 30;
    private static final long SEMILLA_POR_DEFECTO = 1;
    private static final String VARIABLE_ALGORITMO = "PLANIFICADOR_ALGORITMO";
    private static final String VARIABLE_SEMILLA = "PLANIFICADOR_SEMILLA";
    private static final String VARIABLE_SA_MINUTOS = "PLANIFICADOR_SA_MINUTOS";
    private static final int MINUTOS_POR_DIA = 1440;
    private static final int MARGEN_CIERRE = 3000;
    private static final int DIAS_POR_DEFECTO = 7;
    private static final String OPCION_ALGORITMO = "--algoritmo";
    private static final String OPCION_AVERIA = "--averia";
    private static final String OPCION_DETENER_EN_COLAPSO = "--detener-en-colapso";
    private static final String ALGORITMO_GA = "ga";
    private static final String ALGORITMO_IACO = "iaco";

    /**
     * Ejecuta la simulacion con los argumentos de linea de comandos.
     *
     * @param args ruta de ventas, ruta de bloqueos y numero de dias
     * @throws Exception si ocurre un error al leer los archivos de entrada
     */
    public static void main(String[] args) throws Exception {
        String algoritmo = extraerOpcion(args, OPCION_ALGORITMO);
        algoritmo = algoritmo != null ? algoritmo.toLowerCase() : algoritmoPorEntornoOPorDefecto();
        List<String> textosAverias = extraerOpciones(args, OPCION_AVERIA);
        boolean detenerEnColapso = contiene(args, OPCION_DETENER_EN_COLAPSO);
        args = sinOpciones(args, OPCION_ALGORITMO, OPCION_AVERIA);
        String rutaVentas = args.length > 0 ? args[0] : "ventas.txt";
        String rutaBloqueos = args.length > 1 ? args[1] : null;
        boolean usaRangoFechas = args.length > 3 && !esEntero(args[2]);
        int dias = usaRangoFechas ? 0
                : args.length > 2 ? Integer.parseInt(args[2]) : DIAS_POR_DEFECTO;
        String mes = !usaRangoFechas && args.length > 3 ? args[3] : null;

        List<Almacen> almacenes = ConfiguracionDominio.crearAlmacenes();
        List<Vehiculo> flota = ConfiguracionDominio.crearFlota(almacenes.get(0));
        RangoFechas rango = usaRangoFechas
                ? RangoFechas.parsear(args[2], args[3]) : null;
        int horizonte = rango != null ? rango.duracionMinutos() : dias * MINUTOS_POR_DIA;
        List<Pedido> pedidos = rango != null
                ? CargadorPedidos.cargarEnRango(rutaVentas, rango)
                : CargadorPedidos.cargar(rutaVentas, horizonte, mes);
        Malla malla = rutaBloqueos != null
                ? new Malla(rango != null
                        ? CargadorBloqueos.cargarEnRango(rutaBloqueos, rango)
                        : CargadorBloqueos.cargar(rutaBloqueos, mes))
                : new Malla();
        List<Averia> averias = textosAverias.stream().map(Averia::parsear).toList();

        int saMinutos = (int) leerEntornoEntero(VARIABLE_SA_MINUTOS, SA_MINUTOS_POR_DEFECTO);
        Orquestador orquestador = new Orquestador(almacenes, flota, pedidos, averias, malla,
                saMinutos, ConfiguracionDominio.TIEMPO_SERVICIO_MINUTOS,
                ConfiguracionDominio.PLAZO_MAXIMO_MINUTOS,
                ConfiguracionDominio.PLAZO_DESPACHO_DIRECTO_MINUTOS,
                leerEntornoEntero(VARIABLE_SEMILLA, SEMILLA_POR_DEFECTO), fabricaAlgoritmo(algoritmo));
        ResultadoSimulacion resultado = orquestador.simular(horizonte + MARGEN_CIERRE, detenerEnColapso);

        int diasInforme = rango != null
                ? (horizonte + MINUTOS_POR_DIA - 1) / MINUTOS_POR_DIA : dias;
        informar(algoritmo, saMinutos, resultado, pedidos.size(), flota.size(), diasInforme);
    }

    /**
     * Crea la fabrica del algoritmo elegido. El IACO recibe una sola memoria de
     * feromonas para toda la simulacion, de modo que el aprendizaje persista
     * entre ciclos.
     *
     * @param algoritmo nombre del algoritmo: ga o iaco
     * @return fabrica que crea el algoritmo de cada ciclo a partir de su semilla
     */
    private static LongFunction<AlgoritmoMetaheuristico> fabricaAlgoritmo(String algoritmo) {
        switch (algoritmo) {
            case ALGORITMO_GA:
                return PlanificadorGA::new;
            case ALGORITMO_IACO:
                MemoriaFeromonas memoria = PlanificadorIACO.crearMemoria();
                return semilla -> new PlanificadorIACO(semilla, memoria);
            default:
                throw new IllegalArgumentException("Algoritmo desconocido: " + algoritmo
                        + " (use " + ALGORITMO_GA + " o " + ALGORITMO_IACO + ")");
        }
    }

    /**
     * @param args   argumentos de linea de comandos
     * @param nombre nombre de la opcion a buscar, con guiones (p. ej. --algoritmo)
     * @return valor de la opcion, o null si no se indica
     */
    private static String extraerOpcion(String[] args, String nombre) {
        for (int i = 0; i + 1 < args.length; i++) {
            if (nombre.equals(args[i])) {
                return args[i + 1];
            }
        }
        return null;
    }

    /**
     * Extrae todas las ocurrencias de una opcion repetible (p. ej. una averia
     * registrada manualmente por cada --averia).
     *
     * @param args   argumentos de linea de comandos
     * @param nombre nombre de la opcion a buscar, con guiones
     * @return valores de cada ocurrencia, en el orden en que aparecen
     */
    private static List<String> extraerOpciones(String[] args, String nombre) {
        List<String> valores = new ArrayList<>();
        for (int i = 0; i + 1 < args.length; i++) {
            if (nombre.equals(args[i])) {
                valores.add(args[i + 1]);
            }
        }
        return valores;
    }

    /**
     * @return el algoritmo de PLANIFICADOR_ALGORITMO en minusculas, o ga si la
     *         variable no esta definida (Twelve-Factor)
     */
    private static String algoritmoPorEntornoOPorDefecto() {
        String valorEntorno = System.getenv(VARIABLE_ALGORITMO);
        return valorEntorno == null || valorEntorno.isBlank() ? ALGORITMO_GA : valorEntorno.trim().toLowerCase();
    }

    /**
     * Lee una variable de entorno numerica (Twelve-Factor).
     *
     * @param nombre         nombre de la variable
     * @param valorPorDefecto valor si la variable no esta definida
     * @return valor de la variable, o el valor por defecto
     * @throws IllegalArgumentException si la variable no es un entero valido
     */
    private static long leerEntornoEntero(String nombre, long valorPorDefecto) {
        String valor = System.getenv(nombre);
        if (valor == null || valor.isBlank()) {
            return valorPorDefecto;
        }
        try {
            return Long.parseLong(valor.trim());
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException("La variable " + nombre + " debe ser entera: " + valor, exception);
        }
    }

    /**
     * @param args   argumentos de linea de comandos
     * @param opcion bandera a buscar
     * @return verdadero si la bandera esta presente
     */
    private static boolean contiene(String[] args, String opcion) {
        for (String argumento : args) {
            if (opcion.equals(argumento)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Quita las opciones con valor indicadas (y sus valores) y la bandera
     * --detener-en-colapso, que no lleva valor.
     *
     * @param args    argumentos de linea de comandos
     * @param nombres nombres de las opciones con valor a quitar, con guiones
     * @return argumentos posicionales, sin esas opciones ni sus valores
     */
    private static String[] sinOpciones(String[] args, String... nombres) {
        List<String> posicionales = new ArrayList<>();
        for (int i = 0; i < args.length; i++) {
            boolean esOpcion = false;
            for (String nombre : nombres) {
                if (nombre.equals(args[i])) {
                    esOpcion = true;
                    break;
                }
            }
            if (esOpcion) {
                i++;
                continue;
            }
            if (OPCION_DETENER_EN_COLAPSO.equals(args[i])) {
                continue;
            }
            posicionales.add(args[i]);
        }
        return posicionales.toArray(new String[0]);
    }

    /**
     * Registra en el log el resumen de la simulacion.
     *
     * @param algoritmo    nombre del algoritmo simulado
     * @param saMinutos    salto del algoritmo usado, en minutos
     * @param resultado    resultado agregado
     * @param totalPedidos cantidad de pedidos del horizonte
     * @param tamanoFlota  cantidad de unidades de la flota
     * @param dias         horizonte en dias
     */
    private static void informar(String algoritmo, int saMinutos, ResultadoSimulacion resultado,
                                 int totalPedidos, int tamanoFlota, int dias) {
        double cumplimiento = 100.0
                * (resultado.getTotalEntregas() - resultado.getTotalIncumplimientos()) / totalPedidos;
        StringBuilder informe = new StringBuilder();
        informe.append(String.format("Simulacion dinamica (%s): %d dias, Sa=%d min%n",
                algoritmo.toUpperCase(), dias, saMinutos));
        informe.append(String.format("Entregas: %d de %d%n", resultado.getTotalEntregas(), totalPedidos));
        informe.append(String.format("Incumplimientos: %d (cumplimiento %.2f%%)%n",
                resultado.getTotalIncumplimientos(), cumplimiento));
        informe.append(String.format("Colapso logistico: %s%n",
                resultado.getInstanteColapso() < 0
                        ? "no hubo"
                        : "t=" + resultado.getInstanteColapso() + " min"));
        informe.append(String.format("Replanificaciones: %d%n", resultado.getReplanificaciones()));
        informe.append(String.format("Pico unidades en uso: %d de %d%n",
                resultado.getPicoUnidadesEnUso(), tamanoFlota));
        informe.append(String.format("Uso por tipo: %s%n", resultado.getUsoPorTipo()));
        informe.append(String.format("Urgentes repartidos en varias unidades: %d%n",
                resultado.getUrgentesRepartidos()));
        informe.append(String.format("Averias atendidas: %d%n", resultado.getAveriasAtendidas()));
        informe.append(String.format("Distancia total: %.0f km%n", resultado.getDistanciaTotal()));
        informe.append(String.format("Reposicionamientos en vacio: %d (%.0f km)%n",
                resultado.getReposicionamientos(), resultado.getDistanciaReposicionamiento()));
        informe.append(String.format("Costo total: %.2f%n", resultado.getCostoTotal()));
        informe.append(String.format("Ta (computo por planificacion): promedio %.1f ms, maximo %d ms",
                resultado.getTiempoComputoPromedioMs(), resultado.getTiempoComputoMaximoMs()));
        LOGGER.info(informe.toString());
        for (String detalle : resultado.getDetalleIncumplimientos()) {
            LOGGER.info("Incumplimiento: " + detalle);
        }
    }

    /**
     * Indica si un texto es parseable como entero.
     *
     * @param valor texto a evaluar
     * @return true si valor se puede parsear como entero
     */
    private static boolean esEntero(String valor) {
        try {
            Integer.parseInt(valor);
            return true;
        } catch (NumberFormatException exception) {
            return false;
        }
    }

    private SimulacionDinamica() {
    }
}
