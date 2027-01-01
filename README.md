# Hierro y Ceniza

Mesa de guerra digital, en español, para jugar escaramuzas de Kill Team de principio a fin: comandos, despliegue, órdenes, dados, combate, puntuación y registro. Contra la IA, dos personas en la misma mesa o cada una en su pantalla. Funciona en móvil, tableta y ordenador, sin cuenta y sin conexión tras la primera visita.

**Jugar:** <https://nacho131192.github.io/killteam/>

Proyecto personal **no oficial**. No está afiliado a Games Workshop ni cuenta con su respaldo. Kill Team, Warhammer 40,000 y los nombres de equipos y agentes son marcas de Games Workshop y se citan solo como referencia. El nombre, los emblemas, las miniaturas, los retratos, los fondos, las texturas, los sonidos, las misiones y los mapas de esta app son originales, y las reglas se resumen con palabras propias.

- [Primeros pasos](#primeros-pasos)
- [Mirar por los ojos de un agente](#mirar-por-los-ojos-de-un-agente)
- [Atajos](#atajos)
- [Equipos, retratos y datos](#equipos-retratos-y-datos)
- [Cuenta y sincronización](#cuenta-y-sincronización)
- [Perfil](#perfil)
- [Configurar Supabase](#configurar-supabase)
- [Desarrollo y pruebas](#desarrollo-y-pruebas)
- [Miniaturas y Blender](#miniaturas-y-blender)
- [Publicar](#publicar)
- [Solución de problemas](#solución-de-problemas)
- [Límites conocidos](#límites-conocidos)

## Primeros pasos

1. En la portada pulsa **Crear partida** y elige modo: un jugador, dos en esta mesa o dos en línea.
2. Elige equipo y lista. Hay tres listas rápidas por equipo (equilibrado, línea de fuego y asalto) y puedes guardar las tuyas.
3. Despliega, tira la iniciativa y juega cuatro puntos de inflexión. La app mide distancias, cobertura y visión, tira y aplica los dados, y lleva la puntuación.
4. Al terminar verás el resultado, qué hizo cada agente y la opción de **revancha**. La batalla queda en tu historial.

El **tutorial** enseña todo con una batalla de prueba en unos cinco minutos. La IA tiene cinco niveles (Recluta, Veterano, Táctico, Élite y Leyenda), juega con tus mismas reglas y dados, y puede mostrarte sus intenciones.

## Mirar por los ojos de un agente

Elige o activa a un agente y pulsa **Ver por sus ojos** (tecla **P**). La cámara baja a la altura de su cabeza, en el centro de su peana, y enseña el campo de batalla como él lo ve. Sirve para decidir un disparo o una posición; no gasta nada ni cambia la partida.

Cada enemigo lleva una marca, con forma y palabra además de color:

| Marca | Qué significa |
| --- | --- |
| Limpio | Blanco válido, sin cobertura ni estorbos |
| Parcial | Ofuscado, o un muro tapa parte de su peana |
| A cubierto | Se le puede disparar, pero tiene cobertura |
| Vedado | Se le ve, pero una regla impide apuntarle: oculto y a cubierto, fuera de alcance, trabado con un amigo… |
| Tapado | No hay línea de visión |

- **Mirar:** arrastra, o usa las flechas. Pellizca o gira la rueda para la óptica. Con Tab, o con los botones del pie, pasas de un enemigo a otro y lees el motivo.
- **Volver:** el botón *Volver a la mesa*, P o Esc. La selección y el turno quedan como estaban.
- **Apuntar desde dentro:** si ya habías pulsado Disparar, tocar una marca elige ese blanco.

Las marcas salen de las mismas funciones que resuelven el disparo (`visionDe`, `vetoBlanco` y `lineasTiro`), reunidas en `src/motor/mirada.ts`. Mientras miras, muros y pilares crecen hasta su altura de juego, para que nadie vea por encima de lo que la regla tapa. `pruebas/pov.test.ts` lanza cientos de rayos contra la escenografía de cada mapa y exige que choquen exactamente donde dice el motor.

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
| P | Ver por sus ojos | Q | Rueda de mando |
| L | Registro | H | Ayuda |

## Equipos, retratos y datos

- **Los 50 equipos vienen integrados** y se juegan sin importar nada: fichas, armas, composición, reglas, ardides y equipo. Las cifras salen de los PDF oficiales y los textos son resúmenes propios. La mayoría de sus ardides, objetos, reglas, habilidades y acciones únicas se aplican solos, se ofrecen en su momento y la IA también los usa.
- **Importar un PDF** (**Equipos → Importar PDF**) añade los retratos oficiales de un equipo, o un equipo nuevo. Se lee en tu navegador y no sale de él.
- **Qué hace sola la app y qué no:** automatiza composición, armas, bonificaciones de dados, dobles acciones, reservas y activaciones múltiples. Casi todas las reglas de equipo, habilidades y acciones únicas también. Las más particulares (dones de los Hechiceros, mutaciones del Culto del Caos, parte de las acciones de Impulso, requisas de los Operativos Inquisitoriales…) se muestran resumidas y se aplican a mano. La IA no usa las que solo son texto.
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

## Perfil

**Perfil** reúne tu hoja de servicio: porcentaje de victorias, racha, bajas, objetivos, resultados contra cada nivel de la IA y contra personas, rendimiento con cada equipo, historial con filtros y detalle de cada batalla, listas guardadas y preferencias. Funciona sin cuenta con lo que hay en el dispositivo; con cuenta, se sincroniza.

El detalle (puntos por operación, daño, mejor agente, pulgadas, duración) se guarda desde la versión 3.0. Las batallas anteriores cuentan en los totales, pero sin ese desglose.

## Configurar Supabase

La app publicada ya está configurada. Para usar tu propio proyecto:

1. **Aplica las migraciones** en orden, desde el editor SQL o con la CLI: `supabase/migraciones/001_salas.sql`, `002_cuentas.sql` y `003_leyenda_y_resumen.sql`.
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

## Reglas

Qué reglas se han contrastado, con qué fuente, qué cambió en la versión 3.0 y qué queda sin comprobar está en [docs/REGLAS.md](docs/REGLAS.md).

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
| `npm run miniaturas` | Audita las miniaturas publicadas: triángulos, compresión, mapas, peso, escala y siluetas repetidas |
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

No consulta nada fuera de tu navegador. En cada decisión calcula el daño esperado exacto, recorre las casillas que alcanza cada agente, valora cobertura, líneas de tiro, objetivos y misión, compara a quién activar y en qué orden, y estudia qué gana con cada acción única, regla, ardid, objeto, granada o marcador de su equipo.

Cuánto pesa cada cosa no está puesto a mano: sale de entrenarla jugando contra sí misma (`npm run entrenar -- 30`, en minutos). El entrenamiento enfrenta variaciones de esos pesos con los 50 equipos, solo guarda lo que gana en batallas que no había visto y lo deja en `src/data/ia-pesos.json`. Los cinco niveles comparten lo aprendido y ninguno hace trampas: mismas reglas, mismos dados y sin ver tu táctica secreta. El nivel cambia cuánto estudia, cuántas de sus reglas recuerda y su error de apreciación. Leyenda, además, juega cada plan varias veces en su cabeza, con dados inventados y tus posibles respuestas, durante dos segundos como mucho por activación.

Con el mismo equipo en los dos lados, batallas ganadas, empatadas y perdidas por el nivel más alto de cada pareja:

| Duelo | Ganadas | Empates | Perdidas |
| --- | --- | --- | --- |
| Veterano contra Recluta | 65 | 9 | 26 |
| Táctico contra Veterano | 55 | 4 | 41 |
| Élite contra Táctico | 64 | 9 | 47 |
| Leyenda contra Élite | 84 | 6 | 70 |

El azar pesa mucho en una sola batalla, y el último salto es el más corto.

### Partida en línea

Las salas usan `hyc_salas`, cerrada a accesos directos. Cada escritura indica la versión en que se basó; si el rival escribió antes, se adopta su estado y se vuelven a aplicar las jugadas pendientes que sigan siendo válidas. Deshacer nunca borra una jugada ajena ni repite una tirada que ya han visto los dos. Las salas caducan a los 14 días y hay un tope de 200. Sin servidor, se puede jugar enviando paquetes firmados por chat.

## Miniaturas y Blender

Cada agente de los 50 equipos tiene su escultura: 473 figuras y cuatro piezas focales para la nave. Los once equipos **Astartes** (96 figuras) llevan el modelado definitivo, con texturas propias, esqueleto y animaciones; los demás irán por fases y conservan de momento la figura anterior. Son diseños propios, generados por programa con **Blender 5.3** a partir de los datos de la app. El armamento, el casco, la postura y lo que se lleva a la espalda salen de su ficha, y dentro de un comando no hay dos siluetas iguales.

```bash
bash herramientas/forjar-astartes.sh                       # los once equipos Astartes, una media hora con tarjeta gráfica dedicada
bash herramientas/forjar-insignia.sh                       # Ángeles de la Muerte y Marines de Plaga: forja, chequea y empaqueta
bash herramientas/forjar-miniaturas.sh kasrkin             # otro equipo, a la carpeta forja
python herramientas/blender/clips.py                       # las animaciones, a public/miniaturas/clips
node herramientas/empaquetar-miniaturas.mjs forja/astartes          # niveles de detalle, Draco y KTX2 a public/miniaturas
node herramientas/empaquetar-miniaturas.mjs forja/astartes --indice # actualiza el índice con lo que haya en la forja
npm run miniaturas                                         # audita el presupuesto
```

El empaquetado solo rehace lo que ha cambiado; con `--todo` lo rehace entero. La carpeta `forja/` es temporal: ocupa varios GB, no se sube y se puede borrar después. Si cambias la pintura de un comando en `recetas.py`, cámbiala también en `pinturas.json`.

`BLENDER=ruta` y `PROCESOS=4` cambian el ejecutable y cuántos se abren a la vez. Para revisar el modelado sin exportar: `blender -b --factory-startup -P herramientas/blender/forjar.py -- kasrkin --hoja lamina.png`, y con `--retrato 1.35` se acerca a los rostros. Para seguir una figura a mano, `-- kasrkin/sargento --blend sargento.blend` guarda su malla pintada, el esqueleto con sus pesos, controladores IK de manos y pies y una acción por animación. Las piezas de la nave salen de `herramientas/blender/escenario.py`.

| Archivo de `herramientas/blender/` | Qué hace |
| --- | --- |
| `taller.py` | Volúmenes con cantos biselados, telas, tubos y planchas |
| `armas.py`, `cabezas.py`, `cuerpos.py` | Armería, cascos y rostros, linajes, posturas y criaturas |
| `astartes.py` | El kit Astartes: armadura por placas con relieve, cascos, guanteletes, mochilas, armas, poses y altura real |
| `validar.py` | Chequeo de mallas: huecos, normales, cascos, escala, pivote y triángulos |
| `recetas.py` | De la ficha del agente a su miniatura, y la pintura de cada comando |
| `figura.py` | Monta la figura completa |
| `pintura.py` | Materiales por nodos: ceramita, acero pavonado, latón viejo, cuero, tela, piel, quitina, hueso |
| `clips.py` | Las animaciones de cada familia de esqueleto |
| `forjar.py` | Malla optimizada, pesos, UV, mapas horneados desde la versión densa, GLB y `.blend` |

Los emblemas, numerales y galones de cada comando los dibuja `herramientas/calcas.mjs`, que se ejecuta solo al forjar.

### Presupuesto

| Clase | LOD0 | LOD1 | LOD2 |
| --- | --- | --- | --- |
| Ángeles de la Muerte y Marines de Plaga | 50.000 a 70.000 | 15.000 a 22.000 | 4.500 a 7.500 |
| Sus mandos y peana de 40 mm | 70.000 a 98.000 | 21.000 a 31.000 | 6.500 a 10.000 |
| Astartes | 30.000 a 48.000 | 11.000 a 16.500 | 3.600 a 5.800 |
| Mandos Astartes y peana de 40 mm | 44.000 a 70.000 | 15.000 a 23.000 | 4.800 a 7.800 |
| Tropa | hasta 18.000 | hasta 8.000 | hasta 3.200 |
| Capitanes, líderes y peana de 40 mm | 18.000 a 45.000 | 8.000 a 14.000 | 2.500 a 5.000 |
| Grandes | 30.000 a 80.000 | 12.000 a 22.000 | 4.000 a 8.000 |
| Piezas de la nave | 15.000 a 40.000 | 12.000 | 4.500 |

- **Geometría** con Draco. Los tres niveles van en un solo GLB y comparten UV, esqueleto y pesos.
- **El máster** de un Astartes ronda los 600.000 triángulos. No se publica: se guarda con `--blend` o se hornea en los mapas.
- **Tamaño real:** una unidad es una pulgada. Un Intercesor mide 39 mm, un explorador 34 y el Capitán 45, sobre la peana de su ficha. Las figuras de fases anteriores se reducen al 86 % para convivir con ellos.
- **Atlas por piezas:** cada placa lleva su propio patrón, con sus costuras, y se empaqueta sin solapes.
- **Mapas propios de cada Astartes**, en KTX2 con Basis: normales, color (sRGB) y ORM (oclusión, rugosidad y metal, lineal y a la mitad de lado), a 2K en Ultra. En Alto todos van a 1K y en Equilibrado a 512. En Mesa no se descargan y el color sale de los vértices.
- **La librea se tiñe en la web.** Se hornea en gris con sus desconchones y su heráldica, y el tablero le pone el tono del bando. Cada vértice guarda además su material, su oclusión, su desgaste y su grosor; con el grosor, la piel, las alas y las telas finas dejan pasar la luz. Una figura cuesta una sola llamada de dibujo.

### Chequeo de mallas

`validar.py` se ejecuta solo en cada forja. En Ángeles de la Muerte y Marines de Plaga, si algo no pasa, la figura no se exporta. Se puede repetir sobre lo publicado:

```bash
blender -b --factory-startup -P herramientas/blender/validar.py -- angels-of-death plague-marines --informe docs/MALLAS.md
```

El máster tiene que salir sin aristas abiertas, sin geometría no manifold y sin piezas del revés. En la web se quitan las caras enterradas dentro de otra pieza, así que hay bordes abiertos, pero ninguno puede verse: se comprueba lanzando rayos desde toda la esfera. Además, en esos dos comandos nadie puede enseñar piel ni pelo en la cabeza. El último resultado está en [docs/MALLAS.md](docs/MALLAS.md).

### Esqueleto y animación

Hay nueve familias: humano, jinete, cuadrúpedo, garrapato, serpiente, arácnido, bicho, dron flotante y torreta. Los huesos no llevan giro en reposo, así que un mismo clip sirve para todas las figuras de su familia, cada una desde su postura.

Los clips son reposo, apuntar, disparo, recarga, golpe, impacto, caída, celebración de objetivo y marcha. Solo humanos y jinetes recargan. El tablero los lanza desde `src/tablero/animador3d.ts` cuando la jugada ya está resuelta: son solo aspecto y el motor no los espera. En las armas a dos manos, la izquierda sigue al arma por cinemática inversa. Con *movimiento reducido* las figuras no respiran y cada jugada pasa directamente a su resultado.
- **Solo se descargan los dos comandos que juegan.** Los equipos importados usan la figura más parecida de su linaje y oficio.
- Los descodificadores van en `public/descodifica/`, sin depender de otros servidores. Son los de Draco y Basis Universal que distribuye three.js, con licencia Apache 2.0.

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
| El tablero va a tirones | *Ajustes → Gráficos → Mesa* o *Plano*. En *Automático* la app también baja el detalle sola |
| Veo recortes con retrato en vez de miniaturas | *Ajustes → Gráficos → Miniaturas esculpidas*. También salen si una figura no se ha podido descargar |
| No aparece «Ver por sus ojos» | Necesita el tablero 3D (en *Plano* no está) y un agente elegido o activo que siga en la mesa |
| No hay sonido | El navegador exige tocar la página una vez. Comprueba el volumen en *Ajustes* |
| Una batalla no se abre | Si es de una versión posterior, recarga la página. Si se ha apartado, expórtala desde *Batallas* |
| Un equipo importado tiene algo raro | *Revisar datos* dice qué falta y lo compara con el PDF |

## Límites conocidos

- El modo en línea confía en ambos jugadores: los dados se tiran en cada dispositivo y el estado compartido incluye las elecciones secretas, aunque la interfaz no las muestra.
- Las estadísticas se calculan en el servidor a partir de batallas que envía cada cliente: sirven para uno mismo, no para una clasificación pública.
- La IA mide sobre el tablero digital: no puede jugar en una mesa física.
- La visión se calcula sobre la planta del tablero, también en la vista por los ojos de un agente: un enemigo bajo detrás de un contenedor puede no verse en la imagen y ser un blanco válido, y su marca lo dice. Antes de cada tirada puedes corregir cobertura, ofuscación y modificadores.
- Los lanzallamas usan la regla Ráfaga, medida desde el blanco. La franja que se dibuja hasta él es una ayuda visual, no una plantilla de juego.
- En los equipos importados, los ardides y habilidades se muestran como texto y sus efectos se activan a mano.
- Los umbrales de la operación de bajas se calculan como el tamaño inicial del comando rival × grado ÷ 5, redondeado. Contrástalos con tu mazo de misiones.
