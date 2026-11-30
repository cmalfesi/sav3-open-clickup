# 0033 — Interpretar progreso importado sin migrar el respaldo

Status: Accepted (2026-11-30).

ClickUp exporta campos PROGRESS como objetos current/percent_complete. Algunos
valores llegan como una cadena JSON dentro del valor JSON de la base. No son
texto para mostrar ni deben convertirse masivamente a partir de sus títulos.

La lectura normaliza únicamente campos PROGRESS a un número porcentual: usa
percent_complete o calcula current con el rango start/end cuando falta el
porcentaje. Los escalares nuevos ya son porcentajes de 0 a 100. Los valores
inválidos permanecen indisponibles; cero es un dato válido. Se conserva el valor
original en la base y en los backups. Las fórmulas y datasets de dashboards
reciben números y el componente compartido muestra barra y porcentaje. El editor
guarda números validados y respeta acceso de solo lectura.

La separación de etiquetas se resuelve con padding derecho de 10 px en la celda
del nombre, tanto de tareas como de subtareas, preservando anchos personales.
