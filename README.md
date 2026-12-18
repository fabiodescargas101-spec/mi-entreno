# Mi Entreno

App personal de ejercicios en casa: rutinas con temporizador, control de peso, calorías quemadas y cuánto te falta para tu objetivo. Tus datos se guardan en tu propio Google Drive.

No necesita servidor ni base de datos: son archivos estáticos (HTML, CSS y JS).

## Qué incluye

- **Hoy**: cuántos kg te faltan, % de progreso, tu ritmo real (kg/semana) y la fecha estimada en la que llegarás a tu meta.
- **Entrenar**: 10 rutinas (principiante, intermedio, avanzado, HIIT, abdomen, piernas y glúteos, tren superior, espalda, cardio sin saltos y estiramientos) y un editor para crear las tuyas. Durante el entreno hay cuenta atrás, pitidos, voz en español, descansos y la pantalla no se apaga.
- **Ejercicios**: 55 ejercicios con instrucciones paso a paso, consejo, nivel y calorías por minuto según tu peso.
- **Progreso**: gráfica de peso con la línea de tu meta, calorías por semana, historial de pesos y de entrenos.
- **Ajustes**: perfil, objetivo, gasto calórico diario estimado, Google Drive, copia manual (exportar e importar).

Las calorías se calculan con el método MET: `kcal = MET × 3,5 × peso ÷ 200 × minutos`.

## Modo combate

- **Tema** negro, naranja y rojo.
- **Avatar animado** que hace cada ejercicio. Clases: **Atleta** y **Atleta (ella)** (humanos), **Sombra** (silueta negra con detalles blancos), y siluetas negras con armadura encima: **Spartan** (verde olivo), **Veterano** (gris con franjas ámbar) (visor dorado), **Gear** (hombreras y pañuelo rojo), **Slayer** (armadura infernal) y **Ninja** (bufanda roja). Se elige en Ajustes.
- **Nombres de guerra**: misiones como *Sprint Spartan*, *Abs Spartanas*, *Bloqueo de Armadura Spartan*, *Protocolo Slayer*, *Sigilo Ninja*… y ejercicios como *Burpees del Infierno*, *Cobertura de Gears*, *Ascensor Gravitatorio* o *Pica del Clan Hayabusa*. Debajo siempre aparece el nombre real.
- **XP y rangos**: cada misión da XP (calorías + 25, y +25 si la completas). 22 rangos: Recluta (0) → Soldado (300) → Cabo (800) → Sargento (1.500) → Suboficial (2.500) → Capitán (4.000) → Mayor (6.000) → Teniente Coronel (8.500) → Comandante (11.500) → Coronel (15.000) → General de Brigada (19.500) → General (25.000) → Mariscal de Campo (32.000) → Héroe (40.000) → Leyenda (50.000) → Mítico (62.000) → Noble (76.000) → Eclipse (92.000) → Nova (110.000) → Precursor (132.000) → Reclamador (158.000) → Heredero (190.000 XP). En la Base se ve el siguiente rango; tocándolo aparece la lista completa.

Los avatares son dibujos propios hechos en SVG (`avatar.js`). Los nombres y rangos son guiños para uso personal; no incluyen arte ni contenido de esos juegos.

## Operaciones largas (40+ min)

Siete misiones de cuerpo completo, funcionales y sin equipo, de unos 60 minutos cada una: entre 35 y 45 minutos de ejercicio activo, con calentamiento y vuelta a la calma incluidos.

- **Heroico:** Asalto a la Ciudadela · Día de la Emergencia · Camino del Ninja
- **Legendario:** Protocolo Slayer: Pesadilla · Leyenda Spartan · Modo Horda · Prueba del Maestro Dragón

Usan 12 ejercicios funcionales nuevos con avatar animado: Despliegue Táctico (squat thrust), Salto Gravitatorio (tuck jump), Gateo del Berserker (bear crawl), Flanqueo Lateral, Casco de Canoa (hollow hold), Salto Cruzado Hayabusa, Ascenso Mjolnir, Supernova (salto estrella), Flexión Reptante Ninja, Sentadilla Pistola del Slayer, Plancha Propulsada y Burpee del Apocalipsis.

## Circuitos por tiempo y pirámide

