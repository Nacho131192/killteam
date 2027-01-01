# Guía de interfaz

Cómo se decide el aspecto de cada pantalla y por qué. Sirve para que lo nuevo encaje con lo que ya hay.

## Principios

1. **Cada menú es un lugar.** `Escena` ([src/ui/escena.tsx](../src/ui/escena.tsx)) pone un fondo dibujado para la app: sala del mando (modos y batalla rápida), armería (equipos y comandos), capilla del vox (en línea), archivo (cuenta, historial, reglas y revisión) y campo de ceniza (final). El cambio de lugar es el único movimiento llamativo.
2. **Siempre en el mismo sitio.** Arriba a la izquierda, la placa dice dónde estás. Abajo a la izquierda se vuelve; abajo a la derecha está la única acción principal, el lingote. Arriba a la derecha, la cuenta y su estado.
3. **Lo que decide se ve sin pasar el ratón.** Heridas, orden, puntos, coste y motivo de cada bloqueo están escritos.
4. **La selección no se confunde.** Lo elegido cambia de fondo, borde y contorno a la vez, no solo de color.
5. **Una luz cálida sobre fondo oscuro.** El color se guarda para bandos y estados.
6. **El resultado se celebra** con su propia pantalla: veredicto, puntos y qué hizo cada agente.

## Medidas

- Texto de 17 px como mínimo en párrafos y de 15 px en etiquetas; «Leer desde lejos» amplía marcador, heridas y botones.
- Contraste de 4,5:1 en texto normal y 3:1 en títulos. Sobre los fondos, la placa lleva degradado y sombra.
- Líneas de 62 a 75 caracteres. Botones de 44 px de alto en los controles principales.
- La gótica es para títulos y nombres. Siglas, códigos y cifras van en la tipografía de cifras: en gótica «IA» no se lee.
- Todo funciona con teclado, a 360 px de ancho y con movimiento reducido.

## La mesa en cada pantalla

El corte está en 1200 px (`src/estado/pantalla.ts` y `partida.css` usan el mismo).

| Pantalla | Reparto |
| --- | --- |
| 1200 px o más | Comandos a los lados, tablero en el centro, acciones debajo |
| Tableta y móvil en vertical | Tablero arriba, acciones en un cajón y pestañas abajo. El cajón se pliega solo al señalar en el tablero |
| Apaisado | Tablero a la izquierda y acciones a la derecha; en móvil, las pestañas pasan a un raíl |

## El tablero 3D

Es solo aspecto: el motor no sabe que existe. Cada nivel tiene su presupuesto en `src/tablero/perfiles.ts`, y cada capa (miniaturas, recortes, atmósfera, revelado, cámara de cine y encuadre de acción) se apaga por separado sin rehacer la escena.

| Archivo | Qué hace |
| --- | --- |
| `materiales3d.ts` | Materiales PBR y el envejecido común: cantos, óxido, polvo y hollín |
| `taller3d.ts` | Piezas achaflanadas que se funden en una malla por material |
| `terreno3d.ts` | Escenografía. La huella de cada pieza es la de las reglas |
| `miniaturas.ts` | Carga las esculturas de Blender, las pinta en un solo material y elige su nivel de detalle |
| `animador3d.ts` | Esqueleto y gestos de las figuras nuevas (de momento, los Astartes): reposo, disparo, recarga, golpe, impacto, caída y celebración |
| `standee3d.ts` | Recorte del retrato, para quien apague las miniaturas, y peanas escénicas |
| `pov3d.ts` | Cámara desde los ojos del agente y marcas sobre cada enemigo |
| `focales3d.ts` | Coloso, reactor, pórtico y grúa que rodean la mesa |
| `entorno3d.ts` | Entorno HDR por escenario, nave, mesa, haces, niebla y llamas |
| `vida3d.ts` | Lo que se mueve fuera del marco: estandartes, incensarios, vapor, ventilador y cráneo mecánico. Nunca entra en el tablero |
| `revelado.ts` | Oclusión, resplandor, enfoque, etalonaje, nitidez y luz en el aire: recorre cada rayo y pregunta al mapa de sombras, así que un muro corta el haz |
| `src/ui/Figura.tsx` | Figura propia de cuerpo entero para quien no tiene foto |

Reglas de lectura: la orden se distingue por forma y color, nada tapa el número de un objetivo, los bordes de área son nítidos y, visto desde arriba, la figura cede el sitio al medallón.

### La vista por los ojos del agente

- **No opina.** Las marcas salen de `src/motor/mirada.ts`, que solo reúne lo que responde el motor. Si la imagen y la regla discrepan, manda la marca y dice el motivo.
- **Lo que tapa, tapa de verdad.** Ningún adorno de un muro o un pilar sale de la huella de la regla, y sus extremos la llenan entera. Lo que no tapa nunca sube de 1,3". Si cambias `terreno3d.ts`, `pruebas/pov.test.ts` lo comprueba.
- **Un botón para entrar y otro para volver**, siempre en el mismo sitio y de 50 px de alto como mínimo. En móvil, los nombres de las marcas se reducen a distancia y estado.
- **Con movimiento reducido** no hay viaje de cámara: se cambia de vista al momento.

