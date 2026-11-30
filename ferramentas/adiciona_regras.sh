#!/bin/bash
# Adiciona um bloco de regras (arquivo da pasta regras/ do GitHub) às regras do Firestore JÁ PUBLICADAS,
# sem apagar nada. Roda no Cloud Shell do projeto. Uso: bash adiciona_regras.sh regras-xxx.rules
set -e
P=diario-visitas-controller
ARQ="$1"
T=$(gcloud auth print-access-token)
B=https://firebaserules.googleapis.com/v1/projects/$P
curl -sf "https://raw.githubusercontent.com/CaiamCCampos/Diario_de_visita/main/regras/$ARQ" -o bloco.rules
RS=$(curl -sf -H "Authorization: Bearer $T" $B/releases/cloud.firestore | python3 -c 'import sys,json;print(json.load(sys.stdin)["rulesetName"])')
curl -sf -H "Authorization: Bearer $T" "https://firebaserules.googleapis.com/v1/$RS" | python3 -c 'import sys,json;print(json.load(sys.stdin)["source"]["files"][0]["content"])' > atual.rules
cp atual.rules "backup_regras_$(date +%Y%m%d_%H%M%S).rules"
python3 - <<'PY'
import json,re,sys
s=open('atual.rules').read().rstrip()
b=open('bloco.rules').read().rstrip()
cols=[c for c in re.findall(r'^\s*match\s+/(\w+)/\{', b, re.M) if c!='databases']
for c in cols:
    if re.search(r'^\s*match\s+/'+re.escape(c)+r'/\{', s, re.M):
        print('JA EXISTE: a colecao', c, 'ja esta nas regras publicadas. Nada foi alterado.'); sys.exit(2)
if not cols:
    print('O bloco nao tem nenhuma colecao. Nada foi alterado.'); sys.exit(4)
for f in re.findall(r'\b(\w+)\(\)', b):
    if f in ('logado','ehAdmin','invAtivo','invPerfil') and not re.search(r'function\s+'+f+r'\s*\(', s):
        print('FALTA a funcao', f, 'nas regras publicadas. Nada foi alterado.'); sys.exit(3)
i=s.rfind('}'); i=s.rfind('}',0,i)
nova=s[:i].rstrip()+'\n\n'+b+'\n  }\n}\n'
open('nova.rules','w').write(nova)
json.dump({"source":{"files":[{"name":"firestore.rules","content":nova}]}},open('p.json','w'))
print('Regras atuais:', s.count('\n')+1, 'linhas; novas:', nova.count('\n'), 'linhas')
PY
NRS=$(curl -sf -X POST -H "Authorization: Bearer $T" -H "Content-Type: application/json" $B/rulesets -d @p.json | python3 -c 'import sys,json;print(json.load(sys.stdin)["name"])')
curl -sf -X PATCH -H "Authorization: Bearer $T" -H "Content-Type: application/json" $B/releases/cloud.firestore \
  -d "{\"release\":{\"name\":\"projects/$P/releases/cloud.firestore\",\"rulesetName\":\"$NRS\"}}" > /dev/null
echo "PUBLICADO: $NRS"