- **Circuito de Asalto 50/10** (Heroico): 10 estaciones de 50 s a tope y 10 s de cambio, 4 vueltas con 1 min entre ellas.
- **Infierno Tabata** (Legendario): 8 rondas de 9 ejercicios, 20 s a fuego y 10 s de respiro.
- **Operación Quemagrasa** (Heroico): alta intensidad sin material, con repeticiones fijas.
- **Pirámide de Hierro** (Legendario): burpees, sentadillas y flexiones de 2 a 12 repeticiones y vuelta a bajar.

En `exercises.js`, un ejercicio con `t` en lugar de `n` se hace por tiempo (t segundos a tope), y `roundRest` fija el descanso entre vueltas.

## Mapa muscular

- **Arsenal → 🗺️ Mapa:** un cuerpo de frente y de espaldas. Toca un músculo para ver sus ejercicios (los principales primero) y salta a la Biblioteca libre filtrada por ese músculo.
- **Al terminar una misión** se ven en naranja y rojo los músculos trabajados.
- **En Progreso** aparece el mapa de calor de los últimos 7 días.

El dibujo es propio (`musclemap.js`). La idea está inspirada en el mapa de MuscleWiki, pero no usa contenido suyo.

## Biblioteca libre

En **Arsenal → Biblioteca libre** hay más de 800 ejercicios gratuitos con fotos, de [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), que es de dominio público (licencia Unlicense). Puedes filtrar por equipo (sin equipo, mancuernas, bandas, kettlebell…) y por músculo, ver las fotos animadas y añadir los que quieras a tu arsenal para usarlos en tus misiones.

- Los nombres de los 188 ejercicios sin equipo están traducidos al español. El resto aparece con su nombre original y las instrucciones están en inglés.
- La lista y las fotos se descargan de GitHub la primera vez y se guardan para usarlas sin conexión.
- Los ejercicios que añades se guardan en tu Drive junto con el resto de tus datos.

## App para Android (APK)

`MiEntreno.apk` es la misma app dentro de una aplicación de Android. Ventajas frente a instalarla desde el navegador:

- **Tus datos no se borran** aunque el navegador limpie sus datos. Se guardan dentro de la app y, además, se copian solos en **Descargas/mi-entreno-respaldo.json** cada vez que cambias algo.
- El botón **atrás** navega dentro de la app, la **voz** usa el lector del teléfono y la pantalla no se apaga durante un entreno.

**Instalar o actualizar:** abre en el móvil `https://TU-USUARIO.github.io/mi-entreno/MiEntreno.apk`, descárgala y ábrela (Android pedirá permitir instalar apps de esa fuente). Para actualizar, instala la nueva encima: se conservan los datos.

**Pasar tus datos de la versión web a la APK:** en la web, Ajustes → Descargar archivo; en la APK, Ajustes → Importar archivo.

Google no permite iniciar sesión en Drive dentro de una app así, por eso la APK usa el respaldo en Descargas. Si quieres una copia en la nube, sube ese archivo a tu Drive.

**Construirla:** `MIENTRENO_KEY_PASS=… android/build.sh` (Ubuntu: `sudo apt-get install aapt apksigner android-sdk-platform-23 dalvik-exchange zipalign default-jdk`). Sube `versionCode` y `versionName` en `android/AndroidManifest.xml` en cada versión. La clave de firma (`android/mientreno.keystore`) **no está en el repositorio** porque es público: guárdala en un lugar privado (por ejemplo tu Drive) y cópiala a `android/` para construir. Si se pierde, la siguiente APK no se podrá instalar encima y habría que desinstalar, así que antes exporta tus datos.

## Informe de la misión (Progreso)

Arriba de Progreso hay comentarios automáticos separados en **Logros**, **Por mejorar** y **Sin cambios o pendiente**: peso de esta semana contra la anterior, avance hacia la meta, entrenos y puntos cardio de la semana, campaña, cintura y % de grasa, calorías y proteína de los días registrados, pasos, sueño y músculos que no trabajaste.

## Fuerza para correr

Misiones **Fuerza para Correr** y **Motor de Carrera** (4 rondas, 3 veces por semana, 60 s entre rondas) con 8 ejercicios nuevos con peso (mancuerna, garrafa o mochila): sentadilla goblet, zancada atrás, piernas sobre la mancuerna, saltos laterales apoyado en silla, sentadilla split, zancada lateral, rodilla al pecho y pulsos de sentadilla. Están dentro de **Operación Cumbre** (ahora 20 misiones) y en el filtro 🏃 Fuerza para correr.

