"""Testes das telas (inventário e diário) no modo local, sem Firebase e sem mexer em dado real.
Uso: XLSX_JS=/caminho/xlsx.full.min.js python3 ferramentas/testes/telas.py   (precisa de playwright e do Chrome)"""
import json, os, re, subprocess, sys, time, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parents[2]
XLSX = os.environ.get("XLSX_JS", "/tmp/wk/node_modules/xlsx/dist/xlsx.full.min.js")
SAIDA = Path(os.environ.get("SAIDA", "/tmp/telas")); SAIDA.mkdir(exist_ok=True)
PORTA = 8177
HOJE = datetime.date.today()
d = lambda n: (HOJE - datetime.timedelta(days=n)).isoformat()
falhas = []
def ok(nome, real, esperado=True):
    bom = real == esperado
    print(("  ok   " if bom else "  ERRO ") + nome + ("" if bom else f" → veio {real!r}, esperado {esperado!r}"))
    if not bom: falhas.append(nome)

cam = lambda n, canal, st="ONLINE", nvr="NVR 1", **o: {"id": f"CFTV-{n:04d}", "tipo": "CÂMERA", "tag": f"CAM {n:02d}", "ip": f"10.0.0.{n}", "pav": "TÉRREO", "nvr": nvr, "canal": str(canal), "status": st, "modelo": "", "fabricante": "", "obs": "", **o}
ITENS = [
    {"id": "CFTV-0001", "tipo": "NVR", "tag": "NVR 1", "ip": "10.0.0.201", "pav": "TÉRREO", "status": "ONLINE", "capacidade": 8, "emUso": 7},   # 7 veio da planilha antiga
    {"id": "CFTV-0002", "tipo": "QUADRO DE DISTRIBUIÇÃO", "tag": "QD A", "ip": "", "pav": "TÉRREO", "status": "ONLINE", "capacidade": 8, "nvr": "NVR 1"},
    {"id": "CFTV-0003", "tipo": "NVR", "tag": "NVR 2", "ip": "10.0.0.202", "pav": "TÉRREO", "status": "ONLINE", "capacidade": 16},
    cam(11, 1, quadro="QD A"), cam(12, 2, quadro="QD A"), cam(13, 3, "OFFLINE", quadro="QD A"), cam(14, 4), cam(15, 5), cam(16, 6),
    cam(17, 7, "VAZIO", quadro="QD A"), cam(18, 8, "VAZIO", ip="10.0.0.11"),
    cam(21, 1, "VAZIO", "NVR 2"), cam(22, 2, "VAZIO", "NVR 2"),
]
pend = lambda id, disp, titulo, criada, **o: {"id": id, "clienteId": "c1", "equipeId": "eq1", "criadaPorId": "local", "criadaPorNome": "Modo local", "criada": criada, "titulo": titulo, "tipoId": "tcam", "sis": "CFTV", "eqId": "", "problema": "", "diag": "", "acoes": [], "solucao": "", "obs": "", "texto": "", "status": "", "aberta": True, "historico": [], "dispId": disp, "dispSis": "CFTV", "dispTag": titulo, **o}
DADOS = {
    "clientes": {c["id"]: c for c in [
        {"id": "c1", "unidade": "Cliente Um", "equipeId": "eq1", "mp": "MP1", "eqs": [{"id": "g1", "tipo": "tcam", "perfil": 0, "nome": "Câmeras (99)", "local": "", "invTipo": "tcam"}], "ultimaVisita": ""},
        {"id": "c2", "unidade": "Cliente Dois", "equipeId": "eq1", "eqs": []},
        {"id": "c3", "unidade": "Arquivado", "equipeId": "eq1", "eqs": [], "arquivado": True}]},
    "equipes": {"eq1": {"id": "eq1", "nome": "Equipe teste"}},
    "config": {"dados": {"ini": "07:00", "fim": "17:00", "hora": "10:00", "inatividade": 30}},
    "catalogo": {"dados": {"id": "dados", "sis": [{"sigla": "CFTV", "nome": "Circuito"}], "tipos": [
        {"id": "tcam", "sis": "CFTV", "nome": "Câmeras", "extra": "", "perfis": [{"nome": "Padrão", "atv": ["Limpeza"]}]},
        {"id": "tnvr", "sis": "CFTV", "nome": "NVR", "extra": "dias", "perfis": [{"nome": "Padrão", "atv": ["HD"]}]}]}},
    "inventarioConfig": {"geral": {"id": "geral", "mapa": {"CFTV|CÂMERA": "tcam", "CFTV|NVR": "tnvr", "SCA|LEITORA": "outro"}, "selecao": {}}},
    "inventario": {"c1__CFTV": {"id": "c1__CFTV", "clienteId": "c1", "equipeId": "eq1", "sistema": "CFTV", "itens": ITENS, "centrais": []}},
    "inventarioAcessos": {"c1__CFTV": {"id": "c1__CFTV", "clienteId": "c1", "equipeId": "eq1", "sistema": "CFTV", "acessos": {i["id"]: {"login": "admin", "senha": "x"} for i in ITENS if i["id"] != "CFTV-0002"}, "centrais": {}}},
    "inventarioMeta": {"c1": {"id": "c1", "clienteId": "c1", "equipeId": "eq1", "versao": 1, "decisoes": {}, "legenda": {"CFTV|SUMIDO": "tipo que não está mais na lista"}, "importAlertas": [], "perfilPadrao": {"tcam": 0},
        "problemas": [{"id": "p1", "nome": "Fibra 01", "causa": "fibra", "status": "aberto", "localId": "CFTV-0002", "localTag": "QD A", "criadoEm": d(5), "criadoPor": "x"}, {"id": "p2", "nome": "Energia", "causa": "alim", "status": "aberto", "localId": "CFTV-0013", "localTag": "CAM 13", "criadoEm": d(5), "criadoPor": "x"}],
        "resumo": {"total": 99, "sistemas": {"CFTV": 99}, "status": {"ONLINE": 99}, "alertas": 0, "senhasPend": 0}}},
    "pendencias": {p["id"]: p for p in [
        pend("a1", "CFTV-0013", "CAM 13", d(10), origem="inventário", causa="fibra", problemaId="p1", problemaNome="Fibra 01", dispStatus="OFFLINE", dispAplicado="CFTV-0013|OFFLINE"),
        pend("a2", "CFTV-0017", "CAM 17", d(3)),                                  # escrita no diário, dispositivo VAZIO
        pend("a3", "", "CAM 1", d(1), dispSis="", dispTag=""),                     # não pode casar com CAM 11, CAM 12…
        pend("a4", "CFTV-0014", "CAM 14", d(40), aberta=False, concluidaEm=d(38)),
        pend("a5", "CFTV-0018", "CAM 18", d(40), aberta=False, desconsiderada=True, desconsideradaEm=d(1), origem="inventário"),
        {**pend("b1", "CFTV-0013", "Outro cliente", d(1)), "clienteId": "c2"},
        {**pend("z1", "", "Do arquivado", d(50), dispSis="", dispTag=""), "clienteId": "c3"}]},
}

def abre(nav, pagina, pref):
    ctx = nav.new_context(viewport={"width": 1300, "height": 900}, accept_downloads=True)
    pg = ctx.new_page()
    pg.erros = []
    pg.on("pageerror", lambda e: pg.erros.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "ERR_" not in m.text and "Failed to load" not in m.text and pg.erros.append(m.text))
    pg.avisos = []
    pg.on("dialog", lambda x: (pg.avisos.append(x.message), x.accept()))
    def rota(r):
        u = r.request.url
        if u.startswith(f"http://localhost:{PORTA}"):
            if u.split("?")[0].endswith("config.js"): return r.fulfill(body="window.FIREBASE_CONFIG={apiKey:'SUA'}", content_type="text/javascript")
            if u.split("?")[0].endswith(".html"):
                t = (RAIZ / u.split("?")[0].rsplit("/", 1)[1]).read_text(encoding="utf-8")
                return r.fulfill(body=re.sub(r' integrity="[^"]+" crossorigin="anonymous"', "", t), content_type="text/html; charset=utf-8")
            return r.continue_()
        if "xlsx" in u and os.path.exists(XLSX): return r.fulfill(path=XLSX, content_type="text/javascript")
        return r.abort()
    ctx.route("**/*", rota)
    pg.add_init_script("if(!sessionStorage.sem){sessionStorage.sem=1;localStorage.clear();const D=%s;Object.entries(D).forEach(([c,o])=>localStorage.setItem(%s+c,JSON.stringify(o)))}" % (json.dumps(DADOS), json.dumps(pref)))
    pg.goto(f"http://localhost:{PORTA}/{pagina}")
    pg.wait_for_timeout(700)
    return pg
bd = lambda pg, pref, col: json.loads(pg.evaluate(f"localStorage.getItem('{pref}{col}')||'{{}}'"))
kpis = lambda pg: {k.query_selector(".r").inner_text().strip().lower(): k.query_selector(".n").inner_text().strip() for k in pg.query_selector_all(".kpi")}

