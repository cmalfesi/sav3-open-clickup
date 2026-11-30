# 0.13.2 — Selector de menciones usable dentro de tareas

El menú de @ se mantiene dentro del diálogo activo para que las protecciones de
foco y scroll de Radix no bloqueen sus clics ni la rueda. Tiptap administra el
anclaje al cursor, el ajuste cuando no hay espacio y la actualización al desplazar
la tarea. La lista tiene altura máxima y scroll propio; ya no se recorta a seis
personas. Se puede recorrer con mouse, scroll, flechas y Enter; Escape cierra el
selector sin cerrar la tarea. El texto se inserta conservando la selección del
editor y se muestra carga mientras se consulta el directorio.

Cada apertura obtiene una lista nueva de cuentas habilitadas que pueden leer la
tarea. Las búsquedas dentro de esa apertura se filtran localmente. El endpoint
requiere sesión y acceso a la tarea, devuelve solo ID/nombre y prohíbe cachear.
Una consulta fallida no vuelve a ofrecer una lista vieja. Se aplica a descripción,
comentarios nuevos, edición de comentarios y respuestas.

Las cuentas revocadas o sin acceso no aparecen en las menciones nuevas. Sus tareas,
checklists, comentarios y menciones históricas se conservan. El directorio de
asignaciones para planificación sigue incluyendo a personas sin login.

No hay cambios de esquema ni migración de títulos o etiquetas.

## Verificación

247 pruebas en 41 archivos, TypeScript, build y smoke del Worker compilado.
El Worker verifica la consulta autenticada, ausencia de cache, revocación efectiva
en la consulta siguiente y conservación de asignaciones. D1 comprueba permisos
de tarea y directorio sin información de credenciales. Los tests del selector
comprueban más de seis resultados, búsqueda local y renovación entre aperturas.

QA de componentes reales en un diálogo Radix con datos ficticios: rueda/scroll,
clic sobre personas al final del listado, inserción por mouse y por flechas/Enter,
revocación entre aperturas, Escape, carga, tema claro/oscuro y contenedor de 360 px.
No se cambiaron usuarios ni comentarios reales durante las pruebas. No se probó
un teléfono físico ni una sesión real en producción.
