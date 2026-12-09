#!/bin/sh
# Publica tudo numa tacada:  sh scripts/publicar.sh "mensagem do commit" [--deploy]
#  1) mudou css/ ou js/?          aumenta todos os ?v=N do index.html
#  2) mudou apps-script/?         clasp push + clasp deploy na MESMA implantação (a URL não muda)
#     --deploy força o passo 2 mesmo sem mudança (ex.: depois de rodar autorizarLeituraDoDrive)
#  3) commit (o pre-commit confere preços e ?v=) + push para o GitHub Pages
# Manifesto (appsscript.json) mudou com escopo novo: o Leo autoriza no editor antes; aqui o push usa --force.
set -e
cd "$(dirname "$0")/.."
MSG=$1; [ -n "$MSG" ] || { sed -n '2,7p' "$0"; exit 1; }
DEPLOY_ID=AKfycbwoiQpw0B0yMp-wPyxPj2SE9kSrDq8vBDlofYQMuzqsE_baQYhTw4PRslmnORXoehJzAQ
CHANGED=$( { git diff --name-only HEAD; git ls-files --others --exclude-standard; } | sort -u)

if echo "$CHANGED" | grep -qE '^(css|js)/'; then
  V=$(grep -o '?v=[0-9]*' index.html | head -1 | tr -dc 0-9); N=$((V + 1))
  sed -i '' "s/?v=$V\"/?v=$N\"/g" index.html
  echo "cache: ?v=$V -> ?v=$N"
fi

if echo "$CHANGED" | grep -q '^apps-script/' || [ "$2" = "--deploy" ]; then
  if echo "$CHANGED" | grep -q '^apps-script/appsscript.json'; then clasp push --force; else clasp push; fi
  clasp deploy -i "$DEPLOY_ID" -d "$MSG" | tail -1
fi

git add -A index.html form.html client.html css js apps-script scripts dev CLAUDE.md .clasp.json .githooks 2>/dev/null || true
git commit -q -m "$MSG

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -q
git log --oneline -1
