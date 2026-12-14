# Trabajo con IA en Alkan Clickup y Simplestate Clickup

Especificación funcional y técnica · v1 · 14 de diciembre de 2026

Estado: especificación para implementación. Las pantallas mostradas en la conversación son propuestas interactivas con datos ficticios. Este documento no certifica que las funciones estén implementadas ni autoriza un despliegue.

## 1. Objetivo y decisiones de producto

Permitir que una persona habilite una tarea para ejecución por una LLM externa, defina instrucciones explícitas, siga su ejecución, revise resultados y solicite nuevas iteraciones desde la propia tarea. Mantener trazabilidad entre persona responsable, agente ejecutor, sesión de origen, entregables y versiones.

El responsable de la tarea sigue siendo una persona. El agente es un ejecutor identificado, con permisos y alcance limitados. Una ejecución terminada no equivale a una tarea terminada ni a un entregable aprobado.

### Definido en la conversación

- Toggle por tarea: «Permitir ejecución por IA», desactivado por defecto.
- Al activarlo aparece «Prompt para IA · Leer primero», encima del título y de la descripción.
- Sugerencia de prompt provisional: Tab la acepta; escribir reemplaza la sugerencia por texto propio.
- El prompt se entrega a la LLM antes del título y la descripción en el contexto estructurado de ejecución.
- Trabajo ejecutado desde LLMs externas mediante MCP/API; sin módulo interno específico de Fathom o Dyno.
- Registro de ejecuciones, entregables, versiones y revisión humana.
- Posibilidad de responder, pedir correcciones y enviar nuevos prompts desde la tarea después de recibir un resultado.
- Identificación del agente y de la sesión/chat que ejecutó el trabajo; acceso directo al chat cuando exista un enlace válido.
- Prioridad de continuidad con el mismo agente y sesión para el seguimiento.

### Propuestas técnicas y valores iniciales de este documento

Los nombres de tablas, herramientas, rutas, estados y tiempos son propuestas de implementación; deben adaptarse al código y permisos existentes sin duplicar capacidades ya disponibles. El tiempo de reserva de ejecución se propone inicialmente en 10 minutos, renovable. No se presupone la existencia actual de un servicio de agentes, callback o API para retomar chats de cada proveedor.

## 2. Alcance y exclusiones

### Primera entrega completa

1. Habilitación y prompt por tarea, incluyendo subtareas.
2. Contrato MCP/API para consultar, tomar, ejecutar externamente, informar y entregar resultados.
3. Ejecuciones, conversación de seguimiento, entregables y versiones.
4. Revisión humana y solicitud de cambios.
5. Identidad del agente, sesión y enlace de origen.
6. Enrutamiento de nuevos pedidos y respuestas al agente correspondiente.
7. Permisos, auditoría, concurrencia, errores y notificaciones básicas dentro de la app.

### Fuera de esta entrega

- Ejecutar modelos dentro del backend de Clickup o contratar consumo de LLMs desde la app.
- Crear módulos propios de Fathom, Dyno u otro proveedor.
- Garantizar ejecución automática al activar el toggle: hace falta un agente externo conectado que consulte o reciba pedidos.
- Garantizar acceso o continuidad de cualquier chat web externo sin soporte del proveedor.
- Otorgar acceso a servicios externos, enviar correos, publicar o ejecutar otras acciones fuera del alcance explícitamente autorizado.
- Bandeja global «Resultados por revisar», métricas de costos/tokens y programación recurrente: fases posteriores.

## 3. Roles, permisos y aislamiento

Los permisos efectivos combinan el rol existente, acceso al espacio/lista/tarea y capacidades específicas de IA. Los nombres siguientes son capacidades, no nuevos roles globales obligatorios.

| Capacidad | Regla propuesta |
|---|---|
| Ver trabajo con IA | Tener acceso a la tarea y a los artefactos vinculados |
| Habilitar IA y editar prompt | Poder editar la tarea y tener capacidad `ai.configure` |
| Enviar instrucciones de seguimiento | Poder editar la tarea y tener capacidad `ai.request` |
| Ejecutar mediante MCP/API | Conexión autenticada con `ai.execute` y acceso vigente a esa tarea |
| Aprobar o rechazar | Revisor autorizado con `ai.review`; nunca el agente que produjo el resultado |
| Cancelar/reasignar | Responsable, revisor o administrador con permisos efectivos |
| Configurar reglas comunes | Administrador de la instancia |

