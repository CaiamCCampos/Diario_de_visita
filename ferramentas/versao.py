#!/usr/bin/env python3
"""Carimba a versão (?v=) de cada arquivo local usado pelas páginas, pelo conteúdo dele.
Assim o navegador nunca mistura página nova com programa antigo. Rodar antes de publicar:
    python3 ferramentas/versao.py          carimba
    python3 ferramentas/versao.py confere  só confere (sai com erro se faltar carimbar)"""
import hashlib, re, sys
from pathlib import Path
R = Path(__file__).resolve().parents[1]
falta = []
for h in ("index.html", "inventario.html", "simulado.html"):
    t = (R / h).read_text(encoding="utf-8")
    def v(m):
        return f'{m[1]}{m[2]}?v={hashlib.sha256((R / m[2]).read_bytes()).hexdigest()[:10]}"'
    n = re.sub(r'((?:src|href)=")([\w./-]+\.(?:js|css))(?:\?v=\w+)?"', v, t)
    if n != t:
        falta.append(h)
        if sys.argv[1:] != ["confere"]: (R / h).write_text(n, encoding="utf-8")
print(("faltava carimbar: " if falta else "tudo carimbado") + ", ".join(falta))
sys.exit(1 if falta and sys.argv[1:] == ["confere"] else 0)
