package pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso;

import org.springframework.stereotype.Service;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.lectura.CargadorMantenimiento;
import pe.pucp.paqtracker.lectura.CargadorMantenimiento.LineaMantenimiento;
import pe.pucp.paqtracker.lectura.ResultadoValidacion;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaImportacion;
import pe.pucp.paqtracker.modulos.pedidos.dominio.MantenimientoSubido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioMantenimientoSubido;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Importa un plan de mantenimiento preventivo ({@code mant.preventivo*.txt}, lineas {@code aaaammdd:TA01}) para
 * una simulacion, con la misma validacion linea por linea que los pedidos y bloqueos. Si no tiene errores guarda
 * sus intervenciones como un lote propio que usa solo la simulacion que se crea con el. Un lote reune varios
 * archivos; una unidad no puede tener dos intervenciones el mismo dia en el lote. Es opcional: sin lote, la
 * simulacion no tiene mantenimientos. Un lote que ninguna simulacion usa se borra al reiniciar la API.
 */
@Service
public class CasoUsoImportarMantenimiento {

    private static final String PREFIJO_LOTE = "mant-";
    /** Largo de la columna mantenimiento_subido.archivo. */
    private static final int LARGO_ARCHIVO = 200;
    private static final DateTimeFormatter FORMATO_MES = DateTimeFormatter.ofPattern("yyyyMM");

    private final RepositorioMantenimientoSubido repositorio;

    /**
     * @param repositorio persistencia de los planes subidos
     */
    public CasoUsoImportarMantenimiento(RepositorioMantenimientoSubido repositorio) {
        this.repositorio = repositorio;
    }

    /**
     * @param nombreArchivo nombre del archivo subido, para mostrarlo y para los mensajes
     * @param contenido     contenido del archivo, en UTF-8
     * @param loteExistente lote al que se agrega el archivo, o null para crear uno nuevo
     * @return intervenciones validas, errores por linea y, si no hay errores, el lote con sus intervenciones.
     *         El mes de la respuesta es el que cubre el archivo (AAAAMM, o AAAAMM-AAAAMM si abarca varios)
     * @throws SolicitudInvalidaException    si el archivo esta vacio
     * @throws RecursoNoEncontradoException  si el lote indicado no existe
     * @throws OperacionNoPermitidaException si el lote ya lo usa una simulacion o repite una intervencion
     */
    public RespuestaImportacion ejecutar(String nombreArchivo, byte[] contenido, String loteExistente) {
        if (contenido == null || contenido.length == 0) {
            throw new SolicitudInvalidaException("El archivo de mantenimiento esta vacio");
        }
        List<MantenimientoSubido> enLote = List.of();
        if (loteExistente != null) {
            enLote = repositorio.listarDelLote(loteExistente);
            if (enLote.isEmpty()) {
                throw new RecursoNoEncontradoException("el lote de mantenimiento", loteExistente);
            }
            if (repositorio.tieneEjecucion(loteExistente)) {
                throw new OperacionNoPermitidaException("Los archivos de mantenimiento de este lote ya los usa una "
                        + "simulación; vuelva a subirlos para la nueva");
            }
        }
        List<String> lineas = new String(contenido, StandardCharsets.UTF_8).lines().toList();
        ResultadoValidacion validacion = CargadorMantenimiento.validar(lineas);
        if (!validacion.esValido() || validacion.getRegistrosValidos() == 0) {
            return new RespuestaImportacion("", validacion.getRegistrosValidos(), validacion.getErrores(),
                    validacion.getLineasInvalidas(), false, null);
        }
        String archivo = nombreArchivo == null || nombreArchivo.isBlank() ? "mantenimiento.txt"
                : nombreArchivo.substring(0, Math.min(nombreArchivo.length(), LARGO_ARCHIVO));
        // "mant-" mas el UUID sin guiones mide 37: cabe en la columna de 40.
        String lote = loteExistente != null ? loteExistente
                : PREFIJO_LOTE + UUID.randomUUID().toString().replace("-", "");
        List<LineaMantenimiento> leidas = CargadorMantenimiento.leer(lineas);
        List<MantenimientoSubido> nuevas = leidas.stream().map(l -> new MantenimientoSubido(lote, archivo,
                l.fecha(), l.codigoArchivo(), l.tipo(), l.correlativo())).toList();
        Set<String> yaEnLote = enLote.stream().map(MantenimientoSubido::clave).collect(Collectors.toSet());
        List<String> repetidas = nuevas.stream().filter(m -> yaEnLote.contains(m.clave()))
                .map(m -> m.codigoUnidad() + " el " + m.fecha()).toList();
        if (!repetidas.isEmpty()) {
            throw new OperacionNoPermitidaException("Otro archivo de mantenimiento de esta simulación ya programa "
                    + String.join(", ", repetidas.subList(0, Math.min(3, repetidas.size())))
                    + (repetidas.size() > 3 ? " y " + (repetidas.size() - 3) + " más" : ""));
        }
        repositorio.guardarTodos(nuevas);
        return new RespuestaImportacion(mesesCubiertos(leidas), validacion.getRegistrosValidos(),
                validacion.getErrores(), validacion.getLineasInvalidas(), true, lote);
    }

    /** "202609" o, si el archivo abarca varios meses, "202609-202610". */
    private static String mesesCubiertos(List<LineaMantenimiento> leidas) {
        List<YearMonth> meses = leidas.stream().map(l -> YearMonth.from(l.fecha())).sorted().toList();
        String primero = meses.get(0).format(FORMATO_MES);
        String ultimo = meses.get(meses.size() - 1).format(FORMATO_MES);
        return primero.equals(ultimo) ? primero : primero + "-" + ultimo;
    }
}