## Alto rendimiento: medio maratón y maratón

Sección en Misiones con métodos publicados de entrenadores y fondistas de élite (descripciones propias, sin aval de ellos):

- **Umbral Daniels** (intervalos de crucero a ritmo T) e **Intervalos VO₂máx** — Jack Daniels.
- **Circuito de Cuestas Lydiard** — Arthur Lydiard.
- **Fartlek Keniano** — escuela keniana.
- **Umbral Noruego** — umbral controlado (doble umbral).
- **Bloque Ritmo Maratón** — trabajo específico al estilo de Renato Canova.
- **Tirada Larga 80/20** (75 min, 1 h 45 y 2 h 30) — entrenamiento polarizado de Stephen Seiler.
- **Pliometría del Fondista** y **Fuerza de Élite para Fondistas**: saltos pogo, bounding, skipping B, curl nórdico, plancha Copenhague, elevación de sóleo y bajada excéntrica.
- **Trote Regenerativo**.

Campañas **Medio Maratón** (8 semanas, 32 sesiones) y **Maratón** (12 semanas, 48 sesiones), y filtro 🏅 Alto rendimiento.

## Noche en casa (doble sesión)

Para quien corre en la mañana y fortalece en la noche: sesiones en casa **sin correr ni saltar** (silenciosas), de 9 a 33 minutos.

- **Noche A · Piernas de Fondista** (después de un rodaje suave): sóleo, una pierna, bajada excéntrica, Copenhague, glúteo medio y gemelo.
- **Noche B · Isquios y Cadera** (después de umbral, intervalos o cuestas): curl nórdico, puente a una pierna, búlgara, sentadilla en pared, perro de caza.
- **Noche C · Core del Corredor**: bicho muerto, plancha lateral, canoa, toques de hombro, superman.
- **Noche D · Brazos y Postura**: flexiones, remo invertido, fondos, ángel inverso, plancha.
- **Noche E · Recuperación y Movilidad** (después de la tirada larga).

Campañas **Noches de Medio Maratón** (8 semanas) y **Noches de Maratón** (12 semanas), de 3 noches por semana. Desde las 17 h, «Iniciar» y «Continúa tu campaña» priorizan el plan de noche.

## Con tu equipo: rueda abdominal y agarres de flexiones

8 ejercicios con animación: rueda abdominal de rodillas, en diagonal y desde de pie; flexiones con agarres, flexión en pica con agarres, escuadra recogida, L-sit y plancha alta en agarres.

- Misiones nuevas: **Arsenal Táctico: Rueda y Agarres** (general) y **Core de Montaña** (cerro, medio maratón y noche).
- Ya incluidos en Contraataque, Pilar de Hierro (Operación Cumbre), Fuerza de Élite para Fondistas (Medio Maratón y Maratón), Noche C y Noche D.
- Filtro 🛞 Con mi equipo.

## Plan de mi coach

Si tu entrenador te da un plan semanal por niveles, impórtalo como archivo `.json` (tipo `coach-plan`) desde **Misiones → 📋 Plan de mi coach**. La app:

- Te sugiere tu nivel con tu tiempo del chequeo (1, 3 o 5 km) o te deja elegirlo.
- Arma cada día con calentamiento, parte principal y vuelta a la calma: series de pista, fuerza, técnica, cuestas o descanso.
- **🏟️ Pista / 🏠 Casa:** en casa las series se cambian por carrera o marcha en el sitio y las cuestas por subidas al escalón, con la misma duración.
- **Condición del día:** *Bien*, *Cansado* (un tercio menos de volumen) o *Con molestia* (solo movilidad).
- Marca con ✓ los días hechos. El plan se guarda solo en tu teléfono (y tu Drive o respaldo); no forma parte del código de la app.

## Widget de Android

La APK trae un widget **Mi Entreno · calorías de hoy**: gastadas (basal, día a día y entrenos), comidas contra tu meta, minutos de ejercicio, puntos cardio, agua, lo que te falta de peso y las barras de los últimos 7 días. Se actualiza cada vez que guardas algo en la app; el botón **+** abre *Registrar*. Para añadirlo: mantén pulsada la pantalla de inicio → **Widgets** → **Mi Entreno**.

