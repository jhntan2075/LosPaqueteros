-- La solucion no trae datos historicos ni proyectados: la API ya no carga los archivos de ventas del curso al
-- arrancar, el dia a dia opera solo con los pedidos registrados y las simulaciones solo con los archivos subidos.
-- Se borran los pedidos que la carga automatica anterior dejo en la base (origen ARCHIVO_SISTEMA, lote SISTEMA).
-- No toca los pedidos registrados en la operacion (MANUAL) ni los lotes de las simulaciones (ARCHIVO_CORRIDA).

DELETE FROM pedido WHERE origen = 'ARCHIVO_SISTEMA';