def inventario(nav):
    P = "inv-local:"
    pg = abre(nav, "inventario.html?local=1&c=c1", P)
    inv = lambda: {i["id"]: i for i in bd(pg, P, "inventario")["c1__CFTV"]["itens"]}
    meta = lambda: bd(pg, P, "inventarioMeta")["c1"]
    pends = lambda: bd(pg, P, "pendencias")
    print("Inventário: contagens")
    k = kpis(pg)
    ok("dispositivos sem os VAZIO", k["dispositivos"], "9")
    ok("disponibilidade", k["disponibilidade"], "88,9%")
    ok("senhas a confirmar sem VAZIO", k["senhas a confirmar"], "8")
    ok("lista: 9 de 9 e vazios à parte", "9 de 9 dispositivos · 4 vazio(s)" in pg.inner_text(".aux"))
    al = pg.evaluate("calcAlertas(S.inv,S.meta).map(a=>a.tipo+'|'+a.tag)")
    ok("IP repetido só num canal VAZIO não vira alerta", [a for a in al if a.startswith("IP dup")], [])
    pg.wait_for_timeout(2600)
    r = meta()["resumo"]
    ok("resumo gravado errado é recalculado ao abrir", [r["total"], r["vazios"], r["senhasPend"], r["sistemas"]], [9, 4, 8, {"CFTV": 9}])
    ok("resumo mantém problemas e perfis", [len(meta()["problemas"]), meta()["perfilPadrao"]], [2, {"tcam": 0}])

    print("Inventário: capacidade")
    pg.click('[data-aba="capacidade"]')
    lin = {t.query_selector("td:nth-child(2)").inner_text(): t for t in pg.query_selector_all(".tbl tbody tr")}
    livres = lambda i: lin[i].query_selector("td:nth-child(7)").inner_text().strip()
    ok("NVR 1: 6 em uso (planilha dizia 7; quadro e VAZIO fora)", [pg.evaluate("capInfo(S.inv,'CFTV',S.inv.CFTV.itens[0]).uso"), livres("CFTV-0001")], [6, "2"])
    ok("NVR 2 só com VAZIO: 0 em uso, 16 livres", livres("CFTV-0003"), "16")
    ok("quadro: 3 portas (o VAZIO não conta)", livres("CFTV-0002"), "5")
    k = kpis(pg)
    ok("canais de NVR em uso e livres", [k["canais de nvr em uso"].replace("\n", ""), k["canais livres"]], ["6 de 24", "18"])
    pg.screenshot(path=str(SAIDA / "inv_capacidade.png"))
    pg.fill('input[data-cap="CFTV|CFTV-0002"][data-k="emUso"]', "6"); pg.fill('input[data-cap="CFTV|CFTV-0001"][data-k="emUso"]', "3")
    pg.click('[data-a="salvaCap"]'); pg.wait_for_timeout(300)
    ok("em uso digitado: maior completa, menor é recusado", [inv()["CFTV-0002"].get("emUso"), inv()["CFTV-0002"].get("emUsoVaz"), "emUso" in inv()["CFTV-0001"]], [6, 1, False])
    ok("avisa que ficou com a contagem", "contagem do sistema: NVR 1 (6)" in pg.inner_text("#toast"))
    pg.fill('input[data-cap="CFTV|CFTV-0001"][data-k="capacidade"]', "-4"); pg.click('[data-a="salvaCap"]'); pg.wait_for_timeout(200)
    ok("capacidade negativa é recusada", inv()["CFTV-0001"]["capacidade"], 8)
    pg.evaluate("S.capEd={};render()")

    print("Inventário: câmera vira VAZIO e volta")
    def ficha(i): pg.evaluate(f"ACOES.vaiItem({{dataset:{{id:'{i}'}}}})"); pg.wait_for_timeout(100)
    def status(i, s): ficha(i); pg.select_option("#e_status", s); pg.click('[data-a="salvaItem"]'); pg.wait_for_timeout(300)
    status("CFTV-0011", "VAZIO")
    ok("NVR cai para 5 e quadro digitado cai de 6 para 5", pg.evaluate("[capInfo(S.inv,'CFTV',S.inv.CFTV.itens[0]).uso,capInfo(S.inv,'CFTV',S.inv.CFTV.itens[1]).uso]"), [5, 5])
    ok("resumo acompanha", [meta()["resumo"]["total"], meta()["resumo"]["vazios"]], [8, 5])
    ficha("CFTV-0002"); pg.click('[data-a="salvaItem"]'); pg.wait_for_timeout(200)
    ok("salvar a ficha sem mexer no número mantém o total", pg.evaluate("capInfo(S.inv,'CFTV',S.inv.CFTV.itens[1]).uso"), 5)
    status("CFTV-0011", "ONLINE")
    pg.evaluate("S.guarda=clone(S.inv.CFTV)"); usoQ = "capInfo(S.inv,'CFTV',S.inv.CFTV.itens.find(i=>i.id==='CFTV-0002')).uso"
    uso0 = pg.evaluate(usoQ); ficha("CFTV-0012"); pg.click('[data-a="excluiItem"]'); pg.wait_for_timeout(300)
    ok("câmera excluída sai do total digitado do quadro", pg.evaluate(usoQ), uso0 - 1)
    pg.evaluate("(async()=>{S.inv.CFTV=S.guarda;await salvaSistema('CFTV')})()"); pg.wait_for_timeout(300)
    status("CFTV-0013", "VAZIO")
    ok("pendência do VAZIO é desconsiderada, não concluída", [pends()["a1"]["aberta"], pends()["a1"].get("desconsiderada"), pends()["a1"].get("concluidaEm")], [False, True, None])
    status("CFTV-0013", "OFFLINE")
    ok("voltou a OFFLINE: a mesma pendência reabre", [pends()["a1"]["aberta"], pends()["a1"]["desconsiderada"], len([p for p in pends().values() if p.get("dispId") == "CFTV-0013" and p["clienteId"] == "c1"])], [True, False, 1])

    print("Inventário: pendências e problemas")
    pg.click('[data-aba="pendencias"]')
    k = kpis(pg)
    ok("em aberto = aba = lista (sem a do VAZIO)", [k["em aberto"], pg.inner_text('[data-aba="pendencias"] .chip'), len(pg.query_selector_all(".al.NOK"))], ["2", "2", 2])
    ok("tempo médio", k["tempo médio para concluir"], "2 d")
    ok("CAM 1 no texto não casa com CAM 11", pg.evaluate("pendDisp(S.pend.find(p=>p.id==='a3'))"), [])
    pg.click('[data-a="pSelTodas"]'); ok("marcar todas = as da lista", pg.evaluate("Object.values(S.pSel).filter(Boolean).length"), 2)
    pg.evaluate("S.pSel={};render()")
    pg.click('[data-a="pendVazio"]'); pg.wait_for_timeout(300)
    ok("pendência escrita no diário para VAZIO: guardada como desconsiderada", [pends()["a2"]["aberta"], pends()["a2"]["desconsiderada"]], [False, True])
    status("CFTV-0017", "ONLINE")
    ok("dispositivo deixou de ser VAZIO: a do diário volta", [pends()["a2"]["aberta"], pends()["a2"]["desconsiderada"], pends()["a2"]["dispStatus"]], [True, False, "ONLINE"])
    pg.evaluate("""(async()=>{const b={clienteId:'c1',equipeId:'eq1',criadaPorId:'x',aberta:true,dispId:'CFTV-0015',dispSis:'CFTV',dispTag:'CAM 15',titulo:'CAM 15',tipoId:'',historico:[{ts:1}]};
      await DB.set('pendencias','d1',{...b,id:'d1',criada:'2026-12-01',origem:'inventário',problema:'Dispositivo OFFLINE no inventário (NVR 1 canal 5)',acoes:[],diag:'',causa:'defeito'});
      await DB.set('pendencias','d2',{...b,id:'d2',criada:'2026-12-20',problema:'Sem imagem',acoes:['Teste'],diag:'antena',causa:'radio'})})()"""); pg.wait_for_timeout(300)
    pg.click('[data-aba="pendencias"]'); pg.wait_for_timeout(200)
    k = kpis(pg)
    ok("repetida: 4 pendências em 3 dispositivos (a sem dispositivo à parte)", [k["em aberto"], k["dispositivos com pendência"], "Pendências para arrumar" in pg.inner_text(".aux")], ["5", "3", True])
    pg.click('[data-a="arrumaPend"]'); pg.wait_for_timeout(500)
    p_ = pends()
    ok("arrumar: fica a escrita pelo técnico, sai a automática", ["d1" in p_, p_["d2"]["causa"], p_["d2"]["diag"], p_["d2"]["criada"], p_["d2"]["aberta"]], [False, "radio", "antena", "2026-12-01", True])
    pg.evaluate("DB.del('pendencias','d2')"); pg.wait_for_timeout(200)
    pg.click('[data-aba="problemas"]')
    ok("dispositivo em dois problemas conta uma vez", kpis(pg)["dispositivos afetados"], "2")  # QD A e CAM 13
    pg.click('[data-a="probEdita"][data-id="p1"]'); pg.select_option("#np_status", "resolvido"); pg.click('[data-a="probSalva"]'); pg.wait_for_timeout(500)
    p1 = [x for x in meta()["problemas"] if x["id"] == "p1"][0]
    ok("resolver pelo formulário devolve os dispositivos", [p1["status"], inv()["CFTV-0013"]["status"], pends()["a1"]["dispStatus"], pends()["a1"]["aberta"]], ["resolvido", "ONLINE", "ONLINE", True])
    pg.evaluate("ACOES.probStatus({dataset:{id:'p1',s:'aberto'}})"); pg.wait_for_timeout(200)
    ok("reabrir limpa quem resolveu", [k_ in [x for x in meta()["problemas"] if x["id"] == "p1"][0] for k_ in ("resolvidoEm", "resolvidoPor")], [False, False])

    print("Inventário: ligações, códigos, legenda, alertas")
    ficha("CFTV-0001"); pg.fill("#e_tag", "NVR PORTARIA"); pg.click('[data-a="salvaItem"]'); pg.wait_for_timeout(300)
    ok("TAG do NVR trocada: câmeras acompanham", [inv()["CFTV-0014"]["nvr"], pg.evaluate("capInfo(S.inv,'CFTV',S.inv.CFTV.itens[0]).uso")], ["NVR PORTARIA", 7])
    ficha("CFTV-0002"); pg.fill("#e_tag", "QD B"); pg.click('[data-a="salvaItem"]'); pg.wait_for_timeout(300)
    ok("TAG do quadro trocada: dispositivos acompanham", inv()["CFTV-0012"]["quadro"], "QD B")
    ficha("CFTV-0022"); pg.click('[data-a="excluiItem"]'); pg.wait_for_timeout(300)
    pg.click('[data-a="novoItem"]'); pg.fill("#n_tipo", "câmera"); pg.fill("#n_tag", "CAM NOVA"); pg.fill("#n_nvr", "NVR 9"); pg.fill("#n_canal", "1"); pg.click('[data-a="novoSalva"]'); pg.wait_for_timeout(300)
    ok("código excluído não volta em outro dispositivo", "CFTV-0023" in inv() and "CFTV-0022" not in inv())
    ok("câmera com NVR que não existe vira alerta", "NVR não cadastrado|NVR 9" in pg.evaluate("calcAlertas(S.inv,S.meta).map(a=>a.tipo+'|'+a.tag)"))
    pg.click('[data-aba="legenda"]'); pg.fill('[data-leg="CFTV|CÂMERA"]', "Câmera IP"); pg.click('[data-a="salvaLeg"]'); pg.wait_for_timeout(200)
    ok("legenda de tipo fora da tela continua", meta()["legenda"], {"CFTV|SUMIDO": "tipo que não está mais na lista", "CFTV|CÂMERA": "Câmera IP"})
    pg.click('[data-aba="alertas"]')
    b = pg.query_selector('[data-a="salvaAl"][data-chave="NVR não cadastrado|CFTV|N9"]'); i = b.get_attribute("data-i")
    pg.select_option(f'.sitsel[data-i="{i}"]', "OK"); b.click(); pg.wait_for_timeout(200)
    ok("alerta salvo pela chave certa", list(meta()["decisoes"]), ["NVR não cadastrado|CFTV|N9"])
    pg.click('[data-aba="catalogo"]'); pg.wait_for_timeout(100); pg.click('[data-a="salvaCat"]'); pg.wait_for_timeout(200)
    ok("salvar o catálogo não apaga ligação de outro sistema", bd(pg, P, "inventarioConfig")["geral"]["mapa"].get("SCA|LEITORA"), "outro")

    print("Inventário: planilha exportada e importada de volta")
    pg.click('[data-aba="CFTV"]')
    with pg.expect_download() as dl: pg.click('[data-a="exporta"]')
    arq = SAIDA / "exportada.xlsx"; dl.value.save_as(arq)
    antes = pg.evaluate("JSON.stringify([resumo(S.inv,S.meta,S.aces),S.inv.CFTV.itens.map(i=>[i.id,(capInfo(S.inv,'CFTV',i)||{}).uso])])")
    confere_planilha(arq, json.loads(antes))
    pg.evaluate("ACOES.impCli({dataset:{id:'c1'}})"); pg.set_input_files("#impArq", str(arq)); pg.wait_for_timeout(900)
    pg.check('input[name="impModo"][value="substituir"]'); pg.wait_for_timeout(200); pg.click('[data-a="impSalva"]'); pg.wait_for_timeout(1200)
    m = meta()
    ok("reimportar mantém problemas, perfis e legenda", [len(m["problemas"]), m["perfilPadrao"], m["legenda"].get("CFTV|CÂMERA"), m["versao"]], [2, {"tcam": 0}, "Câmera IP", 2])
    depois = json.loads(pg.evaluate("JSON.stringify([resumo(S.inv,S.meta,S.aces),S.inv.CFTV.itens.map(i=>[i.id,(capInfo(S.inv,'CFTV',i)||{}).uso])])"))
    a = json.loads(antes)
    ok("exportar e importar não muda nenhuma conta", [depois[0]["total"], depois[0]["vazios"], depois[0]["senhasPend"], sorted(depois[1])], [a[0]["total"], a[0]["vazios"], a[0]["senhasPend"], sorted(a[1])])
    ok("em uso não congela depois de importar", [i.get("emUso") for i in inv().values() if i["tipo"] == "NVR"], [None, None])
    ok("sem erro de JavaScript", pg.erros, [])

