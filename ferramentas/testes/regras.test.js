// Testes das regras de cálculo. Rodar: node --test ferramentas/testes/
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../../regras.js");

const cam = (id, canal, status = "ONLINE", nvr = "NVR 1", o = {}) => ({ id, tipo: "CÂMERA", tag: "CAM " + id, nvr, canal: String(canal), status, ...o });
const cftv = (...itens) => ({ CFTV: { itens } });
const nvr1 = (o = {}) => ({ id: "N1", tipo: "NVR", tag: "NVR 1", status: "ONLINE", capacidade: 32, ...o });
const cap = (inv, id = "N1", sis = "CFTV") => R.capacidade(inv, sis, inv[sis].itens.find((i) => i.id === id));

test("câmera VAZIO não ocupa canal do NVR", () => {
  const inv = cftv(nvr1(), cam("a", 1), cam("b", 2, "OFFLINE"), cam("c", 3, "VAZIO"));
  const c = cap(inv);
  assert.equal(c.uso, 2);
  assert.equal(c.livres, 30);
  assert.equal(c.au.vazios, 1);
  assert.equal(c.manual, false);
});
test("número antigo da planilha não congela: canais todos cadastrados → vale a contagem", () => {
  const inv = cftv(nvr1({ capacidade: 4, emUso: 4 }), cam("a", 1), cam("b", 2), cam("c", 3), cam("d", 4, "VAZIO"));
  assert.equal(cap(inv).uso, 3);
});
test("digitado maior que a contagem completa o cadastro; ao virar VAZIO o total cai junto", () => {
  const inv = cftv(nvr1({ emUso: 10 }), cam("a", 1), cam("b", 2), cam("c", 3));
  inv.CFTV.itens[0] = R.ajustaEmUso(inv, "CFTV", inv.CFTV.itens[0]);
  assert.deepEqual([inv.CFTV.itens[0].emUso, inv.CFTV.itens[0].emUsoVaz], [10, 0]);
  assert.deepEqual([cap(inv).uso, cap(inv).extra], [10, 7]);
  inv.CFTV.itens[1].status = "VAZIO";
  assert.equal(cap(inv).uso, 9);
  inv.CFTV.itens[1].status = "ONLINE"; // voltou
  assert.equal(cap(inv).uso, 10);
  inv.CFTV.itens.push(cam("d", 4)); // uma das que faltavam foi cadastrada: o total não muda
  assert.equal(cap(inv).uso, 10);
});
test("digitado menor ou igual à contagem não é guardado", () => {
  const inv = cftv(nvr1({ emUso: 1 }), cam("a", 1), cam("b", 2));
  const n = R.ajustaEmUso(inv, "CFTV", inv.CFTV.itens[0]);
  assert.equal("emUso" in n, false);
});
test("câmera excluída ou mudada de NVR sai do total digitado (caso Eluma, NVR 2)", () => {
  const antes = cftv(nvr1({ emUso: 5, emUsoVaz: 0 }), cam("a", 1), cam("b", 2), cam("c", 3), { id: "N2", tipo: "NVR", tag: "NVR 2", capacidade: 16, status: "ONLINE" });
  const sem = cftv(...JSON.parse(JSON.stringify(antes.CFTV.itens.filter((i) => i.id !== "a"))));
  assert.equal(cap(sem).uso, 5); // sem a regra, a excluída viraria "em uso sem cadastro"
  assert.deepEqual(R.acompanhaUso(antes, sem), [["CFTV", "N1"]]);
  assert.equal(cap(sem).uso, 4);
  const mud = JSON.parse(JSON.stringify(antes));
  mud.CFTV.itens.find((i) => i.id === "b").nvr = "NVR 2";
  R.acompanhaUso(antes, mud);
  assert.deepEqual([cap(mud).uso, cap(mud, "N2").uso], [4, 1]);
  const vz = JSON.parse(JSON.stringify(antes));
  vz.CFTV.itens.find((i) => i.id === "b").status = "VAZIO";
  assert.deepEqual(R.acompanhaUso(antes, vz), []); // VAZIO já é tratado na conta
  assert.equal(cap(vz).uso, 4);
});
test("quadro com o campo NVR preenchido não ocupa canal (caso Ecolab, NVR 02)", () => {
  const inv = cftv(nvr1(), cam("a", 1), { id: "q", tipo: "QUADRO DE DISTRIBUIÇÃO", tag: "QD 3", nvr: "NVR 1", canal: "", status: "OFFLINE" });
  assert.equal(cap(inv).uso, 1);
});
test("NVR só com canais VAZIO usa 0, não desconhecido (caso Ecolab, NVR 03)", () => {
  const inv = cftv(nvr1(), cam("a", 1, "VAZIO"), cam("b", 2, "VAZIO"));
  assert.equal(cap(inv).uso, 0);
  assert.equal(cap(inv).livres, 32);
});
test("NVR espelho sem câmeras próprias mantém o número digitado (caso Eluma, NVR 4)", () => {
  const inv = cftv(nvr1({ capacidade: 8, emUso: 4 }), cam("a", 5, "VAZIO"), cam("b", 6, "VAZIO"), cam("c", 7, "VAZIO"), cam("d", 8, "VAZIO"));
  assert.equal(cap(inv).uso, 4);
  assert.equal(cap(inv).livres, 4);
});
test("NVR 1, NVR 01, DVR-1 e 1 são o mesmo gravador; NVR 10 não", () => {
  for (const x of ["NVR 1", "nvr 01", "DVR-1", "1", "NVR1"]) assert.equal(R.chaveNvr(x), "N1");
  assert.notEqual(R.chaveNvr("NVR 10"), "N1");
});
test("ocupação: níveis pelo valor exato e nunca 100% antes de lotar", () => {
  const mk = (c, u) => ({ X: { itens: [{ id: "x", tipo: "CONTROLADORA", tag: "C", capacidade: c, emUso: u }] } });
  const n = (c, u) => R.capacidade(mk(c, u), "X", mk(c, u).X.itens[0]);
  assert.deepEqual([n(1000, 999).pct, n(1000, 999).nivel], [99, "cheio"]);
  assert.equal(n(200, 179).nivel, "alto"); // 89,5% não é 90%
  assert.equal(n(16, 16).nivel, "maximo");
  assert.equal(n(16, 17).nivel, "acima");
  assert.equal(n(16, 17).livres, -1);
});
test("porta de quadro: dispositivos de qualquer sistema, sem os VAZIO", () => {
  const q = { id: "q", tipo: "SWITCH POE", tag: "SW 01", capacidade: 8, status: "ONLINE" };
  const inv = { CFTV: { itens: [q, { id: "a", tipo: "CÂMERA", quadro: "sw 01", status: "ONLINE" }, { id: "b", tipo: "CÂMERA", quadro: "SW 01", status: "VAZIO" }] }, SCA: { itens: [{ id: "c", tipo: "LEITORA", quadro: "SW 01 ", status: "OFFLINE" }] } };
  assert.equal(R.capacidade(inv, "CFTV", q).uso, 2);
  assert.deepEqual(R.ligadosAo(inv, q).map((x) => x.it.id), ["a", "c"]);
});
test("total dos NVRs ignora NVR sem capacidade e outros equipamentos em canais", () => {
  const inv = cftv(nvr1(), cam("a", 1), { id: "N2", tipo: "NVR", tag: "NVR 2", emUso: 22, status: "ONLINE" }, { id: "m", tipo: "MATRIZ", tag: "M", capacidade: 100, capUnid: "canais", emUso: 50 });
  assert.deepEqual(R.totalNvr(inv), { nvrs: 1, cap: 32, uso: 1, livres: 31, pct: 3 });
});
test("central do SDAI: conta os dispositivos por laço, sem VAZIO; com duas centrais não conta", () => {
  const c = { id: "c", tipo: "CENTRAL", tag: "CENTRAL 1", capacidade: 250 };
  const d = (id, laco, status = "OPERANDO") => ({ id, tipo: "DF", tag: id, laco, status });
  const inv = { SDAI: { itens: [c, d("1", "1"), d("2", "1"), d("3", "2"), d("4", "2", "VAZIO")] } };
  const k = R.capacidade(inv, "SDAI", c);
  assert.equal(k.uso, 3);
  assert.deepEqual(k.au.porLaco, { 1: 2, 2: 1 });
  inv.SDAI.itens.push({ id: "c2", tipo: "CENTRAL", tag: "CENTRAL 2" });
  assert.equal(R.capacidade(inv, "SDAI", c).uso, null);
});