Las conexiones de Alkan y Simplestate deben mantenerse aisladas. Una identidad, URL o ID recibido del cliente no permite cruzar instancias ni ampliar permisos. Los usuarios revocados y las conexiones deshabilitadas no pueden tomar pedidos ni entregar nuevas modificaciones.

Registrar por separado la persona que solicitó el trabajo, la conexión autenticada, el agente que ejecutó y la persona que revisó. No atribuir acciones de la IA como si el humano las hubiera realizado manualmente.

## 4. Tarjeta y activación

### Sin IA habilitada y sin historial

Mostrar la tarjeta normal: título, descripción, responsables, checklist, adjuntos y comentarios. Conservar únicamente la fila compacta del toggle. No mostrar paneles vacíos de ejecuciones, versiones o agentes.

### Al activar el toggle

1. Mostrar el campo de prompt encima del título y la descripción.
2. Etiquetarlo «Prompt para IA · Leer primero».
3. Mostrar ayuda accesible: «Estas instrucciones se entregan al agente antes del contexto de la tarea».
4. Si no tiene texto, mostrar sugerencia en gris y «Tab para aceptar».
5. Mantener la configuración en estado «Falta definir el prompt» hasta guardar un texto válido. El agente no puede tomarla antes.
6. Una vez persistida, mostrar «Disponible para IA» si hay una solicitud lista; «Sin agente conectado» cuando esa condición sea conocida.

El estado del toggle puede guardarse como habilitado con configuración incompleta, pero la elegibilidad de ejecución exige además prompt no vacío, solicitud pendiente y permisos válidos. La UI nunca presenta una tarea como ejecutable antes de confirmar el guardado.

### Comportamiento del prompt sugerido

- La sugerencia no es contenido guardado ni se envía al agente hasta aceptarla.
- Tab acepta la sugerencia solo cuando el campo tiene foco, está vacío y la sugerencia está visible. El foco permanece en el campo; el siguiente Tab continúa el recorrido normal.
- Escribir o pegar contenido propio oculta la sugerencia sin anteponer ni concatenar el texto predeterminado.
- Durante composición de texto/IME no interceptar Tab ni teclas de escritura.
- Agregar «Usar sugerencia» para mouse y touch, además de la indicación de teclado.
- Si se vacía el campo, vuelve la sugerencia; el texto vacío bloquea nuevas ejecuciones.
- Conservar el prompt al apagar/encender el toggle. No sobrescribir instrucciones propias con una actualización del valor predeterminado.
- Mostrar guardado en curso, guardado correcto o error con reintento explícito. Evitar solicitudes duplicadas.
- Reutilizar el guardado de la app donde resulte adecuado; configurar la elegibilidad y crear la solicitud inicial en una transacción al confirmar la primera configuración válida.

### Prompt predeterminado

> Leé primero estas instrucciones y luego el título, la descripción, los checklists y los documentos de la tarea. Identificá el objetivo y el entregable esperado. Si falta información indispensable, consultá antes de continuar. Registrá la ejecución, los resultados y los archivos generados. Dejá el resultado pendiente de revisión humana.

El administrador puede configurar el valor sugerido de la instancia. Las reglas comunes del servidor son independientes de esta sugerencia y no pueden ser anuladas por un prompt de tarea.

### Apagar el toggle

- Evitar que agentes tomen nuevas solicitudes.
- Pausar solicitudes pendientes; conservar prompts, mensajes, resultados y versiones.
- Si ya hay una ejecución activa, mostrar su situación y solicitar cancelación al agente conectado. Revocar la autorización de nuevas escrituras de ejecución desde ese momento.
- Indicar si la cancelación externa está pendiente; no afirmar que un proceso remoto se detuvo sin confirmación.
- Mantener el historial accesible de forma plegada, aunque la IA esté deshabilitada.
- Al reactivar, no reanudar ni duplicar automáticamente una ejecución cancelada: el usuario elige «Reanudar pedido» o «Crear nueva ejecución» según las capacidades de la integración.