def confere_planilha(arq, antes):
    import openpyxl
    r = antes[0]
    wb = openpyxl.load_workbook(arq)
    v = lambda c: (c.value.get("result") if isinstance(c.value, dict) else c.value)
    out = subprocess.run(["soffice", "--headless", "--convert-to", "xlsx:Calc MS Excel 2007 XML", "--outdir", str(SAIDA / "calc"), str(arq)], capture_output=True, text=True)
    calc = openpyxl.load_workbook(SAIDA / "calc" / arq.name, data_only=True)
    salvo = openpyxl.load_workbook(arq, data_only=True)
    P, S = calc["Painel"], salvo["Painel"]
    rot = {P.cell(12, c).value: (P.cell(13, c).value, S.cell(13, c).value) for c in range(1, 17, 2)}
    ok("painel: dispositivos (fórmula = valor gravado = sistema)", rot["Dispositivos"], (r["total"], r["total"]))
    dif = {k: x for k, x in rot.items() if str(x[0]) != str(x[1]) and not (isinstance(x[0], (int, float)) and isinstance(x[1], (int, float)) and abs(x[0] - x[1]) < 1e-9)}
    ok("painel: todas as fórmulas batem com o valor gravado", dif, {})
    erros = [(ws.title, c.coordinate, c.value) for ws in calc for l in ws.iter_rows() for c in l if isinstance(c.value, str) and c.value.startswith("#")]
    ok("nenhuma célula com erro", erros, [])
    difs = [(ws.title, c.coordinate, c.value, calc[ws.title][c.coordinate].value) for ws in salvo for l in ws.iter_rows() for c in l if isinstance(c.value, (int, float)) and not isinstance(c.value, bool) and isinstance(calc[ws.title][c.coordinate].value, (int, float)) and abs(c.value - calc[ws.title][c.coordinate].value) > 1e-9]
    ok("todas as abas: fórmula recalculada = valor gravado", difs, [])
    pav = calc["Pavimentos"]; tot = sum(pav.cell(i, pav.max_column).value or 0 for i in range(8, pav.max_row + 1))
    ok("aba Pavimentos soma o total sem VAZIO", tot, r["total"])
    cat = calc["Catálogo"]; ok("aba Catálogo soma o total sem VAZIO", sum(cat.cell(i, 7).value or 0 for i in range(4, cat.max_row + 1)), r["total"])

