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

Es solo aspecto: el motor no sabe que existe. Cada nivel tiene su presupuesto en `src/tablero/perfiles.ts`, y cada capa (standees, atmósfera, revelado y cámara de cine) se apaga por separado sin rehacer la escena.

| Archivo | Qué hace |
| --- | --- |
| `materiales3d.ts` | Materiales PBR y el envejecido común: cantos, óxido, polvo y hollín |
| `taller3d.ts` | Piezas achaflanadas que se funden en una malla por material |
| `terreno3d.ts` | Escenografía. La huella de cada pieza es la de las reglas |
| `standee3d.ts` | Troquelado del retrato, relieve, acrílico y peana |
| `entorno3d.ts` | Entorno HDR por escenario, nave, mesa, haces, niebla y llamas |
| `revelado.ts` | Oclusión, resplandor, enfoque y etalonaje |
| `src/ui/Figura.tsx` | Figura propia de cuerpo entero para quien no tiene foto |

Reglas de lectura: la orden se distingue por forma y color, nada tapa el número de un objetivo, los bordes de área son nítidos y, visto desde arriba, el standee cede el sitio al medallón.

## De dónde sale

Se estudiaron pantallas públicas y críticas de Warhammer 40,000: Mechanicus, Chaos Gate - Daemonhunters, Rogue Trader, XCOM 2 y Darkest Dungeon II. Se tomaron ideas de estructura, nunca arte ni textos. Lo que más se les reprocha es lo que aquí se evita: paneles que tapan la mesa, datos escondidos tras el cursor, selección dudosa y letra pequeña.

- [Sugerencias de jugadores sobre la interfaz de Chaos Gate](https://steamcommunity.com/app/1611910/discussions/0/3281447372946978062/) y [segunda lista](https://steamcommunity.com/app/1611910/discussions/0/5829358177494698819/)
- [Guía de accesibilidad de Xbox 101, texto](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101) y [102, contraste](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102)
- [Salas con código: estados y mensajes](https://gamineai.com/courses/ship-multiplayer-vertical-slice-unity-2026/lessons/lesson-8-lobby-or-join-code-ux-session-flow-that-reduces-drop-off)

Los fondos se regeneran con `node herramientas/forjar-escenas.mjs`.
