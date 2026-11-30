# 0.13.0 — Documentos y eliminación de comentarios

Pedido del 30 de noviembre de 2026. Incluye comentarios principales y respuestas.

## Uso

El clip del editor ofrece únicamente **Subir archivo** y **Google Drive**.

- Subir archivo permite seleccionar varios documentos. Los nombres aparecen en
  el borrador y se pueden quitar antes de enviar. Hasta 10 documentos por
  comentario y 25 MB de archivos en total. Se puede enviar solo documentación,
  sin texto. La subida ocurre al presionar Comentar/Responder.
- Google Drive permite pegar el enlace de un archivo de Drive/Docs/Sheets/Slides,
  con un nombre opcional. Esta fue la modalidad elegida por el usuario: no hay
  selector OAuth ni sincronización de Drive. El documento original conserva sus
  permisos; Open ClickUp no lo hace público ni concede acceso en Google.
- Los adjuntos quedan vinculados al comentario. Las imágenes locales conservan
  miniatura/ampliación y todos los archivos descargan el original con su nombre.
- Se muestra progreso mientras se envía, se bloquean dobles clics y los borradores
  se conservan si falla. Reintentos de un mismo borrador usan un identificador
  estable; el servidor comprueba contenido y archivos antes de repetir un envío.

El creador de un comentario y el superadmin (OWNER) ven **Eliminar comentario**.
Un ADMIN ajeno no puede borrarlo; los invitados siguen siendo de solo lectura.
El autor debe conservar acceso de lectura a la tarea y una cuenta habilitada.
Tras confirmar se quitan contenido, reacciones y adjuntos de ese comentario, sin
borrar respuestas ajenas. Un indicador “Comentario eliminado” conserva el hilo
cuando corresponde. No se elimina el archivo original de Google Drive.

## Datos, seguridad y compatibilidad

Migración aditiva 0014: Attachment.commentId y Comment.deletedAt, ambos nullable,
y un índice. Los registros anteriores siguen siendo válidos. Metadatos del
comentario, adjuntos y actividad se guardan en un batch D1; los objetos R2 fallidos
se limpian cuando se confirma que no hubo commit. Un resultado incierto queda
reservado para evitar duplicados. Después del borrado, la API rechaza los IDs de
archivos retirados, incluso si una limpieza física del bucket falla.

La autorización de la tarea se comprueba antes de recibir/leer documentos; no se
abren rutas públicas de archivos. Los enlaces de Drive se validan por HTTPS,
host y rutas de archivo, sin descargarlos ni ejecutar consultas con credenciales
compartidas. Los backups conservan enlaces externos y exportan los bytes de los
archivos locales, incluyendo los asociados a comentarios. Se conserva el JSON
existente de comentarios y el servicio utilizado por MCP.

## Verificación

241 pruebas en 41 archivos, TypeScript, build y Worker compilado. El Worker real
en Miniflare verifica multipart, reintentos sin duplicación, descarga con nombre y
bytes originales, archivo privado, eliminación por autor/OWNER, bloqueo de otro
autor, preservación de respuestas y rechazo del enlace local tras borrar.
D1 comprueba límites, rollback/limpieza, permisos, conteos y backup/restore de Drive.
Lint sin errores.

QA en navegador con componentes reales y datos ficticios en una fixture local:
menú de dos opciones, validación de Drive, incorporación de enlace, envío solo de
documentos, progreso, error y borrador conservados, identificador estable entre
reintentos, foco devuelto al clip, controles según autor/OWNER/ADMIN, confirmación
cancelable y diseño de 360 px/claro/oscuro. La selección nativa de archivos en
navegador, teléfono físico y una cuenta real de producción no se usaron en QA;
el transporte multipart/descarga sí se ejercitó en el Worker compilado.
La fixture no se incorpora al sitio publicado. No se enviaron comentarios ni
archivos de prueba a tareas reales.

Ver [ADR 0031](decisions/0031-comment-documents-and-deletion.md).