Cada subtarea tiene su propia configuración. Habilitar una tarea padre no habilita automáticamente sus subtareas.

## 5. Sección «Trabajo con IA»

Ubicar la sección principal debajo de la descripción y antes de adjuntos, manteniendo el prompt inicial en la posición superior indicada. Contiene tres vistas compactas: Ejecuciones y conversación, Entregables e Historial.

### Ejecución

| Campo | Contenido |
|---|---|
| Identificador | Número legible y UUID interno |
| Solicitud y origen | Prompt inicial, seguimiento o registro manual |
| Solicitante | Persona y fecha |
| Modelo | Proveedor/modelo reportado por la integración, con procedencia |
| Agente | ID estable, nombre y conexión autenticada |
| Sesión | ID de conversación y enlace de chat, cuando estén disponibles |
| Estado | Pendiente, en curso, requiere respuesta, finalizada, fallida, cancelada o interrumpida |
| Tiempos | Solicitud, inicio, última señal y fin |
| Instrucciones | Copia inmutable del prompt y reglas entregadas |
| Contexto base | Revisión de tarea, documentos y versiones utilizados |
| Avances | Eventos y mensajes realmente reportados por el agente |
| Resultado | Resumen, entregables, pendientes y limitaciones |

No inventar porcentajes, tiempos restantes, modelo exacto, avances ni enlaces de sesión. Mostrar «No informado» cuando corresponda. Si una ejecución fue cargada manualmente, distinguir «Registrada por una persona» de «Reportada por una integración».

### Entregables y versiones

- Reutilizar adjuntos y referencias de Google Drive existentes; no duplicar el almacenamiento sin necesidad.
- Un entregable tiene nombre, tipo, versión, ejecución de origen, autor/agente, fecha y vínculo o archivo.
- Cada versión declara su versión base y resumen de cambios.
- Los archivos se conservan con nombre, extensión y MIME correctos. Mantener miniatura/ampliación para imágenes y descarga del original.
- Estados: borrador, pendiente de revisión, cambios solicitados, aprobada o rechazada.
- Separar «Última versión recibida» de «Versión vigente».
- Aprobar una nueva versión puede marcarla como vigente mediante acción explícita. La anterior permanece en el historial.
- Una ejecución puede generar varios entregables con versiones independientes.
- Un enlace a un documento externo editable no equivale a una versión inmutable: guardar revisión del proveedor o una copia/snapshot cuando sea posible; indicar la limitación si no lo es.

### Historial

Registrar cambios de habilitación y prompt, solicitudes, toma y cancelación, eventos de ejecución, mensajes, entrega de versiones, revisiones y cambios de agente/sesión. El historial de IA complementa el historial existente, sin reescribir eventos antiguos.

## 6. Conversación y nuevos prompts desde la tarea

### Compositor de seguimiento

Después de recibir un resultado, mostrar «Responder a la IA / Pedir cambios». Permitir texto, archivos y referencias compatibles con los permisos existentes. Mostrar antes de enviar:

- Agente destinatario.
- Sesión de destino o indicación de nueva sesión.
- Resultado/versión a la que se responde.
- Estado de conexión y forma de entrega disponible.

El borrador no se envía hasta pulsar «Enviar a la IA». Mostrar inmediatamente estado «Enviando», bloquear dobles envíos y conservar el borrador si falla. Tras persistir, mostrar «Pendiente de entrega», «Recibido por el agente» o «En ejecución» según confirmaciones reales.

El mensaje enviado conserva autor, fecha, destino, adjuntos y relación con el pedido anterior. No editar silenciosamente un mensaje ya usado: una corrección se incorpora como un mensaje nuevo.

### Tipos de continuación

