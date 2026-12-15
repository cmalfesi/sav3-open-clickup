# Estado de IA y fusiones que preservan historial

El indicador es una proyección de AiTaskWork, no un segundo estado editable. La lectura de lista obtiene únicamente metadatos de ejecución, sin prompts, mensajes ni recibos, y conserva la autorización de tareas y subtareas. Los colores se acompañan con formas y etiquetas accesibles. La reserva vencida no se representa como trabajo activo ni exitoso.

Los nombres repetidos no permiten deducir equivalencia de campos. La interfaz muestra tipo, ruta de ubicación e ID. Los campos nativos se seleccionan en Columnas.

Una fusión traduce las opciones históricas y el identificador del campo en StageTransition dentro del mismo lote D1 que mueve valores y ubicaciones. Un marcador temporal en CustomFieldRevision.writeKey suprime solo los triggers de transición de ese lote; se retira antes de confirmar. D1 aplica el lote de manera atómica. La migración 0016 actualiza esos triggers sin modificar registros existentes.

Se compara también una instantánea ordenada de valores al tomar el bloqueo para rechazar escrituras concurrentes sin sobrescribirlas. Las referencias no soportadas en vistas, preferencias, historial de dashboards, actividades, plantillas o automatizaciones bloquean la fusión. El despliegue no ejecuta fusiones automáticas ni intenta determinar equivalencias de datos privados.