## Fitbit / Pixel Watch (Health Connect)

En la APK (Android 14 o más reciente), **Ajustes → ⌚ Fitbit / Pixel Watch → Conectar** pide permisos de solo lectura de Health Connect y trae pasos, distancia, calorías activas, sueño, entrenamientos (con calorías, distancia y pulso) y peso. Antes hay que activar en la app Fitbit: *Ajustes de la app → Health Connect*. Se sincroniza al abrir la app (cada 10 min como máximo) o con *Sincronizar ahora*.

## Mi Plato (app aparte para iPhone)

En la carpeta `nutri/` hay una app solo de **comida, peso y medidas**, sin ejercicios: contador de calorías con la base de alimentos mexicanos y latinoamericanos, código de barras (Open Food Facts), foto del plato (Gemini, opcional), meta de calorías y macros, peso, medidas y % de grasa.

- Dirección: `https://fabiodescargas101-spec.github.io/mi-entreno/nutri/`
- En iPhone: ábrela en **Safari → Compartir → Agregar a pantalla de inicio**.
- Los datos se guardan solo en el teléfono; en **Perfil → Guardar copia** se exporta un respaldo. También importa respaldos de Mi Entreno.

## Tabata: Operación Invierno

Tabata HIIT sin equipo (20 s a tope y 10 s de descanso): sentadilla con salto, patadas frontales alternas, desplazamiento lateral, comba, abdominal con palmada y flexiones.

- **Operación Invierno**: 3 minutos, una vuelta.
- **Fragata Ventisca**: 2 vueltas con calentamiento (~11 min).
- **Fragata Glaciar**: 4 vueltas con 1 min entre ellas (~21 min).

Están en el filtro ⏱️ Tabata HIIT y en el objetivo Quema grasa.

## Colores

En Ajustes → Colores eliges **🌌 Nebulosa** (fondo espacial turquesa, azul, verde y rosa, por defecto) o **🔥 Combate** (negro, naranja y rojo).

## Nutrición