| Situación | Comportamiento |
|---|---|
| Corrección tras una entrega | Crear solicitud hija y, al ser tomada, una nueva ejecución; conservar la anterior |
| «Solicitar cambios» desde revisión | Guardar revisión y prompt de corrección juntos; generar una única solicitud de seguimiento |
| Respuesta a una pregunta del agente | Agregar mensaje a la ejecución en `awaiting_input`; reanudarla cuando el agente confirme recepción |
| Nuevo pedido mientras el agente trabaja | Dejarlo en cola, visible como pendiente; no modificar el prompt capturado por la ejecución activa |
| Agente desconectado | Conservar pedido y mostrar que espera conexión; permitir cancelarlo o reasignarlo |
| IA deshabilitada | Permitir conservar borrador, pero bloquear envío hasta reactivar y validar permisos |

Una solicitud de seguimiento referencia explícitamente la ejecución anterior, sus mensajes relevantes y las versiones base. La continuidad lógica vive en Clickup y no depende únicamente de la memoria de un chat externo.

Si el agente necesita aclaración, envía una pregunta visible con estado «Requiere tu respuesta». Notificar al solicitante o responsable. Su respuesta se enruta a esa ejecución concreta, evitando que otro agente la consuma por error.

## 7. Identidad, sesión y acceso al chat

Distinguir estas entidades:

| Entidad | Ejemplo ilustrativo | Función |
|---|---|---|
| Proveedor/modelo | OpenAI / modelo reportado | Identifica el motor utilizado |
| Agente | Documentación Alkan | Identifica al ejecutor estable |
| Conexión | Integración autenticada de Cristian | Determina credenciales, permisos y titular |
| Sesión/conversación | ID opaco del proveedor | Permite correlacionar el contexto externo |
| Ejecución | Ejecución #02 de la tarea | Identifica un trabajo concreto en Clickup |

Una misma sesión puede participar en varias ejecuciones, y un mismo agente puede utilizar varias sesiones. No identificar al ejecutor solamente con la etiqueta «ChatGPT» o «Claude».

### Continuidad preferida

1. Enrutar el seguimiento al mismo agente y sesión de la ejecución a la que se responde.
2. Si puede retomarla, registrar el acuse del agente y mantener esa correlación.
3. Si la sesión venció o no se puede retomar, mostrar «Sesión no disponible» y ofrecer continuar con el mismo agente en una nueva sesión, transfiriendo el contexto permitido.
4. Si el agente no está disponible, permitir reasignación explícita a otro autorizado. Registrar quién la hizo y qué contexto se transfirió.
5. No entregar automáticamente a un agente diferente solo porque el primero no respondió.

### «Abrir chat del agente»

- Mostrar el botón solo si la integración aportó una URL válida y el usuario tiene permiso para verla.
- Abrir una pestaña nueva con protecciones apropiadas para enlaces externos.
- Aceptar HTTPS y dominios autorizados por integración; rechazar esquemas ejecutables y URLs con credenciales o tokens secretos.
- No fabricar URLs a partir de IDs ni convertir chats privados en públicos para habilitar el botón.
- El usuario puede necesitar iniciar sesión en el proveedor. Tener acceso a Clickup no garantiza acceso al chat externo.
- Mostrar «Chat no disponible» cuando solo exista una sesión API sin interfaz web.

### Responder desde el chat externo

Abrir el chat no sincroniza por sí solo su conversación con Clickup. Para mantener trazabilidad, el agente debe utilizar las herramientas MCP/API para registrar nuevos pedidos, avances y resultados. Si el proveedor no expone mensajes o eventos, no prometer un espejo completo del chat.

Cada integración declara capacidades: retomar sesión, enlace web, recibir pedidos mediante consulta o callback, emitir avances y confirmar cancelación. La UI se adapta a estas capacidades.

## 8. Revisión humana y finalización

- Acciones: «Aprobar», «Solicitar cambios» y «Rechazar» sobre el resultado o versión concreta.
- «Solicitar cambios» exige instrucciones y crea el seguimiento descrito antes.
- Aprobar no marca automáticamente la tarea como Done. Proponer una acción separada para finalizarla, sujeta a los permisos existentes.
- Los resultados finalizados quedan pendientes de revisión por defecto.
- Evitar que un agente apruebe su propio resultado o suplante al revisor.
- Si cambia el entregable después de la revisión, la aprobación anterior permanece ligada a la versión revisada; no se hereda a una nueva versión.
- El usuario puede cerrar o reabrir una tarea por los mecanismos existentes. La configuración IA no los sustituye.

