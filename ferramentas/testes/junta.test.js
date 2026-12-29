const test = require("node:test"), assert = require("node:assert");
const J = require("../../junta.js");
const c = (x) => JSON.parse(JSON.stringify(x));
const base = () => ({ rev: 1, status: "andamento", data: "2026-12-29", exec: ["Caiam"], resp: "", padrao: 1, ev: { acion: [["08:00", "ALARME", "1", "1", "1", "AM 1", "T"], ["08:05", "ALARME", "1", "1", "2", "AM 2", "1"]], det: [], nc: [], avisoHora: "" },
  lab: { alim: [["F1"], ["F2"]], lacos: [], sirenes: [] }, ant: { data: "x", alim: [["OK"], ["OK"]], lacos: [], sirenes: [] }, med: { alim: [["OK", "", ""], ["OK", "", ""]], lacos: [], sirenes: [] },
  chk: { c4: ["S", "", "N"], c6: [["", "", ""]] }, leg: {}, fotos: { acion: [{ id: "f1", dev: "0", hora: "08:00" }, { id: "f2", dev: "1", hora: "08:05" }], press: [{ id: "f3", dev: "", hora: "" }] } });
const fotos = (e) => Object.entries(e.fotos).flatMap(([k, l]) => l.map((f) => `${k}:${f.id}:${f.dev}`)).sort();

