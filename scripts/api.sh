#!/bin/sh
# Chama o servidor do painel direto do terminal, sem abrir o Chrome. Devolve um resumo curto em JSON.
#
#   sh scripts/api.sh <ação> ['{"param":"valor"}'] [--full] [--write]
#   sh scripts/api.sh ping
#   sh scripts/api.sh calendar '{"client":"dzap"}'
#   sh scripts/api.sh payout_mark '{"items":[{"key":"wewrapit","row":57}],"date":"2026-12-31"}'   (simulação)
#
# Senha: lida de ~/.rcs-pw (fora do repositório, criado pelo Leo: uma linha com a senha da equipe) ou de $RCS_PW.
# Segurança: cal_update, cal_add e payout_mark vão SEMPRE com dry:true (só simulam), a não ser com --write.
# Ações que gravam e não têm simulação (task_*, tasks_import) e a análise da IA (gasta API) exigem --write.
# --full mostra a resposta inteira; sem ele, listas longas viram só a contagem e os 3 primeiros itens.
cd "$(dirname "$0")/.." || exit 1
ACTION=$1; [ -n "$ACTION" ] || { sed -n '2,13p' "$0"; exit 1; }
shift
PARAMS='{}'; FULL=0; WRITE=0
for a in "$@"; do
  case "$a" in --full) FULL=1 ;; --write) WRITE=1 ;; *) PARAMS=$a ;; esac
done
PW=${RCS_PW:-$(cat ~/.rcs-pw 2>/dev/null)}
[ -n "$PW" ] || { echo "Falta a senha: o Leo cria ~/.rcs-pw com a senha da equipe (uma linha)."; exit 1; }
# Ações de administrador (payout, payout_mark): senha de administrador em ~/.rcs-admin-pw (criada pelo Leo) ou $RCS_APW.
APW=${RCS_APW:-$(cat ~/.rcs-admin-pw 2>/dev/null)}
URL=$(grep -o "https://script.google.com/macros/s/[A-Za-z0-9_-]*/exec" js/api.js | head -1)

case "$ACTION" in
  cal_update|cal_add|cal_insert|cal_move|payout_mark) [ $WRITE = 1 ] || PARAMS=$(printf '%s' "$PARAMS" | jq -c '. + {dry:true}') ;;
  task_add|task_ensure|task_update|task_delete|task_reorder|tasks_import|ai)
    [ $WRITE = 1 ] || { echo "Bloqueado: '$ACTION' grava ou gasta API e não tem simulação. Use --write se for de propósito."; exit 1; } ;;
esac

BODY=$(printf '%s' "$PARAMS" | jq -c --arg a "$ACTION" --arg pw "$PW" --arg apw "$APW" '. + {action:$a, pw:$pw} + (if $apw != "" then {apw:$apw} else {} end)') || { echo "Parâmetros não são JSON válido."; exit 1; }
OUT=$(curl -sL --max-time 300 -H 'Content-Type: text/plain;charset=utf-8' --data-binary "$BODY" "$URL")
printf '%s' "$OUT" | jq -e . >/dev/null 2>&1 || { echo "Resposta não é JSON:"; printf '%s\n' "$OUT" | head -c 600; echo; exit 1; }
if [ $FULL = 1 ]; then printf '%s' "$OUT" | jq .
else printf '%s' "$OUT" | jq -c 'walk(if type == "array" and length > 3 then {count: length, first: .[0:3]}
  elif type == "string" and length > 160 then .[0:160] + "…" else . end)'
fi