test("status: VAZIO fora do total; disponibilidade só com quem tem status", () => {
  const s = (st) => ({ status: st });
  const k = R.contaStatus([s("ONLINE"), s("OPERANDO"), s("OFFLINE"), s("FALHA"), s("VAZIO"), s("vazio "), s(""), s("XPTO")]);
  assert.deepEqual([k.total, k.vazios, k.online, k.offline, k.falha, k.semStatus, k.outros, k.base, k.disp], [6, 2, 2, 1, 1, 1, 1, 4, 50]);
});
test("disponibilidade nunca arredonda para 100%", () => {
  assert.equal(R.pct1(1999, 2000), 99.9);
  assert.equal(R.pct1(2000, 2000), 100);
  assert.equal(R.pct1(0, 0), 0);
});
test("resumo gravado dá a mesma conta que a lista", () => {
  const k = R.contaDoResumo({ status: { ONLINE: 45, OFFLINE: 26, VAZIO: 21, "-": 3 } });
  assert.deepEqual([k.total, k.vazios, k.base], [74, 21, 71]);
});
test("trocar a situação acerta total e vazios do resumo", () => {
  const r = { total: 3, vazios: 1, sistemas: { CFTV: 3 }, status: { ONLINE: 2, OFFLINE: 1, VAZIO: 1 } };
  R.trocaNoResumo(r, "CFTV", "OFFLINE", "VAZIO");
  assert.deepEqual(r, { total: 2, vazios: 2, sistemas: { CFTV: 2 }, status: { ONLINE: 2, VAZIO: 2 } });
  R.trocaNoResumo(r, "CFTV", "VAZIO", "ONLINE");
  assert.deepEqual(r, { total: 3, vazios: 1, sistemas: { CFTV: 3 }, status: { ONLINE: 3, VAZIO: 1 } });
});