- **Contador del día**: calorías que te quedan según tu gasto estimado y tu objetivo, y barras de proteína, carbohidratos y grasa.
- **Comidas**: desayuno, comida, cena y colaciones. Toca un alimento para cambiar la cantidad; ✕ para quitarlo.
- **Base de alimentos latinoamericanos** (`foods.js`): unos 330 alimentos y platillos de México, Chiapas (con Comitán: pan compuesto, chalupas, tamales, comiteco…) y Latinoamérica (tacos, tortillas, tamales, caldos, guisados, chilaquiles, pozole, pupusas, arepas, gallo pinto, frutas, bebidas, pan dulce…) con valores aproximados por porción. Cantidad en porciones o en gramos.
- **Código de barras**: toma foto del código y se buscan los datos de la etiqueta en [Open Food Facts](https://world.openfoodfacts.org) (base libre, ODbL). También puedes buscar productos por nombre.
- **Foto del plato**: con una clave gratuita de Google Gemini (aistudio.google.com/apikey, se guarda solo en tu teléfono), la IA identifica los alimentos y estima porción y calorías. Revisas y corriges antes de añadir.
- **Alimentos propios**: crea los tuyos con los datos de la etiqueta.

## Dot: IA de apoyo

Botón flotante con una sonda observadora (dibujo propio) en todas las pantallas. Dot responde dudas de nutrición, hidratación, sueño y entrenamiento usando tus datos del día (calorías y proteína que llevas y te faltan, si entrenaste, tu meta y tu campaña).

- Piensa con **Google Gemini** usando la misma clave gratuita de la foto del plato (Nutrición › ⚙). Tus preguntas y datos del día se envían a Google.
- Sin clave o sin internet responde las dudas comunes con respuestas guardadas: proteína en la noche, arroz o carbohidratos de noche, cuánta agua tomar y cómo vas hoy.
- La conversación se guarda solo en el teléfono (no en Drive). 🔊 lee la respuesta en voz alta.
- Orienta, no sustituye a un nutriólogo o médico.

## Más ejercicios: wger

En **Arsenal → Biblioteca** puedes elegir la fuente **wger**: cientos de ejercicios de la base libre [wger](https://wger.de) (CC BY-SA 4.0) con nombres e instrucciones en español. Se descargan al abrirla y se añaden a tu arsenal igual que los de Free Exercise DB.

## Base: tu día de un vistazo

- **Cardio semanal**: anillo con puntos (1 por minuto moderado, 2 por minuto intenso). Meta por defecto 150 (recomendación de la OMS).
- **Pasos, Recuperación y Sueño**: pasos y sueño los anotas tú. La recuperación se estima con la carga de tus entrenos de las últimas 72 h y las horas que dormiste.
- **＋ Registrar**: actividad con los datos de tu reloj o app (tipo, fecha y hora, duración, distancia, desnivel, calorías, pulso medio y máximo, notas; calcula ritmo, velocidad y puntos cardio; se edita tocándola en el historial de Progreso), medidas y grasa, comida, hidratación, sueño, pasos y peso.
- **🏃 Iniciar**: continúa tu campaña o repite tu última misión. **✎** cambia tus metas.

## Calorías gastadas (estimado)

Gasto del día = **basal** (Mifflin-St Jeor) + **día a día** (por tus pasos, o por tu nivel de actividad si no los anotas) + **entrenos y actividades** (método MET, sin contar lo que gastarías en reposo). En las actividades con desnivel se suma el trabajo de subir tu peso. Con lo que comes calcula el déficit o superávit y cuánto conviene comer para tu objetivo. Todo son estimaciones.

## Medidas corporales

Cuello, pecho, brazo, cintura, cadera, muslo y pantorrilla, con fecha. En Progreso ves cuánto ha cambiado cada una, una gráfica por medida y tu **% de grasa** (método de la Marina de EE. UU. o el que te dé tu báscula), con masa grasa y magra.

## Misiones (estilo app de entrenos en casa)

- **Campañas** (packs de varios días con «Empezar día N»): **Operación Cumbre** (preparación de 4 semanas para subir un cerro), **Forja de Calistenia** (12 días) y **De Recluta a Spartan** (20 días).
- **Habilidades de armadura**: cada misión tiene un tipo — ⚡ Sprint (carrera y trail), 🚀 Propulsor (potencia y saltos), 🛡️ Bloqueo de armadura (fuerza y core), 👁️ Camuflaje activo (sin saltos), 💨 Evasión (agilidad) y 💠 Escudo regenerador (movilidad).
- **Centrado en el cuerpo**: abdominales, brazos, pecho, piernas, glúteos, espalda y hombros en 3 niveles (⚡ Normal, ⚡⚡ Heroico, ⚡⚡⚡ Legendario), con la fecha de la última vez.
- **Filtros rápidos** (reciente, 7–15 min, más de 15 min, quema grasa, calistenia, trail, estirar…), **Crea la tuya**, **Recomendado**, **Solo para ti**, **Estira y calienta** y **Objetivos populares**.
- **Detalle de misión**: arrastra ≡ para reordenar, ⇄ para sustituir un ejercicio por otro parecido, y toca un ejercicio para ver la ficha (animación, duración con − / +, instrucciones, zona principal y navegación 2/22). Los cambios en las misiones de la app se guardan como ajuste tuyo y puedes restaurar el original.
- **Calistenia**: dominadas, negativas, colgado activo, remo invertido, flexión arquero e hindú, L-sit, pino en pared, sentadilla búlgara y cosaca, salto horizontal y al escalón, peso muerto a una pierna…
- **Carrera, trail y montaña**: trote suave, carrera continua, Sprint, sprint en cuesta, paso de montaña, escaleras, bajada técnica, skipping, rectas y marcha con mochila. Misiones como *Reconocimiento del Terreno*, *Habilidad de Armadura: Sprint*, *Sprint a la Cresta*, *Torre de Asalto*, *Marcha Forzada*, *Descenso del Barranco* y *Pulmones de Acero*.

El avatar por defecto ahora es **Atleta**: una figura humana sin cara, con volumen, ropa deportiva y una silueta tenue de la posición final para que se vea el recorrido del movimiento. Los avatares blindados siguen disponibles en Ajustes.

## Paso 1 — Publicar la app gratis con GitHub Pages

Google solo permite iniciar sesión desde una dirección `https://`, así que la app tiene que estar publicada en internet. Con GitHub Pages es gratis.

1. Crea una cuenta en https://github.com si no tienes.
2. Crea un repositorio nuevo, por ejemplo `mi-entreno`. Puede ser público; tus datos **no** se guardan ahí, sino en tu Drive.
3. Sube todos los archivos de esta carpeta: **Add file → Upload files**.
4. Ve a **Settings → Pages**. En "Branch" elige `main` y la carpeta `/ (root)`, y pulsa **Save**.
5. En un par de minutos tendrás la app en `https://TU-USUARIO.github.io/mi-entreno/`.

## Paso 2 — Crear tu ID de cliente de Google (una sola vez, unos 10 minutos)

1. Entra en https://console.cloud.google.com y crea un proyecto (por ejemplo "Mi Entreno").
2. Ve a **APIs y servicios → Biblioteca**, busca **Google Drive API** y pulsa **Habilitar**.
3. Ve a **APIs y servicios → Pantalla de consentimiento de OAuth** (en la consola nueva se llama "Google Auth Platform"):
   - Tipo de usuario: **Externo**.
   - Nombre de la app: "Mi Entreno". Pon tu correo en los campos de contacto.
   - En **Público / Usuarios de prueba**, añade **tu propio correo de Gmail**. Solo las cuentas de esa lista podrán entrar.
   - En **Acceso a datos / Permisos (scopes)**, añade `.../auth/drive.appdata`.
4. Ve a **Credenciales → Crear credenciales → ID de cliente de OAuth**:
   - Tipo: **Aplicación web**.
   - En **Orígenes de JavaScript autorizados**, añade `https://TU-USUARIO.github.io`. Va sin la barra final y sin `/mi-entreno`.
   - Pulsa **Crear** y copia el **ID de cliente**. Termina en `.apps.googleusercontent.com`.
5. En la app, ve a **Ajustes → Google Drive**, pega el ID y pulsa **Conectar con Google Drive**.

Cuando conectes, Google te dirá que la app "no está verificada". Es normal, porque la app es tuya y no está publicada para otros. Pulsa **Continuar**.

## Paso 3 — Instalarla en el móvil

Abre la dirección de la app en **Chrome** (Android) o **Safari** (iPhone):

- Android: menú ⋮ → **Instalar app** o **Añadir a pantalla de inicio**.
- iPhone: botón Compartir → **Añadir a pantalla de inicio**.

## Cómo funciona el guardado

- Todo se guarda **al instante en el móvil**, así que funciona sin internet.
- Si conectas Drive, se sube una copia a una **carpeta oculta y privada** de tu Drive (`appDataFolder`). Solo esta app puede leerla: no aparece entre tus archivos y nadie más tiene acceso.
- El permiso de Google dura 1 hora. Cuando caduca, el botón de arriba muestra **"☁︎ Toca para guardar"**: tócalo y se sincroniza.
- Si usas la app en dos dispositivos, los registros de ambos se combinan.
- Además puedes descargar una copia manual en **Ajustes → Descargar archivo**.

## Añadir o cambiar ejercicios

Edita `exercises.js`. El nombre épico va en la lista `ALIAS` del final del archivo y el nombre de cada misión en `MISSIONS`. La animación del avatar se asigna en `ANIM`, dentro de `avatar.js`. Cada ejercicio es un bloque como este:

```js
{ id: 'squat', name: 'Sentadilla', groups: ['Piernas', 'Glúteos'], level: 1, met: 5.0, type: 'reps', n: 15,
  steps: ['Paso 1…', 'Paso 2…', 'Paso 3…'],
  tip: 'Consejo…' },
```

Copia uno, cambia el `id` (único) y los datos, y sube el archivo a GitHub. Después de cambiar archivos, sube también el número de `CACHE` en `sw.js` (por ejemplo `mi-entreno-v2`) para que el móvil descargue la versión nueva.

Valores MET orientativos: estiramientos 2–2,5 · fuerza suave 3–4 · fuerza intensa 5–6 · cardio intenso, burpees o saltos 8.

## Probarla en el ordenador

```bash
python3 -m http.server 8000
```

Después abre http://localhost:8000. Para probar Drive en local, añade también `http://localhost:8000` como origen autorizado en Google Cloud.
