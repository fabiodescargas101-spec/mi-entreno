# Mis Gastos

Control de gastos en efectivo, débito y crédito, con límites, avisos, consejos y exportación a PDF y Excel. Funciona sin conexión y guarda los datos solo en el dispositivo.

- **Resumen**: cuánto te queda, avisos, consejos y comparación con periodos anteriores.
- **Gastos**: añade con «+ Gasto»; toca uno para editarlo o eliminarlo. Antes de guardar ves cómo queda tu límite.
- **Límites**: periodo semanal, quincenal o mensual (eliges el día en que empieza), límite por forma de pago y, si quieres, por categoría. El aviso salta al 80 % (configurable).
- **Exportar**: PDF o Excel del periodo que elijas, con gastos, categorías y límites. También la copia de seguridad.

## Instalar

**Android, con widget:** descarga `mis-gastos.apk` desde la sección **Releases** del repositorio y ábrelo (Android pedirá permiso para instalar apps de esa fuente). Requiere Android 10 o posterior. Después mantén pulsada la pantalla de inicio → **Widgets** → **Mis Gastos**.

**iPhone u ordenador, sin widget:** abre `https://TU-USUARIO.github.io/mi-entreno/gastos/`; en iPhone, Compartir → **Añadir a pantalla de inicio**.

La app de Android y la web guardan datos separados. Para pasarlos de una a otra: **Exportar → Descargar copia** y luego **Restaurar copia**.

## Desarrollo

- `core.js` es la lógica (sin interfaz), `app.js` la interfaz y `export.js` los informes. Pruebas: `node --test gastos/tests/core.test.js`.
- Al cambiar archivos, sube el número de `CACHE` en `sw.js`.
- `../gastos-android` empaqueta esta carpeta en un APK y añade el widget. GitHub Actions lo compila en cada cambio y lo publica en Releases desde `main`.
- `firma-personal.jks` firma el APK y es pública a propósito: permite actualizar sin perder datos. Instala solo los APK de tu repositorio. No sirve para publicar en Google Play.
