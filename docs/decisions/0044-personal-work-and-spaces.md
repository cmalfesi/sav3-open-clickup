# 0044 — Trabajo personal sobre la jerarquía existente

Fecha: 2026-12-18. Versión: 0.16.0.

## Decisión

Conservar Space → List → Task. PersonalSpace asocia un usuario a un Space ordinario y su Lista Personal inicial. La ubicación se provisiona explícitamente bajo la sesión del titular, en un lote atómico e idempotente. No se importan ni copian datos de otros Spaces. Eliminar la lista inicial no elimina la asociación del Space: listId pasa a NULL y puede reprovisionarse, preservando la privacidad de otras listas en ese Space.

Access recibe el userId del principal. Cada nodo Space/List/Task del grafo proyecta el titular personal desde la lista/Space real. Una ubicación personal autoriza al titular y a OWNER/ADMIN globales. Niega a otros usuarios incluso con scopeAll o grants directos; no basta con ocultar menús. Se aplica también a las comprobaciones de destinatarios, checklists, IA y automatizaciones. La administración global y sus respaldos conservan acceso, según la decisión explícita del propietario.

Asignadas a mí usa TaskAssignee, incluyendo subtareas y sin inferir Owner a partir de texto, creador o rol del workspace. Watcher reutiliza TaskWatcher. El endpoint de seguimiento solo inserta/elimina la relación del usuario autenticado y evita reemplazar listas enteras de seguidores.

PersonalTaskState guarda retiro/visto de Home por usuario y tarea. NotificationState guarda retiro reversible de una notificación, cuyo destinatario ya está en Notification. Marcar leído y retirar son operaciones distintas. No se borra Task, Notification ni historial por limpiar una bandeja. La paginación es de 50 elementos, sin el límite silencioso de las últimas 200 notificaciones.

Las nuevas preferencias personales son exclusivas de sesión web; tokens de integración no pueden manipularlas. Los tokens normales conservan el acceso a contenido autorizado por su usuario. Los invitados pueden organizar sus propios avisos/seguimiento y consultar contenido, sin crear ni editar tareas.

Las tarjetas se abren mediante query task en la misma ruta de Home/Inbox/Mis tareas. Se resuelve listId desde el detalle autorizado y se reutiliza TaskModal. Cerrar, abrir padre/subtarea o duplicar mantiene el contexto; ir a la ubicación original es una acción explícita. Los cambios de tareas invalidan las consultas personales.

## Alcance y límites

Home es un resumen de trabajo accesible; comienza filtrado por el usuario actual. Los filtros se guardan por usuario/página en localStorage y se conservan al abrir tarjetas. Los dashboards de gráficos se utilizan como conjuntos de listas fuente, no como pertenencia exclusiva de la tarea ni copia de sus filtros por tarjeta. Se informa este alcance en la interfaz.

La normalización de búsquedas sobre título/descripción elimina etiquetas HTML y diacríticos. La consulta limita primero por permisos y ámbito antes de cargar descripciones; solo las carga al buscar. El payload de filas no incluye descripciones ni prompts IA.

Los respaldos nuevos usan schema 2 y requieren las tres tablas nuevas. Los respaldos schema 1 anteriores se adaptan con tablas vacías. No se omite la asociación personal de un respaldo schema 2, porque eso podría alterar el acceso al restaurarlo.

## Validación requerida

D1: privacidad ante scopeAll/grants, titular/admin, archivos/comentarios/búsqueda, raíces y subtareas asignadas, filtros y búsqueda por descripción, retiro por usuario, seguimiento idempotente, aislamiento de notificaciones y paginación, origen/autenticación, invitados/tokens y respaldo/restauración. Compilar y probar el Worker real. Verificación visual, teclado y móvil separada de las pruebas de servidor; declarar las verificaciones pendientes.

Publicar primero en Alkan. No actualizar Simplestate hasta recibir validación del usuario.