def diario(nav):
    P = "diario2:"
    pg = abre(nav, "index.html", P)
    pends = lambda: bd(pg, P, "pendencias")
    print("Diário: Início e cliente")
    t = pg.inner_text(".painel")
    ok("pendência de cliente arquivado não aparece no Início", "Do arquivado" not in t and "Arquivado" not in t)
    ok("minhas pendências", pg.inner_text('.atalhos .b:has-text("Minhas pendências") .n'), "4")
    ok("aberta ontem = 1 dia", pg.evaluate("[idadeD('%s'),idadeTxt('%s')]" % (d(1), d(1))), [1, "aberta há 1 dia"])
    pg.evaluate("openCli('c1','pendencias')"); pg.wait_for_timeout(500)
    ok("a desconsiderada fica fora das abas", re.findall(r"(Pendências|Concluídas) \((\d+)\)", pg.inner_text(".tabs")), [("Pendências", "3"), ("Concluídas", "1")])
    print("Diário: gravação sem voltar atrás o que mudou fora")
    pg.evaluate("""(()=>{const k='diario2:pendencias',o=JSON.parse(localStorage[k]);o.a1.causa='cabo';o.a1.problemaNome='Mudou no inventário';o.a1.historico=[{ts:5,status:'Atualizada',por:'inventário'}];localStorage[k]=JSON.stringify(o)})()""")
    i = pg.evaluate("S.pc.findIndex(p=>p.id==='a1')")
    pg.evaluate(f"S.pc[{i}].diag='cabo solto';afterChange('pc.{i}.diag');flushAll()"); pg.wait_for_timeout(300)
    a1 = pends()["a1"]
    ok("grava só o diagnóstico e soma o histórico", [a1["diag"], a1["causa"], a1["problemaNome"], [h["ts"] for h in a1["historico"]][:1], len(a1["historico"])], ["cabo solto", "cabo", "Mudou no inventário", [5], 2])
    pg.evaluate(f"A.pcClose({{dataset:{{i:{i}}}}})"); pg.wait_for_timeout(400)
    a1 = pends()["a1"]; inv = lambda: {x["id"]: x for x in bd(pg, P, "inventario")["c1__CFTV"]["itens"]}
    ok("concluir: pergunta e devolve para ONLINE no inventário", [a1["aberta"], a1["concluidaEm"], inv()["CFTV-0013"]["status"]], [False, HOJE.isoformat(), "ONLINE"])
    m = bd(pg, P, "inventarioMeta")["c1"]["resumo"]["status"]
    ok("resumo do inventário acompanha", m.get("ONLINE"), 100)
    pg.evaluate("S.pc.push&&A.pcAdd()"); pg.wait_for_timeout(200)
    ok("pendência nova é criada", len(pends()), 8)
    print("Diário: visita")
    pg.evaluate("newVisit('c1','preventiva')"); pg.wait_for_timeout(500)
    ok("visita começa com as pendências em aberto", pg.evaluate("S.visit.pend.map(p=>p.id).sort()")[:2], ["a2", "a3"])
    pg.evaluate("S.visit.sis.CFTV=true;render()"); pg.wait_for_timeout(200)
    ok("grupo mostra a quantidade atual (não a antiga, 99)", "Câmeras (6)" in pg.inner_text(".painel"))
    # com a visita aberta: a2 é desconsiderada (VAZIO) e a3 é concluída por outra pessoa
    pg.evaluate("""(()=>{const k='diario2:pendencias',o=JSON.parse(localStorage[k]);Object.assign(o.a2,{aberta:false,desconsiderada:true});Object.assign(o.a3,{aberta:false,concluidaEm:'2026-12-01',concluidaPorNome:'Outro',historico:[{ts:1,status:'Concluída',por:'Outro'}]});localStorage[k]=JSON.stringify(o)})()""")
    pg.evaluate("S.visit.ver.g1={sel:['CFTV-0011','CFTV-0017']};S.visit.ini='22:00';S.visit.fim='01:30'")
    pg.on("download", lambda x: x.save_as(SAIDA / "visita.docx"))
    pg.evaluate("encerrar()"); pg.wait_for_timeout(2500)
    ps = pends(); v = list(bd(pg, P, "visitas").values())[0]
    ok("não reabre a que outra pessoa concluiu", [ps["a3"]["aberta"], ps["a3"]["concluidaPorNome"]], [False, "Outro"])
    ok("a desconsiderada não volta e as duas saem do relatório", [ps["a2"]["aberta"], [p["id"] for p in v["snap"]["pend"] if p["id"] in ("a2", "a3")]], [False, []])
    f = v["snap"]["sistemas"][0]["feitos"][0]
    ok("relatório: dispositivo VAZIO marcado antes não entra", [f["nome"], f["disp"]], ["Câmeras (1 de 6)", ["CAM 11"]])
    import docx
    dx = docx.Document(SAIDA / "visita.docx"); tx = " ".join(c.text for t_ in dx.tables for l in t_.rows for c in l.cells)
    ok("Word: visita que passa da meia-noite", "Minutos): 03:30" in tx)
    print("Diário: pendência não se perde nem se repete")
    pg.evaluate("newVisit('c1','corretiva')"); pg.wait_for_timeout(500)
    item = "titulo:'CAM 15',problema:'Sem imagem',diag:'antena com falha',acoes:['Teste de cabo'],causa:'radio',resolvido:false,dispId:'CFTV-0015',dispSis:'CFTV',dispTag:'CAM 15',dispStatus:'OFFLINE'"
    pg.evaluate("Object.assign(S.visit.itens[0],{%s});window._at=DB.atualiza;DB.atualiza=()=>new Promise(()=>{});1" % item)  # rede ruim: o inventário nunca responde
    pg.evaluate("encerrar()"); pg.wait_for_timeout(1500)
    do15 = lambda: [p for p in pends().values() if p.get("dispId") == "CFTV-0015" and p["aberta"]]
    ok("rede ruim: a pendência é gravada mesmo sem o inventário responder", [(p["diag"], p["dispAplicado"]) for p in do15()], [("antena com falha", "?")])
    ok("e o dispositivo ainda não mudou no inventário", inv()["CFTV-0015"]["status"], "ONLINE")
    pid = do15()[0]["id"]
    pg.reload(); pg.wait_for_timeout(6500)
    ok("ao abrir de novo, a situação chega ao inventário sozinha", [inv()["CFTV-0015"]["status"], pends()[pid]["dispAplicado"]], ["OFFLINE", "CFTV-0015|OFFLINE"])
    # caso Ecolab: a visita guarda o número da pendência, a pendência não existe mais e o inventário abriu a automática
    pg.evaluate("""(async()=>{await DB.del('pendencias','%s');await DB.set('pendencias','au',{id:'au',clienteId:'c1',equipeId:'eq1',criadaPorId:S.user.uid,aberta:true,origem:'inventário',criada:'2026-12-02',titulo:'CAM 15',problema:'Dispositivo OFFLINE no inventário',acoes:[],diag:'',causa:'defeito',problemaId:'p1',problemaNome:'Fibra 01',dispId:'CFTV-0015',dispSis:'CFTV',dispTag:'CAM 15',dispStatus:'OFFLINE',dispAplicado:'CFTV-0015|OFFLINE',historico:[]});
      const vs=await DB.list('visitas');const v=vs.find(x=>x.tipo==='corretiva');await openVisit(v.id)})()""" % pid); pg.wait_for_timeout(700)
    pg.evaluate("encerrar()"); pg.wait_for_timeout(1500)
    ok("visita encerrada de novo não repete: entra na que o inventário abriu", [(p["id"], p["diag"], p["causa"], p["problemaNome"], p["criada"]) for p in do15()], [("au", "antena com falha", "radio", "Fibra 01", "2026-12-02")])
    pg.evaluate("DB.muda('pendencias','au',{solucao:'Trocar antena'})"); pg.wait_for_timeout(200)
    pg.evaluate("encerrar()"); pg.wait_for_timeout(1500)
    ok("encerrar outra vez não desfaz o que foi escrito na pendência depois", [(p["solucao"], p["diag"]) for p in do15()], [("Trocar antena", "antena com falha")])
    pg.evaluate("DB.muda('pendencias','au',{aberta:false,concluidaEm:'2026-12-20',historico:[{ts:9,status:'Concluída',por:'Outro'}]})"); pg.wait_for_timeout(200)
    pg.evaluate("encerrar()"); pg.wait_for_timeout(1500)
    ok("nem reabre a que outra pessoa concluiu", [do15(), pends()["au"]["concluidaEm"]], [[], "2026-12-20"])
    # já existe uma escrita: o atendimento novo só acrescenta
    pg.evaluate("DB.set('pendencias','es',{id:'es',clienteId:'c1',equipeId:'eq1',criadaPorId:'outro',aberta:true,criada:'2026-12-03',titulo:'CAM 16',problema:'Imagem tremida',acoes:['Reaperto'],diag:'suporte solto',causa:'conector',dispId:'CFTV-0016',dispSis:'CFTV',dispTag:'CAM 16',historico:[]})"); pg.wait_for_timeout(200)
    pg.evaluate("newVisit('c1','corretiva')"); pg.wait_for_timeout(500)
    pg.evaluate("Object.assign(S.visit.itens[0],{%s})" % item.replace("CAM 15", "CAM 16").replace("CFTV-0015", "CFTV-0016").replace("dispStatus:'OFFLINE'", "dispStatus:''")); pg.evaluate("encerrar()"); pg.wait_for_timeout(1500)
    es = [p for p in pends().values() if p.get("dispId") == "CFTV-0016" and p["aberta"]]
    ok("dispositivo com pendência escrita: soma o atendimento, não troca nem repete", [(p["id"], p["diag"], p["acoes"], "antena com falha" in p.get("obs", "")) for p in es], [("es", "suporte solto", ["Reaperto", "Teste de cabo"], True)])
    print("Diário: inventário e problema novo")
    pg.evaluate("openCli('c1','equip')"); pg.wait_for_timeout(500)
    ok("puxar do inventário não conta VAZIO", pg.evaluate("(()=>{const P=planoPuxa(S.cli);return [P.total,P.muda.map(m=>m[1].nome)]})()"), [8, ["Câmeras (6)"]])
    pg.evaluate("criaProblema(S.cli,'Rack sem energia','alim')"); pg.wait_for_timeout(200)
    ok("problema criado pelo diário não apaga os outros", [x["nome"] for x in bd(pg, P, "inventarioMeta")["c1"]["problemas"]], ["Fibra 01", "Energia", "Rack sem energia"])
    for tela in ["clientes", "catalogo", "relatorios", "usuarios", "simulados", "config", "concluidas"]:
        pg.evaluate(f"go('{tela}')"); pg.wait_for_timeout(250)
        ok(f"tela {tela} abre", len(pg.inner_text(".painel")) > 20)
    ok("sem erro de JavaScript", pg.erros, [])