## Dados, decisiones y atajos

- **El motor decide y la bandeja lo cuenta.** El valor de cada dado se fija antes de lanzar. `src/ui/fisicaDados.ts` simula la caída y pinta ese valor en la cara que queda arriba; las pruebas lo comprueban con cientos de tiradas.
- **Un toque salta siempre al resultado**, en cualquier momento y sobre toda la bandeja. Hay tirada rápida permanente en los ajustes.
- **Las consecuencias, antes de confirmar.** `src/motor/comparar.ts` simula cada blanco con las cuentas del asalto: daño medio, probabilidad de baja, vida restante y reparto. Usa semilla fija, así que la cifra no baila.
- **Nada depende solo del color.** Críticos, normales y fallos llevan icono, palabra y orden; la cobertura, icono y palabra.
- **La rueda de mando es un atajo, no el único camino.** El dedo tapa parte de un menú radial, así que solo aparece si se pide y todo lo que ofrece está también en el panel.
- **La IA espera a los dados** (`src/estado/tirada.ts`), con un tope por si la pestaña deja de dibujar.

## Fases, confirmar y deshacer

- **Cada cambio de fase se anuncia** con un rótulo que cruza la mesa, dice quién tiene la iniciativa y cómo va el marcador, y no bloquea nada.
- **Solo se confirma lo que cuesta caro.** Terminar con acciones por gastar pide un segundo toque en el mismo botón y dice cuántas quedan; con todo gastado, basta uno.
- **Deshacer dice qué ha deshecho.** En línea no se vuelve a tirar un dado que ya han visto los dos, y un paso atrás nunca pisa una jugada del rival.
- **En una sala, el título de la pestaña avisa** cuando te toca y estás en otra.

## Perfil

La cifra grande contesta a «¿cómo me va?»; lo demás, a «¿por qué?». Victoria, empate y derrota llevan siempre letra o palabra además del color. En móvil la gráfica enseña menos batallas, no letras más pequeñas.

## Ardides y objetos con uso propio

- **Se ofrecen cuando tocan.** Los de un ataque salen dentro de su ventana, en «Puedes usar ahora»; los que responden a algo (una baja, una carga, una retirada) abren una ventana en cuanto ocurre. Nadie tiene que acordarse de ellos ni buscarlos en una lista.
- **La mesa espera.** Mientras alguien decide, lo demás se bloquea y se dice a quién se espera. Contra la IA o en una sala, quien va a tirar no puede adelantarse si el otro aún puede gastar algo.
- **Se elige sobre lo que hay.** Solo aparecen los agentes, enemigos u objetivos que cumplen las condiciones, con su distancia. Si no se puede usar, el botón dice por qué.
- **Acciones gratis.** Se hacen con los mismos botones de siempre, limitados a lo que permite la regla, y se cierran solas. En una tanda se va eligiendo a cada agente hasta pulsar «Terminar».
- **Lo que no resuelve la app** deja un recordatorio en el registro, no se da por hecho.

## De dónde sale

Se estudiaron pantallas públicas y críticas de Warhammer 40,000: Mechanicus, Chaos Gate - Daemonhunters, Rogue Trader, XCOM 2 y Darkest Dungeon II. Se tomaron ideas de estructura, nunca arte ni textos. Lo que más se les reprocha es lo que aquí se evita: paneles que tapan la mesa, datos escondidos tras el cursor, selección dudosa y letra pequeña.

- [Sugerencias de jugadores sobre la interfaz de Chaos Gate](https://steamcommunity.com/app/1611910/discussions/0/3281447372946978062/) y [segunda lista](https://steamcommunity.com/app/1611910/discussions/0/5829358177494698819/)
- [Guía de accesibilidad de Xbox 101, texto](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101) y [102, contraste](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102)
- [Salas con código: estados y mensajes](https://gamineai.com/courses/ship-multiplayer-vertical-slice-unity-2026/lessons/lesson-8-lobby-or-join-code-ux-session-flow-that-reduces-drop-off)

- [Los autores de Into the Breach: sacrificar ideas vistosas por claridad](https://gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time-) y [análisis de XCOM y XCOM 2](https://www.gamedeveloper.com/design/a-deep-dive-into-xcom-and-xcom-2)
- [Jugadores de Baldur's Gate 3 sobre saltar las tiradas](https://steamcommunity.com/app/1086940/discussions/0/3808408963762874297/)
- [Barras de acción y alcance del pulgar](https://ar5iv.labs.arxiv.org/html/2208.08734) y [menús radiales en juegos](https://300mind.studio/blog/radial-menus-in-game-design/)
- [Dados con three.js y física](https://tympanus.net/codrops/2023/01/25/crafting-a-dice-roller-with-three-js-and-cannon-es/)

Los fondos se regeneran con `node herramientas/forjar-escenas.mjs`.
