# Access model

The public entry page is separate from the protected workspace. The Worker runs
before static assets and authorizes restored attachments, SSR documents, API
routes and MCP using the existing verified Site identity. Imported user records
do not grant access. Only the current owner is enabled until membership and
additional identity providers are configured.

Direct Google SSO is not configured. Do not describe the ChatGPT sign-in button
as Google SSO. A Google application and a compatible identity integration must
be configured before enabling it.

# SAV3 · Open ClickUp Lab

Private trial fork of goshops-com/open-clickup at fd92240fbcec674afed5096b61f9414d16d1b653, configured from the ClickUp backup dated 2026-10-30. The deployment uses Sites authentication, D1 and R2. It does not connect to or modify the original ClickUp workspace.

Open the private Site while signed in to initialize the resumable restore. Imported people are attribution/assignment records, not active logins. Password signup, login and the upstream development impersonation endpoint are disabled. The Site is restricted to its owner.

The source repository's `IMPORT_REPORT.json` records coverage and differences. Native dashboard widgets, original ACLs, advanced view configuration and unsupported field behavior are not claimed to be restored. Historical recurrence is not activated. Task types use a custom dropdown.

The Site exposes owner-authorized MCP tools for preparing the copy, reading workspace and tasks, creating/updating tasks and adding comments. Publishing with the MCP capability creates the Site's personal plugin. No separate API key is required.

Verification: generated schema and seed are validated together, including foreign keys, record counts and idempotency. Typecheck, build and the applicable upstream unit tests must pass. Managed preview requires a real ChatGPT identity; do not introduce an authentication bypass for preview.

## Personal column widths (0.12.7)

List and Table views now have resizable columns. Drag a divider in the header;
the rows follow immediately and the final width is saved to your personal view.
Widths are independent for each user, List and view, including Custom Fields.
They do not change the shared view configuration or another person's layout.

Name starts at 600 px; other columns use defaults appropriate to their data type.
Long titles truncate instead of stretching the grid, and remain available in the
task and on hover. Narrow screens scroll horizontally. Tab to a divider and use
Left/Right (10 px), Shift+Left/Right (50 px), Home to reset, or Escape to cancel
a drag. Double-clicking a divider also restores that column's default width.
Only the release saves a pointer drag; it does not send a write for each movement.

## Task cards (0.12.7)

The task card can expand to the available window and restore its original size
without reopening its editor. Escape restores an expanded card first. The task
menu includes Copy link, Copy ID and Open in new tab; copying uses the task's
actual List and handles browser clipboard denial with selectable text. A shared
link retains its destination through login and still requires task access.

The menu also opens existing reminders, Custom Fields and dependencies, retains
duplicate/move/template actions, and adds archive/unarchive and recoverable delete
with confirmation. Actions depend on server-provided task/List permissions.
See [the complete menu evaluation](docs/product/task-card-menu-evaluation.md) for
implemented options, existing limitations and proposed follow-up work.

## Custom Field Manager

Open **Campos personalizados** from a List toolbar, a Space menu, a custom field
column header, a dropdown selector or a dashboard toolbar. Create a field or add
an existing one to a Space or List. Space fields are inherited by current and
future Lists. Dashboards use fields from their source Lists.

The editor supports the existing field types, names, descriptions, option labels,
colors and order, and shared locations. Editing a shared definition updates all
its locations. Administrators can manage Space fields. Members need edit access
to every explicit List location. Used options must be cleared from tasks before
removal, and simultaneous definition edits are checked using revisions.

## Upstream documentation

<div align="center">

# Open ClickUp

**The open-source, self-hostable project management platform.**

Hierarchy, five views, custom fields, real-time collaboration and dark mode — own your data, no per-seat pricing.