def simulado(nav):
    P = "diario2:"
    pg = abre(nav, "simulado.html?c=c1", P)
    print("Simulado")
    pg.evaluate("A.sdZero()"); pg.wait_for_timeout(2500)
    ok("começa do zero com o documento padrão", pg.evaluate("!!(S.sd&&S.sdB&&S.sdB.info.padrao)"))
    pg.evaluate("""(()=>{const e=S.sd;e.ev.nc.push(['10:00','TROUBLE','1','1','1','DF 1','Hall']);e.ev.nctx.push(['Sirenes','sem som','g1']);e.ev.intx.push(['Elevadores','não desceu','i1']);
      e.med.alim.length=e.ant.alim.length=e.lab.alim.length=0;e.med.lacos.length=e.ant.lacos.length=e.lab.lacos.length=0;e.med.sirenes.length=e.ant.sirenes.length=e.lab.sirenes.length=0;
      ['24,1','','-'].forEach((v,i)=>{e.lab.alim.push(['Fonte '+i,'','','']);e.ant.alim.push(['OK','24','1']);e.med.alim.push(v==='-'?['-','-','-']:['OK',v,''])});render()})()""")
    pg.wait_for_timeout(200)
    ok("não conformidades: menu e seção com a mesma conta", pg.evaluate("[sdProg().snc[1],sdResumo('nc')[1]]"), ["3", "3"])
    ok("medições: traço não conta, vazio falta", pg.evaluate("[sdProg().smed[1],sdResumo('alim')[1].split(' ')[0]]"), ["1/2", "1/2"])
    ok("Pressurização vazia não cobra foto", pg.evaluate("sdProg().spress[1]"), "")
    fotos0 = pg.evaluate("(()=>{S.sd.fotos.am_acion=[];return JSON.stringify(S.sd.fotos)})()")
    pg.evaluate("go('spress')"); pg.wait_for_timeout(200)
    pg.click('[data-a="sdAdd"][data-k="press"]'); pg.wait_for_timeout(200)
    ok("Pressurização: adiciona item no documento padrão", [pg.evaluate("S.sd.ev.press.length"), pg.evaluate("sdProg().spress[1]")], [1, "sem foto"])
    pg.fill('[data-p="sd.ev.press.0.5"]', "PAINEL PRESS TERREO"); pg.fill('[data-p="sd.ev.press.0.6"]', "Casa de maquinas")
    img = str(RAIZ / "logo.png")
    pg.locator('.sddev input[type=file][data-sdfoto="press"]').first.set_input_files(img); pg.wait_for_timeout(900)
    pg.locator('.sdfotos input[type=file][data-sdfoto="press"]').first.set_input_files(img); pg.wait_for_timeout(900)
    ok("foto do item e foto geral", pg.evaluate("[S.sd.fotos.press.map(f=>f.dev),sdProg().spress]"), [["0", ""], ["ok", "2 foto(s)"]])
    # ensaio aberto antes da correção (sem a lista): recarregar abre com tudo e com a lista disponível
    pg.evaluate("(async()=>{const d=await DB.get('sdaiEnsaios',S.sd.id);const j=JSON.parse(d.json);window._f=JSON.stringify(j.fotos)})()"); pg.wait_for_timeout(1500)
    antes = pg.evaluate("JSON.stringify([Object.entries(S.sd.fotos).filter(x=>x[1].length).map(([k,l])=>[k,l.map(f=>[f.id,f.w,f.h,f.med,f.dev,f.hora])]),S.sd.ev.press])")
    pg.reload(); pg.wait_for_timeout(2500)
    ok("recarregar não perde item nem foto", pg.evaluate("JSON.stringify([Object.entries(S.sd.fotos).filter(x=>x[1].length).map(([k,l])=>[k,l.map(f=>[f.id,f.w,f.h,f.med,f.dev,f.hora])]),S.sd.ev.press])"), antes)
    ok("ensaio antigo, gravado sem a lista, abre igual", pg.evaluate("(()=>{const d=sdDoc(S.sd);const j=JSON.parse(d.json);delete j.ev.press;const e=sdDeDoc({...d,json:JSON.stringify(j)});return [e.ev.press.length,JSON.stringify(e.fotos)===JSON.stringify(S.sd.fotos)]})()"), [0, True])
    for v in ["sini", "smed", "spont", "schk", "spress", "sac", "snc"]:
        pg.evaluate(f"go('{v}')"); pg.wait_for_timeout(120)
        ok(f"aba {v} abre", len(pg.inner_text("#app")) > 100)
    baixou = []
    pg.on("download", lambda x: (x.save_as(SAIDA / "simulado.docx"), baixou.append(1)))
    pg.evaluate("sdWord(false)"); pg.wait_for_timeout(5000)
    import docx
    ok("gera o Word", bool(baixou) and len(docx.Document(SAIDA / "simulado.docx").tables) > 3)
    corpo = docx.Document(SAIDA / "simulado.docx").element.body
    txt = " ".join(x.text or "" for x in corpo.iter("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t"))
    ok("Word: item, apêndice e fotos da pressurização", ["PAINEL PRESS TERREO" in txt, "APÊNDICE H – Pressurização" in txt, "[[F:" in txt, txt.count("Casa de maquinas") >= 1, len(list(corpo.iter("{http://schemas.openxmlformats.org/drawingml/2006/picture}pic"))) >= 2], [True, True, False, True, True])
    ok("sem erro de JavaScript", pg.erros, [])
    word_anterior(nav, SAIDA / "simulado.docx")

# Word anterior com defeitos que já apareceram em relatório de verdade: endereço de exemplo na capa, "Técnicos :" no rodapé, "Sr." antes do nome
# e pressurização só com foto (sem tabela)
def word_anterior(nav, arq):
    import docx, copy, base64
    W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    dx = docx.Document(arq)
    def poe(raiz, de, para):
        for p in raiz.iter(W + "p"):
            ts = list(p.iter(W + "t")); t = "".join(x.text or "" for x in ts)
            if de not in t or any(x is not p for x in p.iter(W + "p")): continue
            for x in ts[1:]: x.text = ""
            if t.index(de) and next(p.iter(W + "br"), None) is not None: ts[0].text = t[:t.index(de)]; ts[-1].text = t[t.index(de):].replace(de, para)  # nome e endereço no mesmo parágrafo, com quebra de linha
            else: ts[0].text = t.replace(de, para)
    b = dx.element.body
    poe(b, "Endereço:  [ENDEREÇO]", "Endereço: Av. Xxx Teste Xxx, 10001 - Jardim Teste"); poe(b, "[ENDEREÇO]", "Rua Certa, 123 - Centro - São Paulo")
    poe(b, "de [responsável pelo empreendimento]", "do Sr. Fulano de Tal")
    for sec in dx.sections:
        for h in (sec.header, sec.first_page_header, sec.even_page_header): poe(h._element, "[ENDEREÇO]", "Rua Certa, 123 - Centro - São Paulo - SP")
        for f in (sec.footer, sec.first_page_footer, sec.even_page_footer):
            for tr in f._element.iter(W + "tr"):
                cs = tr.findall(W + "tc"); tx = lambda c: "".join(x.text or "" for x in c.iter(W + "t"))
                if len(cs) == 3 and re.match(r"^MP ?\d|^MP1$|^MP000000$", tx(cs[0]).strip()):
                    ps = cs[1].findall(W + "p"); ts = [list(p.iter(W + "t")) for p in ps]
                    for p in ps[1:]: cs[1].remove(p)
                    t0 = next((t for t in ts if t), None)
                    if t0: t0[0].text = "Técnicos :"; [setattr(x, "text", "") for x in t0[1:]]
                    n = copy.deepcopy(ps[0]); nt = list(n.iter(W + "t")); nt and setattr(nt[0], "text", "Beltrano"); cs[1].append(n)
                    list(cs[0].iter(W + "t"))[0].text = "MP000123"; [setattr(x, "text", "") for x in list(cs[0].iter(W + "t"))[1:]]
    for t in list(b.iter(W + "tbl")):
        if "Acionador" in "".join(x.text or "" for x in t.find(W + "tr").iter(W + "t")): t.getparent().remove(t)
    leg = [p for p in b.iter(W + "p") if re.match(r"^Figura", "".join(x.text or "" for x in p.iter(W + "t")).strip()) and "PRESS" in "".join(x.text or "" for x in p.iter(W + "t")).upper()]
    for p in leg: ts = list(p.iter(W + "t")); ts[0].text = "Figura 9 Painel Pressurização central 1°SS 30/09/2026"; [setattr(x, "text", "") for x in ts[1:]]
    novo = SAIDA / "anterior.docx"; dx.save(novo)
    pg = abre(nav, "simulado.html?c=c2", "diario2:"); print("Simulado a partir do Word anterior")
    pg.evaluate("(b)=>{simGoFile=new File([deB64(b)],'anterior.docx');S.simGo.mp='MP000123';S.simGo.data='2030-01-15';A.sdAnexa();1}", base64.b64encode(novo.read_bytes()).decode()); pg.wait_for_timeout(7000)
    ok("endereço de exemplo na capa: usa o do cabeçalho e avisa", pg.evaluate("[S.sd&&S.sd.cli.endereco,/capa tinha outro/.test(S.sdB.info.doc.endAviso)]"), ["Rua Certa, 123 - Centro - São Paulo - SP", True])
    ok("técnicos sem o rótulo do rodapé", pg.evaluate("S.sd.exec"), ["Beltrano"])
    ok("responsável do cliente com o nome inteiro", pg.evaluate("S.sd.respCliente"), "Sr. Fulano de Tal")
    ok("pressurização só com foto no Word anterior vem como item para testar", pg.evaluate("[S.sd.ev.press,sdProg().spress]"), [[["", "", "", "", "", "Painel Pressurização central", "1°SS"]], ["warn", "sem foto"]])
    pg.evaluate("S.sd.ev.press=[];S.sd.cli.endereco='Av. Xxx Teste, 1';render()")
    ok("sem pressurização ou com endereço de teste: avisa antes de gerar", pg.evaluate("[sdFaltas().some(x=>/PRESSURIZAÇÃO vazia/.test(x)),sdFaltas().some(x=>/endereço do cliente/.test(x)),sdProg().spress[1]]"), [True, True, "preencher"])
    ok("pergunta do checklist com uma palavra a mais ainda casa", pg.evaluate("[sdParecido('Houve alguma alteração no SDAI (se houve, detalhar o que houve no capítulo 7).','Houve alguma alteração no SDAI (se houve, detalhar o que no capítulo 7).'),sdParecido('Houve alguma alteração no SDAI (se houve, detalhar o que no capítulo 7).','Houve alguma alteração do ambiente protegido (se houve, detalhar o que no capítulo 6).')]"), [True, False])
    ok("sem erro de JavaScript (Word anterior)", pg.erros, []); pg.context.close()

