#!/bin/sh
# Monta a versão de teste e roda celular e computador ao mesmo tempo.
cd "$(dirname "$0")/.." && node build.mjs --teste > /dev/null 2>&1 || exit 1
T=$(mktemp -d)
timeout 100 node testes/verificar.js celular ${1:+"$1"} > "$T/c" 2>&1 & A=$!
timeout 100 node testes/verificar.js computador ${1:+"$1"} > "$T/p" 2>&1 & B=$!
wait $A; RA=$?; wait $B; RB=$?
cat "$T/c" "$T/p"; rm -r "$T"; [ $RA -eq 0 ] && [ $RB -eq 0 ]
