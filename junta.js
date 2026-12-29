/* Junta o que dois aparelhos escreveram no MESMO simulado (ex.: celular tirando foto e PC preenchendo).
   base = a última versão que este aparelho e o banco tinham em comum; meu = como está aqui; deles = como está no banco.
   Vale o que cada um MUDOU em relação à base, campo por campo e item por item. Regras:
   - campo mudado só de um lado: fica a mudança; mudado dos dois lados: vale o deste aparelho (é quem está salvando agora);
   - item (acionador, detector, linha de medição…) adicionado de qualquer lado: ficam todos;
   - item removido de um lado e alterado do outro: fica (não se perde o que foi escrito);
   - foto: só sai se alguém tocou em apagar (lista fotosDel); nunca por "não estar na lista do outro".
   Cada item tem um código em e.rid (na mesma ordem da lista); a foto aponta para o item pela posição (dev), que é refeita aqui.
   Usado por simulado.html. Testes: node --test ferramentas/testes/junta.test.js */
(function (raiz, fabrica) {
  const j = fabrica();
  if (typeof module === "object" && module.exports) module.exports = j;
  else raiz.JUNTA = j;
})(typeof self !== "undefined" ? self : this, function () {
  const LISTAS = ["acion", "det", "aviso", "mod", "rep", "press", "ac", "nc", "inter", "nctx", "intx"];
  const MED = ["alim", "lacos", "sirenes"];
  // lugar da foto -> lista de onde vem o item
  const FOTO_DE = { acion: "acion", det: "det", aviso: "aviso", catracas: "mod", elev: "mod", modulos: "mod", repet: "rep", press: "press", nctx: "nctx", intx: "intx", alim: "alim", lacos: "lacos", sirenes: "sirenes" };
  const clona = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const ordena = (x) => (Array.isArray(x) ? x.map(ordena) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, ordena(x[k])])) : x);
  const igual = (a, b) => a === b || JSON.stringify(ordena(a)) === JSON.stringify(ordena(b));
  const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);

  function tres(b, m, d) {
    if (igual(m, b)) return clona(d);
    if (igual(d, b) || igual(m, d)) return clona(m);
    if (obj(m) && obj(d)) {
      const r = {};
      for (const k of new Set([...Object.keys(d), ...Object.keys(m)])) {
        const v = tres(obj(b) ? b[k] : undefined, m[k], d[k]);
        if (v !== undefined) r[k] = v;
      }
      return r;
    }
    if (Array.isArray(m) && Array.isArray(d) && m.length === d.length) return m.map((x, i) => tres(Array.isArray(b) ? b[i] : undefined, x, d[i]));
    return clona(m);
  }

  // código de cada item: os gravados em rid; o que faltar (documento antigo ou gravado por versão antiga) sai da posição
  function ids(e, k, n) {
    const l = ((e.rid || {})[k] || []).slice(0, n),
      vistos = new Set(l);
    for (let i = l.length; i < n; i++) {
      let id = "n" + i;
      while (vistos.has(id)) id += "_";
      vistos.add(id);
      l.push(id);
    }
    return l;
  }
  const temLab = (e) => !!(e && e.lab && e.med && e.ant);

  // separa o ensaio em: itens por código, fotos por código e o resto
  function abre(e0, comMed) {
    const e = clona(e0) || {};
    const x = { ids: {}, itens: {}, fotos: {}, ordem: [], del: e.fotosDel || [] };
    e.ev = e.ev || {};
    for (const k of LISTAS) {
      const l = e.ev[k] || [];
      x.ids[k] = ids(e, k, l.length);
      x.itens[k] = Object.fromEntries(l.map((r, i) => [x.ids[k][i], r]));
      delete e.ev[k];
    }
    for (const k of MED) {
      const n = Math.max(...["lab", "ant", "med"].map((g) => (((e[g] || {})[k]) || []).length));
      x.ids[k] = ids(e, k, n);
      if (!comMed) continue;
      x.itens[k] = Object.fromEntries(x.ids[k].map((id, i) => [id, { lab: e.lab[k] && e.lab[k][i], ant: e.ant[k] && e.ant[k][i], med: e.med[k] && e.med[k][i] }]));
      for (const g of ["lab", "ant", "med"]) if (e[g]) delete e[g][k];
    }
    for (const [slot, l] of Object.entries(e.fotos || {}))
      for (const f of l || []) {
        if (!f || !f.id || x.fotos[f.id]) continue;
        const { dev, ...r } = f,
          lista = FOTO_DE[slot],
          tem = dev !== "" && dev != null;
        x.fotos[f.id] = { ...r, slot, item: tem ? (lista ? x.ids[lista][+dev] || "" : String(dev)) : "" };
        x.ordem.push(f.id);
      }
    delete e.fotos;
    delete e.fotosDel;
    delete e.rid;
    delete e.rev;
    x.resto = e;
    return x;
  }
  function itens(b, m, d, k) {
    const B = b.itens[k] || {},
      M = m.itens[k] || {},
      D = d.itens[k] || {},
      saida = [],
      r = {};
    const poe = (id) => {
      if (id in r) return;
      const eB = id in B, eM = id in M, eD = id in D;
      if (eB && !eM && igual(D[id], B[id])) return; // removido aqui
      if (eB && !eD && igual(M[id], B[id])) return; // removido no outro
      r[id] = eM && eD ? tres(B[id], M[id], D[id]) : clona(eM ? M[id] : D[id]);
      saida.push(id);
    };
    (d.ids[k] || []).filter((id) => id in D).forEach(poe);
    (m.ids[k] || []).filter((id) => id in M).forEach(poe);
    return [saida, r];
  }

  function junta(base, meu, deles) {
    const comMed = [base, meu, deles].every(temLab);
    const b = abre(base, comMed),
      m = abre(meu, comMed),
      d = abre(deles, comMed);
    const e = tres(b.resto, m.resto, d.resto);
    e.ev = e.ev || {};
    e.rid = {};
    for (const k of LISTAS) {
      const [l, r] = itens(b, m, d, k);
      e.rid[k] = l;
      e.ev[k] = l.map((id) => r[id]);
    }
    for (const k of MED) {
      if (!comMed) {
        e.rid[k] = ids({ rid: { [k]: m.ids[k] } }, k, ((e.med || {})[k] || []).length);
        continue;
      }
      const [l, r] = itens(b, m, d, k);
      e.rid[k] = l;
      for (const g of ["lab", "ant", "med"]) (e[g] = e[g] || {})[k] = l.map((id) => r[id][g] || []);
    }
    const del = new Set([...d.del, ...m.del]);
    e.fotosDel = [...del];
    e.fotos = {};
    for (const id of new Set([...d.ordem, ...m.ordem])) {
      if (del.has(id)) continue;
      const M = m.fotos[id], D = d.fotos[id];
      const { slot, item, ...f } = M && D ? tres(b.fotos[id], M, D) : clona(M || D);
      const lista = FOTO_DE[slot];
      let dev = "";
      if (item !== "") {
        const i = lista ? e.rid[lista].indexOf(item) : +item;
        dev = i >= 0 ? String(i) : "";
      }
      (e.fotos[slot] = e.fotos[slot] || []).push({ ...f, dev });
    }
    e.rev = Math.max(+(deles || {}).rev || 0, +(meu || {}).rev || 0);
    return e;
  }
  // mesmo conteúdo? (não olha o número da versão nem lugar de foto vazio)
  const limpa = (e) => {
    const { rev, rid, fotosDel, ...r } = e || {};
    return { ...r, ev: Object.fromEntries(Object.entries(r.ev || {}).filter(([, l]) => !Array.isArray(l) || l.length)), fotos: Object.fromEntries(Object.entries(r.fotos || {}).filter(([, l]) => l && l.length)) };
  };
  const mesmo = (a, b) => igual(limpa(a), limpa(b));
  return { junta, mesmo, ids, LISTAS, MED };
});
