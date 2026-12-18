# 0046 — Recuperar navegación interna con layout persistente

El usuario pide que cambiar de lista/Space actualice el contenido principal y conserve la barra lateral. 0009 había elegido recargas completas por fallos del router hospedado. Se recupera el App Router mediante useSiteRouter y Link en la navegación lateral; prefetch=false evita solicitar todas las ubicaciones visibles de antemano. Los enlaces mantienen href para accesibilidad, historial y pestañas nuevas. No se reemplaza el router con una implementación propia.

El QueryClient del layout raíz y AppShell deben conservarse en la transición. useBootstrap conserva su clave y vigencia de cinco minutos, mientras useList usa claves separadas por lista. Los cambios de permisos continúan revalidándose por el monitor y por cada operación del servidor. Login/logout permanecen fuera de esta navegación parcial.

La decisión de navegación de 0009 queda reemplazada solo después de comprobar en el sitio publicado cambios entre listas, estado local de la barra, volver/avanzar y tarjetas. Su decisión independiente sobre consultas D1 acotadas sigue vigente. Si reaparece el fallo de navegación, conservar la versión anterior funcional y no dar esta mejora por validada únicamente porque compile.
