/* ==========================================================================
   REGRAS DE CÁLCULO DO DIÁRIO TÉCNICO (um lugar só)

   Tudo que o sistema CONTA ou CLASSIFICA fica aqui e é usado pelo diário (index.html),
   pelo inventário (inventario.html), pela planilha exportada e pelo conector do Claude.
   Mudou uma regra? Mude só aqui. Nenhuma tela deve ter conta própria.

   Regras principais:
   - VAZIO (canal/posição sem equipamento) não é dispositivo: não entra em total, disponibilidade,
     senha a confirmar, pendência, quadro, pavimento, tipo, nem na capacidade em uso.
   - Disponibilidade = (ONLINE + OPERANDO) ÷ (ONLINE + OPERANDO + FALHA + OFFLINE).
   - Pendência em aberto = aberta, não desconsiderada e de dispositivo que não está VAZIO.
   - Capacidade: o sistema conta os dispositivos ligados. O número digitado à mão só completa a
     contagem (equipamentos em uso que ainda não estão no cadastro); nunca esconde uma mudança.

   Sem dependências e sem acesso a tela ou banco. Funciona no navegador (REGRAS) e no Worker (import).
   Testes: ferramentas/testes/regras.test.js
   ========================================================================== */
const REGRAS = (() => {
  "use strict";

  /* ---------------- texto e datas ---------------- */
  const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const chave = (s) => semAcento(s).toUpperCase().replace(/\s+/g, " ").trim(); // compara TAG, quadro, NVR… sem acento, caixa e espaço a mais
  const dia = (iso) => {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
  };
  // dias corridos entre duas datas (só a data conta, não a hora): ontem → hoje = 1. "" se faltar uma delas
  const diasEntre = (a, b) => {
    const x = dia(a),
      y = dia(b);
    return x === null || y === null ? "" : Math.round((y - x) / 864e5);
  };
  const idade = (iso, hoje) => Math.max(0, diasEntre(iso, hoje) || 0);
  const media = (l) => {
    const n = l.filter((x) => typeof x === "number" && !isNaN(x));
    return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null;
  };

  /* ---------------- comparação de documentos ---------------- */
  // texto igual para conteúdos iguais, mesmo com as chaves em outra ordem
  const estavel = (x) =>
    Array.isArray(x) ? "[" + x.map(estavel).join(",") + "]" : x && typeof x === "object" ? "{" + Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + estavel(x[k])).join(",") + "}" : JSON.stringify(x === undefined ? null : x);
  const igual = (a, b) => estavel(a) === estavel(b);
  /* o que mudou de base para novo: { campos: { chave: valor ou undefined (apagada) }, lista: itens acrescentados em listas só de acréscimo (ex.: historico) }.
     Serve para gravar só o que esta tela alterou, sem voltar atrás o que outra pessoa salvou no mesmo documento */
  function difDoc(base, novo, soAcrescimo = []) {
    const campos = {},
      lista = {};
    for (const k of new Set([...Object.keys(base || {}), ...Object.keys(novo || {})])) {
      if (igual(base[k], novo[k]) && base[k] === undefined === (novo[k] === undefined)) continue;
      if (soAcrescimo.includes(k) && Array.isArray(novo[k])) {
        const B = new Set((base[k] || []).map(estavel)),
          N = new Set(novo[k].map(estavel));
        if ([...B].every((x) => N.has(x))) {
          lista[k] = novo[k].filter((x) => !B.has(estavel(x)));
          continue;
        }
      }
      campos[k] = novo[k];
    }
    return { campos, lista, vazio: !Object.keys(campos).length && !Object.values(lista).some((l) => l.length) };
  }

  /* ---------------- situação do dispositivo ---------------- */
  const STATUS = ["ONLINE", "OPERANDO", "FALHA", "OFFLINE", "VAZIO"];
  const ST_OK = ["ONLINE", "OPERANDO"];
  const SEM_REDE = ["OFFLINE", "FALHA"];
  // "VERIFICAR" deixou de existir (virou FALHA); ON/NORMAL e OFF vêm de planilhas antigas
  const normStatus = (x) => {
    const v = String(x || "").trim().toUpperCase();
    return v === "VERIFICAR" ? "FALHA" : v === "ON" || v === "NORMAL" ? "ONLINE" : v === "OFF" ? "OFFLINE" : v;
  };
  const ehVazio = (it) => !!it && normStatus(it.status) === "VAZIO";
  const ehOk = (it) => !!it && ST_OK.includes(normStatus(it.status));
  const semRede = (it) => !!it && SEM_REDE.includes(normStatus(it.status));
  const ativos = (l) => (l || []).filter((it) => it && !ehVazio(it));

  // situação trocada de um dispositivo sem reler o inventário todo: acerta o resumo gravado do cliente
  function trocaNoResumo(r, sis, antes, depois) {
    const a = normStatus(antes),
      b = normStatus(depois);
    if (!r || !r.status || a === b) return false;
    const st = r.status;
    st[a || "-"] = Math.max(0, (st[a || "-"] || 0) - 1);
    if (!st[a || "-"]) delete st[a || "-"];
    st[b || "-"] = (st[b || "-"] || 0) + 1;
    const d = (a === "VAZIO" ? 1 : 0) - (b === "VAZIO" ? 1 : 0); // saiu de VAZIO: passa a contar; virou VAZIO: deixa de contar
    if (d) {
      r.total = Math.max(0, (r.total || 0) + d);
      r.vazios = Math.max(0, (r.vazios || 0) - d);
      if (r.sistemas && sis in r.sistemas) r.sistemas[sis] = Math.max(0, r.sistemas[sis] + d);
    }
    return true;
  }

  // porcentagem com 1 casa; nunca arredonda para 100% (nem para 0%) o que não é
  const pct1 = (a, b) => {
    if (!b) return 0;
    const p = Math.round((a / b) * 1000) / 10;
    return a < b && p >= 100 ? 99.9 : a > 0 && p <= 0 ? 0.1 : p;
  };
  function contaStatus(itens) {
    const r = { total: 0, vazios: 0, online: 0, falha: 0, offline: 0, semStatus: 0, outros: 0, base: 0, disp: 0, status: {} };
    for (const it of itens || []) {
      const s = normStatus(it.status);
      r.status[s || "-"] = (r.status[s || "-"] || 0) + 1;
      if (s === "VAZIO") {
        r.vazios++;
        continue;
      }
      r.total++;
      if (ST_OK.includes(s)) r.online++;
      else if (s === "FALHA") r.falha++;
      else if (s === "OFFLINE") r.offline++;
      else if (!s) r.semStatus++;
      else r.outros++; // status fora da lista (vira alerta)
    }
    r.base = r.online + r.falha + r.offline;
    r.disp = pct1(r.online, r.base);
    return r;
  }
  // mesma conta a partir do resumo gravado no cliente ({ status: { ONLINE: n, "-": n } })
  const contaDoResumo = (r) => {
    const st = (r && r.status) || {};
    return contaStatus(Object.entries(st).flatMap(([s, n]) => Array.from({ length: n }, () => ({ status: s === "-" ? "" : s }))));
  };

  /* ---------------- TAG e IP ---------------- */
  const temTag = (it) => !!chave(it && it.tag) && !/^-+$/.test(chave(it && it.tag));
  const tagDe = (it) => (temTag(it) ? String(it.tag).trim() : "");
  const ipValido = (s) => /^(\d{1,3}\.){3}\d{1,3}$/.test(s || "") && String(s).split(".").every((n) => +n <= 255);
  // a TAG aparece no texto como palavra inteira ("CAM 1" não casa com "CAM 10")
  const citaTag = (texto, tag) => {
    const t = chave(texto),
      g = chave(tag);
    if (g.length < 4) return false;
    for (let i = t.indexOf(g); i >= 0; i = t.indexOf(g, i + 1)) {
      const a = t[i - 1] || " ",
        d = t[i + g.length] || " ";
      if (!/[A-Z0-9]/.test(a) && !/[A-Z0-9]/.test(d)) return true;
    }
    return false;
  };

  /* ---------------- pavimento ---------------- */
  // padroniza: TER/TR/TE → TÉRREO; 1 SS, 1° SUBSOLO, SUBSOLO 1 → 1SS; 9 ANDAR, 9PAV, 9° PAVIMENTO → 09P …  devolve [valor, reconhecido?]
  function normPav(p) {
    const s = String(p ?? "").replace(/\s+/g, " ").trim().toUpperCase().replace(/º/g, "°");
    if (!s || /^-+$/.test(s)) return ["", true];
    const t = semAcento(s);
    if (["TERREO", "TER", "TE", "TR"].includes(t)) return ["TÉRREO", true];
    if (["MEZ", "MEZANINO"].includes(t)) return ["MEZANINO", true];
    if (["COB", "COBERTURA"].includes(t)) return ["COBERTURA", true];
    let m = t.match(/^(\d+)\s*°?\s*(?:SS|SUB|SUBSOLO)$/) || t.match(/^(?:SS|SUB|SUBSOLO)\s*(\d+)\s*°?$/);
    if (m) return [`${parseInt(m[1], 10)}SS`, true];
    m = t.match(/^(\d+)\s*(?:°|°?\s*(?:P|PAV|PAVIMENTO|PAVTO|ANDAR|ANADAR))$/) || t.match(/^(?:PAV|PAVIMENTO|ANDAR)\s*(\d+)\s*°?$/);
    if (m) return [`${String(parseInt(m[1], 10)).padStart(2, "0")}P`, true];
    return [s, false];
  }
  function ordemPav(p) {
    let m = String(p).match(/^(\d+)SS$/);
    if (m) return [0, -m[1], ""];
    if (p === "TÉRREO") return [1, 0, ""];
    if (p === "MEZANINO") return [2, 0, ""];
    m = String(p).match(/^(\d+)P$/);
    if (m) return [3, +m[1], ""];
    if (p === "COBERTURA") return [4, 0, ""];
    return [5, 0, String(p)];
  }
  // do subsolo mais fundo até a cobertura
  const cmpPav = (a, b) => {
    const x = ordemPav(a),
      y = ordemPav(b);
    return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2], "pt-BR");
  };

  /* ---------------- o que é cada equipamento ---------------- */
  const tipoN = (it) => chave(it && it.tipo);
  const ehQuadro = (it) => /QUADRO|SWITCH/.test(tipoN(it)); // quadro de distribuição ou o switch PoE dele
  const ehNvr = (it) => !ehQuadro(it) && (/\b(NVR|DVR)\b/.test(tipoN(it)) || /^(NVR|DVR)\b/.test(chave(it && it.tag)));
  const ehServidor = (it) => /\b(SERVIDOR|SERVER|COMPUTADOR|WORKSTATION|DESKTOP)\b/.test(tipoN(it));
  const ehRepetidora = (it) => /REPETIDORA/.test(tipoN(it));
  const ehCentral = (it) => /CENTRAL|PAINEL|REPETIDORA/.test(tipoN(it));
  const ehCentralPrincipal = (it) => ehCentral(it) && !ehRepetidora(it);
  // central, painel, controladora, gravador e servidor podem ter vários problemas diferentes ao mesmo tempo (ex.: laços de uma central)
  const variasPendencias = (it) => /CENTRAL|PAINEL|CONTROLADORA|NVR|DVR|SERVIDOR/.test(`${tipoN(it)} ${chave(it && it.tag)}`);
  // "NVR 1", "NVR 01", "DVR1" e "1" são o mesmo gravador
  const chaveNvr = (x) => {
    const m = chave(x).match(/^(?:NVR|DVR)?[\s_-]*0*(\d+)$/);
    return m ? "N" + m[1] : chave(x);
  };

  /* ---------------- ligações (quadro → dispositivos, NVR → câmeras) ----------------
     inv = { SISTEMA: { itens: [...] } } */
  const todosItens = (inv) => Object.entries(inv || {}).flatMap(([sis, d]) => ((d && d.itens) || []).map((it) => ({ sis, it })));
  const mesmoQuadro = (it, q) => !!chave(it.quadro) && temTag(q) && chave(it.quadro) === chave(q.tag) && it.id !== q.id;
  const posicoesDoQuadro = (inv, q) => todosItens(inv).filter((x) => mesmoQuadro(x.it, q)); // com os VAZIO
  const ligadosAo = (inv, q) => posicoesDoQuadro(inv, q).filter((x) => !ehVazio(x.it));
  const quadroDoItem = (inv, it) => (it && chave(it.quadro) ? todosItens(inv).find((x) => ehQuadro(x.it) && mesmoQuadro(it, x.it)) || null : null);
  // canal de NVR é câmera: quadro, switch, servidor e outro NVR com o campo NVR preenchido não ocupam canal
  const ocupaCanal = (it) => !!chave(it.nvr) && !/^-+$/.test(chave(it.nvr)) && !ehNvr(it) && !ehQuadro(it) && !ehServidor(it);
  const canaisDoNvr = (inv, sis, nvr) => ((inv[sis] && inv[sis].itens) || []).filter((x) => x.id !== nvr.id && ocupaCanal(x) && chaveNvr(x.nvr) === chaveNvr(nvr.tag)); // com os VAZIO

  /* ---------------- capacidade ----------------
     capacidade  = tamanho do equipamento (canais, portas, endereços…)
     emUso       = total em uso digitado à mão (só quando é maior que o que está cadastrado)
     emUsoVaz    = quantas posições VAZIO havia quando o número foi digitado */
  function sugereUnid(sis, it) {
    const t = tipoN(it);
    if (ehNvr(it)) return "canais";
    if (ehQuadro(it)) return "portas";
    if (ehCentral(it)) return sis === "SDAI" ? "endereços" : "zonas";
    if (/CONTROLADORA/.test(t)) return "saídas";
    if (/AMPLIFICADOR/.test(t)) return "zonas";
    return "";
  }
  // posições já cadastradas do equipamento: { lig: em uso, vazios, pos: todas, como, porLaco } ou null quando não há o que contar
  function posicoes(inv, sis, it) {
    let pos = null,
      como = "",
      porLaco;
    if (ehNvr(it)) {
      pos = canaisDoNvr(inv, sis, it);
      como = "câmeras com este NVR";
    } else if (ehQuadro(it)) {
      pos = posicoesDoQuadro(inv, it).map((x) => x.it);
      como = "dispositivos ligados a este quadro";
    } else if (sis === "SDAI" && ehCentralPrincipal(it)) {
      const L = ((inv[sis] && inv[sis].itens) || []).filter((x) => x.id !== it.id);
      if (ativos(L).some((x) => ehCentralPrincipal(x) && chave(x.tag) !== chave(it.tag))) return null; // mais de uma central: não dá para saber de qual é cada dispositivo
      pos = L.filter((x) => !ehCentral(x) && !ehServidor(x));
      como = "dispositivos do SDAI";
      porLaco = {};
      ativos(pos).forEach((x) => x.laco && (porLaco[x.laco] = (porLaco[x.laco] || 0) + 1));
    }
    if (!pos || !pos.length) return null;
    const lig = ativos(pos);
    return { n: lig.length, lig, vazios: pos.length - lig.length, pos: pos.length, ids: pos.map((x) => x.id), como, ...(porLaco ? { porLaco } : {}) };
  }
  const temNumero = (x) => x !== undefined && x !== null && x !== "" && !isNaN(+x) && +x >= 0;
  function capacidade(inv, sis, it) {
    const cap = temNumero(it.capacidade) ? +it.capacidade : 0;
    const au = posicoes(inv, sis, it);
    const digitado = temNumero(it.emUso) ? +it.emUso : null;
    if (!cap && !au && digitado === null) return null;
    let uso = au ? au.n : null,
      extra = 0; // em uso informado à mão, sem cadastro no sistema
    if (digitado !== null) {
      if (!au) uso = digitado;
      else {
        // o que virou VAZIO depois de digitar sai da conta; e não dá para ter mais "sem cadastro" do que posições que sobram
        const viraram = temNumero(it.emUsoVaz) ? Math.max(0, au.vazios - +it.emUsoVaz) : 0;
        extra = Math.max(0, digitado - viraram - au.n);
        if (cap) extra = Math.min(extra, Math.max(0, cap - au.pos));
        uso = au.n + extra;
      }
    }
    const livres = cap && uso !== null ? cap - uso : null;
    const razao = cap && uso !== null ? uso / cap : null;
    const pct = razao === null ? null : razao < 1 ? Math.min(99, Math.round(razao * 100)) : Math.round(razao * 100);
    const nivel = razao === null ? "" : razao > 1 ? "acima" : razao === 1 ? "maximo" : razao >= 0.9 ? "cheio" : razao >= 0.75 ? "alto" : "ok";
    return { cap, unid: it.capUnid || sugereUnid(sis, it), uso, au, contado: au ? au.n : null, extra, digitado, manual: digitado !== null && (!au || extra > 0), auto: !!au && !extra, livres, pct, nivel };
  }
  /* o que guardar quando alguém digita o "em uso" (ou importa da planilha):
     - igual ou menor que a contagem, ou todas as posições já cadastradas → não guarda (o sistema conta sozinho);
     - maior → guarda o total e quantas posições VAZIO havia, para a conta continuar certa depois */
  function ajustaEmUso(inv, sis, it) {
    const n = { ...it };
    if (!temNumero(n.emUso)) {
      delete n.emUso;
      delete n.emUsoVaz;
      return n;
    }
    n.emUso = +n.emUso;
    const au = posicoes(inv, sis, n),
      cap = temNumero(n.capacidade) ? +n.capacidade : 0;
    if (au && (n.emUso <= au.n || (cap && au.pos >= cap))) {
      delete n.emUso;
      delete n.emUsoVaz;
    } else n.emUsoVaz = au ? au.vazios : 0;
    return n;
  }
  /* dispositivo excluído ou mudado para outro NVR/quadro: sai também do total digitado do equipamento onde estava
     (senão ele passaria a contar como "em uso sem cadastro"). Altera os equipamentos em depois; devolve [[sistema, id], …] dos que mudaram */
  function acompanhaUso(antes, depois) {
    const mud = [];
    for (const { sis, it } of todosItens(depois)) {
      if (!temNumero(it.emUso)) continue;
      const a = todosItens(antes).find((x) => x.sis === sis && x.it.id === it.id);
      const pa = a && posicoes(antes, sis, a.it);
      if (!pa) continue;
      const pd = posicoes(depois, sis, it),
        ficou = new Set(pd ? pd.ids : []);
      const saiu = pa.lig.filter((x) => !ficou.has(x.id)).length;
      if (!saiu) continue;
      it.emUso = Math.max(0, capacidade(antes, sis, a.it).uso - saiu);
      const n = ajustaEmUso(depois, sis, it);
      delete it.emUso;
      delete it.emUsoVaz;
      Object.assign(it, n);
      mud.push([sis, it.id]);
    }
    return mud;
  }
  // soma dos NVRs que têm capacidade e uso conhecidos
  function totalNvr(inv) {
    const l = todosItens(inv)
      .filter((x) => ehNvr(x.it) && !ehVazio(x.it))
      .map((x) => capacidade(inv, x.sis, x.it))
      .filter((c) => c && c.cap && c.uso !== null);
    const cap = l.reduce((a, c) => a + c.cap, 0),
      uso = l.reduce((a, c) => a + c.uso, 0);
    return l.length ? { nvrs: l.length, cap, uso, livres: cap - uso, pct: uso < cap ? Math.min(99, Math.round((uso / cap) * 100)) : Math.round((uso / cap) * 100) } : null;
  }

  /* ---------------- pendências ---------------- */
  const idsVazios = (inv) => new Set(todosItens(inv).filter((x) => ehVazio(x.it)).map((x) => x.it.id));
  // vazios = Set com os IDs dos dispositivos VAZIO do MESMO cliente (os IDs se repetem entre clientes)
  const pendVale = (p, vazios) => !!p && !p.desconsiderada && !(p.aberta && p.dispId && vazios && vazios.has(p.dispId));
  const pendAberta = (p, vazios) => !!p && !!p.aberta && pendVale(p, vazios);
  const pendConcluida = (p) => !!p && !p.aberta && !p.desconsiderada;
  const diasParaConcluir = (l) => media(l.filter(pendConcluida).map((p) => diasEntre(p.criada, p.concluidaEm)).filter((x) => x !== "" && x >= 0));

  /* ---------------- um dispositivo = uma pendência aberta ----------------
     Vale para tudo que abre pendência: visita, aba Pendências, inventário, reabrir. Exceção: central, painel, controladora,
     gravador e servidor podem ter mais de uma, desde que o problema seja diferente (ver variasPendencias). */
  const cheio = (v) => (Array.isArray(v) ? v.some(cheio) : !!chave(v));
  // aberta sozinha pelo inventário e em que ninguém escreveu nada ainda: só ela pode ser juntada ou apagada pelo sistema
  const pendAuto = (p) => !!p && p.origem === "inventário" && !["acoes", "diag", "solucao", "obs", "texto"].some((k) => cheio(p[k])) && (!cheio(p.problema) || /NO INVENTARIO|SEM REDE/.test(chave(p.problema)));
  const textoPend = (p) => chave(p.problema || p.titulo);
  const pesoPend = (p) => (p.problemaId ? 8 : 0) + (p.causa && p.causa !== "diag" ? 4 : 0) + (cheio(p.acoes) || cheio(p.diag) || cheio(p.solucao) ? 2 : 0) + (p.historico || []).length / 100;
  const melhorPend = (l) => l.slice().sort((a, b) => pesoPend(b) - pesoPend(a) || String(a.criada || "").localeCompare(String(b.criada || "")))[0];
  // a pendência já aberta que cobre a "nova" (undefined = pode abrir). disp = o dispositivo no inventário (tipo e tag)
  const pendJaAberta = (pends, nova, disp) => {
    if (!nova || !nova.dispId) return undefined;
    const varias = variasPendencias(disp || { tag: nova.dispTag });
    const l = (pends || []).filter((x) => pendAberta(x) && x.id !== nova.id && x.dispId === nova.dispId && (!x.clienteId || !nova.clienteId || x.clienteId === nova.clienteId) && (!varias || textoPend(x) === textoPend(nova)));
    return l.find((x) => !pendAuto(x)) || l[0];
  };
  /* dispositivos com pendência repetida (pends de UM cliente; itemDe = id → dispositivo):
     fica = a que continua, sai = automáticas que podem ser juntadas nela, conferir = duas ou mais escritas por técnico (só uma pessoa decide) */
  const pendRepetidas = (pends, itemDe = () => null) => {
    const por = new Map();
    (pends || []).filter((p) => pendAberta(p) && p.dispId).forEach((p) => (por.get(p.dispId) || por.set(p.dispId, []).get(p.dispId)).push(p));
    const r = [];
    for (const [dispId, l] of por) {
      if (l.length < 2) continue;
      const autos = l.filter(pendAuto),
        esc = l.filter((p) => !pendAuto(p));
      if (variasPendencias(itemDe(dispId) || { tag: l[0].dispTag })) {
        if (autos.length > 1) r.push({ dispId, fica: melhorPend(autos), sai: autos.filter((p) => p !== melhorPend(autos)), conferir: [] });
        continue;
      }
      const fica = melhorPend(esc.length ? esc : autos);
      r.push({ dispId, fica, sai: autos.filter((p) => p !== fica), conferir: esc.length > 1 ? esc : [] });
    }
    return r;
  };
  // junta as repetidas na que fica: completa o que estava em branco, soma as ações e vale a data mais antiga
  const juntaPend = (fica, sai) => {
    const f = { ...fica };
    for (const x of sai) {
      if ((!f.causa || f.causa === "diag") && x.causa && x.causa !== "diag") f.causa = x.causa;
      if (!f.problemaId && x.problemaId) Object.assign(f, { problemaId: x.problemaId, problemaNome: x.problemaNome });
      ["problema", "diag", "solucao", "obs", "texto"].forEach((k) => !cheio(f[k]) && cheio(x[k]) && (f[k] = x[k]));
      if (cheio(x.acoes)) f.acoes = [...new Set([...(f.acoes || []), ...x.acoes])];
      if (x.criada && String(x.criada) < String(f.criada || "9")) f.criada = x.criada;
    }
    return f;
  };
  // pendências × dispositivos: o total conta registros; dispositivos conta cada um uma vez
  const contaPend = (abertas) => {
    const n = new Map();
    abertas.filter((p) => p.dispId).forEach((p) => n.set(p.dispId, [...(n.get(p.dispId) || []), p]));
    return { total: abertas.length, dispositivos: n.size, semDisp: abertas.filter((p) => !p.dispId).length, comMais: [...n].filter(([, l]) => l.length > 1).map(([id, l]) => ({ id, tag: l[0].dispTag || "", n: l.length })) };
  };

  /* ---------------- senha escrita em texto livre ----------------
     Logins e senhas têm lugar próprio no inventário. Se alguém escreveu uma na observação ou na pendência, ela é escondida no que sai
     do sistema (conector do Claude e planilha "sem senhas"). Na dúvida, esconde: "senha" seguida de : ou de algo com número. */
  const RE_CRED = /\b(senhas?|password|passwd|pwd|pin|acesso remoto|c[oó]digo (?:remoto|mestre|de acesso|do instalador|instalador))\b([^\n;:=]{0,25}?)(\s*[:=]\s*\S+|\s+\S*\d\S*)|\b(login|usu[aá]rio|user)\s*[:=]\s*\S+/gi;
  const semSenha = (v) =>
    typeof v === "string"
      ? v.replace(RE_CRED, (m, a, meio, _, b) => `${a ? a + meio : b}: [oculto]`)
      : Array.isArray(v)
        ? v.map(semSenha)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, semSenha(x)]))
          : v;

  /* ---------------- causas de falha (lista fixa) ---------------- */
  const CAUSAS = [
    ["diag", "—", "A diagnosticar", ""],
    ["fibra", "Infraestrutura de rede", "Fibra rompida", "contrato"],
    ["cabo", "Infraestrutura de rede", "Cabo de rede rompido", "contrato"],
    ["switch", "Infraestrutura de rede", "Switch / PoE com defeito", "contrato"],
    ["radio", "Infraestrutura de rede", "Rádio / antena", "contrato"],
    ["conector", "Infraestrutura de rede", "Conector / patch cord", "contrato"],
    ["alim", "Energia", "Falta de alimentação", "contrato"],
    ["fonte", "Energia", "Fonte queimada", "contrato"],
    ["nobreak", "Energia", "Nobreak / estabilizador", "contrato"],
    ["disjuntor", "Energia", "Disjuntor desarmado", "contrato"],
    ["defeito", "Dispositivo", "Dispositivo com defeito (troca)", "controller"],
    ["lente", "Dispositivo", "Lente / visão comprometida", "controller"],
    ["ip", "Configuração", "IP em conflito / rede", "controller"],
    ["senha", "Configuração", "Senha / usuário", "controller"],
    ["firmware", "Configuração", "Firmware", "controller"],
    ["canal", "Configuração", "Canal mal configurado no NVR", "controller"],
    ["hd", "Gravação", "HD cheio ou com defeito", "controller"],
    ["nvr", "Gravação", "NVR / DVR travado ou com defeito", "controller"],
    ["obra", "Externo", "Obra no local", "cliente"],
    ["desligado", "Externo", "Desligado pelo cliente", "cliente"],
    ["vandal", "Externo", "Vandalismo", "cliente"],
    ["removido", "Externo", "Dispositivo removido", "cliente"],
    ["outro", "Outros", "Outro", ""],
  ].map(([id, g, n, r]) => ({ id, g, n, r }));
  const causaDe = (id) => CAUSAS.find((c) => c.id === id) || CAUSAS[0];

  /* ---------------- nomes dos sistemas: inventário ↔ catálogo ---------------- */
  const SIS_CAT = { "AUTOMAÇÃO": "SSCU", "SONORIZAÇÃO": "SSON" };
  const sisCat = (sis) => Object.entries(SIS_CAT).find(([k]) => chave(k) === chave(sis))?.[1] || sis;
  const sisInv = (sigla) => Object.entries(SIS_CAT).find(([, v]) => v === sigla)?.[0] || sigla;

  return {
    semAcento, chave, diasEntre, idade, media, estavel, igual, difDoc,
    STATUS, ST_OK, SEM_REDE, normStatus, ehVazio, ehOk, semRede, ativos, pct1, contaStatus, contaDoResumo, trocaNoResumo,
    normPav, cmpPav,
    temTag, tagDe, ipValido, citaTag,
    ehQuadro, ehNvr, ehServidor, ehRepetidora, ehCentral, variasPendencias, chaveNvr,
    todosItens, posicoesDoQuadro, ligadosAo, quadroDoItem, ocupaCanal, canaisDoNvr,
    sugereUnid, posicoes, capacidade, ajustaEmUso, acompanhaUso, totalNvr,
    idsVazios, pendVale, pendAberta, pendConcluida, diasParaConcluir,
    semSenha, pendAuto, pendJaAberta, pendRepetidas, juntaPend, contaPend,
    CAUSAS, causaDe, SIS_CAT, sisCat, sisInv,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = REGRAS;