test("pendência: desconsiderada e de dispositivo VAZIO não contam", () => {
  const vz = R.idsVazios(cftv(cam("a", 1, "VAZIO"), cam("b", 2)));
  assert.equal(R.pendAberta({ aberta: true, dispId: "a" }, vz), false);
  assert.equal(R.pendAberta({ aberta: true, dispId: "b" }, vz), true);
  assert.equal(R.pendAberta({ aberta: true }, vz), true);
  assert.equal(R.pendAberta({ aberta: true, desconsiderada: true, dispId: "b" }, vz), false);
  assert.equal(R.pendConcluida({ aberta: false, desconsiderada: true }), false);
});
test("dias pela data, sem depender da hora; média só das concluídas", () => {
  assert.equal(R.idade("2026-12-27", "2026-12-28"), 1);
  assert.equal(R.idade("2026-12-30", "2026-12-28"), 0);
  assert.equal(R.diasEntre("2026-02-28", "2026-03-01"), 1);
  assert.equal(R.diasEntre("", "2026-03-01"), "");
  assert.equal(R.diasParaConcluir([{ aberta: false, criada: "2026-12-01", concluidaEm: "2026-12-04" }, { aberta: false, criada: "2026-12-01", concluidaEm: "2026-12-02" }, { aberta: true, criada: "2026-01-01" }, { aberta: false, desconsiderada: true, criada: "2026-01-01", concluidaEm: "2026-12-01" }]), 2);
  assert.equal(R.diasParaConcluir([]), null);
});
test("TAG citada no texto só como palavra inteira", () => {
  assert.equal(R.citaTag("Falha na CAM 10", "CAM 1"), false);
  assert.equal(R.citaTag("Falha na cam 10, sem imagem", "CAM 10"), true);
  assert.equal(R.citaTag("abc", "A"), false);
});
test("IP, TAG e pavimento", () => {
  assert.equal(R.ipValido("192.168.10.256"), false);
  assert.equal(R.ipValido("192.168.10.25"), true);
  assert.equal(R.temTag({ tag: " - " }), false);
  for (const [a, b] of [["18° PAVIMENTO", "18P"], ["1° SUBSOLO", "1SS"], ["2SS", "2SS"], ["terreo", "TÉRREO"], ["9 Andar", "09P"], ["7º", "07P"], ["-", ""]]) assert.deepEqual(R.normPav(a), [b, true]);
  assert.equal(R.normPav("CASA DE MÁQUINAS")[1], false);
  assert.deepEqual(["COBERTURA", "02P", "TÉRREO", "1SS", "10P", "2SS"].sort(R.cmpPav), ["2SS", "1SS", "TÉRREO", "02P", "10P", "COBERTURA"]);
});
test("gravação parcial: só o que mudou vai para o banco", () => {
  const base = { id: "1", titulo: "a", causa: "diag", historico: [{ ts: 1, s: "x" }], velho: 1 };
  const d = R.difDoc(base, { id: "1", titulo: "b", causa: "diag", historico: [{ s: "x", ts: 1 }, { ts: 2 }] }, ["historico"]);
  assert.deepEqual(d, { campos: { titulo: "b", velho: undefined }, lista: { historico: [{ ts: 2 }] }, vazio: false });
  assert.equal(R.difDoc(base, { ...base }, ["historico"]).vazio, true);
});

