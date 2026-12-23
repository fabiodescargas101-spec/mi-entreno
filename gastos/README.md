# Mis Gastos

Control de gastos en efectivo, débito y crédito, con límites, avisos, consejos y exportación a PDF y Excel. Funciona sin conexión y guarda los datos solo en el dispositivo.

- **Resumen**: cuánto te queda, avisos, consejos y comparación con periodos anteriores.
- **Gastos**: añade con «+ Gasto»; toca uno para editarlo o eliminarlo. Antes de guardar ves cómo queda tu límite.
- **Mi dinero** (en Resumen): anota lo que tienes en efectivo y débito; el total baja con cada gasto y sube con «Agregar dinero».
- **Ahorro**: fondo de contingencia con metas de 1, 3 y 6 meses de gastos básicos, regla 50/30/20 sobre tu ingreso, retos de 52 semanas y 365 días, fechas estimadas, recortes posibles y pasos ante una emergencia.
- **Límites**: periodo semanal, quincenal o mensual (eliges el día en que empieza), límite por forma de pago y, si quieres, por categoría. El aviso salta al 80 % (configurable).
- **Exportar**: PDF o Excel del periodo que elijas, con gastos, categorías y límites. También la copia de seguridad.

## PIN

La primera vez creas un PIN de 4 dígitos. Se pide al abrir la app y tras un minuto fuera de ella. Se cambia en **Límites → Privacidad**.

- **Widget:** solo muestra porcentajes. Toca el ojo y pon el PIN para ver los montos durante un minuto aproximadamente; toca el ojo de nuevo para ocultarlos antes.
- **Si lo olvidas:** en Android, «Olvidé mi PIN» pide el bloqueo de tu teléfono (huella, patrón o clave) y te deja crear otro. En la web, o si el teléfono no tiene bloqueo, hay que borrar los datos y restaurar una copia.
- Es una barrera de privacidad, no cifrado: los datos, las copias y los informes no van cifrados.

## Instalar

**Android, con widget:** descarga `mis-gastos.apk` desde la sección **Releases** del repositorio y ábrelo (Android pedirá permiso para instalar apps de esa fuente). Requiere Android 10 o posterior. Después mantén pulsada la pantalla de inicio → **Widgets** → **Mis Gastos**.

**iPhone u ordenador, sin widget:** abre `https://TU-USUARIO.github.io/mi-entreno/gastos/`; en iPhone, Compartir → **Añadir a pantalla de inicio**.

La app de Android y la web guardan datos separados. Para pasarlos de una a otra: **Exportar → Descargar copia** y luego **Restaurar copia**.

## Desarrollo

- `core.js` es la lógica (sin interfaz), `pin.js` el bloqueo, `app.js` la interfaz y `export.js` los informes. Pruebas: `node --test gastos/tests/core.test.js`.
- Al cambiar archivos, sube el número de `CACHE` en `sw.js`.
- `../gastos-android` empaqueta esta carpeta en un APK y añade el widget. GitHub Actions lo compila en cada cambio y lo publica en Releases desde `main`.
- `firma-personal.jks` firma el APK y es pública a propósito: permite actualizar sin perder datos. Instala solo los APK de tu repositorio. No sirve para publicar en Google Play.
