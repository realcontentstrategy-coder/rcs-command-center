#!/bin/sh
# Barra preços, valores e mensalidades no painel (regra fixa: a equipe não vê dinheiro).
# Roda sozinho antes de cada commit (.githooks/pre-commit) e pode ser rodado à mão:  sh scripts/checar-precos.sh
cd "$(dirname "$0")/.." || exit 1
FILES=$(ls index.html form.html client.html css/*.css js/*.js dev/*.js 2>/dev/null)
# R$, US$, CA$, $ seguido de número, moedas, palavras de dinheiro. A linha do prompt da IA que PROÍBE valores é permitida.
HITS=$(grep -n -i -E '(R|US|CA|C)\$|\$ ?[0-9]|[0-9] ?(reais|dólares|dolares|cad|usd|brl)\b|\b(preço|preco|price|mensalidade|valor do contrato|valores? (do|de) (contrato|pagamento))\b' $FILES \
  | grep -v -i 'Nunca mencione valores em dinheiro')
if [ -n "$HITS" ]; then
  echo "Bloqueado: possível preço ou valor no painel. Regra: nunca mostrar dinheiro para a equipe."
  echo "$HITS"
  exit 1
fi
echo "checar-precos: ok"
