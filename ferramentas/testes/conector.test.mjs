// O conector precisa dar os mesmos números do inventário. Rodar: node --test ferramentas/testes/
import test from "node:test";
import assert from "node:assert/strict";
import conector, { FERRAMENTAS } from "../../conector-claude/src/index.js";

const it = (id, o) => ({ id, tipo: "CÂMERA", tag: "CAM " + id, nvr: "NVR 1", status: "ONLINE", ...o });
const DADOS = {
  clientes: [{ id: "c1", unidade: "Ecolab Suzano", mp: "MP1", equipeId: "e" }],
  inventarioMeta: [{ id: "c1", clienteId: "c1", resumo: { total: 5, vazios: 2, senhasPend: 1, sistemas: { CFTV: 5 }, status: { ONLINE: 3, OFFLINE: 2, VAZIO: 2 } }, problemas: [{ id: "p", nome: "Fibra 01", causa: "fibra", status: "aberto", localId: "q", localTag: "QD ETE", criadoEm: "2026-12-01" }] }],
  inventario: [{ clienteId: "c1", sistema: "CFTV", itens: [
    { id: "n", tipo: "NVR", tag: "NVR 01", capacidade: 32, emUso: 1, status: "ONLINE" },
    { id: "q", tipo: "QUADRO", tag: "QD ETE", nvr: "NVR 1", capacidade: 8, status: "OFFLINE" },
    it("a"), it("b", { quadro: "QD ETE", status: "OFFLINE" }), it("c", { quadro: "QD ETE", status: "VAZIO" }), it("d", { status: "VAZIO" }), it("e", {}),
  ] }],
  pendencias: [
    { id: "1", clienteId: "c1", aberta: true, dispId: "b", titulo: "CAM b", causa: "fibra", problemaId: "p", criada: "2026-12-01" },
    { id: "2", clienteId: "c1", aberta: true, dispId: "c", titulo: "CAM c", criada: "2026-12-01" },
    { id: "3", clienteId: "c1", aberta: true, desconsiderada: true, dispId: "a", titulo: "x", criada: "2026-12-01" },
  ],
};
const fs = {
  lista: async (c, f = {}) => (DADOS[c] || []).filter((d) => Object.entries(f).every(([k, v]) => d[k] === v)),
  get: async (c, id) => (DADOS[c] || []).find((d) => d.id === id) || null,
};
const roda = (nome, a = {}) => FERRAMENTAS.find((f) => f.name === nome).run(fs, { cliente: "ecolab", ...a });

test("todas as ferramentas respondem", async () => {
  for (const f of FERRAMENTAS) assert.ok(await f.run(fs, { cliente: "ecolab", busca: "cam" }), f.name);
});
test("capacidade: VAZIO e quadro não ocupam canal; número antigo não congela", async () => {
  const r = await roda("capacidade");
  const n = r.equipamentos.find((e) => e.id === "n");
  assert.deepEqual([n.em_uso, n.livres, n.uso_contado_pelo_sistema, n.posicoes_vazias], [3, 29, true, 2]);
  assert.equal(r.equipamentos.find((e) => e.id === "q").em_uso, 1);
  assert.deepEqual(r.canais_de_nvr, { capacidade: 32, em_uso: 3, livres: 29 });
});
test("resumo, lista de clientes, pendências, quadros e problemas sem os VAZIO", async () => {
  const r = await roda("resumo_cliente");
  assert.deepEqual([r.geral.total, r.geral.vazios, r.geral.online, r.geral.offline, r.geral.disponibilidade_pct, r.pendencias_abertas], [5, 2, 3, 2, 60, 1]);
  const [l] = await roda("listar_clientes");
  assert.deepEqual([l.dispositivos, l.online, l.disponibilidade_pct], [5, 3, 60]);
  assert.equal((await roda("pendencias_abertas")).quantidade, 1);
  const q = (await roda("quadros_de_distribuicao")).quadros[0];
  assert.deepEqual([q.dispositivos_ligados, q.sem_rede], [1, ["CAM b"]]);
  assert.equal((await roda("problemas")).problemas[0].dispositivos_sem_rede_no_quadro, 1);
});

test("segurança: sem token não entra, token curto não vale, pedido grande e em massa são recusados", async () => {
  const T = "t".repeat(40), env = { ACESSO_TOKEN: T, FIREBASE_SA: "{}" };
  const pede = (caminho, corpo, e = env, m = "POST") => conector.fetch(new Request("https://x.dev" + caminho, { method: m, body: m === "POST" ? corpo : undefined }), e).then((r) => r.status);
  const init = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" });
  assert.equal(await pede("/mcp/" + T, init), 200);
  assert.equal(await pede("/mcp/errado", init), 401);
  assert.equal(await pede("/mcp/" + "u".repeat(40), init), 401);
  assert.equal(await pede("/mcp/", init), 401);
  assert.equal(await pede("/mcp/undefined", init, { FIREBASE_SA: "{}" }), 401);
  assert.equal(await pede("/mcp/curto", init, { ACESSO_TOKEN: "curto", FIREBASE_SA: "{}" }), 401);
  assert.equal(await pede("/mcp/" + T, "x".repeat(70000)), 413);
  assert.equal(await pede("/mcp/" + T, JSON.stringify(Array(11).fill(JSON.parse(init)))), 400);
  assert.equal(await pede("/mcp/" + T, "{"), 400);
});
test("segurança: o conector nunca pede a coleção de senhas", async () => {
  const vistas = new Set();
  const espia = { lista: async (c, f) => (vistas.add(c), fs.lista(c, f)), get: async (c, i) => (vistas.add(c), fs.get(c, i)) };
  for (const f of FERRAMENTAS) await f.run(espia, { cliente: "ecolab", busca: "cam" });
  assert.deepEqual([...vistas].filter((c) => /acessos|usuarios|sessoes|auditoria|assinaturas/i.test(c)), []);
});