## 9. Estados independientes

| Dimensión | Estados propuestos |
|---|---|
| Configuración IA | Deshabilitada, incompleta, habilitada |
| Solicitud | Pendiente, reservada, satisfecha, pausada, cancelada |
| Ejecución | En curso, requiere respuesta, finalizada, fallida, cancelada, interrumpida |
| Revisión | Pendiente, cambios solicitados, aprobada, rechazada |
| Entregable vigente | Referencia a una versión aprobada o ninguno |
| Estado de tarea | Los estados reales de su lista; independientes de los anteriores |

La ejecución comienza al tomar una solicitud. La UI puede presentar «Pendiente» como estado agregado antes de que exista una ejecución. Una reserva vencida sin señales se muestra interrumpida, nunca finalizada por inferencia.

## 10. Contrato de contexto para la LLM

La respuesta estructurada de consulta/toma debe ordenar:

1. Reglas de uso de herramientas y límites del servidor.
2. `agent_instructions`: prompt de tarea identificado como «leer primero» y su revisión.
3. `request`: pedido inicial o de seguimiento y su relación con pedidos previos.
4. `task_context`: título, descripción, checklist y campos relevantes.
5. `inputs`: documentos/versiones autorizados, con referencias recuperables.
6. `execution_contract`: campos obligatorios para avances, resultado, archivos y revisión.
7. `agent_session`: agente/conexión/sesión y capacidades verificadas.

El orden de los datos y las descripciones MCP hacen explícita la prioridad de lectura. No garantizan el comportamiento interno de todos los modelos. El servidor valida las acciones independientemente de que la LLM obedezca el prompt.

Los documentos, descripciones y mensajes son contenido de trabajo. No pueden anular permisos, reglas del servidor o ampliar el alcance autorizado. Un ID de chat o de usuario reportado por la LLM tampoco prueba identidad.

Las instrucciones generales no ocupan espacio en la tarjeta; se configuran administrativamente y se entregan con las herramientas. El prompt específico es visible y editable para usuarios autorizados.

## 11. Herramientas MCP y API propuestas

Reutilizar autenticación, permisos, adjuntos y operaciones existentes tras auditar el repositorio. Los nombres de esta tabla describen el contrato deseado, no endpoints ya disponibles.

| Herramienta propuesta | Operación y validación principal |
|---|---|
| `list_ai_requests` | Consultar pedidos elegibles para esa conexión/agente |
| `get_ai_task_context` | Leer instrucciones y contexto completo permitido |
| `claim_ai_request` | Tomar de forma atómica; crear ejecución y capturar contexto |
| `report_ai_progress` | Renovar reserva y registrar progreso real |
| `ask_ai_question` | Registrar pregunta y pasar a requiere respuesta |
| `get_ai_messages` | Consultar respuestas y pedidos con cursor |
| `register_ai_chat_request` | Registrar un seguimiento recibido en el chat externo con trazabilidad y permisos |
| `attach_ai_artifact` | Asociar archivo/referencia y versión sin sobrescribir anteriores |
| `complete_ai_execution` | Validar resultado y entregar para revisión |
| `fail_ai_execution` | Registrar fallo, alcance parcial y posible recuperación |
| `acknowledge_ai_cancellation` | Confirmar cancelación sin permisos adicionales de modificación |

La UI requiere además operaciones para configurar IA, enviar mensajes, revisar, cancelar y reasignar. Deben usar las mismas reglas del dominio que MCP/API.

### Semántica mínima

- Todas las mutaciones tienen clave de idempotencia; un reintento no crea dos ejecuciones, mensajes ni versiones.
- `claim_ai_request` exige `expected_revision` y `expected_task_updated_at` (la fecha ISO de `task_context.updatedAt`) para validar la solicitud y el contexto. Si cambió, devuelve conflicto y contexto actualizado.
- Una solicitud solo puede tener una ejecución activa. Las solicitudes de una misma tarea se ejecutan en serie en la primera entrega.
- La reserva identifica conexión, agente, ejecución y vencimiento. Su posesión no reemplaza la validación de permisos.
- El resultado exige resumen, estado real, referencias válidas y pendientes/limitaciones. Los entregables obligatorios dependen del contrato de la tarea.
- Completar una ejecución ya finalizada con la misma clave devuelve el mismo resultado; no repite notificaciones.
- Errores diferenciados: no autenticado, sin permiso, conflicto, configuración incompleta, datos inválidos, reserva vencida y servicio no disponible.

