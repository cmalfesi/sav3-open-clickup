# 0034 — Capturar los archivos antes de iniciar la subida

Estado: aceptado.

## Problema
FileList pertenece al selector y cambia cuando se limpia su valor. TanStack Query puede iniciar mutationFn después del handler de selección. Pasar FileList y vaciar el input dejaba la cola sin archivos antes de su lectura.

## Decisión
Convertir FileList a File[] sincrónicamente dentro del evento de selección o drop. La mutación sólo acepta File[]. Limpiar el selector tras la captura permite reintentar el mismo archivo.

Una referencia bloquea llamadas repetidas desde el primer evento. El botón indica progreso y queda deshabilitado durante la subida. Cada éxito actualiza la tarea para conservar visibles los archivos ya enviados si falla uno posterior. Los errores muestran el archivo involucrado. El componente se monta por taskId para aislar su estado entre tareas.

El input oculto y el botón son hermanos: el clic programático del input no vuelve a activar un contenedor clickable. Se conserva el encabezado X-SAV3-Client para identificar la escritura.

## Alcance
Sólo la subida de adjuntos de tareas y su estado visual; no modifica la API, los comentarios ni las reglas de acceso.