test("sem mudança: fica igual", () => { const b = base(); assert.ok(J.mesmo(J.junta(b, b, b), b)); });
test("cada aparelho preenche um campo: ficam os dois", () => {
  const b = base(), pc = c(b), cel = c(b);
  pc.resp = "Pedro"; pc.chk.c4[1] = "S"; pc.ev.acion[0][6] = "Térreo"; pc.med.alim[0][1] = "24";
  cel.exec[0] = "Outro"; cel.chk.c4[2] = "S"; cel.ev.acion[0][5] = "AM 01"; cel.med.alim[0][2] = "1";
  for (const r of [J.junta(b, pc, cel), J.junta(b, cel, pc)]) assert.deepEqual([r.resp, r.exec, r.chk.c4, r.ev.acion[0], r.med.alim[0]], ["Pedro", ["Outro"], ["S", "S", "S"], ["08:00", "ALARME", "1", "1", "1", "AM 01", "Térreo"], ["OK", "24", "1"]]);
});
test("os dois adicionam item ao mesmo tempo: ficam os dois, e a foto segue o item dela", () => {
  const b = J.junta(base(), base(), base()), pc = c(b), cel = c(b);
  pc.ev.acion.push(["", "", "", "", "", "PC", ""]); pc.rid.acion.push("p1"); pc.fotos.acion.push({ id: "fp", dev: "2" });
  cel.ev.acion.push(["", "", "", "", "", "CEL", ""]); cel.rid.acion.push("c1"); cel.fotos.acion.push({ id: "fc", dev: "2" });
  const r = J.junta(b, cel, pc), tag = (id) => r.ev.acion[+r.fotos.acion.find((f) => f.id === id).dev][5];
  assert.deepEqual(r.ev.acion.map((x) => x[5]), ["AM 1", "AM 2", "PC", "CEL"]);
  assert.deepEqual([tag("f1"), tag("f2"), tag("fp"), tag("fc")], ["AM 1", "AM 2", "PC", "CEL"]);
  assert.ok(J.mesmo(J.junta(cel, cel, r), r), "o outro lado chega ao mesmo resultado");
});
test("item removido de um lado não troca a foto dos outros", () => {
  const b = J.junta(base(), base(), base()), pc = c(b), cel = c(b);
  pc.ev.acion.splice(0, 1); pc.rid.acion.splice(0, 1); pc.fotos.acion[0].dev = ""; pc.fotos.acion[1].dev = "0";
  cel.fotos.acion.push({ id: "f9", dev: "1" });
  assert.deepEqual(fotos(J.junta(b, cel, pc)), ["acion:f1:", "acion:f2:0", "acion:f9:0", "press:f3:"]);
  cel.ev.acion[0][6] = "escrito agora";
  assert.equal(J.junta(b, cel, pc).ev.acion.length, 2, "removido num e alterado no outro: fica");
});
test("foto nunca some por estar só num lado; só sai quando apagada", () => {
  const b = base(), pc = c(b), cel = c(b);
  pc.fotos = {}; assert.equal(fotos(J.junta(b, pc, cel)).length, 3); assert.equal(fotos(J.junta(b, cel, pc)).length, 3);
  pc.fotos = c(b.fotos); pc.fotos.acion.splice(0, 1); pc.fotosDel = ["f1"];
  assert.deepEqual(fotos(J.junta(b, cel, pc)), ["acion:f2:1", "press:f3:"]);
  assert.deepEqual(fotos(J.junta(b, pc, cel)), ["acion:f2:1", "press:f3:"]);
});
test("repetir o envio não duplica (rede caiu depois de gravar)", () => {
  const b = J.junta(base(), base(), base()), cel = c(b);
  cel.ev.det.push(["", "", "", "", "", "D", ""]); cel.rid.det.push("d1"); cel.fotos.det = [{ id: "fd", dev: "0" }];
  const r1 = J.junta(b, cel, b), r2 = J.junta(b, cel, r1);
  assert.ok(J.mesmo(r1, r2)); assert.equal(r2.ev.det.length, 1);
});
test("versão antiga aberta em outro aparelho (sem código nos itens) não perde nada", () => {
  const b = base(), novo = c(b), velho = c(b);
  novo.rid = { acion: ["n0", "n1", "z"] }; novo.ev.acion.push(["", "", "", "", "", "NOVO", ""]);
  velho.ev.acion.push(["", "", "", "", "", "VELHO", ""]); velho.fotos.det = [{ id: "fv", dev: "" }];
  const r = J.junta(b, novo, velho);
  assert.deepEqual(r.ev.acion.map((x) => x[5]).sort(), ["AM 1", "AM 2", "NOVO", "VELHO"]); assert.equal(fotos(r).length, 4);
});
test("sorteio: 400 rodadas com dois aparelhos mexendo; nada escrito se perde e os dois ficam iguais", () => {
  let s = 7; const rnd = (n) => ((s = (s * 48271) % 2147483647) % n); let cont = 0;
  let banco = J.junta(base(), base(), base()); const ap = [c(banco), c(banco)], bs = [c(banco), c(banco)], marcas = new Set(), fot = new Set(["f1", "f2", "f3"]);
  for (let i = 0; i < 400; i++) {
    const a = rnd(2), e = ap[a], k = ["acion", "det", "press", "nc"][rnd(4)];
    if (rnd(3)) { const id = "m" + ++cont; e.ev[k].push([id, "", "", "", "", "", "", ""]); e.rid[k].push("i" + id); marcas.add(id); if (k !== "nc") { (e.fotos[k] = e.fotos[k] || []).push({ id: "p" + id, dev: String(e.ev[k].length - 1), dono: id }); fot.add("p" + id); } }
    else if (e.ev[k].length) e.ev[k][rnd(e.ev[k].length)][4] = "v" + i;
    if (!rnd(3)) { const m = J.junta(bs[a], e, banco); banco = c(m); ap[a] = c(m); bs[a] = c(m); }
  }
  for (const a of [0, 1, 0]) { const m = J.junta(bs[a], ap[a], banco); banco = c(m); ap[a] = c(m); bs[a] = c(m); }
  assert.ok(J.mesmo(ap[0], ap[1]));
  const tem = new Set(["acion", "det", "press", "nc"].flatMap((k) => banco.ev[k].map((r) => r[0]))); for (const m of marcas) assert.ok(tem.has(m), m);
  const F = Object.entries(banco.fotos).flatMap(([k, l]) => l.map((f) => [k, f])); assert.equal(F.length, fot.size);
  for (const [k, f] of F) if (f.dono) assert.equal(banco.ev[k][+f.dev][0], f.dono, "foto no item certo");
});