[![CI](https://github.com/goshops-com/open-clickup/actions/workflows/ci.yml/badge.svg)](https://github.com/goshops-com/open-clickup/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-7b68ee.svg)](LICENSE)
![Next.js](https://img.shields.io/badge/Next.js-16-000000.svg)
![React](https://img.shields.io/badge/React-19-149eca.svg)
![Postgres](https://img.shields.io/badge/Postgres-16-336791.svg)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-2ecd6f.svg)](CONTRIBUTING.md)

</div>

![List view](screenshots/list.png)

---

## Why Open ClickUp

- **Self-hostable** — run it on your own infrastructure with a single Postgres database. Your data stays yours.
- **No per-seat pricing** — invite the whole team; it's MIT-licensed and free.
- **Familiar, fast UX** — the workflows you already know (lists, boards, sprints) with instant, optimistic interactions and live updates.
- **Hackable** — a clean, modern, fully-typed codebase you can extend or embed.

## ✨ Features

**Hierarchy** — Workspaces → Spaces → Folders → Lists → Tasks → Subtasks, with inline create / rename / delete.

**5 views** (per list, each with its own saved configuration):
- **List** — grouped, inline-editable, drag-to-reorder, custom-field columns
- **Board** — Kanban with drag-and-drop, collapsible columns, WIP limits
- **Calendar** — month & week views, drag tasks to reschedule
- **Gantt** — timeline with start→due bars you can drag/resize, plus dependency arrows
- **Table** — spreadsheet-style grid with multi-select

**Tasks** — rich-text descriptions, custom statuses, priorities, multiple assignees, start/due dates, tags, **custom fields** (text, number, dropdown, labels, date, checkbox, rating…), subtasks, **checklists**, **time tracking** (estimates + live timer), **dependencies** (waiting-on / blocking), **recurring** tasks, **file attachments**, watchers, duplicate, and move-between-lists.

**Collaboration** — threaded **comments** with **@mentions**, emoji reactions, edit/delete and resolve; an **Inbox** with notifications (mentions, assignments, comments); a per-task **activity timeline**; and live updates over SSE.

**Productivity** — filter / sort / **group-by** (status · assignee · priority) on every view, a **⌘K command palette**, keyboard shortcuts, **multi-select + bulk actions**, **task templates**, **favorites**, a "My Work" home, a status-workflow editor, **dark mode**, and a mobile-responsive layout.

**Built to run in production** — email/password **auth with server-side sessions** (scrypt-hashed), **role-based permissions**, a fully **Zod-validated** API, security headers + auth rate limiting, a `/api/health` probe, a one-command **Docker** self-host, and unit + e2e tests in CI.

![My Work](screenshots/home.png)

| Board | Calendar | Gantt (with dependencies) |
|---|---|---|
| ![Board](screenshots/board.png) | ![Calendar](screenshots/calendar.png) | ![Gantt](screenshots/gantt.png) |

| Task detail | Command palette (⌘K) | Dark mode |
|---|---|---|
| ![Task modal](screenshots/task-modal.png) | ![Command palette](screenshots/command-palette.png) | ![Dark mode](screenshots/dark-mode.png) |

---

## 🧰 Tech stack

| Layer | Choice |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router, Turbopack) · React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Database | PostgreSQL + [Prisma 7](https://www.prisma.io) (pg driver adapter) |
| Data fetching | TanStack Query (optimistic updates) |
| Realtime | Server-Sent Events |
| Drag & drop | dnd-kit |
| UI primitives | Radix UI |
| Rich text | Tiptap |
| Validation | Zod |

---

## 🚀 Getting started

**Prerequisites:** Node 20+, pnpm, Docker (for Postgres).

```bash
# 1. Install dependencies
pnpm install

# 2. Start Postgres (localhost:5544)
docker compose up -d

# 3. Configure env, run migrations, seed demo data
cp .env.example .env
pnpm prisma migrate dev
pnpm db:seed

# 4. Run the dev server
pnpm dev
```

Open **http://localhost:3000** and log in with the seeded account (or create your own):

```
email:    santiago@clickuppp.dev
password: password
```

## 🐳 Self-hosting

**Docker (app + database, one command):**

```bash
docker compose -f docker-compose.prod.yml up --build
# → http://localhost:3000  (migrations run automatically on boot)

# optional: load sample data
docker compose -f docker-compose.prod.yml exec app pnpm db:seed
```

**Or run the Node server directly:**

```bash
pnpm build && pnpm start
```

Set `DATABASE_URL` to your Postgres instance and run `pnpm prisma migrate deploy` on deploy. The app runs anywhere Node 20+ runs (a VM, a container, or any Node host); point it at a managed or self-run Postgres. Real-time uses in-process pub/sub — for multiple instances behind a load balancer, swap it for Redis pub/sub (see `lib/events.ts`).

A `GET /api/health` endpoint returns `200` when the database is reachable (`503` otherwise) for load-balancer and uptime checks; the Docker app container uses it as its healthcheck.

---

## 📜 Scripts

| Script | Description |
|---|---|
| `pnpm dev` | Start the dev server (Turbopack) |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm db:seed` | Seed sample workspace, users, spaces, tasks |
| `pnpm db:reset` | Reset the database and re-seed |
| `pnpm db:studio` | Open Prisma Studio |
| `pnpm lint` | Lint |

---

## 🗂️ Project structure

```
app/
  (app)/            # authenticated app shell + routes (list pages)
  login/            # login / signup page
  api/              # REST route handlers (Zod-validated) + SSE stream
components/
  views/            # list · board · calendar · gantt · table + filters
  menus/            # status · priority · assignee · date · tag controls
  task/             # task modal + checklists
  sidebar/          # workspace navigation tree
  ui/               # avatars, rich editor, primitives, theme toggle
lib/
  db.ts             # Prisma client (pg adapter)
  auth.ts           # sessions + scrypt passwords
  events.ts         # realtime pub/sub
  queries.ts        # shared include shapes + payload types
  grouping.ts       # group-by logic
  view-state.ts     # filters / sort / group-by
prisma/
  schema.prisma     # data model
  seed.ts           # demo data
```

---

## 🗺️ Roadmap

Future work is tracked as **[GitHub Issues labeled `roadmap`](https://github.com/goshops-com/open-clickup/issues?q=is%3Aissue+label%3Aroadmap)** — e.g. dashboards, automations, a public API + webhooks, Redis-backed real-time for multi-instance, S3 storage, SSO, docs/wiki, and more. Good entry points carry the `good first issue` label.

## 🤝 Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

**Building with an AI agent (or want the project's engineering guide)?** Start at
**[AGENTS.md](AGENTS.md)**, which links to the product vision, the engineering
principles, the end-to-end workflow, and the [decision records](docs/decisions/).

---

## 📄 License

[MIT](LICENSE) © Santiago Cotto and contributors.

<sub>ClickUp® is a trademark of its respective owner; this is an independent project and is not affiliated with or endorsed by ClickUp.</sub>

### Equipo SAV3: invitaciones y permisos

En **Configuración → Usuarios**, el propietario o un administrador crea una
invitación indicando email, rol y recursos compartidos. El enlace vence en siete
días y funciona una sola vez. La persona abre el enlace y elige nombre y
contraseña de al menos doce caracteres. No hay registro público abierto.

El envío es **manual**: copiá el enlace o usá «Enviar desde mi correo». No hay
proveedor de correo transaccional configurado y el sitio no afirma que el email
haya sido enviado. Si se pierde el enlace, creá otra invitación; la anterior se
revoca. Para recuperar una cuenta, revocá su acceso y volvé a invitarla. El acceso
nativo del propietario con ChatGPT sigue disponible.

Roles de esta implementación: propietario y administrador con acceso global;
miembro con permisos heredados o directos; invitado de solo lectura. Solo el
propietario puede designar administradores. Los usuarios importados del backup
conservan su autoría, pero necesitan una invitación para acceder.

Los niveles directos son ver, comentar, editar y sin acceso, por espacio, lista,
tarea o dashboard. Las tareas heredan de su lista y las subtareas de su tarea
padre. Un permiso directo reemplaza el heredado. «Recurso privado» corta la
herencia. Una tarea compartida individualmente aparece dentro de una navegación
mínima a su lista, sin revelar las demás tareas. Administradores y propietario
pueden revisar todos los recursos, incluidos los privados.

Los dashboards ofrecen conteos de tareas visibles, completadas y pendientes.
Su permiso de visualización nunca amplía el acceso a las tareas fuente. No son
el constructor completo de widgets de ClickUp. Documentos recuperados, informe
del backup, plantillas globales y MCP quedan reservados a administradores y
propietario en esta versión. Cambios estructurales que afectarían tareas privadas
requieren permiso de edición sobre esas tareas también.

Las sesiones propias de la aplicación vencen tras cinco días sin actividad y se
renuevan al usar una pestaña visible. Los sondeos automáticos y las pestañas en
segundo plano no prolongan la sesión. Cambiar permisos conserva la sesión;
deshabilitar la cuenta, cerrar sesión o restablecer la contraseña la revoca.
Las cuentas nuevas se activan por invitación y los permisos se validan en cada solicitud.

## Colaboración y conexiones personales

En Configuración → Conexiones LLM, cada persona puede crear una conexión con vencimiento y alcance de lectura o escritura. Se muestra el token una sola vez; puede revocarse sin afectar otras conexiones. Los permisos sobre espacios, listas y tareas se verifican en cada operación.

- ChatGPT/Codex: plugin del sitio, endpoint `/mcp`, identidad de Sites con el mismo email de la cuenta activada.
- Otros clientes MCP HTTP que acepten un encabezado Bearer: `/api/integrations/mcp`.
- API REST de tareas: `GET /api/tasks/{id}`, `POST /api/tasks`, `PATCH /api/tasks/{id}`, `POST /api/tasks/{id}/comments`, con `Authorization: Bearer <token personal>` y JSON. La API usa camelCase (`listId`, `statusId`); las herramientas MCP usan snake_case (`list_id`, `status_id`).
- Al reemplazar una descripción por REST, enviar `expectedDescription` con el HTML previamente leído. En MCP usar `expected_description`. Un conflicto devuelve error y requiere revisar la versión actual.

Inbox incluye menciones, asignaciones, comentarios y respuestas, con filtros y preferencias por usuario. Para mencionar a alguien en la web, seleccionar la persona en el menú `@`; en MCP, usar `mention_user_ids`. Solo se notifican destinatarios con acceso a la tarea. No hay envío de correo ni push.

Los cambios de otros usuarios se ofrecen mediante un aviso de cinco segundos; «Actualizar» refresca los datos de la vista sin una recarga completa. Si se oculta, queda «Cambios pendientes». Los borradores o guardados en curso deben resolverse antes de actualizar. La detección consulta cambios cada cinco segundos mientras la página está visible.

## Dashboards configurables

Desde Dashboards → Nuevo dashboard se crea un panel vacío. También se puede agregar desde una lista con + Vista → Dashboard configurable. La ubicación del panel y sus listas fuente son independientes.

En Editar dashboard, agregá tarjetas de indicadores, barras, torta, líneas, lista de tareas o actividad. Cada tarjeta permite elegir un cálculo, agrupación, tamaño, color y filtros. Los filtros del panel y de la tarjeta se combinan. Arrastrá desde el asa o usá los controles de posición; el tamaño también se cambia en Configurar. Guardar cambios conserva la configuración; Descartar cambios vuelve a la última revisión guardada.

Las agrupaciones soportan estados, responsables, prioridades, etiquetas, listas, fechas y campos personalizados. Los cálculos incluyen conteos, suma, promedio, mínimo, máximo y porcentaje de tareas completadas. Los campos vacíos no se convierten en cero. Al hacer clic en un indicador o grupo se pueden abrir las tareas correspondientes.

Compartir un dashboard no comparte las tareas: cada usuario ve sus propios datos autorizados. El panel permite actualización manual, individual por tarjeta o automática cada 30 segundos, pausada durante la edición. El historial identifica al autor de cada revisión; una versión desactualizada no puede sobrescribir otra más reciente. Archivar un panel es reversible desde Mostrar archivados. Desde el listado de Dashboards, su creador o un administrador también puede eliminarlo definitivamente previa confirmación. Se eliminan sus vistas y configuración, y se conservan las tareas y listas fuente.


### Controles de las tarjetas

Las tarjetas muestran sus acciones al pasar el mouse, enfocar con teclado o abrir el menú. En móvil y con puntero táctil permanecen visibles. El menú ⋯ permite actualizar, ampliar, configurar, duplicar, mover (en edición) y eliminar una tarjeta, según tus permisos. Las modificaciones entran al borrador y se conservan con **Guardar cambios**; **Descartar** permite revertirlas. El icono de filtro muestra cuántos criterios propios tiene la tarjeta.

En **Ajustes → Fondo de la tarjeta** se elige un color independiente del gráfico. **Usar tema** restaura el fondo del tema claro/oscuro; el texto de una tarjeta con fondo personalizado se adapta para mantener contraste. La barra del dashboard utiliza controles compactos.


### Indicadores compactos

En **⋯ → Ajustes**, los indicadores permiten alturas **Micro (1 unidad)**, **Pequeña (2)** y **Reducida (3)**, además de las alturas anteriores. El mínimo anterior era 4 unidades. Los gráficos y las tablas conservan su mínimo de 4. En la misma ventana, **Tamaño del indicador (px)** permite elegir entre 16 y 128 px. La cifra se reduce automáticamente si no cabe; los indicadores más compactos muestran el detalle de cantidad de tareas en su etiqueta accesible y tooltip. El tamaño, la fuente y los filtros se conservan al guardar o duplicar.


### Identificación en el navegador

Open ClickUp usa el símbolo original de SAV3 sobre un fondo ámbar como favicon, para distinguirlo del resto de las pestañas SAV3. Incluye SVG, PNG de respaldo, ICO y un icono para accesos directos en iOS.


### Vistas personales con guardado automático

Cada usuario conserva una configuración independiente por lista y por vista. Se recuerdan los grupos expandidos/comprimidos de Lista, Tabla y Board, las subtareas abiertas en Lista, filtros, orden, agrupación, la última vista elegida en cada lista y el mes/semana del Calendario. Un enlace con `?view=` abre esa vista explícita. Los valores compartidos existentes se usan como configuración inicial hasta que cada persona elige los propios.

Las preferencias se guardan en la cuenta y pueden recuperarse en otro dispositivo después de sincronizar. Los cambios pendientes también se guardan localmente, cuando el navegador lo permite, para reintentarlos al volver o recuperar conexión. Si falla el guardado se muestra **Guardado personal pendiente** con un botón de reintento. Estas preferencias no cambian tareas ni la configuración del resto del equipo; incluso un invitado puede recordar su presentación sin ganar permisos de edición. La composición y los filtros del dashboard configurable siguen su flujo explícito de edición/guardado compartido.

## SAV3 0.12.0

Operational configuration now includes advanced custom fields, normal view creation/duplication,
content search, bulk editing, richer templates, recoverable task/dashboard deletion, portable
backups, audit, reminders, rules, stage history, exports and expanded API/MCP integration.
See [the release and activation guide](docs/RELEASE-0.12.0.md) for exact behavior,
provider configuration, scheduling verification, recovery and limits.

## SAV3 0.12.1 · Acceso y recuperación

Login y Mi cuenta permiten mostrar/ocultar cada contraseña con el ojo; comienzan ocultas y el botón no envía el formulario. La recuperación incluye solicitud/reenvío por email, enlace de un uso con vigencia de 30 minutos, confirmación de contraseña, errores y regreso al login. Reset también ofrece el ojo y permite solicitar un enlace nuevo. Los tokens se retiran de la URL al abrir la página y no se guardan en el navegador.

Para activar el envío en Sites, configurar como secreto `RESEND_API_KEY` y el remitente verificado `MAIL_FROM` en el entorno del sitio. Sin esta configuración, la solicitud informa que el correo no está disponible; no crea ni muestra un enlace de recuperación públicamente. Las pruebas del proveedor utilizan un mock, no verifican entrega real.

## SAV3 0.12.2 · Adjuntos

Los adjuntos raster JPG/JPEG, PNG, GIF y WebP muestran miniatura y se amplían en un diálogo con cierre por Escape y descarga del original. Los demás archivos se descargan con su nombre y extensión originales, sin conversión. Los controles de descarga permanecen visibles también con teclado y touch.

La entrega autenticada `/api/files/{id}` reconoce las firmas de imagen, incluso si un adjunto previo fue guardado como `application/octet-stream`. También sirve los adjuntos importados de `/restored-files/` con los mismos permisos de tarea. `?download=1` fuerza la descarga con nombre UTF-8 y alternativa ASCII. La detección lee solo el principio del stream y conserva todos los bytes; no modifica adjuntos históricos. SVG/HTML no se visualizan inline.

## SAV3 0.12.3 · Recuperación por superadmin

En Configuración → Usuarios, solo el propietario (superadmin / OWNER) puede usar **Generar contraseña** para una cuenta activa. Tras confirmar, se genera una clave aleatoria de 24 caracteres, se guarda solo su hash y se muestra una sola vez. Se revocan las sesiones, conexiones API, enlaces de recuperación e invitaciones pendientes de esa cuenta. No se modifican sus permisos ni se habilitan identidades importadas inactivas. La persona puede cambiarla desde Mi cuenta. No se impone un cambio obligatorio al ingresar.

La recuperación por superadmin no requiere email. Para el autoservicio desde Login siguen siendo necesarios `RESEND_API_KEY` y un `MAIL_FROM` verificado en Sites; no son el correo/contraseña del usuario. No guardar claves de proveedor en el repositorio ni enviarlas por chat.

## SAV3 0.12.4 · Permisos y usuarios conectados

Editar permisos o el rol de una cuenta activa ya no cierra sus sesiones. La web revisa cambios cada 30 segundos y al recuperar foco: actualiza navegación y contenido; si hay borradores, espera a terminarlos antes de refrescar contenido. Si se pierde acceso al recurso abierto, limpia su caché y vuelve a Inicio con un aviso. Revocar la cuenta o restablecer su contraseña sigue invalidando sesiones. El servidor siempre comprueba los permisos actuales en cada solicitud.

El propietario/superadmin tiene **Configuración → Usuarios conectados**, con estado, última señal y última actividad. Activo = pestaña visible con interacción en los últimos 2 minutos; inactivo = app abierta sin interacción reciente o en segundo plano; desconectado = sin señal por 90 segundos o sesión local inválida. Sin señal indica ausencia de registros recientes (versión no cargada o retención superada). La presencia es aproximada y no incluye API/MCP ni mide productividad. No se guardan URLs ni contenido escrito. La retención es de hasta 7 días y no se incluye en backups.

Los usuarios con pestañas anteriores deben recargar una vez para empezar a enviar presencia y recibir cambios de permisos en la interfaz; la publicación no fuerza ese refresco ni los desconecta.


### Prepared release 0.12.5

Task dialogs can delete nested subtasks to the recoverable trash and assign one responsible active member to each checklist item. Assigned members must already have access to the task; assignment does not change permissions. Inbox uses each member's assignment notification preference.

Checklist rows update immediately with rollback on rejected changes, without a full task/list reload. New task, subtask, checklist item and comment inputs stay intact until accepted. Foreground JSON writes and React Query uploads show progress above dialogs, with error feedback; identical concurrent creates are coalesced within the browser. Existing users receive distinct saved avatar backgrounds, and newly invited users receive an unused color.

See [release notes](docs/RELEASE-0.12.5.md) and [decision 0024](docs/decisions/0024-task-edit-feedback-and-checklists.md). These changes were included in the previously published releases. Managed preview cannot currently load styles/client scripts, so visual/mobile/keyboard QA remains pending.

### 0.12.6 — Parent task navigation

Subtask cards show **Tarea padre: [nombre]** below the header. Activate it to open the parent in the same card, then repeat to move up through nested levels. The parent link is available even when its task falls outside a dashboard's filters. A directly shared child does not disclose the title of a parent the user cannot read. Root tasks have no parent link.

See [decision 0025](docs/decisions/0025-parent-task-navigation.md). No schema or hierarchy data changes are required.

In List view, subtasks have more indentation: their status icon aligns with the start of the parent task title. An expanded group ends with a purple **Add Subtask** action, distinct from the group's **Add Task**. New child tasks created here are linked to that parent and inherit its status. For a task without children, choose **Add Subtask** in the row menu.


### 0.12.7 — Sesiones, columnas y cards de tareas

La cookie y la sesión del servidor tienen una ventana renovable de cinco días. Cada uso de la pestaña visible actualiza el vencimiento a cinco días desde la última actividad comunicada. Se detectan apertura de la app, selección/foco de la pestaña, teclado, puntero, touch y scroll; el cliente comunica la actividad mediante el heartbeat de hasta 30 segundos. La actividad de cualquier pestaña del mismo navegador renueva la sesión compartida. Otros dispositivos mantienen sus propias sesiones.

Una pestaña abierta sin interacción, los sondeos en segundo plano y los clientes API/MCP no renuevan este plazo. El vencimiento del servidor es el control definitivo. Cerrar sesión, deshabilitar la cuenta o restablecer la contraseña siguen invalidando el acceso; no se reactivan sesiones vencidas o revocadas. Una sesión anterior de 12 horas que siga vigente puede adoptar el nuevo plazo con su siguiente señal activa; si ya venció, hay que ingresar otra vez. No cambia la sesión externa del propietario con ChatGPT ni los tokens de integración.

El 18 de noviembre de 2026 el usuario autorizó fusionar el PR #24 y publicar esta versión. Incluye los anchos personales de columnas y las acciones de cards de tareas descritos arriba. Ver [notas de la versión](docs/RELEASE-0.12.7.md) y [ADR 0026](docs/decisions/0026-five-day-idle-sessions.md).


### 0.12.8 — Usuarios editables y asignaciones sin acceso

En **Configuración → Usuarios**, **Editar usuario** permite cambiar el nombre y
apellido y el rol global según la jerarquía de permisos. **Agregar sin acceso**
crea personas disponibles para tareas, subtareas, checklists y asignación masiva
sin pedirles que ingresen ni enviar emails. También se pueden asignar miembros
con invitación pendiente. Las referencias importadas se incorporan conservando
su identidad al guardar desde Editar usuario. Asignación y acceso son separados:
la cuenta permanece deshabilitada hasta completar una invitación válida.

Editar nombre no altera permisos, enlaces ni sesiones. Cambiar rol no cierra
sesiones activas; si había una invitación pendiente, un cambio de permisos revoca
el enlace anterior y exige invitar nuevamente. El propietario sigue siendo el
único que puede designar administradores; las cuentas protegidas conservan su rol.

El 27 de noviembre de 2026 el usuario autorizó fusionar el PR #25 y publicar
esta versión. Incluye migración de datos
0013 para invitaciones anteriores aún vigentes. Ver [notas de versión](docs/RELEASE-0.12.8.md)
y [ADR 0029](docs/decisions/0029-user-profiles-and-inactive-assignment.md).


### 0.12.9 — Etiquetas compactas

Lista muestra dos etiquetas cortas en una línea y **+N** para las restantes.
Pasá el mouse para leer un nombre completo o hacé clic para consultar todas;
Enter abre el listado y Escape lo cierra. Los nombres largos ya no agrandan las
filas. Los colores específicos se conservan; el gris genérico de las etiquetas
importadas usa una paleta de presentación estable sin cambiar sus datos.
Ver [notas de versión](docs/RELEASE-0.12.9.md) y
[ADR 0030](docs/decisions/0030-compact-task-tags.md).


### 0.13.0 — Adjuntos y eliminación de comentarios

El clip del editor permite **Subir archivo** o pegar un enlace de **Google Drive**,
también al responder. Los documentos se vinculan al comentario al enviarlo; se
puede enviar solo un documento. Hasta 10 adjuntos y 25 MB de archivos en total.
Drive conserva sus permisos y no requiere configurar OAuth para esta modalidad.

El creador y el superadmin OWNER pueden **Eliminar comentario**, con confirmación.
Se retiran su contenido y adjuntos, conservando las respuestas ajenas. Un ADMIN
ajeno no recibe ese permiso. Se mantiene el acceso privado de los archivos y el
login actual. Ver [notas](docs/RELEASE-0.13.0.md) y
[ADR 0031](docs/decisions/0031-comment-documents-and-deletion.md).

Las menciones con @ muestran las cuentas habilitadas e indican quién no tiene acceso a la tarea; mencionarlo no comparte contenido ni le concede permisos. El listado admite scroll, clic, flechas y Enter dentro del modal; Escape cierra primero las sugerencias. Ver [0.13.4](docs/RELEASE-0.13.4.md).

## Created by in task views

In a List or Table view, open **Columnas** (or the header's **+**) and enable
**Created by · Creado por**. The read-only column shows the recorded creator's
name and avatar. Its width can be resized. Existing column defaults are retained;
column visibility, widths and filters are saved per user and view.

Open **Filtros → Created by · Creado por** to select one or several creators.
Selected creators are combined with OR, and combined with other filters with AND.
The filter works even when the column is hidden. **Sin creador registrado** selects
legacy tasks whose creator is absent; no creator is inferred from assignees.
Archived/disabled accounts remain attributable in existing authorized task rows.

## Bulk task updates

Each List/Table bulk operation uses a snapshot of the selected tasks. While it
saves, the bar shows progress and blocks other submissions or selection changes.
Successful tasks are deselected; failed tasks remain selected with an error.
Status updates detect stale task states, and the activity history identifies
bulk changes with a shared server-generated batch ID.
# Trabajo con IA (0.15.0)

Task cards keep their editable title visible while scrolling to comments. Each
task/subtask has **Permitir ejecución por IA**, initially off. Enable it to show
**Prompt para IA · Leer primero** above the title. Its suggested text is provisional:
Tab accepts it in an empty focused field, typing uses your own text, and
**Guardar prompt** makes the request available. Changing administrator defaults
does not replace task-specific instructions.

The LLM runs externally. Ask a connected write-enabled agent to use
`list_ai_requests`, read `get_ai_task_context`, and call `claim_ai_request` with
the returned revision and `task_context.updatedAt`. The agent identifies its real connection, agent, reported
model and optional session/chat link. It can report progress, ask questions,
receive replies, version task uploads/Drive references and deliver a result.
Lease renewal is needed within 10 minutes while running; human questions can wait.

Use the task's **Ejecuciones y conversación**, **Entregables** and **Historial** to
review work. **Responder a la IA / Pedir cambios** queues a follow-up for the same
agent/session; **Solicitar cambios** combines review and the next request. A manual
chat client may need you to open the original chat and ask it to continue. Chat
links are optional and preserve the provider's access rules; they do not imply
automatic chat synchronization or background model execution.

Only the authorized human reviewer or an administrator approves results or marks
artifact versions current. Task title, description, assignees and status are not
changed by delivery/review. Disabling AI blocks new execution writes while keeping
history. The aggregate has an explicit 900 KB/task limit; use a subtask for larger
work. Attachments remain separate and versions are preserved.

Administrators configure suggested prompts, common rules and exact allowed chat
domains in **Settings → Trabajo con IA**. Existing **Conexiones LLM** provides
authentication; credentials never belong in task prompts. See
`docs/PRD-trabajo-con-ia.md` and ADR 0041 for API contracts and acceptance criteria.

### Trabajo personal (0.16.0)

Home permite filtrar tareas y quitar elementos de forma personal y reversible. Inbox se abre como página completa. Mis tareas contiene Asignadas a mí (por assignee), Watcher y Lista Personal. El ojo de la tarjeta controla el seguimiento del usuario actual. Lista Personal crea un Space ordinario reservado al titular y los administradores globales. Las tarjetas se abren sin salir de estas vistas. Ver [decisión 0044](docs/decisions/0044-personal-work-and-spaces.md) y [notas 0.16.0](docs/releases/0.16.0.md).

### Desktop notifications (0.17.0)

Settings → Notifications and Inbox expose six personal desktop preferences:
scheduler, watched-task updates, AI claims, AI updates/results, assignments and
mentions. Activate each browser explicitly, allow its permission prompt and use
Send test. Settings apply only to the current instance. Explicit logout disables
that browser; activate it again after signing in. Browser/OS policy controls
whether background popups are displayed.

Deploy migration `0018_desktop_push` and configure `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY` (secret) and `VAPID_SUBJECT` (a valid `mailto:` contact).
Generate a standard P-256 VAPID keypair once per instance and retain it securely;
rotation requires browser resubscription. Never store the private key in source
or export browser endpoint capability URLs. The Worker cron is configured for every minute, with durable, retryable delivery;
production still requires an attached trigger, verified in scheduler health. See ADR 0047 for security and
transport limits and `docs/product/notification-system-plan.md` for the proposed
broader notification system, including future channels and noise controls.

AI text links (0.17.1): result summaries, limitations, conversations and artifact
notes automatically link web URLs in a separate tab. Text and history remain
unchanged, and model output is never interpreted as executable HTML.

Notification delivery health (0.17.2): committed events dispatch after API writes.
The panel shows the actual last scheduler run. Future reminders and offline
retries require a verified timer, not only a cron expression in source. For hosts
without native scheduled invocations, see `scheduler-worker/README.md` for the
standalone minute HTTP scheduler and secret setup. This auxiliary worker must be
deployed in a Cloudflare account separately; it is not activated by a Site deploy.

Website fields (0.17.3): saved HTTP/HTTPS links open in a new browser tab from task
cards and list/table columns. Copy and Edit are separate accessible controls.
An empty field offers Add link; the editor validates the address, accepts bare
domains via HTTPS, saves explicitly and keeps failed edits visible for retry.
Escape or Cancel discards a draft; view-only users can open/copy links without
receiving edit controls. No URL is fetched to generate previews.