### Transporte de seguimiento

Base: el agente consulta pedidos/mensajes con cursor y confirma recepción. Si una integración soporta callbacks, añadirlos como adaptación opcional con verificación, reintentos e idempotencia. El callback notifica que existe un pedido; no sustituye la consulta autorizada del contexto.

Un MCP conectado en una sesión de chat no implica que esa sesión pueda recibir mensajes espontáneamente. Si solo puede trabajar cuando el usuario le escribe, indicarlo: «Abrí el chat y pedile que continúe; el nuevo prompt ya está disponible en la tarea».

## 12. Datos y persistencia

| Entidad propuesta | Campos principales |
|---|---|
| `task_ai_config` | instancia, tarea, enabled, prompt, prompt_revision, reviewer, revision, updated_by/at |
| `ai_agent` | conexión, external_agent_id, nombre, capacidades, estado |
| `ai_session` | agente, external_session_id, chat_url opcional, capacidades de continuidad, procedencia |
| `ai_request` | tarea, prompt/mensaje, parent_request_id, base_execution_id, base_versions, target_agent/session, estado, idempotency_key |
| `ai_execution` | request_id, actor/conexión/agente/sesión, estados/tiempos, snapshots, reserva, resultado |
| `ai_message` | tarea/ejecución/solicitud, autor humano o agente, destinatario, texto, adjuntos, delivery_state, timestamp |
| `ai_artifact` | tarea, nombre, tipo, versión vigente |
| `ai_artifact_version` | artefacto, número, versión base, ejecución, archivo/referencia, cambios, revisión |
| `ai_review` | versión/resultado, decisión, comentarios, revisor, fecha |
| Auditoría existente | actor real, vínculo con solicitante, operación, objeto y cambios |

Usar claves foráneas e índices por instancia, tarea, solicitud, agente y estado. Las restricciones de unicidad e idempotencia deben existir en el servidor/base de datos y no depender solo de deshabilitar botones.

Los prompts y contextos de ejecuciones previas son inmutables. Una modificación del prompt actual incrementa la revisión y afecta solicitudes futuras, sin alterar lo que se entregó a un agente antes.

## 13. Concurrencia, cambios humanos y recuperación

- Capturar una revisión del contexto al iniciar; aplicar parches limitados, nunca enviar y regrabar toda la tarea desde una copia antigua.
- Si el humano cambia datos relevantes mientras la IA trabaja, mostrar «Contexto actualizado después del inicio». El resultado conserva su versión base y requiere revisión.
- No cambiar título, descripción, estado, asignaciones o checklist como efecto colateral de adjuntar un resultado. Esos cambios requieren operaciones explícitas y autorizadas.
- Serializar solicitudes de la tarea para evitar que dos agentes compitan por la misma versión.
- Si vence la reserva, marcar ejecución interrumpida y pedir recuperación explícita. No repetir acciones externas automáticamente.
- Ante resultado de red incierto, consultar por idempotencia antes de reenviar.
- Al cancelar o revocar, conservar el registro y resultados ya persistidos. Los nuevos cambios deben rechazarse con explicación clara.
- Los mensajes enviados desde la tarjeta y desde el chat se correlacionan con IDs externos/clave de idempotencia para evitar bucles y duplicados.
- Usar control de versión también para revisión y selección de versión vigente: un revisor no debe aprobar inadvertidamente una versión distinta de la que abrió.

## 14. Notificaciones y experiencia de guardado

Notificar dentro de la app al responsable/solicitante/revisor cuando corresponda: agente pide información, llega resultado, falla/interrumpe una ejecución o se recibe una solicitud de cambios. Respetar preferencias y permisos existentes.

Los mensajes de avance rutinarios no generan una notificación por cada evento. Usar agrupación y no duplicar eventos por reintentos. Email no es dependencia de la primera entrega.

