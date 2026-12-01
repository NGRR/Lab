# LAB / QR — gestor de códigos directos y dinámicos

Gestor editorial experimental para varios QR, con URL estable por identificador y destino editable en `qr/destinos.json`. El panel puede diseñar y guardar borradores locales y exportarlos como JSON; no escribe en GitHub desde el navegador para evitar gestionar tokens.

## URLs de entrada

- Código 01 (legado preservado): `https://ngrr.github.io/Lab/qr/01/`
- Nuevos códigos: `https://ngrr.github.io/Lab/qr/r/?id=02`, `?id=03`, etc.
- Panel: `https://ngrr.github.io/Lab/qr/`

**Nunca cambiar la URL codificada de un producto ya impreso.** Desactivar un código que está impreso lo dejará sin destino; preferir reasignar su URL si el receptor original deja de existir.

## Gestionar

1. Seleccionar o crear un QR. Editar nombre, URL HTTPS, estado, estilo de módulos, buscadores, colores y fondo; se guarda un borrador en el navegador (`localStorage`).
2. Usar `Descargar destinos.json` y subir el archivo a `qr/destinos.json` en GitHub, o solicitar al asistente que aplique la configuración. **Los borradores locales no afectan la URL pública.**
3. Tras el despliegue, escanear en al menos dos dispositivos el SVG/PNG final y validar destino e impresión.
4. No se permite borrar desde la interfaz un QR que ya está publicado; puede desactivarse, aunque eso rompe temporalmente su acceso.

## Diseño

Motor `qr-code-styling` 1.5.0 con licencia MIT conservada en `qr/vendor/`, genera patrones QR auténticos (no imágenes simuladas), exportables en SVG y PNG. Nivel de corrección H, margen de 96 px sobre un QR de 960 px (zona despejada de al menos cuatro módulos en los tamaños habituales). La versión inicial 01 utiliza una estética editorial de tinta y papel.

El panel alerta de bajo contraste entre módulos y fondo; no supone una certificación de lectura o ISO/IEC 15415. Antes de imprenta comprobar con equipos físicos. Se recomienda no usar una paleta invertida ni suprimir la zona de silencio.

## Independencia de infraestructura

Este proyecto se aloja en GitHub Pages. Cambiar el destino de un QR sí es posible; cambiar **su URL impresa** no. Si desaparece `ngrr.github.io`, los ejemplares que lleven esa dirección dejan de funcionar. Para una edición definitiva de larga duración, utilizar primero un dominio propio.

## Modo directo y dinámico

- **Directo:** el QR contiene la URL final `destinations[id].url`. No depende de la redirección LAB, pero una impresión no se puede recodificar si cambia el destino.
- **Dinámico:** el QR contiene la URL `https://ngrr.github.io/Lab/qr/01/` para el ID 01 o `https://ngrr.github.io/Lab/qr/r/?id=NN` para los siguientes. El gestor consulta `destinos.json` y redirige. Requiere que este origen siga disponible.
- Campo `mode`: `direct` o `dynamic`. Campo `backupBoth`: booleano, activado de manera predeterminada. La vista previa y la descarga individual respetan el modo seleccionado.
- El botón **Respaldar QR + ficha técnica (ZIP)** genera archivos `directo.svg/png`, `dinamico.svg/png` según `backupBoth`, además de `info.txt` y `manifest.json`. Este archivo descargado debe conservarse fuera de la aplicación.
- Tras publicar el archivo JSON en GitHub, un flujo automático almacena las mismas variantes en `qr/backups/<ID>/` del repositorio, con ficha técnica y hashes de integridad. Git conserva versiones anteriores de esas copias en el historial. Se requiere que GitHub Actions tenga permiso `contents:write`.
- **Importante:** cambiar el tipo de QR genera un *código diferente*. El respaldo no puede alterar una impresión anterior.

## SVG para Adobe Illustrator

Las exportaciones SVG del editor y los respaldos se normalizan a SVG sin `clipPath` mediante `svg-compat.js`, convirtiendo recortes a geometría editable para evitar el aviso «Clipping will be lost on roundtrip to Tiny». El archivo resultante mantiene `viewBox`, las formas del QR y `fill-rule=evenodd` en marcadores anulares. Los SVG se prueban por decodificación con `jsQR`. No guardar como SVG Tiny; preferir AI o SVG 1.1 en Illustrator y escanear una prueba antes de imprimir. Las vistas previas web permanecen con el motor original.
