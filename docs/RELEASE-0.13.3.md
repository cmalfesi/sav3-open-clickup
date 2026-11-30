# 0.13.3 — Separación entre etiquetas y columna siguiente

La celda del nombre reserva 10 px a la derecha en filas de tareas y subtareas.
Las etiquetas quedan separadas de la siguiente columna, por ejemplo Responsables,
también con anchos personalizados. No cambia el ancho guardado de las columnas,
los nombres, los colores ni las asignaciones.

Los campos PROGRESS importados aceptan porcentajes numéricos y el formato original
de ClickUp (current/percent_complete, objeto o JSON serializado). Se muestran como
barra y porcentaje, incluido 0%, en tareas, vistas y datos de dashboards. Se
prioriza percent_complete; si falta, se calcula con current y el rango start/end.
Los valores inválidos se muestran vacíos. La lectura no reescribe los datos.
El editor permite guardar un número de 0 a 100; usuarios de solo lectura no editan.
Las fórmulas reciben el valor numérico normalizado. Otros campos de texto no se
interpretan como progreso aunque su texto parezca JSON. Sin cambios de esquema.

## Verificación

252 pruebas en 42 archivos, TypeScript, build y Worker compilado. El Worker
comprueba los valores importados en detalle y listado, escritura de 0% y rechazo
de 101%. Los tests cubren objetos/cadenas, rangos, decimales, valores inválidos,
privacidad, fórmulas, campos de texto intactos y visualización de solo lectura.

QA con componentes reales y datos ficticios: separación medida de 10 px en tarea
y subtarea con Name de 600 y 320 px; barras de 70%/0%; edición a 75% y 0% por
botón y Enter; rol invitado y tema claro/oscuro. No se usó teléfono físico. Las
pruebas de escritura de porcentajes se hicieron en fixtures, sin editar valores
de tareas reales. La restauración solicitada de títulos OKR/KR fue una operación
de datos separada y no modifica el respaldo original ni sus etiquetas.