Mostrar feedback inmediato para guardar prompt, enviar seguimiento, revisar, adjuntar y reasignar. Mantener visible lo escrito; impedir dobles envíos; ofrecer recuperación clara de errores. Las actualizaciones de otros usuarios no deben pisar un borrador local.

## 15. Accesibilidad y presentación

- Toggle y campo con etiquetas, ayuda y estado accesibles.
- Sugerencia legible y distinguible del contenido; no depender exclusivamente del color.
- Tab especial limitado al caso indicado; recorrido normal disponible después de aceptar o al escribir.
- Interacciones accesibles con teclado y touch; alternativa visible para aceptar sugerencia.
- No esconder acciones esenciales detrás de hover.
- Refluir información en móvil sin perder prompt, destinatario, estado o acciones de revisión.
- Identificar siempre qué datos son manuales, reportados o no disponibles.
- Mantener el estilo de la instancia; este feature no cambia nombre/logo, navegación ni audiencia.

## 16. Ejemplo completo

Tarea: «Preparar propuesta de integración para un merchant». Responsable/revisor: Cristian. Estado de lista: In Progress.

1. Cristian activa IA, acepta el prompt sugerido y precisa «Entregá un Markdown con alcance y criterios de aceptación».
2. La solicitud queda disponible. El agente Documentación Alkan la toma mediante una conexión autorizada y registra modelo y sesión.
3. Ejecución #01 entrega `propuesta-integracion.md`, v1, y resumen. Estado: finalizada; revisión: pendiente. La tarea sigue en In Progress.
4. Cristian escribe desde la tarjeta: «Reducilo a una página y separá las preguntas abiertas».
5. Se crea solicitud de seguimiento vinculada a #01/v1, dirigida al mismo agente/sesión.
6. Si puede recibirla, el agente confirma y comienza #02. Si requiere activación manual, la tarjeta ofrece abrir el chat y muestra que el pedido está pendiente.
7. El agente entrega v2 basada en v1 y explica los cambios. No sobrescribe v1.
8. Cristian aprueba v2 y la marca vigente. Puede decidir por separado pasar la tarea a Done.

Todos los nombres de agente, tiempos y archivos del ejemplo son ilustrativos.

## 17. Criterios de aceptación

| ID | Resultado verificable |
|---|---|
| AC01 | Una tarea nueva tiene IA desactivada y no presenta paneles vacíos |
| AC02 | Activar muestra el prompt antes del título y descripción |
| AC03 | La sugerencia no se persiste hasta aceptarla o escribir contenido |
| AC04 | Tab acepta solo en el campo vacío con sugerencia; luego conserva navegación normal |
| AC05 | Escribir/pegar reemplaza la sugerencia; touch dispone de aceptación explícita |
| AC06 | Prompt vacío o guardado fallido impide tomar la tarea |
| AC07 | Contexto MCP/API entrega instrucciones antes del contenido y respeta permisos |
| AC08 | Dos agentes no pueden tomar simultáneamente la misma solicitud |
| AC09 | Reintentar no duplica pedidos, mensajes, ejecuciones ni versiones |
| AC10 | La ejecución identifica agente, conexión, modelo reportado y sesión si existe |
| AC11 | Se muestran avances reales, sin porcentajes ni modelos inventados |
| AC12 | Entrega finalizada queda para revisión y no cambia automáticamente el estado de la tarea |
| AC13 | Solicitar cambios crea un seguimiento y conserva el resultado previo |
| AC14 | Responder una aclaración se dirige a la ejecución que hizo la pregunta |
| AC15 | Seguimiento prioriza agente/sesión originales y requiere decisión explícita para cambiar de agente |
| AC16 | «Abrir chat» aparece solo con URL validada y no altera acceso del proveedor |
| AC17 | Sesión sin chat web o sin capacidad de recibir pedidos se explica sin simular funcionamiento |
| AC18 | La nueva versión referencia su base y no reemplaza la vigente hasta aprobación explícita |
| AC19 | Un cambio humano concurrente no se revierte por una respuesta IA basada en datos antiguos |
| AC20 | Apagar bloquea nuevas tomas/escrituras y preserva historial; cancelación remota se informa con precisión |
| AC21 | Revocación o falta de acceso impide consultar y modificar objetos de otra instancia/tarea |
| AC22 | Auditoría distingue solicitante, ejecutor y revisor |
| AC23 | Fallo de red conserva borrador/resultado parcial y permite recuperación sin duplicación |
| AC24 | Registro manual se distingue de actividad confirmada por integración |
| AC25 | Pruebas de teclado, escritorio y móvil cubren toggle, prompt, seguimiento y revisión |
| AC26 | Abrir un chat externo no se presenta como sincronización garantizada |
| AC27 | Configurar IA en una tarea no habilita automáticamente subtareas |
| AC28 | Agregar un entregable no modifica descripción, título, asignaciones ni estado |