# nada passa da largura da tela e todo texto tem contraste para ler (as duas coisas em celular, tablet e computador)
MEDE = """() => {
  const rola = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX) && p.tagName !== 'BODY' && p.tagName !== 'HTML') return true; return false; };
  const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && +c.opacity > 0.9; };
  const cor = (s) => { const m = (s.match(/[\\d.]+/g) || []).map(Number); return m.length < 4 ? [...m.slice(0, 3), 1] : m; };
  const lum = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const fundo = (e) => { let pilha = []; for (let p = e; p; p = p.parentElement) { const c = getComputedStyle(p); if (c.backgroundImage !== 'none' && !p.matches('select')) return null; const k = cor(c.backgroundColor); if (k[3] > 0) pilha.push(k); if (k[3] === 1) break; }
    let b = [255, 255, 255]; for (const k of pilha.reverse()) b = b.map((v, i) => v * (1 - k[3]) + k[i] * k[3]); return b; };
  const fora = [], fraco = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) fora.push('página ' + document.documentElement.scrollWidth);
  for (const e of document.querySelectorAll('#app *')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    if ((r.right > innerWidth + 1 || r.left < -1) && !rola(e) && !e.closest('nav')) fora.push((e.className || e.tagName) + ' ' + Math.round(r.right));
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.disabled) {
      const b = fundo(e); if (!b) continue;
      const a = lum(cor(getComputedStyle(e).color)), c = lum(b), k = (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
      if (k < 4.5) fraco.push(k.toFixed(1) + ' ' + (e.className || e.tagName) + ' ' + e.textContent.trim().slice(0, 24));
    }
  }
  return [[...new Set(fora)].slice(0, 4), [...new Set(fraco)].slice(0, 4)];
}"""

def layout(nav):
    print("Layout: cabe na tela e dá para ler")
    for nome, larg, alt in (("celular pequeno", 360, 740), ("celular", 390, 844), ("tablet", 820, 1180), ("notebook", 1280, 720), ("tela grande", 1920, 1080)):
        ruins = []
        def ve(pg, tela):
            pg.wait_for_timeout(150)
            r = pg.evaluate(MEDE)
            if r[0] or r[1]: ruins.append((tela, *r))
        pg = abre(nav, "index.html", "diario2:"); pg.set_viewport_size({"width": larg, "height": alt})
        for v in ["home", "clientes", "catalogo", "relatorios", "usuarios", "simulados", "config", "concluidas"]:
            pg.evaluate(f"go('{v}')"); ve(pg, v)
        for a in ["dados", "equip", "visitas", "pendencias", "concluidas", "vistoria", "excecoes"]:
            pg.evaluate(f"openCli('c1','{a}')"); pg.wait_for_timeout(200); ve(pg, "cliente " + a)
        pg.evaluate("newVisit('c1','preventiva')"); pg.wait_for_timeout(400); pg.evaluate("S.visit.sis.CFTV=true;render()"); ve(pg, "visita")
        pg.context.close()
        pg = abre(nav, "inventario.html?local=1", "inv-local:"); pg.set_viewport_size({"width": larg, "height": alt}); ve(pg, "inventários")
        pg.evaluate("go('importar')"); ve(pg, "importar")
        pg.evaluate("abreCliente('c1')"); pg.wait_for_timeout(500)
        for a in ["CFTV", "senhas", "pendencias", "problemas", "capacidade", "alertas", "catalogo", "legenda"]:
            pg.evaluate(f"S.aba='{a}';render()"); ve(pg, "inventário " + a)
        pg.evaluate("S.aba='CFTV';ACOES.novoItem({dataset:{sis:'CFTV'}})"); ve(pg, "novo dispositivo")
        pg.context.close()
        pg = abre(nav, "simulado.html?c=c1", "diario2:"); pg.set_viewport_size({"width": larg, "height": alt}); ve(pg, "simulado")
        pg.evaluate("A.sdZero()"); pg.wait_for_timeout(2000)
        for v in ["sini", "smed", "spont", "schk", "spress", "sac", "snc"]:
            pg.evaluate(f"go('{v}')"); ve(pg, "simulado " + v)
        pg.context.close()
        ok(f"{nome} ({larg} px)", ruins, [])

# código malicioso gravado em todos os campos do banco (por alguém com login ou por uma planilha/Word importado) não pode virar HTML em nenhuma tela
ATAQUE = '"\'><img class=xss src=x>'
def envenena(o, chave="", numeros=False):
    FIXO = {"status", "papel", "sistema", "tipo", "equipeId", "clienteId", "criada", "data"} if not numeros else {"papel", "equipeId", "clienteId"}
    if isinstance(o, dict): return {k: envenena(v, k, numeros) for k, v in o.items()}
    if isinstance(o, list): return [envenena(v, chave, numeros) for v in o]
    if isinstance(o, bool) or o is None: return o
    if isinstance(o, (int, float)): return ATAQUE if numeros else o
    if chave in FIXO or chave in ("id", "dispId", "problemaId", "localId", "tipoId", "invTipo", "sigla", "sis", "dispSis", "causa", "autorId", "criadaPorId") and not numeros: return o
    return o + ATAQUE

