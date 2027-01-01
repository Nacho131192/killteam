#!/bin/bash
# Forja todas las miniaturas, o solo los equipos que se pidan, repartidas en varios Blender a la vez.
#   bash herramientas/forjar-miniaturas.sh [equipo ...]      BLENDER=ruta PROCESOS=7
set -e
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; N="${PROCESOS:-7}"
mkdir -p forja
for ((i = 0; i < N; i++)); do "$BLENDER" -b --factory-startup -P herramientas/blender/forjar.py -- "$@" --lote $i/$N ${SOLO:+--solo $SOLO} 2>&1 | grep -E "^FORJA|^FALLO|Error" || true & done
wait