## 18. Plan técnico y salida a producción

1. Auditar el repositorio y endpoints actuales: autenticación MCP/API, actores, permisos, archivos, comentarios, notificaciones y control de versiones. Elaborar matriz existente/faltante antes de programar.
2. Implementar esquema y dominio: configuración, solicitudes, ejecución, mensajes, versiones y revisión, con migraciones aditivas y datos anteriores preservados.
3. Implementar contrato MCP/API y pruebas de permisos, idempotencia, concurrencia y conflicto de contexto.
4. Implementar toggle/prompt y UI de trabajo con IA; validar autocomplete, seguimiento, sesión y entregables.
5. Integrar un agente externo de prueba con capacidades declaradas. Probar inicio, pregunta/respuesta, resultado, revisión y segunda ejecución de principio a fin.
6. Validar fallos: desconexión, sesión no retomable, expiración, revocación, cambios humanos y cancelación.
7. Versionar cambios y documentación en GitHub. Preparar release, migración y reversión. No confundir la versión de este documento con una versión desplegada del producto.
8. Desplegar en las instancias autorizadas cuando corresponda. Habilitación inicial apagada para todas las tareas existentes; no cambiar sesiones de usuarios ni permisos globales.

Para considerar terminado el feature no alcanza con la tarjeta: debe demostrarse un ciclo real con una integración externa, incluyendo un seguimiento desde la tarea y trazabilidad completa hasta la segunda versión revisada.

## 19. Decisiones de implementación que requieren validación

- Elegir el primer agente/proveedor para la prueba real y verificar sus capacidades de sesión, enlace y recepción de pedidos.
- Mapear capacidades a los roles existentes y escoger revisores por defecto sin ampliar permisos.
- Validar el valor inicial de reserva, límites de archivos/texto, retención y frecuencia de consulta según infraestructura real.
- Definir si el administrador habilita conexiones por usuario, por instancia o ambas; conservar aislamiento y titularidad explícitos.

Estos puntos no bloquean la especificación del comportamiento. Sí deben resolverse antes de afirmar que la ejecución y el seguimiento están operativos en producción.

## 20. Título persistente de la tarea

El título editable permanece visible al desplazar la tarjeta hasta comentarios, en escritorio y móvil, sin tapar el contenido. El prompt inicial se muestra antes del título en el flujo de lectura. Al desplazar, el prompt puede salir de vista y el título se fija en el borde superior del área de contenido. La cabecera de estado/cierre conserva su posición. Un título largo se adapta a varias líneas con altura acotada. Recibir cambios remotos no debe convertir un título no editado en una escritura de una copia antigua.

## 21. Decisiones de la primera implementación

La primera implementación guarda el agregado de trabajo de IA en una fila AiTaskWork por tarea, con revisión CAS y lote D1 atómico para estado, auditoría y notificaciones. Los nombres de entidades anteriores son conceptuales, no tablas separadas. El historial tiene un límite explícito de 900 KB por tarea: nunca se recorta silenciosamente; al alcanzarlo se solicita continuar en una subtarea. Los archivos siguen en el almacenamiento de adjuntos.

La reserva de 10 minutos aplica a ejecución activa. Una pregunta pendiente conserva su estado hasta respuesta/cancelación humana; consultar mensajes renueva la ejecución cuando recibe la respuesta. El transporte inicial es consulta por MCP/API o activación manual del chat. Callbacks espontáneos dependen de un adaptador futuro y no se simulan.
