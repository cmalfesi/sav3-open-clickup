# 0.13.5 — Subida de adjuntos de tareas

## Corrección
El selector de Attachments entregaba su FileList vivo a una mutación asíncrona y después limpiaba el input. La mutación podía recibir una lista vacía: no enviaba archivos y no informaba un error.

Se captura una copia File[] antes de limpiar el selector, también al arrastrar archivos. La subida muestra el archivo y su posición en la cola, bloquea envíos simultáneos, informa los errores y actualiza los adjuntos tras cada archivo guardado. El selector permite volver a elegir el mismo archivo. Cambiar de tarea reinicia el estado visual del componente.

No cambia el esquema, el almacenamiento ni los permisos. Los adjuntos en comentarios conservan su comportamiento.

## Validación
Antes de la interrupción del entorno: reproducción con el componente original y un FileList real en una página de QA aislada (cero solicitudes al seleccionar dos archivos), corrección con dos solicitudes y dos adjuntos visibles, build, TypeScript, lint de los componentes, 252 pruebas en 42 archivos y smoke del Worker compilado.

Tras fallar el reinicio del entorno se reconstruyó el parche desde la misma base de GitHub. La verificación del commit definitivo se realiza mediante CI. No se completó la prueba adicional con el diálogo nativo del selector. No se cargaron archivos ni se modificaron tareas reales.
