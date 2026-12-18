# 0046 — Recuperar navegación interna con layout persistente

La inspección del build reprodujo el contrato roto: Link desestructura navigateClientSide de un import dinámico al entry compartido, pero ese archivo no exporta esa función. Desactivar el renombrado de exports no basta para recuperarla. SiteLink usa directamente la API pública del router montado con un anchor real, sin el helper dinámico de Link ni su prefetch. No se modifica node_modules ni se crea otro router.

El usuario pide que cambiar de lista/Space actualice el contenido principal y conserve la barra lateral. 0009 había elegido recargas completas por fallos del router hospedado. Se recupera el App Router mediante useSiteRouter y SiteLink en la navegación lateral; evitar el helper de prefetch impide solicitar todas las ubicaciones visibles de antemano. Los enlaces mantienen href para accesibilidad, historial y pestañas nuevas. No se reemplaza el router con una implementación propia.

El QueryClient del layout raíz y AppShell deben conservarse en la transición. useBootstrap conserva su clave y vigencia de cinco minutos, mientras useList usa claves separadas por lista. Los cambios de permisos continúan revalidándose por el monitor y por cada operación del servidor. Login/logout permanecen fuera de esta navegación parcial.

La decisión de navegación de 0009 queda reemplazada solo después de comprobar en el sitio publicado cambios entre listas, estado local de la barra, volver/avanzar y tarjetas. Su decisión independiente sobre consultas D1 acotadas sigue vigente. Si reaparece el fallo de navegación, conservar la versión anterior funcional y no dar esta mejora por validada únicamente porque compile.
