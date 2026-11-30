# 0.13.4 — Miembros activos en menciones

El selector de @ incluye a todos los miembros con cuenta habilitada, aunque no
puedan leer la tarea actual. El filtro de lectura añadido en 0.13.2 era más
restrictivo que la solicitud y podía ocultar miembros activos como Tute.

Se muestra «Sin acceso a esta tarea» cuando corresponde. Mencionar no comparte la
tarea, no cambia permisos y no genera notificaciones a quienes no pueden leerla.
El endpoint sigue exigiendo sesión y acceso del solicitante a la tarea; devuelve
ID, nombre y un indicador de lectura. No expone emails ni credenciales. Se mantiene
la exclusión de cuentas revocadas o sin login y la consulta nueva en cada apertura.
Los selectores de asignación conservan su política anterior.

Incluye las correcciones de porcentajes y separación de etiquetas de 0.13.3.
Sin cambios de esquema. El estado de la cuenta de Tute se verificó por lectura;
no se modificaron sus permisos ni su perfil.

## Verificación

252 pruebas en 42 archivos, TypeScript, lint sin errores, build y Worker compilado.
Se verifica un miembro activo sin lectura de la tarea, la revocación posterior,
la ausencia de notificaciones privadas y el directorio de asignación intacto.
QA con componentes reales y personas ficticias: aviso «Sin acceso», selección por
clic que inserta únicamente el nombre, exclusión tras revocar y mención histórica
conservada. Sin cambiar permisos reales ni probar teléfono físico.
