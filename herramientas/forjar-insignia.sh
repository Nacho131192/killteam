#!/bin/bash
# Los dos comandos de la caja, Ángeles de la Muerte y Marines de Plaga, al máximo detalle: forja con chequeo, empaqueta y vuelve a chequear.
#   bash herramientas/forjar-insignia.sh        PROCESOS=4
set -e
SALIDA=forja/insignia PROCESOS="${PROCESOS:-4}" bash herramientas/forjar-miniaturas.sh angels-of-death plague-marines
for i in 0 1 2 3 4 5 6 7; do node herramientas/empaquetar-miniaturas.mjs forja/insignia --todo --lote $i/8 & done; wait
node herramientas/empaquetar-miniaturas.mjs forja/insignia --indice
"${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}" -b --factory-startup -P herramientas/blender/validar.py -- angels-of-death plague-marines --informe docs/MALLAS.md 2>&1 | grep -E "CHEQUEO|figuras|Error"
