package pe.pucp.paqtracker.modulos.pedidos.infraestructura;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modulos.pedidos.dominio.MantenimientoSubido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioMantenimientoSubido;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Calendar;
import java.util.List;
import java.util.TimeZone;

/**
 * Adaptador JDBC del puerto {@link RepositorioMantenimientoSubido}, igual que el de los bloqueos subidos.
 */
@Repository
public class RepositorioMantenimientoSubidoJdbc implements RepositorioMantenimientoSubido {

    private static final int TAMANO_LOTE = 1000;
    private static final String COLUMNAS = "lote, archivo, fecha, codigo_unidad, tipo_unidad, correlativo";
    private static final String INSERTAR = "INSERT INTO mantenimiento_subido (" + COLUMNAS + ", cargado_en) "
            + "VALUES (?, ?, ?, ?, ?, ?, ?)";
    private static final String LISTAR = "SELECT " + COLUMNAS + " FROM mantenimiento_subido WHERE lote = ? "
            + "ORDER BY fecha, codigo_unidad";
    private static final String LISTAR_ENTRE = "SELECT " + COLUMNAS + " FROM mantenimiento_subido WHERE lote = ? "
            + "AND fecha BETWEEN ? AND ? ORDER BY fecha, codigo_unidad";
    private static final String CONTAR_VINCULADOS = "SELECT COUNT(*) FROM mantenimiento_subido WHERE lote = ? "
            + "AND ejecucion_id IS NOT NULL";
    private static final String VINCULAR = "UPDATE mantenimiento_subido SET ejecucion_id = ? WHERE lote = ? "
            + "AND ejecucion_id IS NULL";
    private static final String BORRAR_ARCHIVO = "DELETE FROM mantenimiento_subido WHERE lote = ? AND archivo = ? "
            + "AND ejecucion_id IS NULL";
    private static final String BORRAR_SIN_EJECUCION = "DELETE FROM mantenimiento_subido WHERE ejecucion_id IS NULL";

    private static final RowMapper<MantenimientoSubido> FILA = (fila, numero) -> new MantenimientoSubido(
            fila.getString("lote"), fila.getString("archivo"), fila.getDate("fecha").toLocalDate(),
            fila.getString("codigo_unidad"), TipoVehiculo.valueOf(fila.getString("tipo_unidad")),
            fila.getInt("correlativo"));

    private final JdbcTemplate jdbc;
    private final Clock reloj;

    /**
     * @param jdbc  acceso JDBC
     * @param reloj reloj real, para la fecha de carga
     */
    public RepositorioMantenimientoSubidoJdbc(JdbcTemplate jdbc, Clock reloj) {
        this.jdbc = jdbc;
        this.reloj = reloj;
    }

    @Override
    @Transactional
    public void guardarTodos(List<MantenimientoSubido> intervenciones) {
        Timestamp cargadoEn = Timestamp.valueOf(LocalDateTime.ofInstant(reloj.instant(), ZoneOffset.UTC));
        jdbc.batchUpdate(INSERTAR, intervenciones, TAMANO_LOTE, (sentencia, m) -> {
            sentencia.setString(1, m.lote());
            sentencia.setString(2, m.archivo());
            sentencia.setDate(3, Date.valueOf(m.fecha()));
            sentencia.setString(4, m.codigoUnidad());
            sentencia.setString(5, m.tipo().name());
            sentencia.setInt(6, m.correlativo());
            sentencia.setTimestamp(7, cargadoEn, Calendar.getInstance(TimeZone.getTimeZone(ZoneOffset.UTC)));
        });
    }

    @Override
    public List<MantenimientoSubido> listarDelLote(String lote) {
        return jdbc.query(LISTAR, FILA, lote);
    }

    @Override
    public List<MantenimientoSubido> listarDelLoteEntre(String lote, LocalDate desde, LocalDate hasta) {
        return jdbc.query(LISTAR_ENTRE, FILA, lote, Date.valueOf(desde), Date.valueOf(hasta));
    }

    @Override
    public boolean tieneEjecucion(String lote) {
        Long vinculados = jdbc.queryForObject(CONTAR_VINCULADOS, Long.class, lote);
        return vinculados != null && vinculados > 0;
    }

    @Override
    @Transactional
    public int borrarArchivo(String lote, String archivo) {
        return jdbc.update(BORRAR_ARCHIVO, lote, archivo);
    }

    @Override
    public int vincularLote(String lote, String ejecucionId) {
        return jdbc.update(VINCULAR, ejecucionId, lote);
    }

    @Override
    public int borrarLotesSinEjecucion() {
        return jdbc.update(BORRAR_SIN_EJECUCION);
    }
}
