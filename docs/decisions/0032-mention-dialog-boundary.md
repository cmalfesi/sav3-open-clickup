# 0032 — Menciones dentro del diálogo y elegibilidad actualizada

Status: Accepted (2026-11-30).

El popup DOM anterior se montaba en document.body. Dentro de una tarea modal,
Radix lo trataba como contenido exterior: se bloqueaban interacción y scroll.
Se monta en el diálogo más próximo al editor (body solo fuera de diálogos), y se
utiliza el montaje administrado de la versión instalada de Tiptap para posición,
contenedores transformados, resize y scroll. El desmontaje quita popup/listeners
y atributos ARIA; Escape sale del plugin de sugerencias. Mientras el foco está
en el selector/editor se captura Escape antes del listener de documento de
Radix para cerrar primero las sugerencias sin cerrar toda la tarea.

No se limita el resultado a seis personas: se limita la altura visual. La
selección por mouse no mueve el foco del editor, la selección por teclado hace
scroll del listado y las opciones exponen su estado de selección.

La revocación se consulta por tarea al abrir @; no se confía en bootstrap, cuyo
cache puede estar vigente varios minutos. Se reutiliza la política de lectura
que valida candidatos de checklist, filtrando loginEnabled. La consulta devuelve
solo ID y nombre y no se cachea entre aperturas. No se altera el directorio de
asignaciones ni el contenido ya guardado. No se convierten referencias entre
corchetes en etiquetas: los títulos son contenido del usuario.

## Revisión 0.13.4

La elegibilidad original por lectura era demasiado restrictiva: un miembro activo
podía quedar fuera del selector. Desde 0.13.4 se incluyen todas las cuentas
habilitadas y se devuelve canReadTask para informar la falta de acceso. El
solicitante debe poder leer la tarea; el destinatario no gana acceso por una
mención y las notificaciones mantienen su validación de lectura independiente.
