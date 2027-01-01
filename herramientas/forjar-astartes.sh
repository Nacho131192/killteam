#!/bin/bash
# Forja solo los once equipos Astartes, con el kit de astartes.py. Salida: forja/astartes.
#   bash herramientas/forjar-astartes.sh        PROCESOS=5
SALIDA=forja/astartes PROCESOS="${PROCESOS:-5}" bash herramientas/forjar-miniaturas.sh angels-of-death deathwatch phobos-strike-team scout-squad wolf-scouts legion-of-the-damned legionaries murderwing nemesis-claw warpcoven plague-marines
