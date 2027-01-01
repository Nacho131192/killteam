#!/bin/bash
# Forja todas las miniaturas, o solo los equipos que se pidan, repartidas en varios Blender a la vez.
#   bash herramientas/forjar-miniaturas.sh [equipo ...]      BLENDER=ruta PROCESOS=6 SALIDA=forja
set -e
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; N="${PROCESOS:-6}"
mkdir -p "${SALIDA:-forja}"
node herramientas/calcas.mjs
for ((i = 0; i < N; i++)); do "$BLENDER" -b --factory-startup -P herramientas/blender/forjar.py -- "$@" --salida "${SALIDA:-forja}" --lote $i/$N ${SOLO:+--solo $SOLO} 2>&1 | grep --line-buffered -E "^FORJA|^FALLO|chequeo:|Error" || true & done
wait