def seguranca(nav):
    global DADOS
    print("Segurança: código gravado nos dados não roda nas telas")
    puro = json.dumps(DADOS)
    vis = {"id": "v1", "clienteId": "c1", "clienteNome": "Cliente Um", "equipeId": "eq1", "equipeAutorId": "eq1", "autorId": "local", "autorNome": "Fulano", "tipo": "corretiva", "status": "encerrada", "data": d(3), "tecnicos": "Fulano", "ini": "07:00", "fim": "17:00", "hora": "10:00", "corr": "x", "custo": "1", "numero": "1", "sis": {}, "ver": {}, "itens": [{"id": "i1", "titulo": "t", "problema": "p", "acoes": ["a"], "resolvido": False}], "pend": [], "obs": "o", "criada": 1, "encerradaEm": 2, "snap": {"tipo": "corretiva", "cab": {}}}
    D = json.loads(puro)
    D["visitas"] = {"v1": vis, "v2": {**vis, "id": "v2", "status": "rascunho"}}
    D["usuarios"] = {"u1": {"uid": "u1", "id": "u1", "nome": "Outro", "email": "a@b.c", "papel": "tecnico", "equipeId": "eq1", "ativo": True}}
    D["simulados"] = {"s1": {"id": "s1", "clienteId": "c1", "equipeId": "eq1", "data": d(9), "nome": "x.docx", "arquivo": "x.docx", "porNome": "Fulano", "partes": 0, "mp": "MP1"}}
    D["auditoria"] = {"a1": {"id": "a1", "uid": "u1", "nome": "Fulano", "email": "e", "papel": "tecnico", "acao": "excluiu", "col": "visitas", "docId": "v1", "det": "det", "ts": int(time.time() * 1000), "dia": d(0), "hora": "10:00"}}
    D["scaVistorias"] = {"w1": {"id": "w1", "clienteId": "c1", "equipeId": "eq1", "autorId": "local", "autorNome": "Fulano", "status": "andamento", "data": d(1), "respostas": {"r21": "x"}, "fotos": {}, "criada": 1}}
    D["assinaturas"] = {"local": {"uid": "local", "nome": "Modo local", "img": "data:image/png;base64,AAAA"}}
    conta = "document.querySelectorAll('.xss,[class*=xss]').length"
    for nome, num in (("textos", False), ("todos os campos, até números e códigos", True)):
        DADOS = envenena(D, "", num)
        if num:  # as chaves dos documentos continuam as mesmas; só o conteúdo muda
            for col in DADOS.values():
                for k, x in col.items():
                    if isinstance(x, dict) and "id" in x and nome != "textos": x["id"] = k
        entrou = []
        def ve(pg, tela, js=None):
            try:
                if js: pg.evaluate(js); pg.wait_for_timeout(180)
                n = pg.evaluate(conta)
                if n: entrou.append((tela, n, pg.evaluate("(()=>{const e=document.querySelector('.xss');const p=e.parentElement;return (p.className||p.tagName)+' '+p.outerHTML.slice(0,140)})()")))
            except Exception as e:
                if "xss" in str(e): entrou.append((tela, "erro", str(e)[:120]))
        pg = abre(nav, "index.html", "diario2:")
        for v in ["home", "clientes", "catalogo", "relatorios", "usuarios", "simulados", "config", "concluidas", "auditoria"]: ve(pg, v, f"go('{v}')")
        ve(pg, "relatório de pendências", "S.rel&&(S.rel.aba='pend');render()")
        ve(pg, "catálogo aberto", "S.catSis=S.cat.sis[0].sigla;S.catAberto=S.cat.tipos[0].id;go('catalogo')")
        ve(pg, "busca", "go('home');S.gq='x';render()")
        for a in ["dados", "equip", "visitas", "pendencias", "concluidas", "vistoria", "excecoes"]:
            ve(pg, "cliente " + a, f"openCli('c1','{a}')"); pg.wait_for_timeout(250)
            ve(pg, "cliente " + a + " aberto", "S.pc&&S.pc[0]&&(S.pcAberto=S.pc[0].id);document.querySelectorAll('details').forEach(e=>e.open=true)")
        ve(pg, "visita em andamento", "openVisit('v2')"); pg.wait_for_timeout(300); ve(pg, "visita aberta")
        pg.context.close()
        pg = abre(nav, "inventario.html?local=1", "inv-local:"); ve(pg, "inventários"); ve(pg, "importar", "go('importar')")
        ve(pg, "inventário", "abreCliente('c1')"); pg.wait_for_timeout(500)
        for a in ["CFTV", "senhas", "pendencias", "problemas", "capacidade", "alertas", "catalogo", "legenda"]: ve(pg, "inventário " + a, f"S.aba='{a}';render()"); ve(pg, a + " aberto", "document.querySelectorAll('details').forEach(e=>e.open=true)")
        ve(pg, "ficha", "ACOES.vaiItem({dataset:{id:S.inv.CFTV.itens[3].id}})"); ve(pg, "novo", "ACOES.novoItem({dataset:{sis:'CFTV'}})"); ve(pg, "pelo catálogo", "ACOES.novoFecha();ACOES.criaCat({dataset:{id:'c1'}})")
        pg.context.close()
        pg = abre(nav, "simulado.html?c=c1", "diario2:"); ve(pg, "simulado"); ve(pg, "simulado iniciado", "A.sdZero()"); pg.wait_for_timeout(2000)
        try: pg.evaluate("(a)=>{const f=(o)=>{for(const k in o){if(typeof o[k]==='string'&&!['id','clienteId','equipeId','autorId','status'].includes(k))o[k]+=a;else if(o[k]&&typeof o[k]==='object')f(o[k])}};f(S.sd);S.sd.ev.nc.push(['10:00'+a,a,a,a,a,a,a]);S.sd.ev.nctx.push([a,a,'g1']);render()}", ATAQUE)
        except Exception as e: print("   simulado:", str(e)[:120])
        for v in ["sini", "smed", "spont", "schk", "spress", "sac", "snc"]: ve(pg, "simulado " + v, f"go('{v}')"); ve(pg, v + " aberto", "document.querySelectorAll('details').forEach(e=>e.open=true)")
        pg.context.close()
        ok(f"ataque em {nome}", entrou, [])
    DADOS = json.loads(puro)

