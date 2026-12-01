# LAB / QR — redirecciones editables

**Estado: prototipo. No utilizar el QR para impresión definitiva mientras el acceso dependa de GitHub Pages.**

## Producto 01 / Otrapersona
- QR fijo: `https://ngrr.github.io/Lab/qr/01/`
- Panel de consulta y descarga SVG: `https://ngrr.github.io/Lab/qr/`
- Destino actual: `https://otrapersona-cl.github.io/escucha/`

## Cambiar destino
Editar el JSON `qr/destinos.json`, propiedad `destinations["01"].url`. Solo aceptar URL absoluta HTTPS. Hacer commit a `main`; GitHub Pages publicará el cambio. La página de redirección consulta el archivo en cada visita con `cache: no-store`. El destino puede tardar unos minutos en propagarse según cachés/CDN.

El panel es solo de consulta; no guarda cambios ni almacena tokens. La autorización para editar la configuración se gestiona en GitHub. También se puede actualizar a través de la integración GitHub de ChatGPT.

## Límites de validez
El QR **no cambia su contenido**, siempre incluye la URL de entrada. La dirección de destino sí cambia por configuración. GitHub Pages es estático: se hace `location.replace()` mediante JavaScript, no HTTP 302. Usuarios que bloquean JS deben abrir manualmente el acceso de respaldo. Si desaparece `ngrr.github.io`, los QR impresos apuntando a ese origen no pueden repararse con solo migrar el componente. Para material impreso de largo plazo, asignar un dominio controlado por la banda antes de crear la versión final del QR.

## Ampliación
Para otras obras o campañas: añadir `destinations["02"]` y crear `qr/02/index.html` que consulte su ID. Generar otro QR vectorial con la nueva URL. Mantener los identificadores de producto estables.
