# 0045 — Respaldo de módulos públicos en el Worker

La publicación de 0.16.0/0.16.1 respondió 404 para módulos presentes en el archivo de despliegue y servidos correctamente con el binding local real. Se restauró la publicación anterior. No se atribuye una causa interna al proveedor sin evidencia adicional.

El build conserva el handler original como app-worker.js y genera un wrapper con una copia de los JavaScript y CSS compilados exclusivamente bajo /_next/static. Delega primero en el handler habitual. Solo ante 404, GET/HEAD y coincidencia exacta en ese inventario, responde con los bytes compilados. Preserva los exports y scheduled originales. No incorpora contenido de usuarios, adjuntos, uploads, archivos restaurados, mapas ni configuración. La caché inmutable corresponde a los nombres generados con hash. El contenido decodificado se reutiliza por instancia del Worker.

Esto duplica los módulos públicos dentro del artefacto y aumenta su tamaño a cambio de poder atender una ausencia en el servicio estático. La ruta normal conserva prioridad. test:worker prueba ambos caminos, igualdad completa de bytes, exclusión de rutas privadas/desconocidas, rechazo de escrituras y HEAD sin cuerpo. El despliegue requiere revisión adicional en el navegador: una prueba local no prueba el servicio hospedado.

## 0.17.4: entregar el inventario compilado antes de ASSETS

En producción, la publicación 0.17.3 volvió a devolver 404 para varios módulos
compilados aunque el archivo y las pruebas locales contenían esos bytes. Se
restauró 0.17.2. No se atribuye una causa interna al proveedor sin evidencia.
El wrapper entrega primero las coincidencias exactas GET/HEAD de su inventario
público compilado. Las demás solicitudes conservan el handler original y sus
permisos. Las pruebas exigen esa entrega tanto con ASSETS disponible como ausente.