# celular e computador no mesmo simulado, ao mesmo tempo (duas páginas com o mesmo banco local)
def dois(nav):
    P = "diario2:"; img = str(RAIZ / "logo.png")
    pc = abre(nav, "simulado.html?c=c1", P)
    print("Dois aparelhos no mesmo simulado")
    pc.evaluate("A.sdZero()"); pc.wait_for_timeout(2500)
    cel = pc.context.new_page(); cel.set_viewport_size({"width": 390, "height": 800}); cel.erros = []
    cel.on("pageerror", lambda e: cel.erros.append(str(e))); cel.on("dialog", lambda x: x.accept())
    cel.goto(f"http://localhost:{PORTA}/simulado.html?c=c1"); cel.wait_for_timeout(1800)
    ok("o celular abre o mesmo simulado", cel.evaluate("S.sd&&S.sd.id"), pc.evaluate("S.sd.id"))
    ver = lambda pg: pg.evaluate("""[S.sd.resp,S.sd.ev.acion.map(r=>r[5]),Object.entries(S.sd.fotos).filter(x=>x[1].length).map(([k,l])=>[k,l.map(f=>f.dev)])]""")
    banco = lambda: pc.evaluate("DB.get('sdaiEnsaios',S.sd.id).then(d=>{const e=sdDeDoc(d);return [e.resp,e.ev.acion.map(r=>r[5]),Object.entries(e.fotos).filter(x=>x[1].length).map(([k,l])=>[k,l.map(f=>f.dev)])]})")
    # cada um numa coisa
    for pg in (pc, cel): pg.evaluate("S.ab['sds:acion']=1;go('spont');document.querySelectorAll('.painel details').forEach(d=>d.open=true)"); pg.wait_for_timeout(150)
    pc.click('[data-a="sdAdd"][data-k="acion"]'); pc.wait_for_timeout(100); pc.fill('[data-p="sd.ev.acion.0.5"]', "PC-1")
    cel.evaluate("A.sdAdd({dataset:{k:'acion'}})"); cel.wait_for_timeout(100); cel.evaluate("(()=>{S.sd.ev.acion[0][5]='CEL-1';afterChange('sd')})()")
    cel.locator('.sddev input[type=file][data-sdfoto="acion"]').first.set_input_files(img)
    pc.evaluate("document.activeElement.blur()"); pc.wait_for_timeout(3500)
    a, b, c = ver(pc), ver(cel), banco()
    ok("item criado nos dois ao mesmo tempo: ficam os dois, iguais nos dois aparelhos e no banco", [sorted(a[1]), a == b, a == c], [["CEL-1", "PC-1"], True, True])
    ok("a foto do celular continua no item do celular", a[2] and a[2][0][0] == "acion" and a[1][int(a[2][0][1][0])], "CEL-1")
    # digitando no computador enquanto o celular manda coisas: a tela não troca no meio, e depois junta
    pc.evaluate("go('sini')"); pc.wait_for_timeout(150)
    campo = pc.locator('.painel [data-p="sd.resp"]').first; campo.click(); campo.press_sequentially("Ped", delay=40)
    cel.evaluate("(()=>{S.sd.respCliente='Cliente X';afterChange('sd')})()"); pc.wait_for_timeout(1500)
    ok("a tela não muda enquanto a pessoa digita", [pc.evaluate("document.activeElement.dataset.p"), pc.evaluate("S.sd.respCliente")], ["sd.resp", ""])
    pc.keyboard.type("ro"); pc.evaluate("document.activeElement.blur()"); pc.wait_for_timeout(2600)
    ok("campos diferentes: valem os dois, nos dois", [pc.evaluate("[S.sd.resp,S.sd.respCliente]"), cel.evaluate("[S.sd.resp,S.sd.respCliente]")], [["Pedro", "Cliente X"]] * 2)
    # câmera aberta no celular enquanto a tela é redesenhada com dado do outro aparelho
    cel.evaluate("go('spont');document.querySelectorAll('.painel details').forEach(d=>d.open=true)"); cel.wait_for_timeout(150)
    i = cel.evaluate("S.sd.ev.acion.findIndex(r=>r[5]==='PC-1')")
    with cel.expect_file_chooser() as fc: cel.evaluate(f"document.querySelector('.sddev input[data-sdfoto=acion][data-sddev=\"{i}\"]').click()")
    pc.evaluate("(()=>{A.sdRm({dataset:{k:'acion',i:S.sd.ev.acion.findIndex(r=>r[5]==='CEL-1')}});flushAll()})()"); cel.wait_for_timeout(1500)
    fc.value.set_files(img); cel.wait_for_timeout(2500)
    a, b = ver(pc), ver(cel)
    ok("foto tirada com a câmera aberta durante a troca de tela: entra, e no item certo", [a[1], a[2], a == b], [["PC-1"], [["acion", ["", "0"]]], True])
    # celular sem sinal
    cel.evaluate("window._at=DB.atualiza;DB.atualiza=async()=>{throw Object.assign(new Error('x'),{code:'unavailable'})};1")
    cel.evaluate("(()=>{S.sd.ev.acion[0][6]='Subsolo';A.sdAdd({dataset:{k:'det'}});S.sd.ev.det[0][5]='DF SEM SINAL';afterChange('sd');flushAll()})()"); cel.wait_for_timeout(300)
    pc.evaluate("(()=>{S.sd.ev.acion[0][5]='PC-1 NOVO';S.sd.horaFim='16:00';afterChange('sd');flushAll()})()"); pc.wait_for_timeout(500)
    ok("sem sinal: avisa que está só no aparelho", cel.evaluate("saveLabel()"), "Guardado no aparelho, por enviar")
    ok("o botão Atualizar não recarrega com coisa por enviar", bool(cel.evaluate("ATUALIZA.antes()")))
    cel.reload(); cel.wait_for_timeout(2500); pc.wait_for_timeout(1500)
    junto = [["PC-1 NOVO", "Subsolo"], "DF SEM SINAL", "16:00"]
    olha = "[S.sd.ev.acion[0].slice(5,7),(S.sd.ev.det[0]||[])[5],S.sd.horaFim]"
    ok("fechou o app sem sinal e abriu depois: o que faltava entra, sem apagar o do outro", [cel.evaluate(olha), pc.evaluate(olha)], [junto, junto])
    ok("nada mais por enviar", [cel.evaluate("saveLabel()"), cel.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('sdpend')).length")], ["Salvo", 0])
    # aparelho ainda com o programa antigo grava o documento inteiro por cima
    pc.evaluate("DB.get('sdaiEnsaios',S.sd.id).then(d=>{window._velho=d;S.sd.ev.press.push(['','','','','','PRESS NOVA','']);S.sd.obsX='1';afterChange('sd');flushAll()})"); pc.wait_for_timeout(900)
    pc.evaluate("(()=>{const d=clone(_velho),j=JSON.parse(d.json);j.ev.aviso.push(['','AV VELHO','','','','']);d.json=JSON.stringify(j);return DB.set('sdaiEnsaios',d.id,d)})()"); pc.wait_for_timeout(2500)
    olha = "[S.sd.ev.press.map(r=>r[5]).includes('PRESS NOVA'),S.sd.ev.aviso.some(r=>r[1]==='AV VELHO')]"
    ok("programa antigo gravando por cima: nada se perde", [pc.evaluate(olha), cel.evaluate(olha)], [[True, True]] * 2)
    # apagar foto vale nos dois; as outras ficam
    n = pc.evaluate("S.sd.fotos.acion.length"); pc.evaluate("A.sdFotoDel({dataset:{k:'acion',i:0}})"); pc.wait_for_timeout(1500); cel.wait_for_timeout(500)
    ok("foto apagada sai dos dois e só ela", [pc.evaluate("S.sd.fotos.acion.length"), cel.evaluate("S.sd.fotos.acion.length")], [n - 1] * 2)
    # muita coisa ao mesmo tempo
    for k in range(12):
        for nome, pg in (("P", pc), ("C", cel)): pg.evaluate("([n,k])=>{S.sd.ev.det.push(['','','','','',n+k,'']);S.sd.fotos.det=S.sd.fotos.det||[];S.sd.fotos.det.push({id:'f_'+S.sd.id+'_'+n+k,w:1,h:1,med:'',dev:String(S.sd.ev.det.length-1),hora:n+k});afterChange('sd');if(k%3===0)flushAll()}", [nome, k])
        pc.wait_for_timeout(60)
    pc.wait_for_timeout(3500)
    olha = "[S.sd.ev.det.map(r=>r[5]).sort().join(),S.sd.fotos.det.every(f=>S.sd.ev.det[+f.dev][5]===f.hora),S.sd.fotos.det.length]"
    esp = [",".join(sorted([f"{n}{k}" for n in "PC" for k in range(12)] + ["DF SEM SINAL"])), True, 24]
    ok("24 itens com foto criados nos dois ao mesmo tempo: todos, cada foto no seu", [pc.evaluate(olha), cel.evaluate(olha)], [esp, esp])
    # botão Atualizar: volta para a mesma tela com tudo
    antes = ver(cel); cel.evaluate("go('spress')"); cel.wait_for_timeout(150)
    ok("botão Atualizar aparece no celular e no computador", [pc.is_visible("[data-atualiza]"), cel.is_visible("[data-atualiza]")], [True, True])
    with cel.expect_navigation(): cel.click("[data-atualiza]")
    cel.wait_for_timeout(2500)
    ok("Atualizar: volta na mesma tela, com tudo", [cel.evaluate("S.view"), ver(cel) == antes], ["spress", True])
    cel.route("**/simulado.html?atual*", lambda r: r.abort()); cel.evaluate("window._fica=1"); cel.click("[data-atualiza]"); cel.wait_for_timeout(1500)
    ok("sem internet: não recarrega e avisa", [cel.evaluate("window._fica"), "Sem internet" in cel.inner_text("#toast"), cel.inner_text("[data-atualiza]")], [1, True, "Atualizar"])
    # encerrado num aparelho: o outro fica sabendo
    pc.evaluate("(()=>{S.sd.status='encerrado';sdSalvaEnsaio(S.sd)})()"); cel.wait_for_timeout(1500)
    ok("encerrado num aparelho aparece encerrado no outro", cel.evaluate("[S.sd.status,!!sdEditavel()]"), ["encerrado", False])
    ok("sem erro de JavaScript", pc.erros + cel.erros, [])
    pc.context.close()

# botão Atualizar no diário e no inventário
def atualizar(nav):
    print("Botão Atualizar")
    pg = abre(nav, "index.html", "diario2:")
    pg.evaluate("openCli('c1','pendencias')"); pg.wait_for_timeout(500)
    with pg.expect_navigation(): pg.click("[data-atualiza]")
    pg.wait_for_timeout(1500)
    ok("diário volta no mesmo cliente e aba", pg.evaluate("[S.view,S.cli&&S.cli.id,S.tab]"), ["cliente", "c1", "pendencias"])
    pg.evaluate("ATUALIZA.volta('diario')"); pg.reload(); pg.wait_for_timeout(1000)
    ok("abrir normal começa no Início", pg.evaluate("S.view"), "home")
    ok("sem erro (diário)", pg.erros, []); pg.context.close()
    pg = abre(nav, "inventario.html?local=1", "inv-local:")
    pg.evaluate("abreCliente('c1')"); pg.wait_for_timeout(400); pg.evaluate("S.aba='capacidade';render()")
    with pg.expect_navigation(): pg.click("[data-atualiza]")
    pg.wait_for_timeout(1500)
    ok("inventário volta no mesmo cliente e aba", pg.evaluate("[S.view,S.cliId,S.aba]"), ["cliente", "c1", "capacidade"])
    # versão nova publicada
    pg.context.route("**/inventario.html?atual*", lambda r: r.fulfill(body='<script src="inventario.js?v=nova123"></script>', content_type="text/html"))
    pg.reload(); pg.wait_for_timeout(10000)
    ok("avisa que há versão nova", pg.is_visible("#avisoversao"))
    ok("sem erro (inventário)", pg.erros, [])
    outra = pg.context.new_page(); outra.goto(f"http://localhost:{PORTA}/index.html"); outra.wait_for_timeout(600)
    duas = pg.evaluate("unicaAba()"); outra.close(); pg.wait_for_timeout(300)
    ok("cópia local só é apagada quando esta é a única aba aberta", [duas, pg.evaluate("unicaAba()")], [False, True]); pg.context.close()

srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORTA), "-d", str(RAIZ)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
try:
    with sync_playwright() as pw:
        nav = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for parte in (inventario, diario, simulado, dois, atualizar, seguranca, layout):
            if len(sys.argv) < 2 or sys.argv[1] == parte.__name__: parte(nav)
        nav.close()
finally:
    srv.terminate()
print(f"\n{len(falhas)} falha(s)" + (": " + "; ".join(falhas) if falhas else ""))
sys.exit(1 if falhas else 0)
