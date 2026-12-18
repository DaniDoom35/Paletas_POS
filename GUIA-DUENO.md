# Guía para dueño y gerencia

## Cancelaciones

1. En **Caja → Mis tickets**, el vendedor abre una venta propia y pulsa **Solicitar cancelación**. Escribe el motivo y envía la solicitud. La venta sigue vigente.
2. En el dispositivo que registró la venta, el gerente de esa sucursal o el dueño entra en **Reportes → Ventas → Tickets**. En el filtro de estado elige **Solicitudes de cancelación**. Puede buscar por folio y revisar los productos, el cajero y el importe.
3. Selecciona **Autorizar cancelación** o **Rechazar solicitud**, explica la decisión y confirma. También puede iniciar una cancelación directa con motivo en un ticket local vigente.
4. Verifica el resultado en el ticket y en **Inventario → Bitácora**. Una cancelación descuenta la venta completa de los totales y repone las unidades que se habían descontado. Si el producto ya no se puede vender, registra una salida por merma con el folio como referencia.

La cancelación en el POS no mueve dinero en el banco ni en la terminal. Documenta el reembolso real y concilia el efectivo. Un corte cerrado conserva los valores del cierre. Revisa por separado las cancelaciones posteriores para evitar registrar la misma devolución dos veces.

## Sucursales y existencias

- Elige una sucursal en **Tienda**. En **Datos del ticket** guarda el domicilio y el código postal para las nuevas ventas de esa caja. Se conserva el texto de la venta al reimprimir.
- **Todas las sucursales** permite consultar información agregada. Caja y Corte operan sobre una sola sucursal. Verifica el selector antes de registrar operaciones.
- En **Catálogo → Productos**, toca la tarjeta o la fila. Desmarca **Todas las sucursales** para elegir las tiendas donde se vende. El precio es común a las sucursales seleccionadas.
- En **Inventario**, las tarjetas indican unidades vendidas locales acumuladas. En **Ver gráficas** puedes elegir el periodo y filtrar por categoría. Cada helado cuenta una vez por presentación y combinación de sabores. Tres bolas en un vaso son una venta de una unidad, sin inferir litros consumidos.
- Para helado servido a mano conviene usar **Solo ventas**. Para paletas individuales registra una entrada por sabor para activar existencias físicas. **Asignar sabor** clasifica unidades existentes.
- En **Usuarios → Eliminados → Historial** se conservan tickets, cortes, movimientos y actividad. El dueño debe cerrar o pedir que se cierre el turno antes de la baja.

## Acceso a distancia

La demo usa datos aislados. Los reportes pueden combinar ventas de Dexie y Supabase cuando existe una conexión autorizada. Verifica la fuente de datos y la última sincronización de las cajas. Las ventas pendientes sin conexión pueden faltar en otra computadora.

| Prioridad | Función propuesta para acceso remoto | Condición |
|---|---|---|
| 1 | Consultar ventas netas, tickets, sabores y formas de pago por tienda | Sincronización validada y acceso de lectura por rol |
| 2 | Ver alertas de diferencias, solicitudes de cancelación y cajas sin sincronizar | Replicar cortes y bitácoras con responsable y fecha |
| 3 | Revisar mínimos de paletas y preparar reposiciones | Movimientos sincronizados por sucursal y sabor |
| 4 | Autorizar cancelaciones o publicar cambios de precios | Validar permisos en servidor y prevenir autorizaciones duplicadas |

Las revisiones de cortes, bajas de personal, asignaciones, conteos físicos y autorizaciones de cancelación operan localmente. Antes de habilitar el acceso remoto, vincula los usuarios a Supabase Auth, sustituye la política amplia authenticated_all del esquema de ejemplo por permisos por rol y sucursal, y prueba que un gerente no pueda leer ni modificar otra tienda. El PIN local por sí solo no autentica al usuario ante Supabase.

Referencias de diseño y permisos en [informes de Square](https://squareup.com/help/us/es/article/5381-in-app-summaries-and-reports) y [seguridad por fila de Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).