/* ---- um dispositivo = uma pendência aberta (caso Ecolab, 28/12/2026: 3 câmeras com a automática e a da visita) ---- */
const auto = (id, disp, o) => ({ id, clienteId: "c", dispId: disp, dispTag: "IPC", aberta: true, origem: "inventário", titulo: "IPC", problema: "Dispositivo OFFLINE no inventário (NVR 02 canal 17) · IP 1", acoes: [], diag: "", causa: "defeito", problemaId: "p", problemaNome: "Defeito", criada: "2026-12-28", ...o });
const escrita = (id, disp, o) => ({ id, clienteId: "c", dispId: disp, dispTag: "IPC", aberta: true, titulo: "IPC", problema: "Câmera perdeu sua visualização", acoes: ["Teste"], diag: "antena", causa: "radio", criada: "2026-12-28", ...o });
test("pendência automática: deixa de ser quando alguém escreve nela", () => {
  assert.equal(R.pendAuto(auto("1", "a")), true);
  for (const o of [{ acoes: ["x"] }, { diag: "x" }, { solucao: "x" }, { obs: "x" }, { texto: "x" }, { problema: "HD queimado" }, { origem: undefined }]) assert.equal(R.pendAuto(auto("1", "a", o)), false, JSON.stringify(o));
  assert.equal(R.pendAuto(auto("1", "a", { problema: "Quadro de distribuição sem rede (OFFLINE)." })), true);
});
test("não abre a segunda pendência do mesmo dispositivo", () => {
  const cam = { tipo: "CAMERA", tag: "IPC" }, nvr = { tipo: "NVR", tag: "NVR 01" };
  assert.equal(R.pendJaAberta([auto("1", "a")], escrita("2", "a"), cam).id, "1");
  assert.equal(R.pendJaAberta([auto("1", "a"), escrita("3", "a")], escrita("2", "a"), cam).id, "3", "prefere a escrita");
  assert.equal(R.pendJaAberta([auto("1", "a")], escrita("2", "b"), cam), undefined);
  assert.equal(R.pendJaAberta([auto("1", "a", { clienteId: "outro" })], escrita("2", "a"), cam), undefined, "o ID se repete entre clientes");
  assert.equal(R.pendJaAberta([auto("1", "a", { aberta: false })], escrita("2", "a"), cam), undefined);
  assert.equal(R.pendJaAberta([escrita("2", "a")], escrita("2", "a"), cam), undefined, "ela mesma não conta");
  assert.equal(R.pendJaAberta([escrita("1", "a", { problema: "HD queimado" })], escrita("2", "a", { problema: "Sem gravação" }), nvr), undefined, "NVR: problemas diferentes");
  assert.equal(R.pendJaAberta([escrita("1", "a", { problema: "HD queimado" })], escrita("2", "a", { problema: "hd  QUEIMADO" }), nvr).id, "1");
  assert.equal(R.pendJaAberta([auto("1", "")], escrita("2", ""), cam), undefined, "sem dispositivo");
});
test("repetidas: a escrita fica, a automática sai; duas escritas só são avisadas", () => {
  const L = [auto("1", "a"), escrita("2", "a"), escrita("3", "b"), escrita("4", "b"), auto("5", "c"), auto("6", "n"), escrita("7", "n", { problema: "HD" }), auto("8", "d"), auto("9", "d", { criada: "2026-12-01" })];
  const r = Object.fromEntries(R.pendRepetidas(L, (id) => (id === "n" ? { tipo: "NVR" } : { tipo: "CAMERA" })).map((x) => [x.dispId, [x.fica.id, x.sai.map((p) => p.id), x.conferir.map((p) => p.id)]]));
  assert.deepEqual(r, { a: ["2", ["1"], []], b: ["3", [], ["3", "4"]], d: ["9", ["8"], []] });
});
test("juntar não troca o que o técnico escreveu", () => {
  const f = R.juntaPend(escrita("2", "a"), [auto("1", "a", { criada: "2026-12-20" })]);
  assert.deepEqual([f.id, f.causa, f.problema, f.diag, f.acoes, f.problemaId, f.criada], ["2", "radio", "Câmera perdeu sua visualização", "antena", ["Teste"], "p", "2026-12-20"]);
});
test("pendências × dispositivos", () => {
  const k = R.contaPend([auto("1", "a"), escrita("2", "a"), escrita("3", "b"), escrita("4", "")]);
  assert.deepEqual([k.total, k.dispositivos, k.semDisp, k.comMais], [4, 2, 1, [{ id: "a", tag: "IPC", n: 2 }]]);
});

test("senha escrita em texto livre é escondida; texto comum não muda", () => {
  const esconde = ["Senha remota: 1234", "senha: admin@123, trocar", "Senha 4321", "PIN 9988", "Password=abc", "Código do instalador 7788", "login: admin", "Usuário: caiam", "Acesso remoto 5566", "Senha da central = zeta"];
  for (const x of esconde) assert.ok(R.semSenha(x).includes("[oculto]") && !/1234|admin|4321|9988|abc|7788|caiam|5566|zeta/.test(R.semSenha(x)), x + " → " + R.semSenha(x));
  for (const x of ["Câmera sem senha", "Fibra rompida", "sensor de passagem", "Trocar a senha do gravador", "usuário reclamou do acesso", "NVR 02 canal 17 · IP 192.168.1.162"]) assert.equal(R.semSenha(x), x);
  assert.deepEqual(R.semSenha({ a: ["senha: x1"], n: 3, b: null }), { a: ["senha: [oculto]"], n: 3, b: null });
});
