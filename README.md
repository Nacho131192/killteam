# Hierro y Ceniza

Mesa de guerra digital, en español, para jugar escaramuzas de Kill Team de principio a fin: comandos, despliegue, órdenes, dados, combate, puntuación y registro. Contra la IA, dos personas en la misma mesa o cada una en su pantalla. Funciona en móvil, tableta y ordenador, sin cuenta y sin conexión tras la primera visita.

**Jugar:** <https://nacho131192.github.io/killteam/>

Proyecto personal **no oficial**. No está afiliado a Games Workshop ni cuenta con su respaldo. Kill Team, Warhammer 40,000 y los nombres de equipos y agentes son marcas de Games Workshop y se citan solo como referencia. El nombre, los emblemas, los retratos, los fondos, las texturas, los sonidos, las misiones y los mapas de esta app son originales, y las reglas se resumen con palabras propias.

- [Primeros pasos](#primeros-pasos)
- [Atajos](#atajos)
- [Equipos, retratos y datos](#equipos-retratos-y-datos)
- [Cuenta y sincronización](#cuenta-y-sincronización)
- [Configurar Supabase](#configurar-supabase)
- [Desarrollo y pruebas](#desarrollo-y-pruebas)
- [Publicar](#publicar)
- [Solución de problemas](#solución-de-problemas)
- [Límites conocidos](#límites-conocidos)

## Primeros pasos

1. En la portada pulsa **Crear partida** y elige modo: un jugador, dos en esta mesa o dos en línea.
2. Elige equipo y lista. Hay tres listas rápidas por equipo (equilibrado, línea de fuego y asalto) y puedes guardar las tuyas.
3. Despliega, tira la iniciativa y juega cuatro puntos de inflexión. La app mide distancias, cobertura y visión, tira y aplica los dados, y lleva la puntuación.
4. Al terminar verás el resultado, qué hizo cada agente y la opción de **revancha**. La batalla queda en tu historial.

El **tutorial** enseña todo con una batalla de prueba en unos cinco minutos. La IA tiene cuatro niveles (Recluta, Veterano, Táctico y Élite), juega con tus mismas reglas y dados, y puede mostrarte sus intenciones.

## Atajos

| Tecla | Qué hace | Tecla | Qué hace |
| --- | --- | --- | --- |
| R | Reposicionarse | D | Disparar |
| C | Correr | F | Combatir |
| G | Cargar | T | Activar trabado |
| B | Retroceder | O | Activar oculto |
| E | Terminar activación | Tab | Siguiente agente listo |
| Intro | Confirmar | Esc | Cancelar o soltar |
| Ctrl+Z | Deshacer | Ctrl+Y | Rehacer |
| M | Medir | 1 a 4 | Capas del tablero |
| V | Vista desde arriba | N | Vista inclinada |
| + y − | Acercar y alejar | Flechas | Mover la cámara |
| L | Registro | H | Ayuda |

## Equipos, retratos y datos

- **Los 50 equipos vienen integrados** y se juegan sin importar nada: fichas, armas, composición, reglas, ardides y equipo. Las cifras salen de los PDF oficiales y los textos son resúmenes propios. La mayoría de sus ardides y objetos se aplican solos, se ofrecen en su momento y la IA también los usa.
- **Importar un PDF** (**Equipos → Importar PDF**) añade los retratos oficiales de un equipo, o un equipo nuevo. Se lee en tu navegador y no sale de él.
- **Qué hace sola la app y qué no:** automatiza composición, armas, bonificaciones de dados, dobles acciones, reservas y activaciones múltiples. Las reglas más particulares (marcas del Caos por agente, Impulso, túneles, VELOCIDAD de los Exoditas, dones y mejoras elegidos antes de la batalla, requisas de los Operativos Inquisitoriales…) se muestran resumidas y se aplican a mano. La IA tampoco usa las que solo son texto.
- **Fichas curadas:** `herramientas/equipos/<id>.json`, con su guía en `herramientas/equipos/LEEME.md`. `node herramientas/comprobar-fichas.mjs <id>` las contrasta con el PDF y `npm run equipos` juega batallas completas con los 50.
- **Retratos propios:** abre la ficha de un agente y elige una foto. También puedes importar el PDF de un equipo integrado solo para sus retratos.
- **Revisar datos:** *Equipos → Revisar datos* detecta agentes sin retrato, armas sin alcance o plantilla y campos incompletos, y compara cada cifra con el PDF oficial que elijas. Nada de eso impide jugar.
- **Añadir un equipo al código:** crea `src/data/equipos/mi-equipo.json` con el formato de `src/tipos.ts` y aparecerá solo.

Los textos y retratos de los PDF viven en tu navegador y no se envían a ningún sitio. No subas al repositorio esos documentos ni equipos exportados que contengan sus textos.

### Versiones de los datos

Los equipos, el catálogo, las misiones, las reglas y las partidas llevan `schemaVersion`. Al abrir una partida antigua se migra paso a paso (`src/motor/versiones.ts`). Una partida hecha con una versión posterior no se toca: se aparta, se avisa y se puede exportar.

## Cuenta y sincronización

La cuenta es opcional. Con ella, batallas, listas, historial, estadísticas y ajustes te siguen a cualquier dispositivo.

- **Primero, tu dispositivo.** Todo se guarda en el navegador al momento y se apunta como pendiente. La nube se pone al día cuando hay conexión, y la cola sobrevive a recargas.
- **Sin duplicados ni pisotones.** Guardar dos veces la misma batalla no la cuenta doble, y un dispositivo atrasado no pisa una partida más avanzada.
- **Continuar en otro sitio:** *Batallas → Continuar aquí*.
- **Lo jugado sin cuenta** sigue siendo tuyo: al entrar puedes añadirlo con un botón.
- **Si la sesión caduca**, la mesa no se interrumpe y tus batallas siguen a la vista.
- **Salir** conserva la copia local; *Salir y limpiar este dispositivo* la quita, y *Borrar mis datos de la nube* elimina todo lo que guarda esta app.

## Configurar Supabase

La app publicada ya está configurada. Para usar tu propio proyecto:

1. **Aplica las migraciones** en orden, desde el editor SQL o con la CLI: `supabase/migraciones/001_salas.sql` y `002_cuentas.sql`.
2. **Pon la dirección y la clave pública** en `src/data/conexion.json`, o en un archivo `.env.local`:

   ```
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_KEY=sb_publishable_...
   ```

   Es la clave *publishable* (antes *anon*). La protección la ponen las reglas RLS. **No pongas nunca la clave `service_role` ni la secreta.** Con la dirección vacía se desactivan las cuentas y el modo en línea.
3. **Permite volver desde el correo:** en *Authentication → URL Configuration → Redirect URLs* añade la dirección de tu web, por ejemplo `https://nacho131192.github.io/killteam/`.
4. **Correo:** el servicio incluido en Supabase envía muy pocos correos por hora. Para más de unas pocas cuentas, configura tu propio SMTP.

### Tablas

| Tabla | Contenido | Quién puede |
| --- | --- | --- |
| `profiles` | Alias, emblema y preferencias | Cada persona ve y edita la suya |
| `player_stats` | Totales: partidas, victorias, turnos, objetivos, bajas, equipos | Cada persona ve la suya; solo escribe el servidor |
| `roster_presets` | Listas guardadas | Cada persona, las suyas |
| `matches` | Batallas terminadas y en curso, desde el bando de quien guarda | Cada persona, las suyas |
| `hyc_salas` | Salas en línea | Nadie directamente: solo con las funciones `hyc_*` y el testigo de la sala |

Todas tienen RLS. Sin sesión no se llega a ninguna. Al registrarse, un disparador crea el perfil y los totales; si alguien ya tenía usuario en el mismo proyecto, se crean la primera vez que entra. Ese disparador ignora los registros de otras apps que compartan el proyecto. Los totales se recalculan desde `matches`, así que no se pueden falsear a mano ni sumar dos veces. Hay un tope de 500 batallas y 100 listas por persona.

## Desarrollo y pruebas

```
npm install
npm run dev
```

| Orden | Para qué |
| --- | --- |
| `npm test` | Motor, IA, datos, versiones, red, esquema RLS en un Postgres en memoria y sincronización |
| `npm run estres` | La IA juega batallas completas con todos los cruces de dificultad y equipo. `RONDAS=4` amplía |
| `npm run torneo` | Liga entre niveles, para medir su fuerza. `PARTIDAS=8` amplía |
| `npm run probar-pdf` | Contrasta el importador con los PDF que tengas en `pdf-oficiales/equipos/` |
| `npm run nube` y `npm run dev:nube` | Supabase simulado y la app conectada a él, para probar cuentas sin crear usuarios. Con `node herramientas/nube-simulada.mjs --confirmar` exige confirmar el correo y escribe el enlace en la consola |
| `npm run build` | Comprueba tipos y compila en `dist/` |
| `node herramientas/forjar-escenas.mjs` | Regenera los fondos; `forjar-texturas.mjs`, las texturas de la interfaz; `forjar-tablero.mjs`, los suelos y materiales PBR del tablero |

Las pruebas no pueden salir a internet: `pruebas/sin-red.ts` bloquea cualquier llamada que no sea local. Dentro de la app, *Equipos → Revisar datos → Batallas de prueba* repite una versión corta del arnés.

| Ruta | Contenido |
| --- | --- |
| `src/motor/` | Reglas del juego, sin interfaz. `resolver.ts` es la misma resolución para personas e IA |
| `src/ia/` | Rival automático, hilo de cálculo y simulador |
| `src/cuenta/` | Acceso, cliente de la nube, cola y sincronización |
| `src/estado/` | Partida, historial, listas y ajustes del dispositivo |
| `src/red/` | Salas en línea y paquetes de turno |
| `src/tablero/` | Vista 3D y vista plana |
| `src/pantallas/`, `src/ui/`, `src/estilos/` | Interfaz. Sus normas están en [docs/INTERFAZ.md](docs/INTERFAZ.md) |
| `src/data/` | Equipos, catálogo, misiones, reglas y sonidos |

### La IA

No aprende ni consulta nada fuera de tu navegador. En cada decisión calcula el daño esperado exacto, recorre las casillas que alcanza cada agente, valora cobertura, líneas de tiro, objetivos y misión, y compara a quién activar y en qué orden. El nivel cambia cuánto estudia, su error de apreciación y si anticipa tu respuesta. Con el mismo equipo en los dos lados, Veterano gana a Recluta el 77 % de las veces, Táctico a Veterano el 73 % y Élite a Táctico el 62 % (24, 24 y 48 batallas).

### Partida en línea

Las salas usan `hyc_salas`, cerrada a accesos directos. Cada escritura indica la versión en que se basó; si el rival escribió antes, se adopta su estado y se vuelven a aplicar las jugadas pendientes que sigan siendo válidas. Las salas caducan a los 14 días y hay un tope de 200. Sin servidor, se puede jugar enviando paquetes firmados por chat.

## Publicar

Cada `git push` a `main` prueba, compila y actualiza la rama `gh-pages`. En **Settings → Pages** la fuente debe ser *Deploy from a branch*, rama `gh-pages`, carpeta `/ (root)`.

## Solución de problemas

| Qué pasa | Qué hacer |
| --- | --- |
| La web sale en blanco o avisa de que sirve el código sin compilar | En *Settings → Pages* la rama debe ser `gh-pages`, no `main` |
| La web da 404 | Mira la pestaña *Actions* del repositorio y [githubstatus.com](https://www.githubstatus.com). Si la publicación está en cola, aparecerá sola |
| Veo una versión antigua | Recarga dos veces: la primera descarga la nueva y la segunda la usa. La versión está al final de *Ajustes* |
| No llega el correo de confirmación | Revisa el correo no deseado y espera: el envío incluido en Supabase está muy limitado por hora |
| El enlace del correo abre otra página | La cuenta queda confirmada igual: vuelve y entra con tu contraseña. Para arreglarlo, añade la dirección en *Redirect URLs* |
| «Sin conexión» o cambios por subir | Sigue jugando: se enviarán solos. En *Cuenta* puedes forzarlo o ver qué no se ha aceptado |
| El tablero va a tirones | *Ajustes → Gráficos → Rendimiento* o *Plano* |
| No hay sonido | El navegador exige tocar la página una vez. Comprueba el volumen en *Ajustes* |
| Una batalla no se abre | Si es de una versión posterior, recarga la página. Si se ha apartado, expórtala desde *Batallas* |
| Un equipo importado tiene algo raro | *Revisar datos* dice qué falta y lo compara con el PDF |

## Límites conocidos

- El modo en línea confía en ambos jugadores: los dados se tiran en cada dispositivo y el estado compartido incluye las elecciones secretas, aunque la interfaz no las muestra.
- Las estadísticas se calculan en el servidor a partir de batallas que envía cada cliente: sirven para uno mismo, no para una clasificación pública.
- La IA mide sobre el tablero digital: no puede jugar en una mesa física. No coloca su equipo de terreno ni lanza granadas de humo o aturdidoras.
- La visión del tablero es cenital y orientativa. Antes de cada tirada puedes corregir cobertura, ofuscación y modificadores.
- Los lanzallamas usan la regla Ráfaga, medida desde el blanco. La franja que se dibuja hasta él es una ayuda visual, no una plantilla de juego.
- En los equipos importados, los ardides y habilidades se muestran como texto y sus efectos se activan a mano.
- Los umbrales de la operación de bajas se calculan como el tamaño inicial del comando rival × grado ÷ 5, redondeado. Contrástalos con tu mazo de misiones.
