      "use strict";
      /* ==================================================================
   1. UTILIDADES
   ================================================================== */
      const FBCFG = window.FIREBASE_CONFIG || {};
      const USE_FB = !!FBCFG.apiKey && !String(FBCFG.apiKey).startsWith("SUA");

      const $ = (s, r = document) => r.querySelector(s);
      const pad = (n) => String(n).padStart(2, "0");
      const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const clone = (o) => JSON.parse(JSON.stringify(o));
      const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
      const hoje = () => {
        const d = new Date();
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      };
      const bd = (iso) => (iso ? String(iso).replace(/[<>&"'`]/g, "").split("-").reverse().join("/") : ""); // data gravada errada não vira HTML
      const roman = (n) => {
        const m = [
          [10, "X"],
          [9, "IX"],
          [5, "V"],
          [4, "IV"],
          [1, "I"],
        ];
        let r = "";
        for (const [v, s] of m)
          while (n >= v) {
            r += s;
            n -= v;
          }
        return r;
      };
      const byName = (a, b) => (a.unidade || "").localeCompare(b.unidade || "", "pt-BR");

      const STATUS_EQ = ["Funcionando normalmente", "Funcionando com ressalvas", "Não está funcionando"];
      const STATUS_ITEM = [
        "Concluído",
        "Aguardando orçamento",
        "Aguardando aprovação do orçamento",
        "Funcionando de forma paliativa",
        "Funcionando parcialmente",
      ];
      const CORRECOES = ["Em andamento", "Sugerida", "Solucionada", "Agendada"];
      const CFG_PADRAO = {
        tecnicos: ["Caiam Camargo"],
        equipe: "Equipe 5 - São Paulo 2",
        ini: "07:00",
        fim: "17:00",
        hora: "10:00",
        inatividade: 30,
      };

      // leituras que não respondem em 20 s viram erro com mensagem clara (em vez de a tela ficar parada)
      function comLimite(p, ms = 20000) {
        return new Promise((ok, no) => {
          const t = setTimeout(() => no(Object.assign(new Error("Sem resposta da rede. Tente de novo."), { code: "sem resposta da rede" })), ms);
          p.then(
            (v) => {
              clearTimeout(t);
              ok(v);
            },
            (e) => {
              clearTimeout(t);
              no(e);
            },
          );
        });
      }
      let _avisoRede = 0;
      function avisaRede(c, e) {
        console.error("listen " + c, e);
        if (Date.now() - _avisoRede > 30000) {
          _avisoRede = Date.now();
          toast("Não consegui atualizar os dados. Verifique a internet.");
        }
      }
      function toast(msg) {
        const t = $("#toast");
        t.textContent = msg;
        t.style.display = "block";
        clearTimeout(toast.t);
        toast.t = setTimeout(() => (t.style.display = "none"), 3500);
      }

      /* ==================================================================
   2. CATÁLOGO INICIAL (sistemas, tipos de equipamento, perfis)
   ================================================================== */
      function seedCat() {
        const I = ["Inspeção visual", "Verificação de dispositivos online", "Verificação de eventos", "Verificação de comunicação em rede"];
        const SW = [
          "Teste de comunicação com os periféricos",
          "Limpeza de disco (C:)",
          "Validação do gerenciamento de serviços",
          "Análise e backup do banco de dados",
        ];
        const C = [
          "Inspeção visual",
          "Limpeza do dispositivo",
          "Reaperto dos conectores e dos fixadores",
          "Verificação de comunicação com o sistema",
          "Teste de alimentação",
        ];
        const T = (sis, nome, extra, perfis) => ({ id: uid(), sis, nome, extra, perfis: perfis.map(([n, a]) => ({ nome: n, atv: a })) });
        return {
          id: "dados",
          sis: [
            { sigla: "CFTV", nome: "Circuito fechado de televisão" },
            { sigla: "SCA", nome: "Sistema de controle de acesso" },
            { sigla: "SAI", nome: "Sistema de alarme de intrusão" },
            { sigla: "SSCU", nome: "Sistema de supervisão e controle de utilidades" },
            { sigla: "SSON", nome: "Sistema de sonorização" },
            { sigla: "SDAI", nome: "Sistema de detecção e alarme de incêndio" },
          ],
          tipos: [
            T("CFTV", "NVR", "dias", [
              [
                "Padrão",
                [
                  "Verificação do tempo de gravação",
                  "Verificação de gravação de cada câmera",
                  "Verificação do status do disco rígido",
                  "Teste de comunicação em rede",
                ],
              ],
            ]),
            T("CFTV", "Câmeras de vigilância", "", [
              [
                "Padrão",
                ["Inspeção visual", "Teste de infravermelho", "Limpeza", "Reaperto de parafusos", "Teste da fonte de alimentação"],
              ],
            ]),
            T("CFTV", "Servidor CFTV", "", [["Padrão", []]]),
            T("SCA", "Servidor SCA", "", [
              ["Inspeção", [...I, "Atualização do banco de dados"]],
              ["Software", SW],
            ]),
            T("SCA", "Controladoras e periféricos", "", [["Padrão", C]]),
            T("SAI", "Central de alarme", "", [["Padrão", [...I, "Teste de alimentação"]]]),
            T("SAI", "Teclados", "", [
              [
                "Padrão",
                [
                  "Inspeção visual",
                  "Limpeza do dispositivo",
                  "Reaperto dos conectores e dos fixadores",
                  "Verificação de comunicação",
                  "Verificação de falhas",
                ],
              ],
            ]),
            T("SSCU", "Servidor SSCU", "", [
              ["Inspeção", I],
              ["Software", SW],
            ]),
            T("SSCU", "Controladoras e gerenciadoras", "", [["Padrão", C]]),
            T("SSON", "Amplificadora / iPod / iPad", "", [
              [
                "Padrão",
                [
                  "Verificação do seu funcionamento",
                  "Verificação das suas configurações no sistema",
                  "Verificação da comunicação entre os periféricos",
                  "Teste de desempenho",
                  "Limpeza",
                ],
              ],
            ]),
            T("SDAI", "Painel SDAI", "", [["Padrão", ["Validação visual", "Limpeza", "Validação da alimentação da central"]]]),
            T("SDAI", "Módulo / chave de fluxo", "", [["Padrão", []]]),
          ],
        };
      }

      /* ==================================================================
   3. CAMADA DE BANCO DE DADOS
      - Firebase (produção): Firestore + login
      - Local (teste sem Firebase): localStorage
   ================================================================== */
      let DB = null;

      function makeLocalDB() {
        const key = (c) => "diario2:" + c;
        const read = (c) => {
          try {
            return JSON.parse(localStorage.getItem(key(c))) || {};
          } catch (e) {
            return {};
          }
        };
        const write = (c, o) => localStorage.setItem(key(c), JSON.stringify(o));
        const subs = [];
        const faixa = (a, x) => Object.entries(x).every(([op, y]) => (op === ">=" ? a >= y : op === "<=" ? a <= y : op === ">" ? a > y : op === "<" ? a < y : false));
        const ok = (d, f, v) =>
          !f ||
          (typeof f === "string" ? d[f] === v : Object.entries(f).every(([k, x]) => (x && typeof x === "object" && !Array.isArray(x) ? d[k] != null && faixa(d[k], x) : d[k] === x)));
        const rows = (c, f, v) =>
          Object.values(read(c))
            .filter((d) => ok(d, f, v))
            .map(clone);
        const notify = (c) => subs.filter((s) => s.col === c).forEach((s) => s.fire());
        window.addEventListener("storage", (e) => e.key && e.key.startsWith("diario2:") && notify(e.key.slice(8))); // outra aba gravou
        // arquivos dos simulados não cabem no localStorage: no modo local ficam no IndexedDB
        const arq = (modo, fn) =>
          new Promise((ok, no) => {
            const r = indexedDB.open("diario2-arq", 1);
            r.onupgradeneeded = () => r.result.createObjectStore("arq");
            r.onerror = () => no(r.error);
            r.onsuccess = () => {
              const t = r.result.transaction("arq", modo),
                q = fn(t.objectStore("arq"));
              t.oncomplete = () => {
                r.result.close();
                ok(q.result);
              };
              t.onerror = t.onabort = () => no(t.error);
            };
          });
        return {
          mode: "local",
          async criaLogin() {
            return uid();
          },
          async get(c, id) {
            if (c === SIMARQ || c === SDGRANDE) return (await arq("readonly", (s) => s.get(id))) || null;
            const d = read(c)[id];
            return d ? clone(d) : null;
          },
          async set(c, id, data) {
            if (c === SIMARQ || c === SDGRANDE) return arq("readwrite", (s) => s.put(clone(data), id));
            const o = read(c);
            o[id] = clone(data);
            write(c, o);
            notify(c);
          },
          async atualiza(c, id, fn) {
            const o = read(c);
            if (!o[id]) return false;
            const d = clone(o[id]);
            if (fn(d) === false) return false;
            o[id] = clone(d);
            write(c, o);
            notify(c);
            return true;
          },
          async del(c, id) {
            if (c === SIMARQ || c === SDGRANDE) return arq("readwrite", (s) => s.delete(id));
            const o = read(c);
            delete o[id];
            write(c, o);
            notify(c);
          },
          async list(c, f, v) {
            return rows(c, f, v);
          },
          listen(c, f, v, cb) {
            const s = { col: c, fire: () => cb(rows(c, f, v)) };
            subs.push(s);
            s.fire();
            return () => {
              const i = subs.indexOf(s);
              if (i >= 0) subs.splice(i, 1);
            };
          },
        };
      }

      /* Cópia local dos dados (cache do Firestore, para usar sem sinal): fica no navegador e inclui o que foi aberto no inventário.
         Ao sair da conta o aparelho é marcado, e a próxima abertura apaga a cópia antes de ligar o banco. */
      const marcaLimpeza = () => {
        try {
          localStorage.setItem("diario:limpar", "1");
        } catch (e) {}
      };
      async function apagaCopiaLocal(apaga) {
        try {
          if (localStorage.getItem("diario:limpar") !== "1" || !(await window.unicaAba())) return; // com outra aba aberta, apagar derrubaria a conexão dela
          await apaga();
          localStorage.removeItem("diario:limpar");
        } catch (e) {
          console.warn("cópia local", e.code || e.message); // outra aba do sistema aberta: tenta na próxima vez
        }
      }
      async function makeFirebaseDB() {
        const base = "https://www.gstatic.com/firebasejs/10.13.2/";
        const [appM, fsM, authM] = await Promise.all([
          import(base + "firebase-app.js"),
          import(base + "firebase-firestore.js"),
          import(base + "firebase-auth.js"),
        ]);
        const app = appM.initializeApp(FBCFG);
        // App Check (opcional): só liga se o config.js tiver a chave do reCAPTCHA (window.FIREBASE_APPCHECK_KEY)
        if (window.FIREBASE_APPCHECK_KEY) {
          try {
            const acM = await import(base + "firebase-app-check.js");
            if (location.hostname === "localhost" || location.hostname === "127.0.0.1") self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
            acM.initializeAppCheck(app, { provider: window.FIREBASE_APPCHECK_TIPO === "enterprise" ? new acM.ReCaptchaEnterpriseProvider(window.FIREBASE_APPCHECK_KEY) : new acM.ReCaptchaV3Provider(window.FIREBASE_APPCHECK_KEY), isTokenAutoRefreshEnabled: true });
          } catch (e) {
            console.warn("App Check não iniciou", e);
          }
        }
        let db;
        try {
          // cache no aparelho: permite anotar sem sinal e sincronizar depois
          // experimentalAutoDetectLongPolling: em redes móveis/proxies que travam a conexão em tempo real, o Firestore troca sozinho para um modo mais tolerante
          db = fsM.initializeFirestore(app, {
            localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }),
            experimentalAutoDetectLongPolling: true,
          });
        } catch (e) {
          console.warn("Sem cache offline", e);
          db = fsM.getFirestore(app);
        }
        await apagaCopiaLocal(() => fsM.clearIndexedDbPersistence(db));
        // só e-mail e senha: sem o módulo de login por janela (Google etc.), que carregaria programa de fora
        const auth = authM.initializeAuth(app, { persistence: [authM.indexedDBLocalPersistence, authM.browserLocalPersistence, authM.browserSessionPersistence] });
        const q = (c, f, v) => {
          const col = fsM.collection(db, c),
            w = !f ? [] : typeof f === "string" ? [[f, v]] : Object.entries(f);
          return w.length
            ? fsM.query(
                col,
                ...w.flatMap(([k, x]) => (x && typeof x === "object" && !Array.isArray(x) ? Object.entries(x).map(([op, y]) => fsM.where(k, op, y)) : [fsM.where(k, "==", x)])),
              )
            : col;
        };
        return {
          mode: "firebase",
          auth,
          authM,
          // true = tudo o que foi escrito neste aparelho já está no servidor
          tudoEnviado: (ms = 4000) => Promise.race([fsM.waitForPendingWrites(db).then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]).catch(() => false),
          // cria o login de outra pessoa sem deslogar quem está criando (usa uma segunda conexão)
          async criaLogin(email, senha) {
            const sec = appM.initializeApp(FBCFG, "sec" + Date.now()),
              a2 = authM.initializeAuth(sec, { persistence: authM.inMemoryPersistence }); // o login criado não fica guardado neste aparelho
            try {
              let cred;
              try {
                cred = await authM.createUserWithEmailAndPassword(a2, email, senha);
              } catch (e) {
                if (e.code === "auth/email-already-in-use") cred = await authM.signInWithEmailAndPassword(a2, email, senha);
                else throw e;
              }
              return cred.user.uid;
            } finally {
              try {
                await authM.signOut(a2);
              } catch (e) {}
              try {
                await appM.deleteApp(sec);
              } catch (e) {}
            }
          },
          async get(c, id) {
            const s = await comLimite(fsM.getDoc(fsM.doc(db, c, id)));
            return s.exists() ? s.data() : null;
          },
          async set(c, id, data) {
            await fsM.setDoc(fsM.doc(db, c, id), clone(data));
          },
          // lê, altera e grava numa operação só: se outro aparelho salvou no meio, o Firestore refaz com a versão nova
          async atualiza(c, id, fn) {
            const ref = fsM.doc(db, c, id);
            return fsM.runTransaction(db, async (t) => {
              const s = await t.get(ref);
              if (!s.exists()) return false;
              const d = clone(s.data());
              if (fn(d) === false) return false;
              t.set(ref, d);
              return true;
            });
          },
          async del(c, id) {
            await fsM.deleteDoc(fsM.doc(db, c, id));
          },
          async list(c, f, v) {
            const s = await comLimite(fsM.getDocs(q(c, f, v)));
            return s.docs.map((d) => d.data());
          },
          listen(c, f, v, cb) {
            return fsM.onSnapshot(
              q(c, f, v),
              (s) => cb(s.docs.map((d) => d.data())),
              (e) => avisaRede(c, e),
            );
          },
        };
      }

      /* ---- auditoria: registra exclusões, mudanças de usuário e encerramento de visitas (quem, o quê, quando) ---- */
      const AUD_DEL = ["clientes", "visitas", "pendencias", "usuarios", "equipes", "simulados", "sdaiEnsaios", "autorizacoes", "catalogo"];
      function auditaDB() {
        const set0 = DB.set.bind(DB),
          del0 = DB.del.bind(DB),
          vistos = new Set();
        const reg = (acao, col, docId, det) => {
          try {
            if (!S.user || !S.me) return;
            const d = new Date(),
              id = uid();
            set0("auditoria", id, {
              id,
              uid: S.user.uid,
              nome: S.me.nome || "",
              email: S.user.email || "",
              papel: S.me.papel || "",
              equipeId: S.me.equipeId || "",
              acao,
              col,
              docId: docId || "",
              det: String(det || "").slice(0, 300),
              ts: d.getTime(),
              dia: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
              hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
            }).catch((e) => console.warn("auditoria", e.code || e.message));
          } catch (e) {}
        };
        DB.audit = reg;
        DB.del = async (c, id) => {
          const r = await del0(c, id);
          if (AUD_DEL.includes(c)) reg("excluiu", c, id);
          return r;
        };
        DB.set = async (c, id, data) => {
          const r = await set0(c, id, data);
          if (c === "usuarios" && S.user && id !== S.user.uid) reg("alterou usuário", c, id, `${data.nome || ""} · ${data.papel || ""} · ${data.ativo === false ? "inativo" : "ativo"}`);
          else if (c === "visitas" && data.status === "encerrada" && !vistos.has(id)) {
            vistos.add(id);
            reg("encerrou visita", c, id, data.clienteNome || "");
          } else if (c === "autorizacoes" && data.status === "aguardando") reg("criou exceção", c, id, data.clienteNome || "");
          return r;
        };
      }

      /* ---- gravação com indicador "Salvando…/Salvo" e salvamento adiado ---- */
      let gravando = 0,
        sdFalta = false; // simulado com alterações guardadas só neste aparelho (sem sinal): sdSalvaEnsaio tenta de novo sozinho
      const timers = {},
        fns = {};
      let gravIni = 0;
      const saveLabel = () =>
        sdFalta && !gravando
          ? "Guardado no aparelho, por enviar"
          : !navigator.onLine && !(gravando || Object.keys(timers).length)
          ? "Sem internet"
          : gravando || Object.keys(timers).length
          ? !navigator.onLine
            ? "Sem conexão: salvo no aparelho"
            : gravIni && Date.now() - gravIni > 8000
              ? "Rede lenta: ainda enviando…"
              : "Salvando…"
          : "Salvo";
      setInterval(() => showSave(), 2000);
      window.addEventListener("offline", () => showSave());
      window.addEventListener("online", () => showSave());
      // só "Salvo" quando o servidor confirmou; se ainda há algo por enviar, avisa antes de fechar a página
      window.addEventListener("beforeunload", (e) => {
        if (gravando || Object.keys(timers).length) {
          e.preventDefault();
          e.returnValue = "";
        }
      });
      function showSave() {
        const el = $("#savestat");
        if (el) {
          el.textContent = saveLabel();
          el.className = "chip " + (saveLabel() === "Salvo" ? "ok" : "warn");
        }
      }
      const gravPend = new Set();
      function gravar(col, id, data) {
        if (!gravando) gravIni = Date.now();
        gravando++;
        showSave();
        const p = DB.set(col, id, data)
          .catch((e) => {
            console.error(e);
            toast("Erro ao salvar: " + (e.code || e.message));
          })
          .finally(() => {
            gravando--;
            if (!gravando) gravIni = 0;
            showSave();
            gravPend.delete(p);
          });
        gravPend.add(p);
        return p;
      }
      function later(key, fn, ms = 600) {
        clearTimeout(timers[key]);
        fns[key] = fn;
        timers[key] = setTimeout(() => {
          delete timers[key];
          fn();
        }, ms);
        showSave();
      }
      function flushAll() {
        for (const k of Object.keys(timers)) {
          clearTimeout(timers[k]);
          delete timers[k];
          fns[k]();
        }
      }
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") flushAll();
      });
      window.addEventListener("pagehide", flushAll);
      window.addEventListener("online", showSave);
      window.addEventListener("offline", showSave);

      /* ==================================================================
   4. ESTADO
   ================================================================== */
      const S = {
        authChecked: false,
        ready: false,
        user: null,
        fatal: null,
        me: null,
        semAcesso: "",
        eq: [],
        eqSel: "",
        usuarios: null,
        nu: null,
        rel: null,
        aviso: "",
        trocaSenha: false,
        trocaErro: "",
        loginFresh: false,
        pcAberto: "",
        ab: {},
        vf: { d: "", m: "", a: "" },
        cliExc: null,
        aut: [],
        autCli: null,
        ax: { data: "", equipe: "" },
        rascProp: [],
        rascExc: [],
        catSis: "",
        imp: null,
        userAberto: "",
        catBusca: "",
        catAberto: "",
        view: "home",
        tab: "dados",
        cat: null,
        cfg: null,
        clientes: [],
        pendAbertas: [],
        rascunhos: [], // listas ao vivo (só leitura)
        cli: null,
        hist: null,
        pc: null, // cliente aberto + histórico + pendências (cópias de trabalho)
        visit: null,
        vcli: null, // visita em edição + cliente dela
        nv: { cliId: "", tipo: "preventiva" },
        busca: "",
        mostrarArq: false,
        sim: [], // simulados (lista ao vivo)
        simF: { a: "" },
        simUp: { cliId: "", data: "", mp: "" },
        simOcup: "",
        simGo: { cliId: "", data: "", mp: "", arq: "", ocup: "", base: null, andamento: null },
        sd: null, // simulado aberto
        sdCli: null,
        sdB: null,
        sdl: [],
        sdErro: "",
        sdHora: {},
        sdOcup: "",
        sdDatas: null,
      };
      let unsubs = [];

      const tp = (id) =>
        S.cat.tipos.find((t) => t.id === id) || { id, sis: "", nome: "(tipo removido)", extra: "", perfis: [{ nome: "Padrão", atv: [] }] };
      const perfilDe = (e) => {
        const t = tp(e.tipo);
        return t.perfis[e.perfil] || t.perfis[0];
      };
      const atvDe = (e) => (e.atv && e.atv.length ? e.atv : perfilDe(e).atv);
      const nmEq = (e) => (e.nome || "(sem nome)") + (e.local ? ` (${e.local})` : "");
      // MP cadastrada no cliente (só aparece quando preenchida)
      const normMp = (t) => String(t || "").toUpperCase().replace(/\s+/g, "");
      const cliMp = (id) => normMp((S.clientes.find((c) => c.id === id) || {}).mp);
      const nq = (t) => String(t || "").toLowerCase().replace(/\s+/g, "");
      // busca por nome do cliente ou pela MP cadastrada (ignora maiúsculas e espaços)
      const bateCli = (q, nome, mp) => {
        q = String(q || "").trim().toLowerCase();
        if (!q) return true;
        return String(nome || "").toLowerCase().includes(q) || (!!nq(q) && nq(mp).includes(nq(q)));
      };
      const cliNome = (id) => (S.clientes.find((c) => c.id === id) || {}).unidade || "(cliente removido)";
      const nAbertas = (id) => S.pendAbertas.filter((p) => p.clienteId === id).length;
      const novoItem = () => ({
        id: uid(),
        eqId: "",
        tipoId: "",
        sis: "",
        titulo: "",
        problema: "",
        diag: "",
        acoes: [],
        solucao: "",
        obs: "",
        texto: "",
        status: "",
        resolvido: true,
      });
      const novaPend = (clienteId, equipeId) => ({
        id: uid(),
        clienteId,
        equipeId,
        criadaPorId: S.user.uid,
        criadaPorNome: S.me.nome,
        eqId: "",
        tipoId: "",
        sis: "",
        titulo: "",
        problema: "",
        diag: "",
        acoes: [],
        solucao: "",
        obs: "",
        texto: "",
        status: "Aguardando orçamento",
        aberta: true,
        criada: hoje(),
        historico: [],
        nova: true,
        concluir: false,
      });

      /* ==================================================================
   4b. PERFIS E PERMISSÕES (um lugar só decide o que cada perfil pode)
   ================================================================== */
      const SIMARQ = "simuladoArquivos", // arquivos dos simulados guardados
        SDGRANDE = "sdaiArquivos"; // modelo do Word e fotos do simulado em andamento (coleções tratadas à parte no modo local)
      const PAPEIS = { admin: "Administrador", supervisor: "Supervisor", tecnico: "Técnico" };
      const PERM = {
        admin: ["*"],
        supervisor: [
          "cliente.editar",
          "catalogo.editar",
          "config",
          "visita.excluir",
          "visita.editarTodas",
          "pend.editarTodas",
          "usuarios.ver",
          "relatorios",
          "simulados",
          "backup",
        ],
        tecnico: ["simulado.fazer"],
      };
      const pode = (a) => {
        const p = PERM[(S.me || {}).papel] || [];
        return p.includes("*") || p.includes(a);
      };
      const eqNome = (id) => (S.eq.find((e) => e.id === id) || {}).nome || "(sem equipe)";
      const eqAtiva = () => (S.me.papel === "admin" ? S.eqSel : S.me.equipeId); // '' = admin vendo todas
      const filtro = (o = {}) => {
        const e = eqAtiva();
        return e ? { ...o, equipeId: e } : o;
      };
      const fCli = (c) => (c.equipeId ? { clienteId: c.id, equipeId: c.equipeId } : { clienteId: c.id }); // clientes antigos não têm equipe
      // Quem edita a visita: o técnico que a criou, o supervisor e o admin. Visitas sem dono (antigas) só o supervisor/admin.
      const podeEditarVisita = (v) => {
        if (v.excecao && v.status === "encerrada" && S.me.papel !== "admin" && S.me.equipeId !== v.equipeId) return false; // acesso ao cliente já terminou
        return pode("visita.editarTodas") || (!!v.autorId && v.autorId === S.user.uid);
      };
      // Pendência: dono, supervisor e admin editam tudo; qualquer outro técnico só escreve a solução e conclui.
      const podeEditarPend = (p) => pode("pend.editarTodas") || !!p.nova || (!!p.criadaPorId && p.criadaPorId === S.user.uid);
      const ro = (h, ok) => (ok ? h : `<fieldset disabled class="ro">${h}</fieldset>`);
      const novoNU = () => ({ email: "", senha: "", nome: "", papel: "tecnico", equipeId: "", trocar: true });

      /* ==================================================================
   5. INICIALIZAÇÃO, LOGIN E CARGA
   ================================================================== */
      async function boot() {
        try {
          S.aviso = sessionStorage.getItem("diario:aviso") || "";
          sessionStorage.removeItem("diario:aviso");
        } catch (e) {}
        render();
        try {
          DB = USE_FB ? await makeFirebaseDB() : makeLocalDB();
          auditaDB();
        } catch (e) {
          console.error(e);
          S.fatal = "Não consegui carregar o Firebase. Verifique a internet e tente de novo.";
          S.authChecked = true;
          render();
          return;
        }
        if (DB.mode === "firebase") {
          DB.authM.onAuthStateChanged(DB.auth, (user) => {
            S.authChecked = true;
            S.user = user;
            S.me = null;
            S.semAcesso = "";
            S.trocaSenha = false;
            S.usuarios = null;
            S.rel = null;
            if (user) start();
            else {
              pararListeners();
              pararSessao();
              S.ready = false;
              render();
            }
          });
        } else {
          S.authChecked = true;
          S.user = { email: "modo local", uid: "local" };
          start();
        }
      }

      /* ==================================================================
   5b. SESSÃO (passo 6): um aparelho por login, logout ao fechar o navegador e por inatividade.
   Controle feito no próprio app (não é segurança de servidor). O administrador fica de fora.
   ================================================================== */
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      let minhaSid = "",
        unSessao = null,
        ultAtiv = Date.now(),
        tIdle = null,
        saindo = false,
        deferido = "",
        ultGrava = 0;
      const limMin = () => Math.max(1, Number((S.cfg || {}).inatividade) || 30);
      // abas do mesmo navegador dividem o mesmo login do Firebase: elas se reconhecem (navId) e conversam (BroadcastChannel),
      // para que abrir uma segunda aba não desconecte a primeira e o "um aparelho por login" valha só entre aparelhos diferentes
      const NAV_ID = (() => {
        try {
          let x = localStorage.getItem("diario:navId");
          if (!x) localStorage.setItem("diario:navId", (x = Math.random().toString(36).slice(2) + Date.now().toString(36)));
          return x;
        } catch (e) {
          return "";
        }
      })();
      let canalAbas = null;
      try {
        canalAbas = new BroadcastChannel("diario-sessao");
        canalAbas.addEventListener("message", (e) => {
          if (e.data !== "alguem?") return;
          let at = false;
          try {
            at = !!sessionStorage.getItem("diario:ativo");
          } catch (_) {}
          if (at) canalAbas.postMessage("aqui");
        });
      } catch (e) {}
      const outraAbaAtiva = () =>
        new Promise((ok) => {
          if (!canalAbas) return ok(false);
          const h = (e) => e.data === "aqui" && fim(true);
          const fim = (v) => {
            canalAbas.removeEventListener("message", h);
            ok(v);
          };
          canalAbas.addEventListener("message", h);
          canalAbas.postMessage("alguem?");
          setTimeout(() => fim(false), 600);
        });
      const semPendencia = () => navigator.onLine !== false && gravando === 0 && gravPend.size === 0;
      function barraIdle(txt) {
        let b = document.getElementById("idlebar");
        if (!txt) {
          if (b) b.style.display = "none";
          return;
        }
        if (!b) {
          b = document.createElement("div");
          b.id = "idlebar";
          b.style.cssText =
            "position:fixed;left:10px;right:10px;top:10px;z-index:20;background:#fff6e0;border:1px solid #c47a00;color:#5a3c00;border-radius:10px;padding:12px;font-size:14px;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.2)";
          document.body.appendChild(b);
        }
        b.textContent = txt;
        b.style.display = "block";
      }
      function ativ() {
        if (!tIdle) return;
        ultAtiv = Date.now();
        barraIdle("");
        if (ultAtiv - ultGrava > 5000) {
          ultGrava = ultAtiv;
          try {
            localStorage.setItem("diario:ultAtiv", String(ultAtiv));
          } catch (e) {}
        }
      }
      ["pointerdown", "keydown", "touchstart", "input", "scroll"].forEach((e) =>
        document.addEventListener(e, ativ, { capture: true, passive: true }),
      );
      // sai da conta guardando tudo antes (e deixando um aviso na tela de login)
      async function sair(msg) {
        if (saindo) return;
        saindo = true;
        try {
          S.aviso = msg || "";
          flushAll();
          await Promise.race([Promise.all([...gravPend]), sleep(4000)]);
          pararSessao();
          try {
            sessionStorage.removeItem("diario:ativo");
          } catch (e) {}
          const limpa = await DB.tudoEnviado(); // só apaga a cópia deste aparelho se nada ficou por enviar
          if (limpa) marcaLimpeza();
          await DB.authM.signOut(DB.auth);
          if (limpa) {
            try {
              sessionStorage.setItem("diario:aviso", S.aviso);
            } catch (e) {}
            location.reload();
          }
        } catch (e) {
          console.error(e);
        } finally {
          saindo = false;
        }
      }
      function pararSessao() {
        if (unSessao) {
          try {
            unSessao();
          } catch (e) {}
          unSessao = null;
        }
        if (tIdle) {
          clearInterval(tIdle);
          tIdle = null;
        }
        deferido = "";
        barraIdle("");
      }
      function tickIdle() {
        if (!tIdle || saindo) return;
        if (deferido && semPendencia()) return void sair(deferido);
        const lim = limMin() * 60000,
          idle = Date.now() - ultAtiv;
        if (idle >= lim) {
          if (semPendencia()) return void sair(`Você foi desconectado por ficar ${limMin()} min sem usar o sistema.`);
          barraIdle("");
          return;
        } // offline ou salvando: espera
        if (idle >= lim - 60000)
          barraIdle(
            `Sua sessão vai encerrar por inatividade em ${Math.max(1, Math.ceil((lim - idle) / 1000))} s. Toque na tela para continuar.`,
          );
      }
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") tickIdle();
      });
      async function iniciaSessao() {
        const fresh = S.loginFresh;
        S.loginFresh = false;
        let ativo = false,
          ult = 0;
        try {
          ativo = !!sessionStorage.getItem("diario:ativo");
          ult = Number(localStorage.getItem("diario:ultAtiv")) || 0;
        } catch (e) {}
        // aba nova com outra aba do sistema aberta neste navegador: o navegador não foi fechado
        if (!fresh && !ativo && (await outraAbaAtiva())) ativo = true;
        if (!fresh) {
          // login restaurado automaticamente pelo navegador
          let motivo = "";
          if (!ativo) motivo = "Sua sessão foi encerrada porque o navegador foi fechado. Entre de novo.";
          else if (ult && Date.now() - ult > limMin() * 60000)
            motivo = `Você foi desconectado por ficar ${limMin()} min sem usar o sistema.`;
          if (motivo) {
            if (semPendencia()) {
              await sair(motivo);
              return false;
            }
            deferido = motivo; // sem internet / salvando: não desconecta agora, para não perder dados
          }
        }
        try {
          sessionStorage.setItem("diario:ativo", "1");
          localStorage.removeItem("diario:limpar"); // conta aberta: a cópia local volta a valer
        } catch (e) {}
        ultAtiv = Date.now();
        const chaveSid = "diario:sid:" + S.user.uid;
        let sidNav = "",
          atual = null;
        try {
          sidNav = localStorage.getItem(chaveSid) || "";
        } catch (e) {}
        if (!fresh && sidNav) atual = await DB.get("sessoes", S.user.uid).catch(() => null);
        try {
          if (atual && atual.sid === sidNav) minhaSid = sidNav; // outra aba deste navegador já abriu a sessão: usa a mesma
          else {
            minhaSid = Math.random().toString(36).slice(2) + Date.now().toString(36);
            await DB.set("sessoes", S.user.uid, { uid: S.user.uid, email: S.user.email, sid: minhaSid, navId: NAV_ID, em: Date.now() });
            try {
              localStorage.setItem(chaveSid, minhaSid);
            } catch (e) {}
          }
        } catch (e) {
          console.error(e);
          S.fatal = "Não consegui registrar a sessão: " + (e.code || e.message) + ". Confira as regras do Firestore.";
          render();
          return false;
        }
        unSessao = DB.listen("sessoes", { uid: S.user.uid }, null, (a) => {
          const d = a[0];
          if (!d || !d.sid || d.sid === minhaSid) return;
          if (NAV_ID && d.navId === NAV_ID) minhaSid = d.sid; // novo login em outra aba deste mesmo navegador: segue junto
          else sair("Sua conta foi aberta em outro aparelho. Esta sessão foi encerrada.");
        });
        tIdle = setInterval(tickIdle, 10000);
        return true;
      }

      const meuNome = () => (S.me && S.me.nome) || "";
      // Lê o perfil do usuário. Se o login não tem perfil, tenta criar o administrador inicial
      // (as regras do Firestore só aceitam isso para o e-mail do dono do sistema).
      async function carregaPerfil() {
        if (DB.mode === "local")
          return { uid: "local", email: "modo local", nome: "Modo local", papel: "admin", equipeId: "", ativo: true };
        let me = await DB.get("usuarios", S.user.uid);
        if (!me) {
          const novo = {
            uid: S.user.uid,
            email: S.user.email,
            nome: S.user.displayName || String(S.user.email).split("@")[0],
            papel: "admin",
            equipeId: "",
            ativo: true,
            criado: Date.now(),
          };
          try {
            await DB.set("usuarios", S.user.uid, novo);
            me = novo;
          } catch (e) {
            me = null;
          }
        }
        return me;
      }

      async function start() {
        S.ready = false;
        render();
        try {
          S.me = await carregaPerfil();
          S.semAcesso = !S.me
            ? "Seu login ainda não foi liberado. Peça ao administrador para cadastrar o seu usuário no sistema."
            : !PAPEIS[S.me.papel]
              ? "Seu usuário está com um perfil inválido. Fale com o administrador."
              : S.me.ativo === false
                ? "Seu usuário está desativado. Fale com o administrador."
                : S.me.papel !== "admin" && !S.me.equipeId
                  ? "Seu usuário não está associado a uma equipe. Fale com o administrador."
                  : "";
          if (!S.semAcesso && DB.mode === "firebase" && S.me.trocarSenha === true) {
            pararListeners();
            S.trocaSenha = true;
            S.trocaErro = "";
            render();
            return;
          }
          if (S.semAcesso) {
            pararListeners();
            render();
            return;
          }
          S.cat = await DB.get("catalogo", "dados");
          if (!S.cat) {
            S.cat = seedCat();
            if (pode("catalogo.editar")) gravar("catalogo", "dados", S.cat);
          }
          S.cfg = await DB.get("config", "dados");
          if (!S.cfg) {
            S.cfg = clone(CFG_PADRAO);
            if (pode("config")) gravar("config", "dados", S.cfg);
          }
          S.eq = (await DB.list("equipes")).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
        } catch (e) {
          console.error(e);
          S.fatal = "Não consegui ler os dados: " + (e.code || e.message) + ". Confira as regras do Firestore e a conexão.";
          render();
          return;
        }
        if (S.me.papel === "admin" && !S.eq.some((e) => e.id === S.eqSel)) S.eqSel = "";
        if (DB.mode === "firebase" && S.me.papel !== "admin" && !(await iniciaSessao())) return;
        S.ready = true;
        if (DB.audit && !S.audLogin) {
          S.audLogin = true;
          DB.audit("entrou", "sessao", S.user.uid);
        }
        render();
        simBoot();
      }
      function ouvir() {
        pararListeners();
        unsubs = [
          DB.listen("clientes", filtro(), null, (a) => {
            S.clientes = a.sort(byName);
            softRender(["home", "clientes", "simulados"]);
          }),
          ...(pode("simulados")
            ? [
                DB.listen("simulados", filtro(), null, (a) => {
                  S.sim = a;
                  softRender(["simulados"]);
                }),
              ]
            : []),
          ...(S.me.papel === "admin" ? [audEscuta()] : []),
          DB.listen("pendencias", filtro({ aberta: true }), null, (a) => {
            S.pendAbertas = a.filter((x) => !x.desconsiderada); // desconsideradas (dispositivo VAZIO) não contam como abertas
            softRender(["home", "clientes"]);
          }),
          DB.listen("visitas", filtro({ status: "rascunho" }), null, (a) => {
            S.rascProp = a;
            mergeRasc();
          }),
        ];
        if (S.me.equipeId)
          unsubs.push(
            // visitas em exceção feitas pela minha equipe em cliente de outra, e autorizações para a minha equipe
            DB.listen("visitas", { equipeAutorId: S.me.equipeId, status: "rascunho", excecao: true }, null, (a) => {
              S.rascExc = a;
              mergeRasc();
            }),
            DB.listen("autorizacoes", { equipeAutorizadaId: S.me.equipeId, ativa: true }, null, (a) => {
              S.aut = a;
              softRender(["home", "clientes", "cliente"]);
            }),
          );
      }
      function mergeRasc() {
        S.rascunhos = [...S.rascProp, ...S.rascExc.filter((x) => !S.rascProp.some((y) => y.id === x.id))].sort(
          (x, y) => (y.criada || 0) - (x.criada || 0),
        );
        softRender(["home"]);
      }
      // autorização ainda utilizável: em uso, ou aguardando e dentro da validade
      const autValida = (a) => a.status === "em_uso" || (a.status === "aguardando" && a.validaAteMs >= Date.now());
      const autsVisiveis = () => S.aut.filter(autValida);
      function vAutLista() {
        const l = autsVisiveis();
        if (!l.length) return "";
        return card(
          "Acesso temporário",
          l
            .map(
              (
                a,
              ) => `<div class="li" data-a="openCliExc" data-id="${esc(a.id)}"><div class="t"><b class="rd">${esc(a.clienteNome)}</b><span class="chip am">${a.status === "em_uso" ? "em uso" : "temporário"}</span></div>
    <div class="sm">Cliente da <b>${esc(eqNome(a.equipeDonaId))}</b> (não é da sua equipe) · exceção aberta por ${esc(a.criadaPorNome)} (${esc(eqNome(a.equipeDonaId))}) · válido em ${bd(a.data)}${a.status === "em_uso" ? " · em uso por " + esc(a.usadaPorNome) : ""}</div></div>`,
            )
            .join(""),
        );
      }
      function pararListeners() {
        unsubs.forEach((u) => {
          try {
            u();
          } catch (e) {}
        });
        unsubs = [];
      }
      function softRender(views) {
        if (S.ready && views.includes(S.view)) render();
      }
      async function carregaUsuarios() {
        try {
          S.eq = (await DB.list("equipes")).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
          S.usuarios = (await DB.list("usuarios", pode("usuarios.gerir") ? null : { equipeId: S.me.equipeId })).sort((a, b) =>
            (a.nome || "").localeCompare(b.nome || "", "pt-BR"),
          );
        } catch (e) {
          console.error(e);
          S.usuarios = [];
          toast("Não consegui carregar os usuários: " + (e.code || e.message));
        }
        if (S.view === "usuarios") render();
      }

      /* ==================================================================
   6. COMPONENTES DE FORMULÁRIO (campos ligados ao estado por "caminho")
   ================================================================== */
      const val = (p) => p.split(".").reduce((o, k) => (o == null ? undefined : o[k]), S);
      function setPath(p, v) {
        const k = p.split(".");
        let o = S;
        for (let i = 0; i < k.length - 1; i++) {
          if (o[k[i]] == null) o[k[i]] = {};
          o = o[k[i]];
        }
        o[k[k.length - 1]] = v;
      }
      const at = (p, r) => `data-p="${esc(p)}"${r ? " data-r" : ""}`;
      const fIn = (p, l, o = {}) =>
        `<div><label>${l}</label><input type="${o.type || "text"}" ${at(p, o.r)} value="${esc(val(p))}"${o.list ? ` list="${o.list}"` : ""}></div>`;
      const fTa = (p, l, o = {}) =>
        `<div><label>${l}</label><textarea ${at(p, o.r)}${o.lines ? " data-l" : ""} rows="${o.rows || 3}">${esc(o.lines ? (val(p) || []).join("\n") : val(p))}</textarea></div>`;
      const fSel = (p, l, opts, o = {}) =>
        `<div><label>${l}</label><select ${at(p, o.r)}>${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(val(p)) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
      const fChk = (p, l, o = {}) =>
        `<label class="k"><input type="checkbox" ${at(p, o.r)}${o.inv ? " data-inv" : ""}${(o.inv ? !val(p) : val(p)) ? " checked" : ""}>${l}</label>`;
      const card = (t, body) => `<div class="card"><h2>${t}</h2>${body}</div>`;

      /* ==================================================================
   7. TELAS
   ================================================================== */
      function vLogin() {
        return `<div class="entrada"><div class="entrada-foto"></div><div class="card login"><img class="marca" src="logo.png" alt="Controller BMS">
  <label>E-mail</label><input id="lemail" type="email" autocomplete="username">
  <label>Senha</label><input id="lsenha" type="password" autocomplete="current-password">
  <button class="b" data-a="login" style="width:100%">Entrar</button><button class="b o s" data-a="resetpw">Esqueci a senha</button>
  <div class="err" id="lerr">${esc(S.aviso || "")}</div></div></div>`;
      }
      function vHeaderNovo() {
        const eqs = false ? `<label class="heq">Equipe<select id="eqsel"><option value="">Todas</option>${S.eq.map((e) => `<option value="${esc(e.id)}"${e.id === S.eqSel ? " selected" : ""}>${esc(e.nome)}</option>`).join("")}</select></label>` : "";
        return `<header class="hnew"><button class="burger" data-a="menuT" aria-label="Menu">&#9776;</button><img src="logo-branca.png" class="logo" alt="Controller BMS"><h1 class="tela">Simulado SDAI</h1>
  <div class="hdir">${DB.mode === "firebase" ? '<button class="b o s hsair" data-a="logout">Sair</button>' : '<span class="chip warn">modo local</span>'}
  <div class="hinfo"><span id="savestat" class="chip ok">${saveLabel()}</span><button class="b o s hatual" data-atualiza title="Salva tudo e recarrega com a versão mais nova">Atualizar</button>${eqs}</div></div></header>`;
      }
      function vHeader() {
        // linha de cima: logo à esquerda e botão Sair fixo à direita; embaixo: quem está logado e o estado de gravação
        return `<header><div class="htop"><img src="logo-branca.png" class="logo" alt="Controller BMS">
  ${DB.mode === "firebase" ? '<button class="b o s hsair" data-a="logout">Sair</button>' : '<span class="chip warn">modo local</span>'}</div>
  <div class="hr"><span class="chip chipuser">${esc(meuNome())} · ${PAPEIS[S.me.papel]}${S.me.equipeId ? " · " + esc(eqNome(S.me.equipeId)) : ""}</span><span id="savestat" class="chip ok">${saveLabel()}</span></div></header>`;
      }
      function vUserBox() {
        const eq = S.me.equipeId ? " · " + eqNome(S.me.equipeId) : "";
        return `<div class="nuser"><span class="ncargo">${esc(PAPEIS[S.me.papel] || "")}${esc(eq)}</span><b class="nnome">${esc(meuNome())}</b></div>`;
      }
      function vNav() {
        if (!S.sd) return "";
        return sdNavHtml();
      }

      // primeiro acesso: a pessoa troca a senha que o administrador definiu
      function vTrocaSenha() {
        return `<div class="entrada"><div class="entrada-foto"></div><div class="card login"><img class="marca" src="logo.png" alt="Controller BMS"><h3>Crie sua senha</h3>
  <p class="sm">Este é o seu primeiro acesso. Por segurança, troque a senha que recebeu por uma só sua </p><p class="sm"><b>${esc(POLITICA_SENHA)}</b></p>
  <label>Senha atual (a que você recebeu)</label><input id="tsatual" type="password" autocomplete="current-password">
  <label>Nova senha</label><input id="tsnova" type="password" autocomplete="new-password">
  <label>Repita a nova senha</label><input id="tsnova2" type="password" autocomplete="new-password">
  <button class="b" data-a="trocaSenha" style="width:100%">Salvar e entrar</button>${S.trocaVol ? '<button class="b o s" data-a="cancelaTroca">Cancelar</button>' : ""}<button class="b o s" data-a="logout">Sair</button>
  <div class="err" id="tserr">${esc(S.trocaErro || "")}</div></div></div>`;
      }
      function vSemAcesso() {
        return `<div class="entrada"><div class="entrada-foto"></div><div class="card login"><img class="marca" src="logo.png" alt="Controller BMS"><h3>Sem acesso</h3><p>${esc(S.semAcesso)}</p>
  ${DB.mode === "firebase" ? '<button class="b" data-a="logout" style="width:100%">Sair</button>' : ""}</div></div>`;
      }
      function vEquipeSel() {
        return "";
        return `<div class="card" style="padding:8px 12px"><label style="margin:0">Equipe em exibição</label><select id="eqsel"><option value="">Todas as equipes</option>${S.eq.map((e) => `<option value="${esc(e.id)}"${e.id === S.eqSel ? " selected" : ""}>${esc(e.nome)}</option>`).join("")}</select></div>`;
      }

      function vNovaVisita() {
        const ativos = S.clientes.filter((c) => !c.arquivado);
        if (!ativos.length) return '<p class="sm">Cadastre o primeiro cliente na aba Clientes.</p>';
        return `<div class="row">${fSel("nv.cliId", "Cliente", [["", "— escolher —"], ...ativos.map((c) => [c.id, c.unidade])])}${fSel(
          "nv.tipo",
          "Tipo de visita",
          [
            ["preventiva", "Preventiva"],
            ["corretiva", "Corretiva (atendimento)"],
          ],
        )}</div>
  <button class="b" data-a="nv">Iniciar visita</button>`;
      }

      const idadeD = (iso) => {
        if (!iso || typeof iso !== "string") return 0;
        return Math.max(0, Math.floor((Date.now() - new Date(iso + "T12:00:00").getTime()) / 864e5));
      };
      const idadeTxt = (iso) => {
        const n = idadeD(iso);
        return n === 0 ? "aberta hoje" : n === 1 ? "aberta há 1 dia" : "aberta há " + n + " dias";
      };
      function gBuscaRes(q) {
        q = (q || "").trim().toLowerCase();
        if (q.length < 2) return '<p class="sm">Digite ao menos 2 letras (cliente, MP, equipamento ou assunto da pendência).</p>';
        const cl = S.clientes.filter((c) => bateCli(q, c.unidade, c.mp)).slice(0, 8);
        const pe = S.pendAbertas.filter((p) => [p.titulo, p.problema, p.diag, cliNome(p.clienteId)].join(" ").toLowerCase().includes(q)).slice(0, 8);
        const vi = S.rascunhos.filter((v) => (v.clienteNome || cliNome(v.clienteId)).toLowerCase().includes(q)).slice(0, 5);
        let h = "";
        if (cl.length) h += "<b class=\"sm\">Clientes</b>" + cl.map((c) => `<div class="li" data-a="openCli" data-id="${esc(c.id)}"><div class="t"><b>${esc(c.unidade)}</b>${normMp(c.mp) ? `<span class="chip">${esc(normMp(c.mp))}</span>` : ""}</div></div>`).join("");
        if (pe.length) h += "<b class=\"sm\">Pendências em aberto</b>" + pe.map((p) => `<div class="li" data-a="openCli" data-id="${esc(p.clienteId)}" data-t="pendencias"><div class="t"><b>${esc(p.titulo || "(sem título)")}</b><span class="chip red">${esc(idadeTxt(p.criada))}</span></div><div class="sm">${esc(cliNome(p.clienteId))}</div></div>`).join("");
        if (vi.length) h += "<b class=\"sm\">Visitas em andamento</b>" + vi.map((v) => `<div class="li" data-a="openVisit" data-id="${esc(v.id)}"><div class="t"><b>${esc(v.clienteNome || cliNome(v.clienteId))}</b></div><div class="sm">${bd(v.data)}</div></div>`).join("");
        return h || '<p class="sm">Nada encontrado.</p>';
      }
      function vAtalhos() {
        const meu = S.rascunhos.filter((v) => v.autorId === S.user.uid && podeEditarVisita(v));
        const mp = S.pendAbertas.filter((p) => p.criadaPorId === S.user.uid).length;
        const vel = S.pendAbertas.filter((p) => idadeD(p.criada) > 30).length;
        let b = "";
        if (meu.length) b += `<button class="b" data-a="openVisit" data-id="${esc(meu[0].id)}">Continuar visita: ${esc(meu[0].clienteNome || cliNome(meu[0].clienteId))}</button>`;
        if (pode("simulados") || pode("simulado.fazer")) b += '<button class="b o" data-a="irSim">Realizar simulado</button>';
        b += `<button class="b o" data-a="pf" data-f="minhas">Minhas pendências (${mp})</button>`;
        if (vel) b += `<button class="b o" data-a="pf" data-f="antigas">Pendências com mais de 30 dias (${vel})</button>`;
        return `<div class="card"><div class="atalhos">${b}</div>
  <label style="margin-top:10px">Buscar em tudo</label><input id="gbusca" value="${esc(S.gq || "")}" placeholder="Cliente, MP, equipamento ou assunto…" autocomplete="off"><div id="gRes" style="margin-top:6px">${S.gq ? gBuscaRes(S.gq) : ""}</div></div>`;
      }
      async function carregaResumo() {
        S.resumo = { carregando: true };
        render();
        try {
          S.resumo = { v: await listaDesde("visitas", filtro(), "data", diasAtras(30)) };
        } catch (e) {
          console.error(e);
          S.resumo = null;
          toast("Não consegui carregar o resumo: " + (e.code || e.message));
        }
        render();
      }
      function vResumo() {
        if (!pode("relatorios")) return "";
        const R = S.resumo;
        if (!R) return card("Resumo do mês", '<p class="sm">Visitas dos últimos 30 dias e pendências abertas por cliente.</p><button class="b o" data-a="resumoCarrega">Carregar resumo</button>');
        if (R.carregando) return card("Resumo do mês", '<p class="center">Carregando…</p>');
        const cont = (arr, f) => {
          const m = {};
          arr.forEach((x) => (m[f(x)] = (m[f(x)] || 0) + 1));
          return Object.entries(m).sort((a, b) => b[1] - a[1]);
        };
        const lin = (l, n = 8) => l.slice(0, n).map(([k, q]) => `<div class="li" style="cursor:default"><div class="t"><span>${esc(k)}</span><span class="chip">${q}</span></div></div>`).join("") || '<p class="sm">Sem dados.</p>';
        const v = R.v || [];
        const prev = v.filter((x) => x.tipo === "preventiva").length;
        const antigas = S.pendAbertas.filter((p) => idadeD(p.criada) > 30).length;
        return card(
          "Resumo dos últimos 30 dias",
          `<p><b>${v.length}</b> visita(s): ${prev} preventiva(s) e ${v.length - prev} corretiva(s). Pendências abertas: <b>${S.pendAbertas.length}</b>${antigas ? `, sendo <b>${antigas}</b> com mais de 30 dias` : ""}.</p>
  <b class="sm">Visitas por técnico</b>${lin(cont(v, (x) => x.autorNome || "(sem nome)"))}
  <b class="sm">Visitas por cliente</b>${lin(cont(v, (x) => x.clienteNome || cliNome(x.clienteId)))}
  <b class="sm">Pendências abertas por cliente</b>${lin(cont(S.pendAbertas, (p) => cliNome(p.clienteId)))}
  <button class="b o s" data-a="resumoCarrega">Atualizar</button>`,
        );
      }

      function vHome() {
        let h = "";
        h += vAtalhos();
        h += card("Nova visita", vNovaVisita());
        h += vAutLista();
        h += card(
          "Visitas em andamento",
          S.rascunhos.length
            ? S.rascunhos
                .map(
                  (
                    v,
                  ) => `<div class="li"><div class="t"><b>${esc(v.clienteNome || cliNome(v.clienteId))}</b><span class="chip ${v.tipo === "corretiva" ? "red" : "ok"}">${v.tipo === "corretiva" ? "Corretiva" : "Preventiva"}</span></div>
    <div class="sm">${bd(v.data)} · ${esc(v.autorNome || v.tecnicos || "")}</div>
    <button class="b s" data-a="openVisit" data-id="${esc(v.id)}">${podeEditarVisita(v) ? "Continuar" : "Ver"}</button>${podeEditarVisita(v) ? `<button class="b o s" data-a="delRascunho" data-id="${esc(v.id)}">Descartar</button>` : ""}</div>`,
                )
                .join("")
            : '<p class="sm">Nenhuma visita em andamento.</p>',
        );
        const PF = S.pf || "todas";
        const pfOk = (p) => (PF === "minhas" ? p.criadaPorId === S.user.uid : PF === "antigas" ? idadeD(p.criada) > 30 : true);
        const gr = {};
        S.pendAbertas.filter(pfOk).forEach((p) => (gr[p.clienteId] = gr[p.clienteId] || []).push(p));
        Object.values(gr).forEach((l) => l.sort((a, b) => String(a.criada).localeCompare(String(b.criada))));
        const ids = Object.keys(gr).sort((a, b) => String(gr[a][0].criada).localeCompare(String(gr[b][0].criada)) || cliNome(a).localeCompare(cliNome(b), "pt-BR"));
        const filtros = [["todas", "Todas"], ["minhas", "Minhas"], ["antigas", "Mais de 30 dias"]].map(([k, n]) => `<button class="b s ${PF === k ? "" : "o"}" data-a="pf" data-f="${k}" style="margin:0 6px 6px 0">${n}</button>`).join("");
        h += card(
          "Pendências em aberto",
          filtros + (ids.length
            ? ids
                .map(
                  (
                    id,
                  ) => `<div class="li" data-a="openCli" data-id="${esc(id)}" data-t="pendencias"><div class="t"><b>${esc(cliNome(id))}</b><span class="chip red">${gr[id].length}</span></div>
    <div class="sm">${esc(idadeTxt(gr[id][0].criada).replace("aberta", "mais antiga:"))} · ${gr[id]
      .slice(0, 3)
      .map((p) => esc(p.titulo || "(sem título)"))
      .join(" · ")}${gr[id].length > 3 ? " …" : ""}</div></div>`,
                )
                .join("")
            : '<p class="sm">Nenhuma pendência neste filtro.</p>'),
        );
        h += vResumo();
        h += '<div class="card"><button class="b o" data-a="abreConc">Ver pendências concluídas</button></div>';
        return h;
      }

      function vListaClientes() {
        const q = S.busca.trim().toLowerCase();
        const l = S.clientes.filter((c) => (S.mostrarArq || !c.arquivado) && bateCli(q, c.unidade, c.mp));
        if (!l.length) return '<p class="sm">Nenhum cliente encontrado.</p>';
        return l
          .map((c) => {
            const n = nAbertas(c.id);
            return `<div class="li" data-a="openCli" data-id="${esc(c.id)}"><div class="t"><b>${esc(c.unidade)}</b>
    <span>${normMp(c.mp) ? `<span class="chip">${esc(normMp(c.mp))}</span> ` : ""}${S.me.papel === "admin" && !S.eqSel ? `<span class="chip">${esc(eqNome(c.equipeId))}</span> ` : ""}${c.arquivado ? '<span class="chip">arquivado</span> ' : ""}${n ? `<span class="chip red">${n} pendência${n > 1 ? "s" : ""}</span>` : ""}</span></div>
    <div class="sm">${(c.eqs || []).length} equipamento(s)${c.ultimaVisita ? " · última visita " + bd(c.ultimaVisita) : ""}</div></div>`;
          })
          .join("");
      }
      function vClientes() {
        return (
          vAutLista() +
          `<div class="card"><div class="row"><div><label>Buscar cliente ou MP</label><input id="busca" value="${esc(S.busca)}" placeholder="Nome ou MP…"></div>
  <div style="flex:0 0 auto">${pode("cliente.editar") ? '<button class="b" data-a="newCli">+ Novo cliente</button>' : ""}</div></div>
  ${fChk("mostrarArq", "Mostrar arquivados", { r: true })}<div id="listaClientes">${vListaClientes()}</div></div>`
        );
      }

      const CF = [
        ["unidade", "Unidade de manutenção"],
        ["empresa", "Empresa"],
        ["area", "Área"],
        ["sisMan", "Sistema de man."],
        ["equipCab", "Equipamento (cabeçalho)"],
        ["areaVisita", "Área da visita"],
      ];
      function vCliente() {
        const c = S.cli;
        if (!c) return "";
        const exc = S.cliExc && (S.aut.find((x) => x.id === S.cliExc.id) || S.cliExc),
          editaCli = pode("cliente.editar") && !exc;
        const tabs = exc
          ? [
              ["dados", "Dados"],
              ["equip", "Equipamentos"],
              ["pendencias", "Pendências" + (S.pc ? ` (${S.pc.filter((p) => p.aberta).length})` : "")],
              ["concluidas", "Concluídas" + (S.pc ? ` (${S.pc.filter((p) => !p.aberta).length})` : "")],
            ]
          : [
              ["dados", "Dados"],
              ["equip", "Equipamentos"],
              ["visitas", "Visitas" + (S.hist ? ` (${S.hist.length})` : "")],
              ["pendencias", "Pendências" + (S.pc ? ` (${S.pc.filter((p) => p.aberta).length})` : "")],
              ["concluidas", "Concluídas" + (S.pc ? ` (${S.pc.filter((p) => !p.aberta).length})` : "")],
              ...(pode("cliente.editar") ? [["acesso", "Exceções"]] : []),
            ];
        let topo = "";
        if (exc) {
          const meu = exc.status === "em_uso" && exc.usadaPorId === S.user.uid;
          topo =
            `<div class="note">Acesso temporário: este cliente é da <b>${esc(eqNome(exc.equipeDonaId))}</b>, não da sua equipe. Exceção aberta por ${esc(exc.criadaPorNome)} (${esc(eqNome(exc.equipeDonaId))}), válida em ${bd(exc.data)}.</div>` +
            (exc.status === "aguardando" && autValida(exc)
              ? '<button class="b" data-a="nvExc" data-tipo="preventiva">Nova visita preventiva</button><button class="b o" data-a="nvExc" data-tipo="corretiva">Nova visita corretiva</button><p class="sm">Só uma visita pode ser feita com esta autorização.</p>'
              : meu
                ? `<button class="b" data-a="openVisit" data-id="${esc(exc.visitaId)}">Continuar minha visita</button>`
                : `<p class="sm">${esc(autTxt(exc))}.</p>`);
        } else
          topo =
            '<button class="b" data-a="nvCli" data-tipo="preventiva">Nova visita preventiva</button><button class="b o" data-a="nvCli" data-tipo="corretiva">Nova visita corretiva</button>';
        let h = `<div class="card cinl"><div class="top"><button class="b o s" data-v="clientes" style="margin:0">Clientes</button>${c.arquivado ? '<span class="chip">arquivado</span>' : ""}${exc ? '<span class="chip am">temporário</span>' : ""}</div>
  <h3 class="rd">${esc(c.unidade)}</h3><div class="cacts">${topo}</div></div>
  <div class="tabs">${tabs.map(([t, n]) => `<button class="${S.tab === t ? "on" : ""}" data-a="tab" data-t="${t}">${n}</button>`).join("")}</div>`;
        h += '<div class="aux">';
        if (S.tab === "dados") h += ro(vCliDados(), editaCli);
        else if (S.tab === "equip") {
          const soLocal = !editaCli && !exc && (S.me || {}).papel === "tecnico";
          h += soLocal ? '<div class="note">Você pode alterar o <b>Local</b> de cada equipamento. Os demais dados só o supervisor altera.</div>' + vCliEquip(true) : ro(vCliEquip(), editaCli);
        }
        else if (S.tab === "visitas" && !exc) h += vCliVisitas();
        else if (S.tab === "acesso" && !exc) h += vCliAcesso();
        else h += vCliPend(S.tab === "concluidas" ? "concluidas" : "abertas");
        h += "</div>";
        return h;
      }
      // supervisor/admin: libera uma equipe para fazer uma visita neste cliente
      function vCliAcesso() {
        if (!S.autCli) {
          carregaAutCli();
          return '<p class="center">Carregando…</p>';
        }
        if (!S.ax.data) S.ax.data = hoje();
        const outras = S.eq.filter((e) => e.id !== S.cli.equipeId);
        return (
          card(
            "Visita por técnico de outra equipe",
            `<p class="sm">Libera <b>uma visita</b> neste cliente para qualquer técnico da equipe escolhida. Vale no dia escolhido e no dia seguinte. O relatório sai com o nome da equipe de quem atendeu.</p>
    <div class="g">${fIn("ax.data", "Data da visita", { type: "date" })}${fSel("ax.equipe", "Equipe do técnico", [["", "— escolher —"], ...outras.map((e) => [e.id, e.nome])])}</div><button class="b" data-a="axCria">Autorizar</button>`,
          ) +
          card(
            "Exceções deste cliente",
            S.autCli.length
              ? S.autCli
                  .map(
                    (
                      a,
                    ) => `<div class="li" style="cursor:default"><div class="t"><b>${esc(eqNome(a.equipeAutorizadaId))}</b><span class="chip ${a.status === "em_uso" ? "warn" : a.status === "concluida" ? "ok" : autValida(a) ? "am" : ""}">${esc(autTxt(a))}</span></div>
      <div class="sm">Data ${bd(a.data)} · aberta por ${esc(a.criadaPorNome)}</div>${a.status === "aguardando" && autValida(a) ? `<button class="b o s" data-a="axCancela" data-id="${esc(a.id)}">Cancelar</button>` : ""}</div>`,
                  )
                  .join("")
              : '<p class="sm">Nenhuma exceção aberta para este cliente.</p>',
          )
        );
      }
      function vCliDados() {
        return card(
          "Dados do cabeçalho do relatório",
          `<div class="g">${CF.map(([k, n]) => fIn("cli." + k, n)).join("")}</div>
  <div class="row">${fIn("cli.mp", "MP do cliente")}</div><p class="sm">A MP cadastrada aqui é usada sozinha nos simulados e vale também para buscar o cliente.</p>
  <p class="sm">Equipe: <b>${esc(eqNome(S.cli.equipeId))}</b> (o nome da equipe sai como emitente no relatório).</p>
  <button class="b o" data-a="archCli">${S.cli.arquivado ? "Reativar cliente" : "Arquivar cliente"}</button><button class="b o" data-a="delCli">Excluir cliente</button>
  <p class="sm">Arquivar esconde o cliente das listas, sem apagar visitas nem pendências. Excluir apaga o cliente, as visitas e as pendências dele.</p>`,
        );
      }
      function vCliEquip(soLocal) {
        const c = S.cli;
        return S.cat.sis
          .map((s) => {
            const lista = c.eqs.map((e, i) => [e, i]).filter(([e]) => tp(e.tipo).sis === s.sigla);
            const tipos = S.cat.tipos.filter((t) => t.sis === s.sigla);
            const k = "eq:" + s.sigla;
            const corpo =
              lista
                .map(([e, i]) => {
                  const t = tp(e.tipo);
                  const opts = tipos.some((x) => x.id === e.tipo) ? tipos : [...tipos, t];
                  if (soLocal)
                    return `<div class="eq"><fieldset disabled class="ro"><div class="row"><div><label>Tipo</label><input value="${esc(t.nome)}"></div><div><label>Perfil</label><input value="${esc((t.perfis[e.perfil] || {}).nome || "")}"></div></div>
      <div class="row"><div><label>Nome</label><input value="${esc(e.nome || "")}"></div></div></fieldset>
      <div class="row">${fIn(`cli.eqs.${i}.local`, "Local (você pode alterar)")}</div></div>`;
                  return `<div class="eq"><div class="row">${fSel(
                    `cli.eqs.${i}.tipo`,
                    "Tipo",
                    opts.map((x) => [x.id, x.nome]),
                    { r: true },
                  )}${fSel(
                    `cli.eqs.${i}.perfil`,
                    "Perfil",
                    t.perfis.map((p, k) => [k, p.nome]),
                  )}</div>
      <div class="row">${fIn(`cli.eqs.${i}.nome`, "Nome (ex.: NVR's 01 a 06)")}${fIn(`cli.eqs.${i}.local`, "Local")}</div>
      <details><summary>Atividades só deste equipamento (opcional)</summary>${fTa(`cli.eqs.${i}.atv`, "Uma por linha. Vazio = usa as atividades do perfil.", { lines: true, rows: 4 })}</details>
      <button class="b o s" data-a="delEq" data-i="${i}">remover equipamento</button></div>`;
                })
                .join("") +
              (soLocal
                ? ""
                : tipos.length
                ? `<button class="b" data-a="addEq" data-s="${esc(s.sigla)}">+ equipamento</button>`
                : '<p class="sm">Cadastre um tipo deste sistema no Catálogo.</p>');
            return `<div class="card"><details class="eq" data-k="${esc(k)}"${S.ab[k] ? " open" : ""}><summary class="sp"><b class="rd">${esc(s.sigla)} – ${esc(s.nome)}</b><span class="chip${lista.length ? "" : " off"}">${lista.length}</span></summary><div style="margin-top:8px">${corpo}</div></details></div>`;
          })
          .join("");
      }
      const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
      const visLi = (
        v,
      ) => `<div class="li"><div class="t"><b>${bd(v.data)}</b><span><span class="chip ${v.tipo === "corretiva" ? "red" : "ok"}">${v.tipo === "corretiva" ? "Corretiva" : "Preventiva"}</span> <span class="chip ${v.status === "encerrada" ? "ok" : "warn"}">${v.status === "encerrada" ? "Encerrada" : "Rascunho"}</span></span></div>
    <div class="sm">${esc(v.autorNome || v.tecnicos || "")}</div>
    <button class="b s" data-a="openVisit" data-id="${esc(v.id)}">${podeEditarVisita(v) ? (v.status === "encerrada" ? "Reabrir" : "Continuar") : "Ver"}</button>${v.snap ? `<button class="b o s" data-a="dlVisit" data-id="${esc(v.id)}">Baixar Word</button>` : ""}${pode("visita.excluir") ? `<button class="b o s" data-a="delVisit" data-id="${esc(v.id)}">Excluir</button>` : ""}</div>`;
      const visCasa = (v) => {
        const [a, m, d] = String(v.data || "").split("-");
        const f = S.vf;
        return (!f.a || a === f.a) && (!f.m || m === f.m) && (!f.d || d === f.d);
      };
      function vCliVisitas() {
        if (!S.hist) {
          carregaHist();
          return '<p class="center">Carregando…</p>';
        }
        if (!S.hist.length) return card("Visitas", '<p class="sm">Nenhuma visita registrada para este cliente.</p>');
        const f = S.vf,
          filtrando = !!(f.d || f.m || f.a);
        const anos = [...new Set(S.hist.map((v) => String(v.data || "").slice(0, 4)).filter(Boolean))].sort().reverse();
        const dias = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));
        const busca = card(
          "Buscar visita por data",
          `<div style="display:grid;grid-template-columns:1fr 1.6fr 1fr;gap:8px">${fSel("vf.d", "Dia", [["", "Todos"], ...dias.map((x) => [x, +x])], { r: true })}${fSel("vf.m", "Mês", [["", "Todos"], ...MESES.map((n, i) => [String(i + 1).padStart(2, "0"), n])], { r: true })}${fSel("vf.a", "Ano", [["", "Todos"], ...anos.map((x) => [x, x])], { r: true })}</div>` +
            (filtrando
              ? `<button class="b o s" data-a="vfLimpa">Limpar busca</button>` +
                (() => {
                  const r = S.hist.filter(visCasa);
                  return `<p class="sm">${r.length} visita${r.length === 1 ? "" : "s"} encontrada${r.length === 1 ? "" : "s"}.</p>` + r.map(visLi).join("");
                })()
              : '<p class="sm">Escolha dia, mês e/ou ano para buscar. Pode usar só um deles (ex.: só o ano).</p>'),
        );
        const rec = card("Visitas recentes", S.hist.slice(0, 5).map(visLi).join("") + (S.hist.length > 5 ? `<p class="sm">Mostrando as 5 mais recentes de ${S.hist.length}. Use a busca abaixo para as demais.</p>` : ""));
        return rec + busca;
      }
      const eqOpcoes = (c) => [
        ["", "— nenhum / assunto geral —"],
        ...((c && c.eqs) || []).map((e) => [e.id, `${tp(e.tipo).sis} · ${tp(e.tipo).nome} · ${nmEq(e)}`]),
      ];
      const itemFields = (b, semStatus, soSolucao, c) => {
        const a =
          fIn(b + ".titulo", "Equipamento / assunto") +
          fSel(b + ".tipoId", "Tipo de equipamento (todos do catálogo)", [["", "— nenhum / assunto geral —"], ...S.cat.tipos.map((t) => [t.id, `${t.sis} · ${t.nome}`])]) +
          (c && c.eqs && c.eqs.length ? fSel(b + ".eqId", "Equipamento do cliente (opcional)", eqOpcoes(c)) : "") +
          fTa(b + ".problema", "Problema reportado", { rows: 2 }) +
          fTa(b + ".diag", "Diagnóstico", { rows: 2 }) +
          fTa(b + ".acoes", "Ações executadas (uma por linha)", { lines: true, rows: 3 });
        const a1 =
          fIn(b + ".titulo", "Equipamento / assunto") +
          fSel(b + ".tipoId", "Tipo de equipamento (todos do catálogo)", [["", "— nenhum / assunto geral —"], ...S.cat.tipos.map((t) => [t.id, `${t.sis} · ${t.nome}`])]) +
          (c && c.eqs && c.eqs.length ? fSel(b + ".eqId", "Equipamento do cliente (opcional)", eqOpcoes(c)) : "") +
          fTa(b + ".problema", "Problema reportado", { rows: 2 }) +
          fTa(b + ".diag", "Diagnóstico", { rows: 2 });
        const ac = fTa(b + ".acoes", "Ações executadas (uma por linha)", { lines: true, rows: 3 });
        const sol = fTa(b + ".solucao", "Solução proposta", { rows: 2 });
        const ob = fTa(b + ".obs", "Observação técnica", { rows: 2 }) + fTa(b + ".texto", "Texto livre (opcional)", { rows: 2 });
        const st = semStatus ? "" : fIn(b + ".status", "Status", { list: "dlStatus" });
        // quem conclui a pendência de outro técnico escreve ações, solução, observação e texto livre; o resto fica travado
        return soSolucao ? ro(a1, false) + ac + sol + ob + ro(st, false) : a1 + ac + sol + ob + st;
      };
      function vCliPend(modo = "abertas") {
        const conc = modo === "concluidas",
          pre = conc ? "c" : "";
        if (!S.pc) return '<p class="center">Carregando…</p>';
        const c = S.cli;
        const sisDe = (p) => {
          const e = (c.eqs || []).find((x) => x.id === p.eqId);
          return (e ? tp(e.tipo).sis : p.tipoId ? tp(p.tipoId).sis : p.sis) || "";
        };
        const lista = S.pc
          .map((p, i) => [p, i])
          .filter(([p]) => (conc ? !p.aberta : !!p.aberta))
          .sort((a, b) => (conc ? String(b[0].concluidaEm || "").localeCompare(String(a[0].concluidaEm || "")) : 0) || (conc ? String(b[0].criada).localeCompare(String(a[0].criada)) : String(a[0].criada).localeCompare(String(b[0].criada))));
        const grupos = [...S.cat.sis.map((s) => [s.sigla, `${s.sigla} – ${s.nome}`]), ["", "Sem sistema definido"]];
        const eqDe = (p) => (c.eqs || []).find((x) => x.id === p.eqId);
        // fora de um grupo, o rótulo é o equipamento cadastrado no cliente (o título da ocorrência vai embaixo); dentro do grupo, o título
        const um = ([p, i], dentro) => {
          const full = podeEditarPend(p);
          const e = eqDe(p);
          const tit = p.titulo || "(sem título)";
          const rot = !dentro && e ? nmEq(e) : tit;
          const sub = !dentro && e && tit.trim().toLowerCase() !== rot.trim().toLowerCase() ? `<span class="sm sub">${esc(tit)}</span>` : "";
          return `<details class="eq"${p.id === S.pcAberto ? " open" : ""}>
    <summary><b class="rd">${esc(rot)}</b> <span class="chip ${p.aberta ? "red" : "ok"}">${p.aberta ? "Em aberto · " + idadeTxt(p.criada).replace("aberta ", "") : "Concluída " + bd(p.concluidaEm)}</span>${sub}</summary>
    <div class="sm" style="margin:6px 0">Aberta${p.criadaPorNome ? " por " + esc(p.criadaPorNome) : ""} em ${bd(p.criada)}${p.status ? " · " + esc(p.status) : ""}</div>
    ${full ? "" : '<p class="sm">Você pode preencher ações executadas, solução proposta, observação técnica e texto livre, e concluir. O restante só quem abriu, o supervisor e o admin alteram.</p>'}
    ${itemFields(`pc.${i}`, false, !full, c)}
    ${(p.historico || []).length ? `<details class="hist"><summary>Histórico de alterações (${p.historico.length})</summary>${[...p.historico].sort((x, y) => (x.ts || 0) - (y.ts || 0) || String(x.data || "").localeCompare(String(y.data || ""))).map((h) => `<div class="hl"><b>${bd(h.data)}${h.hora ? " " + esc(h.hora) : ""}</b> · ${esc(h.status || "")}${h.por ? " · " + esc(h.por) : ""}${(h.alt || []).map((a) => `<div class="sm hlc"><i>${esc(a.c)}:</i> ${a.de ? "<s>" + esc(a.de) + "</s> para " : ""}${esc(a.para) || "(vazio)"}</div>`).join("")}</div>`).join("")}</details>` : ""}
    ${p.aberta ? `<button class="b s" data-a="pcClose" data-i="${i}">Concluir</button>` : full ? `<button class="b o s" data-a="pcReopen" data-i="${i}">Reabrir</button>` : ""}${full ? ` <button class="b o s" data-a="pcDel" data-i="${i}">Excluir</button>` : ""}</details>`;
        };
        // segunda camada: se houver mais de uma pendência do mesmo tipo de equipamento, elas ficam num menu do tipo
        const tipoDe = (p) => {
          const e = (c.eqs || []).find((x) => x.id === p.eqId);
          return e ? e.tipo : p.tipoId || "";
        };
        const subgrupos = (g, sigla, fn) => {
          const mapa = new Map();
          // agrupa pelo equipamento cadastrado no cliente; sem equipamento ligado, pelo tipo
          const chaveDe = (p) => (eqDe(p) ? "e:" + p.eqId : tipoDe(p) ? "t:" + tipoDe(p) : "");
          g.forEach((x) => {
            const t = chaveDe(x[0]);
            if (!mapa.has(t)) mapa.set(t, []);
            mapa.get(t).push(x);
          });
          return [...mapa.entries()]
            .map(([t, l]) => {
              if (!t) return l.map((x) => fn(x, false)).join("");
              const k = `pt${pre}:${sigla}:${t}`,
                nab = l.filter(([p]) => p.aberta).length,
                aberto = S.ab[k] || l.some(([p]) => p.id === S.pcAberto),
                nome = t.startsWith("e:") ? nmEq(eqDe(l[0][0])) : tp(t.slice(2)).nome;
              return `<details class="eq" data-k="${esc(k)}"${aberto ? " open" : ""}><summary class="sp"><b class="rd">${esc(nome)}</b><span class="chip ${nab ? "red" : "ok"}">${nab ? nab + " em aberto" : l.length + " concluídas"}</span></summary><div style="margin-top:8px">${l.map((x) => fn(x, true)).join("")}</div></details>`;
            })
            .join("");
        };
        let h = "";
        for (const [sigla, nome] of grupos) {
          const g = lista.filter(([p]) => sisDe(p) === sigla || (sigla === "" && !S.cat.sis.some((s) => s.sigla === sisDe(p))));
          if (!g.length) continue;
          const k = "pc" + pre + ":" + sigla;
          const nab = g.filter(([p]) => p.aberta).length;
          const aberto = S.ab[k] || g.some(([p]) => p.id === S.pcAberto);
          h += `<div class="card"><details class="eq" data-k="${esc(k)}"${aberto ? " open" : ""}><summary class="sp"><b class="rd">${esc(nome)}</b><span class="chip ${nab ? "red" : "ok"}">${nab ? nab + " em aberto" : g.length + " concluída" + (g.length > 1 ? "s" : "")}</span></summary><div style="margin-top:8px">${subgrupos(g, sigla, um)}</div></details></div>`;
        }
        if (conc) return lista.length ? h : card("Pendências concluídas", '<p class="sm">Nenhuma pendência concluída para este cliente.</p>');
        return (lista.length ? h : card("Pendências", '<p class="sm">Nenhuma pendência em aberto para este cliente.</p>')) + '<div class="card"><button class="b" data-a="pcAdd">+ nova pendência</button></div>';
      }

      function apagaPend(id) {
        clearTimeout(timers["pc:" + id]);
        delete timers["pc:" + id];
        delete fns["pc:" + id];
        if (S.pc) S.pc = S.pc.filter((x) => x.id !== id);
        if (S.pend) S.pend = S.pend.filter((x) => x.id !== id);
        DB.del("pendencias", id).catch((e) => {
          console.error(e);
          toast("Erro ao excluir: " + (e.code || e.message));
        });
      }

      function vVisita() {
        const v = S.visit,
          c = S.vcli;
        if (!v || !c) return '<p class="center">Visita não carregada.</p>';
        const prev = v.tipo === "preventiva",
          edita = podeEditarVisita(v);
        let h = `<div class="card"><div class="top"><button class="b o s" data-a="goHome" style="margin:0">Início</button><span class="chip ${prev ? "ok" : "red"}">${prev ? "Preventiva" : "Corretiva"}</span></div>
  <h3 style="margin-top:8px">${esc(c.unidade)}</h3>${v.status === "encerrada" && edita ? '<div class="note">Visita encerrada. Se alterar algo, gere o Word de novo para atualizar o relatório.</div>' : ""}
  ${v.excecao ? `<div class="note">Visita em exceção: cliente da ${esc(eqNome(v.equipeId))}. O relatório sai com o nome da ${esc(eqNome(v.equipeAutorId))}.</div>` : ""}${edita ? "" : `<div class="note">Visita de ${esc(v.autorNome || v.tecnicos || "outro usuário")}. Você pode ver e baixar o Word, mas não alterar.</div>${v.snap ? '<button class="b" data-a="dlAtual">Baixar Word</button>' : ""}`}</div>`;
        let b = `<div class="card"><div class="g">${fIn("visit.data", "Data", { type: "date" })}${fIn("visit.tecnicos", "Técnicos", { list: "dlTec" })}${fIn("visit.ini", "Início", { type: "time" })}${fIn("visit.fim", "Término", { type: "time" })}${fIn("visit.numero", "Nº do relatório")}${fIn("visit.hora", "Hora (cabeçalho)", { type: "time" })}${fIn("visit.custo", "Custo (R$)")}</div>
  ${fSel(
    "visit.corr",
    "Correção",
    CORRECOES.map((x) => [x, x]),
  )}</div>`;
        if (prev) b += vSistemasVisita();
        b += `<div class="card"><h2>${prev ? "Corretivas técnicas" : "Atendimento corretivo"}</h2>${prev ? '<p class="sm">Preencha só se houve correção nesta visita. Se desmarcar "Resolvido", o item vira pendência do cliente.</p>' : '<p class="sm">Se desmarcar "Resolvido", o item vira pendência do cliente.</p>'}
  ${v.itens.map((it, i) => `<div class="eq">${itemFields("visit.itens." + i, false, false, c)}${fChk(`visit.itens.${i}.resolvido`, "Resolvido nesta visita")}<button class="b o s" data-a="delItem" data-i="${i}">remover</button></div>`).join("")}
  <button class="b o" data-a="addItem">+ ${prev ? "corretiva" : "item atendido"}</button></div>`;
        b += `<div class="card"><h2>Pendências do cliente</h2>${v.pend.length ? "" : '<p class="sm">Nenhuma pendência em aberto.</p>'}
  ${v.pend
    .map((p, i) => {
      const full = podeEditarPend(p);
      return `<div class="eq"><b>${esc(p.titulo || "(sem título)")}</b>${full ? fIn(`visit.pend.${i}.status`, "Status", { list: "dlStatus" }) : `<p class="sm">Status: ${esc(p.status || "")} · aberta por ${esc(p.criadaPorNome || "outro usuário")}. Aqui você só escreve a solução e conclui.</p>`}${fChk(`visit.pend.${i}.concluir`, "Concluída nesta visita")}
    <details${p.nova ? " open" : ""}><summary>${full ? "Editar detalhes" : "Detalhes e solução"}</summary>${itemFields(`visit.pend.${i}`, true, !full, c)}</details>${full ? `<button class="b o s" data-a="delPend" data-i="${i}">${p.nova ? "remover" : "Excluir pendência"}</button>` : ""}</div>`;
    })
    .join("")}
  <button class="b o" data-a="addPend">+ pendência nova</button></div>`;
        b += card("Observação técnica (opcional)", fTa("visit.obs", "Texto geral", { rows: 4 }));
        b += `<div class="card"><button class="b" data-a="encerrar">Encerrar e gerar Word</button>${v.snap ? '<button class="b o" data-a="dlAtual">Baixar Word atual</button>' : ""}
  <p class="sm">Detectada e Prioridade saem em branco, para preencher no Word.</p></div>`;
        return h + '<div class="aux">' + ro(b, edita) + "</div>";
      }
      function vSistemasVisita() {
        const v = S.visit,
          c = S.vcli;
        const ss = S.cat.sis.filter((s) => c.eqs.some((e) => tp(e.tipo).sis === s.sigla));
        if (!ss.length)
          return card(
            "Sistemas da visita",
            '<p class="sm">Este cliente ainda não tem equipamentos. Cadastre na página do cliente, aba Equipamentos.</p>',
          );
        let h = card(
          "Sistemas da visita",
          ss.map((s) => fChk("visit.sis." + s.sigla, `<b>${esc(s.sigla)}</b> <small>${esc(s.nome)}</small>`, { r: true })).join(""),
        );
        for (const s of ss.filter((s) => v.sis[s.sigla])) {
          h += card(
            esc(s.sigla),
            `<p class="sm">Fica no relatório só o que estiver marcado. Desmarque os equipamentos em que <b>não</b> foi feita a preventiva.</p><div class="row" style="margin-bottom:6px"><button class="b o s" data-a="verTodos" data-sg="${esc(s.sigla)}" data-m="1" style="margin:0">Marcar todos</button><button class="b o s" data-a="verTodos" data-sg="${esc(s.sigla)}" data-m="0" style="margin:0">Desmarcar todos</button></div>` +
            c.eqs
              .filter((e) => tp(e.tipo).sis === s.sigla)
              .map((e) => {
                const t = tp(e.tipo),
                  st = v.ver[e.id] || {};
                return (
                  `<div class="eq">${fChk(`visit.ver.${e.id}.off`, `<b>${esc(e.nome)}</b> <small>${esc(e.local)}</small>`, { inv: true, r: true })}` +
                  (st.off
                    ? ""
                    : atvDe(e)
                        .map((a, k) => fChk(`visit.ver.${e.id}.no.${k}`, esc(a), { inv: true }))
                        .join("") +
                      (t.extra === "dias"
                        ? fTa(`visit.ver.${e.id}.dias`, "Dias de gravação (uma linha por NVR, ex.: NVR 01 - 32 dias)", {
                            lines: true,
                            rows: 3,
                          })
                        : "") +
                      fSel(
                        `visit.ver.${e.id}.st`,
                        "Status",
                        STATUS_EQ.map((x) => [x, x]),
                      )) +
                  "</div>"
                );
              })
              .join(""),
          );
        }
        return h;
      }

      function vCatalogo() {
        const edita = pode("catalogo.editar");
        if (!S.catSis) {
          // nível 1: só os sistemas
          return `<div class="card"><label style="margin-top:0">Buscar equipamento no catálogo</label><input id="cbusca" value="${esc(S.catBusca)}" placeholder="Ex.: NVR, câmera, controladora…" autocomplete="off">
    ${edita ? '<button class="b" data-a="addSis">+ novo sistema</button>' : ""}<p class="sm">Tudo que está aqui vale para todas as equipes e clientes. Mudanças não alteram relatórios já encerrados.</p></div>${edita ? vCatImport() : ""}<div id="listaCat">${vCatLista()}</div>`;
        }
        const si = S.cat.sis.findIndex((x) => x.sigla === S.catSis),
          sis = S.cat.sis[si];
        if (!sis) {
          S.catSis = "";
          return vCatalogo();
        }
        return `<div class="card"><div class="top"><button class="b o s" data-a="catVolta" style="margin:0">Sistemas</button>${pode("catalogo.excluir") ? '<button class="b o s" data-a="delSis" style="margin:0">Excluir sistema</button>' : ""}</div>
    <h3 class="rd" style="margin-top:8px">${esc(sis.sigla)}</h3>${ro(fIn(`cat.sis.${si}.nome`, "Nome do sistema"), edita)}
    <label>Buscar neste sistema</label><input id="cbusca" value="${esc(S.catBusca)}" placeholder="Nome do equipamento…" autocomplete="off"></div><div id="listaCat">${vCatTipos()}</div>`;
      }
      /* ---- importação do catálogo por arquivo Word (.docx) ----
         Estrutura esperada: Título 1 = "SIGLA — Nome do sistema"; Título 2 = nome do equipamento;
         parágrafo em negrito "Perfil X" = perfil; lista com marcadores = atividades. */
      const normTxt = (t) =>
        String(t || "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim();
      function lerCatalogoHtml(html) {
        const doc = new DOMParser().parseFromString(html, "text/html"),
          tx = (el) => el.textContent.replace(/\s+/g, " ").trim(),
          out = [];
        let sis = null,
          eq = null,
          perf = null;
        for (const el of doc.body.children) {
          const tag = el.tagName;
          if (tag === "H1") {
            const p = tx(el).split(/\s+[—–-]\s+/);
            sis = { sigla: p[0].trim().toUpperCase(), nome: (p.slice(1).join(" - ") || p[0]).trim(), tipos: [] };
            out.push(sis);
            eq = perf = null;
          } else if (tag === "H2" && sis) {
            let nome = tx(el);
            const m = nome.match(/\(\s*j[áa] existe\s*:\s*([^)]+)\)/i); // "(já existe: Nome no catálogo)" usa o nome que já está no sistema
            nome = m ? m[1].trim() : nome.replace(/\(\s*j[áa] existe[^)]*\)/i, "").trim();
            eq = { nome, perfis: [] };
            sis.tipos.push(eq);
            perf = null;
          } else if (tag === "P" && eq && el.children.length === 1 && el.firstElementChild.tagName === "STRONG" && /^perfil\b/i.test(tx(el))) {
            perf = { nome: tx(el).replace(/^perfil\s*:?\s*/i, "") || "Padrão", atv: [] };
            eq.perfis.push(perf);
          } else if ((tag === "UL" || tag === "OL") && eq) {
            if (!perf) {
              perf = { nome: "Padrão", atv: [] };
              eq.perfis.push(perf);
            }
            el.querySelectorAll("li").forEach((li) => {
              const t = tx(li);
              if (t) perf.atv.push(t);
            });
          }
        }
        out.forEach((x) =>
          x.tipos.forEach((t) => {
            if (!t.perfis.length) t.perfis.push({ nome: "Padrão", atv: [] });
          }),
        );
        return out.filter((x) => x.sigla);
      }
      // compara o arquivo com o catálogo atual: o que é novo e o que já existe
      function resumoImport(lista) {
        const r = { sisNovos: [], eqNovos: [], eqExistentes: [] };
        for (const x of lista) {
          if (!S.cat.sis.some((y) => y.sigla === x.sigla)) r.sisNovos.push(x);
          for (const t of x.tipos) {
            const ex = S.cat.tipos.find((y) => y.sis === x.sigla && normTxt(y.nome) === normTxt(t.nome));
            (ex ? r.eqExistentes : r.eqNovos).push({ sigla: x.sigla, t, ex });
          }
        }
        return r;
      }
      function vCatImport() {
        const i = S.imp;
        let h = '<div class="card"><h2>Importar catálogo (Word)</h2>';
        if (!i) {
          return (
            h +
            `<p class="sm">Envie um arquivo <b>.docx</b> com os sistemas, equipamentos e atividades. Você confere o resumo antes de importar.</p>
          <input type="file" id="catfile" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document">
          <details><summary>Como montar o arquivo</summary><p class="sm">Use no Word: <b>Título 1</b> = <i>SIGLA — Nome do sistema</i> (ex.: CFTV — Circuito fechado de televisão); <b>Título 2</b> = nome do equipamento; uma linha em <b>negrito</b> começando com "Perfil" (ex.: <i>Perfil Padrão</i>); e as atividades em lista com marcadores. Para atualizar um equipamento que já existe, use exatamente o nome dele ou escreva <i>(já existe: Nome atual)</i> no título.</p></details></div>`
          );
        }
        const r = resumoImport(i.lista),
          adm = pode("catalogo.excluir");
        h += `<p><b>${esc(i.arquivo)}</b></p>
        <p class="sm">Sistemas novos: <b>${r.sisNovos.length}</b> · Equipamentos novos: <b>${r.eqNovos.length}</b> · Equipamentos que já existem: <b>${r.eqExistentes.length}</b></p>`;
        h += i.lista
          .map(
            (x) =>
              `<div class="eq"><b class="rd">${esc(x.sigla)}</b> <span class="sm">${esc(x.nome)}${r.sisNovos.includes(x) ? " · sistema novo" : ""}</span>${x.tipos
                .map((t) => {
                  const ex = r.eqExistentes.some((e) => e.t === t);
                  return `<div class="sm">• ${esc(t.nome)} — ${t.perfis.length} perfil(is), ${t.perfis.reduce((a, p) => a + p.atv.length, 0)} atividade(s) <span class="chip ${ex ? "am" : "ok"}">${ex ? "já existe" : "novo"}</span></div>`;
                })
                .join("")}</div>`,
          )
          .join("");
        if (r.eqExistentes.length)
          h += adm
            ? fChk("imp.subst", "Substituir os perfis e atividades dos equipamentos que já existem (os perfis antigos serão trocados)")
            : '<p class="sm">Os equipamentos que já existem não serão alterados (só o administrador pode substituí-los).</p>';
        return h + '<button class="b" data-a="impAplica">Importar</button><button class="b o" data-a="impCancela">Cancelar</button></div>';
      }
      async function lerArquivoCatalogo(f) {
        if (!f) return;
        if (!/\.docx$/i.test(f.name)) return toast(/\.pdf$/i.test(f.name) ? "PDF não é aceito: salve o arquivo como Word (.docx) e envie de novo." : "Envie um arquivo Word (.docx).");
        try {
          toast("Lendo o arquivo…");
          await lib("mammoth");
          const res = await window.mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() }),
            lista = lerCatalogoHtml(res.value);
          if (!lista.length || !lista.some((x) => x.tipos.length)) return toast("Não encontrei sistemas e equipamentos. Confira os Títulos 1 e 2 do arquivo.");
          S.imp = { lista, arquivo: f.name, subst: false };
          render();
        } catch (e) {
          console.error(e);
          toast("Não consegui ler o arquivo: " + (e.message || e));
        }
      }
      // nível 1: lista de sistemas (ou resultado da busca por equipamento)
      function vCatLista() {
        const q = S.catBusca.trim().toLowerCase();
        if (q) {
          const r = S.cat.tipos.filter((t) => (t.nome || "").toLowerCase().includes(q));
          return r.length
            ? r
                .map(
                  (t) =>
                    `<div class="li" data-a="catSis" data-s="${esc(t.sis)}" data-t="${esc(t.id)}"><div class="t"><b class="rd">${esc(t.nome)}</b><span class="chip">${esc(t.sis)}</span></div></div>`,
                )
                .join("")
            : '<p class="sm">Nenhum equipamento encontrado.</p>';
        }
        if (!S.cat.sis.length) return '<p class="sm">Nenhum sistema cadastrado.</p>';
        return S.cat.sis
          .map((x) => {
            const n = S.cat.tipos.filter((t) => t.sis === x.sigla).length;
            return `<div class="li" data-a="catSis" data-s="${esc(x.sigla)}"><div class="t"><b class="rd">${esc(x.sigla)} – ${esc(x.nome)}</b><span class="chip">${n} equipamento${n === 1 ? "" : "s"}</span></div></div>`;
          })
          .join("");
      }
      // nível 2: equipamentos de um sistema, cada um recolhido (abre ao tocar)
      function vCatTipos() {
        const q = S.catBusca.trim().toLowerCase(),
          edita = pode("catalogo.editar"),
          exclui = pode("catalogo.excluir");
        const lista = S.cat.tipos
          .map((t, i) => [t, i])
          .filter(([t]) => t.sis === S.catSis && (!q || (t.nome || "").toLowerCase().includes(q)));
        const h =
          lista
            .map(
              ([t, i]) =>
                `<details class="eq" ${t.id === S.catAberto ? "open" : ""}><summary><b class="rd">${esc(t.nome || "(sem nome)")}</b> <span class="sm">· ${t.perfis.length} perfil(is)</span></summary>
    <div class="row">${fIn(`cat.tipos.${i}.nome`, "Tipo de equipamento")}${fSel(`cat.tipos.${i}.extra`, "Campo extra", [
      ["", "nenhum"],
      ["dias", "dias de gravação"],
    ])}</div>` +
                t.perfis
                  .map(
                    (p, j) =>
                      fIn(`cat.tipos.${i}.perfis.${j}.nome`, "Perfil") +
                      fTa(`cat.tipos.${i}.perfis.${j}.atv`, "Atividades (uma por linha)", { lines: true, rows: 4 }) +
                      (t.perfis.length > 1 && exclui
                        ? `<button class="b o s" data-a="delPerfil" data-i="${i}" data-j="${j}">remover este perfil</button>`
                        : ""),
                  )
                  .join("") +
                `<button class="b o s" data-a="addPerfil" data-i="${i}">+ perfil</button>${exclui ? `<button class="b o s" data-a="delTipo" data-i="${i}">remover tipo</button>` : ""}</details>`,
            )
            .join("") || `<p class="sm">${q ? "Nenhum equipamento encontrado." : "Este sistema ainda não tem equipamentos."}</p>`;
        return ro(h + `<button class="b" data-a="addTipo" data-s="${esc(S.catSis)}">+ novo tipo de equipamento</button>`, edita);
      }
      /* ==================================================================
   7b. RELATÓRIOS DO SUPERVISOR (visitas e pendências, com Excel e PDF)
   ================================================================== */
      const REL0 = () => ({
        aba: "visitas",
        per: "90",
        pronto: false,
        carregando: false,
        visitas: [],
        pend: [],
        f: {
          tec: "",
          cli: "",
          tipo: "",
          sit: "",
          base: "data",
          de: "",
          ate: "",
          ptec: "",
          pcli: "",
          psit: "",
          pbase: "criada",
          pde: "",
          pate: "",
          vd: "",
          vm: "",
          va: "",
          pd: "",
          pm: "",
          pa: "",
          psis: "",
        },
      });
      const dMs = (ms) => {
        if (!ms) return "";
        const d = new Date(ms);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      };
      const casaDMA = (iso, d, m, a) => {
        if (!d && !m && !a) return true;
        const [ya, ym, yd] = String(iso || "").split("-");
        return !!iso && (!a || ya === a) && (!m || ym === m) && (!d || yd === d);
      };
      const sisPend = (p) => {
        const c = S.clientes.find((x) => x.id === p.clienteId);
        const e = c && (c.eqs || []).find((x) => x.id === p.eqId);
        return (e ? tp(e.tipo).sis : p.tipoId ? tp(p.tipoId).sis : p.sis) || "";
      };
      const eqPendNome = (p) => {
        const c = S.clientes.find((x) => x.id === p.clienteId);
        const e = c && (c.eqs || []).find((x) => x.id === p.eqId);
        return e ? nmEq(e) : "";
      };
      const noPeriodo = (d, de, ate) => (!de && !ate) || (!!d && (!de || d >= de) && (!ate || d <= ate));
      const diasEntre = (a, b) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : "");
      const tecV = (v) => v.autorNome || v.tecnicos || "(sem técnico)";
      const tecP = (p) => p.criadaPorNome || "(sem registro)";
      const nomeCliRel = (id, nome) => (S.clientes.find((c) => c.id === id) || {}).unidade || nome || "(cliente removido)";
      const dataV = (v) => (S.rel.f.base === "criada" ? dMs(v.criada) : v.data);
      const dataP = (p) => (S.rel.f.pbase === "concluidaEm" ? p.concluidaEm : p.criada);

      // lista só o período (campo >= desde). Precisa de um índice composto no Firebase; se ele ainda não existir, volta a ler tudo e avisa
      const diasAtras = (n) => {
        const d = new Date();
        d.setDate(d.getDate() - n);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      };
      async function listaDesde(col, base, campo, desde) {
        if (!desde) return DB.list(col, base);
        try {
          return await DB.list(col, { ...base, [campo]: { ">=": desde } });
        } catch (e) {
          if (e && (e.code === "failed-precondition" || /index/i.test(e.message || ""))) {
            console.warn("Falta o índice do Firebase para " + col + "/" + campo + ". Crie pelo link:", e.message);
            S.semIndice = true;
            return DB.list(col, base);
          }
          throw e;
        }
      }
      async function carregaRel() {
        S.rel.carregando = true;
        try {
          const per = S.rel.per || "90",
            desde = per === "todos" ? "" : diasAtras(+per);
          const [v, pa, pc, ex] = await Promise.all([
            listaDesde("visitas", filtro(), "data", desde),
            DB.list("pendencias", filtro({ aberta: true })).then((l) => l.filter((x) => !x.desconsiderada)),
            listaDesde("pendencias", filtro({ aberta: false }), "concluidaEm", desde),
            S.me.papel !== "admin" && S.me.equipeId
              ? DB.list("visitas", { equipeAutorId: S.me.equipeId, excecao: true })
              : Promise.resolve([]),
          ]);
          S.rel.visitas = [...v, ...ex.filter((x) => !v.some((y) => y.id === x.id))];
          S.rel.pend = [...pa, ...pc];
        } catch (e) {
          console.error(e);
          toast("Não consegui carregar os dados: " + (e.code || e.message));
        }
        S.rel.pronto = true;
        S.rel.carregando = false;
        if (S.view === "relatorios") render();
      }
      function relVisitas() {
        const f = S.rel.f;
        return S.rel.visitas
          .filter(
            (v) =>
              (!f.tec || tecV(v) === f.tec) &&
              (!f.cli || v.clienteId === f.cli) &&
              (!f.tipo || v.tipo === f.tipo) &&
              (!f.sit || v.status === f.sit) &&
              noPeriodo(dataV(v), f.de, f.ate) &&
              casaDMA(dataV(v), f.vd, f.vm, f.va),
          )
          .sort((a, b) => String(b.data).localeCompare(String(a.data)) || (b.criada || 0) - (a.criada || 0));
      }
      function relPend() {
        const f = S.rel.f;
        return S.rel.pend
          .filter(
            (p) =>
              (!f.ptec || tecP(p) === f.ptec) &&
              (!f.pcli || p.clienteId === f.pcli) &&
              (!f.psit || (f.psit === "aberta" ? p.aberta : !p.aberta)) &&
              (!f.psis || (f.psis === "_" ? !sisPend(p) : sisPend(p) === f.psis)) &&
              noPeriodo(dataP(p), f.pde, f.pate) &&
              casaDMA(dataP(p), f.pd, f.pm, f.pa),
          )
          .sort((a, b) => String(b.criada).localeCompare(String(a.criada)));
      }
      const unicos = (arr, fn) =>
        [...new Map(arr.map((x) => [fn(x)[0], fn(x)[1]])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), "pt-BR"));

      function relTotais() {
        const v = relVisitas(),
          p = relPend();
        const conc = p.filter((x) => !x.aberta && x.concluidaEm),
          dias = conc.map((x) => diasEntre(x.criada, x.concluidaEm)).filter((x) => x !== "");
        return {
          v,
          p,
          nv: v.length,
          prev: v.filter((x) => x.tipo === "preventiva").length,
          corr: v.filter((x) => x.tipo === "corretiva").length,
          enc: v.filter((x) => x.status === "encerrada").length,
          np: p.length,
          ab: p.filter((x) => x.aberta).length,
          co: p.filter((x) => !x.aberta).length,
          media: dias.length ? Math.round((dias.reduce((a, b) => a + b, 0) / dias.length) * 10) / 10 : null,
        };
      }
      const relEquipeTxt = () => (S.me.papel === "admin" ? (S.eqSel ? eqNome(S.eqSel) : "Todas as equipes") : eqNome(S.me.equipeId));
      const dmaTxt = (d, m, a) => (d || m || a ? ` · busca ${d || "--"}/${m || "--"}/${a || "----"}` : "");
      function relFiltrosTxt() {
        const f = S.rel.f,
          per = (a, b) => (!a && !b ? "todo o período" : `${a ? bd(a) : "início"} a ${b ? bd(b) : "hoje"}`);
        const cn = (id) => (id ? nomeCliRel(id, "") : "todos");
        return {
          visitas: `Visitas: técnico ${f.tec || "todos"} · cliente ${cn(f.cli)} · tipo ${f.tipo || "todos"} · situação ${f.sit || "todas"} · ${f.base === "criada" ? "data de criação" : "data da visita"}: ${per(f.de, f.ate)}${dmaTxt(f.vd, f.vm, f.va)}`,
          pend: `Pendências: aberta por ${f.ptec || "todos"} · cliente ${cn(f.pcli)} · situação ${f.psit === "aberta" ? "abertas" : f.psit === "concluida" ? "concluídas" : "todas"} · ${f.pbase === "concluidaEm" ? "data de conclusão" : "data de criação"}: ${per(f.pde, f.pate)}${dmaTxt(f.pd, f.pm, f.pa)} · sistema ${f.psis === "_" ? "sem sistema" : f.psis || "todos"}`,
        };
      }

      const fDMA = (d, m, a, anos) =>
        `<div style="grid-column:1/-1"><label>Buscar por dia / mês / ano (pode usar só um)</label><div style="display:grid;grid-template-columns:1fr 1.6fr 1fr;gap:8px">${fSel(d, "Dia", [["", "Todos"], ...Array.from({ length: 31 }, (_, i) => [String(i + 1).padStart(2, "0"), i + 1])], { r: true })}${fSel(m, "Mês", [["", "Todos"], ...MESES.map((n, i) => [String(i + 1).padStart(2, "0"), n])], { r: true })}${fSel(a, "Ano", [["", "Todos"], ...anos.map((x) => [x, x])], { r: true })}</div></div>`;
      const anosDe = (arr, fn) => [...new Set(arr.map((x) => String(fn(x) || "").slice(0, 4)).filter(Boolean))].sort().reverse();
      function vRelatorios() {
        if (!S.rel) S.rel = REL0();
        if (!S.rel.pronto) {
          if (!S.rel.carregando) carregaRel();
          return '<p class="center">Carregando dados do relatório…</p>';
        }
        const R = S.rel,
          f = R.f,
          T = relTotais(),
          MAX = 150;
        const tecs = unicos(R.visitas, (v) => [tecV(v), tecV(v)]),
          clis = unicos(R.visitas, (v) => [v.clienteId, nomeCliRel(v.clienteId, v.clienteNome)]);
        const ptecs = unicos(R.pend, (p) => [tecP(p), tecP(p)]),
          pclis = unicos(R.pend, (p) => [p.clienteId, nomeCliRel(p.clienteId, "")]);
        let h = `<div class="card"><div class="top"><b>${esc(relEquipeTxt())}</b><button class="b o s" data-a="relAtualiza" style="margin:0">Atualizar dados</button></div>
    <div class="g" style="margin-top:8px">${fSel("rel.per", "Período carregado", [["30", "Últimos 30 dias"], ["90", "Últimos 90 dias"], ["365", "Último ano"], ["todos", "Tudo (mais lento)"]], { r: true })}<p class="sm" style="align-self:end;margin:0">Pendências em aberto sempre aparecem; as concluídas e as visitas seguem este período.${S.semIndice ? " <b>Índice do Firebase ainda não criado: lendo tudo.</b>" : ""}</p></div>
    <div class="tabs" style="margin:10px 0 0">${[
      ["visitas", "Visitas"],
      ["pend", "Pendências"],
    ]
      .map(([k, n]) => `<button class="${R.aba === k ? "on" : ""}" data-a="relAba" data-t="${k}">${n}</button>`)
      .join("")}</div></div>`;
        if (R.aba === "visitas") {
          h += card(
            "Filtros",
            `<div class="g">${fSel("rel.f.tec", "Técnico", [["", "Todos"], ...tecs.map(([k, n]) => [k, n])], { r: true })}${fSel("rel.f.cli", "Cliente", [["", "Todos"], ...clis], { r: true })}
      ${fSel(
        "rel.f.tipo",
        "Tipo",
        [
          ["", "Todos"],
          ["preventiva", "Preventiva"],
          ["corretiva", "Corretiva"],
        ],
        { r: true },
      )}${fSel(
        "rel.f.sit",
        "Situação",
        [
          ["", "Todas"],
          ["encerrada", "Encerrada"],
          ["rascunho", "Em andamento"],
        ],
        { r: true },
      )}
      ${fSel(
        "rel.f.base",
        "Período por",
        [
          ["data", "Data da visita"],
          ["criada", "Data de criação da visita"],
        ],
        { r: true },
      )}<div></div>${fIn("rel.f.de", "De", { type: "date", r: true })}${fIn("rel.f.ate", "Até", { type: "date", r: true })}${fDMA("rel.f.vd", "rel.f.vm", "rel.f.va", anosDe(R.visitas, dataV))}</div>`,
          );
          h += card(
            "Totais",
            `<p><b>${T.nv}</b> visita(s) · ${T.prev} preventiva(s) · ${T.corr} corretiva(s) · ${T.enc} encerrada(s) · ${T.nv - T.enc} em andamento</p>`,
          );
          h += card(
            "Visitas",
            T.v.length
              ? T.v
                  .slice(0, MAX)
                  .map(
                    (
                      v,
                    ) => `<div class="li" style="cursor:default"><div class="t"><b>${bd(v.data)} · ${esc(nomeCliRel(v.clienteId, v.clienteNome))}</b><span><span class="chip ${v.tipo === "corretiva" ? "red" : "ok"}">${v.tipo === "corretiva" ? "Corretiva" : "Preventiva"}</span> <span class="chip ${v.status === "encerrada" ? "ok" : "warn"}">${v.status === "encerrada" ? "Encerrada" : "Em andamento"}</span>${v.excecao ? ' <span class="chip am">exceção</span>' : ""}</span></div>
      <div class="sm">${esc(tecV(v))} · ${esc(eqNome(v.equipeAutorId || v.equipeId))}${v.criada ? " · criada em " + bd(dMs(v.criada)) : ""}</div>
      <button class="b s" data-a="relAbreVisita" data-id="${esc(v.id)}">Abrir</button>${v.snap ? `<button class="b o s" data-a="relWord" data-id="${esc(v.id)}">Baixar Word</button>` : ""}</div>`,
                  )
                  .join("") +
                  (T.v.length > MAX ? `<p class="sm">Mostrando ${MAX} de ${T.v.length}. O arquivo exportado traz todas.</p>` : "")
              : '<p class="sm">Nenhuma visita com esses filtros.</p>',
          );
        } else {
          h += card(
            "Filtros",
            `<div class="g">${fSel("rel.f.ptec", "Aberta por", [["", "Todos"], ...ptecs], { r: true })}${fSel("rel.f.pcli", "Cliente", [["", "Todos"], ...pclis], { r: true })}
      ${fSel(
        "rel.f.psit",
        "Situação",
        [
          ["", "Todas"],
          ["aberta", "Em aberto"],
          ["concluida", "Concluídas"],
        ],
        { r: true },
      )}${fSel(
        "rel.f.pbase",
        "Período por",
        [
          ["criada", "Data de criação"],
          ["concluidaEm", "Data de conclusão"],
        ],
        { r: true },
      )}
      ${fSel("rel.f.psis", "Sistema", [["", "Todos"], ...S.cat.sis.map((x) => [x.sigla, `${x.sigla} – ${x.nome}`]), ["_", "Sem sistema definido"]], { r: true })}<div></div>
      ${fIn("rel.f.pde", "De", { type: "date", r: true })}${fIn("rel.f.pate", "Até", { type: "date", r: true })}${fDMA("rel.f.pd", "rel.f.pm", "rel.f.pa", anosDe(R.pend, dataP))}</div>`,
          );
          h += card(
            "Totais",
            `<p><b>${T.np}</b> pendência(s) · ${T.ab} em aberto · ${T.co} concluída(s)${T.media !== null ? ` · média de ${String(T.media).replace(".", ",")} dia(s) até concluir` : ""}</p>`,
          );
          h += card(
            "Pendências",
            T.p.length
              ? T.p
                  .slice(0, MAX)
                  .map(
                    (
                      p,
                    ) => `<div class="li" style="cursor:default"><div class="t"><b>${esc(p.titulo || "(sem título)")}</b><span class="chip ${p.aberta ? "red" : "ok"}">${p.aberta ? "Em aberto" : "Concluída"}</span></div>
      <div class="sm">${esc(nomeCliRel(p.clienteId, ""))}${sisPend(p) ? ` · <b>${esc(sisPend(p))}</b>${eqPendNome(p) ? " " + esc(eqPendNome(p)) : ""}` : ""} · aberta por ${esc(tecP(p))} em ${bd(p.criada)}${!p.aberta && p.concluidaEm ? ` · concluída em ${bd(p.concluidaEm)}${p.concluidaPorNome ? " por " + esc(p.concluidaPorNome) : ""}` : ""}</div></div>`,
                  )
                  .join("") +
                  (T.p.length > MAX ? `<p class="sm">Mostrando ${MAX} de ${T.p.length}. O arquivo exportado traz todas.</p>` : "")
              : '<p class="sm">Nenhuma pendência com esses filtros.</p>',
          );
        }
        h += `<div class="card"><h2>Exportar</h2><p class="sm">Gera um arquivo com as visitas e as pendências, cada uma com os filtros da sua aba.</p>
    <button class="b" data-a="relExcel">Baixar Excel</button><button class="b o" data-a="relPdf">Baixar PDF</button></div>`;
        return h;
      }

      /* ---- exportação (bibliotecas carregadas só quando necessário) ---- */
      const LIBS = {
        exceljs: "vendor/exceljs-4.4.0.min.js",
        jspdf: "vendor/jspdf-4.2.1.umd.min.js",
        autotable: "vendor/jspdf-autotable-5.0.9.min.js",
        mammoth: "vendor/mammoth-1.13.0.browser.min.js",
        jszip: "vendor/jszip-3.10.1.min.js",
      };
      const libP = {};
      const lib = (k) =>
        libP[k] ||
        (libP[k] = new Promise((ok, no) => {
          const e = document.createElement("script");
          e.src = LIBS[k];
          e.onload = ok;
          e.onerror = () => {
            delete libP[k];
            no(new Error("Não consegui carregar a biblioteca de exportação. Verifique a internet."));
          };
          document.head.appendChild(e);
        }));
      function relLinhas() {
        const T = relTotais(),
          eqV = (v) => eqNome(v.equipeAutorId || v.equipeId);
        return {
          T,
          visitas: T.v.map((v) => ({
            data: v.data,
            cliente: nomeCliRel(v.clienteId, v.clienteNome),
            equipe: eqV(v),
            tipo: v.tipo === "corretiva" ? "Corretiva" : "Preventiva",
            sit: v.status === "encerrada" ? "Encerrada" : "Em andamento",
            tec: tecV(v),
            criada: dMs(v.criada),
            enc: dMs(v.encerradaEm),
            exc: v.excecao ? `Sim – cliente da ${eqNome(v.equipeId)}` : "",
          })),
          pend: T.p.map((p) => ({
            cliente: nomeCliRel(p.clienteId, ""),
            equipe: eqNome(p.equipeId),
            sis: sisPend(p),
            eqp: eqPendNome(p),
            titulo: p.titulo || "(sem título)",
            problema: p.problema || "",
            status: p.status || "",
            sit: p.aberta ? "Em aberto" : "Concluída",
            criada: p.criada || "",
            por: tecP(p),
            conc: p.concluidaEm || "",
            concPor: p.concluidaPorNome || "",
            dias: p.aberta ? "" : diasEntre(p.criada, p.concluidaEm),
          })),
        };
      }
      const xd = (iso) => (iso ? new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), 12) : null);
      const agoraTxt = () => {
        const d = new Date();
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      };

      async function relExcel() {
        try {
          await lib("exceljs");
          const L = relLinhas(),
            F = relFiltrosTxt(),
            wb = new ExcelJS.Workbook();
          wb.creator = S.me.nome;
          wb.created = new Date();
          const red = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC81E2C" } };
          const r = wb.addWorksheet("Resumo");
          r.columns = [{ width: 26 }, { width: 110 }];
          [
            ["Relatório de visitas e pendências", ""],
            ["Equipe", relEquipeTxt()],
            ["Gerado em", agoraTxt()],
            ["Gerado por", `${S.me.nome} (${PAPEIS[S.me.papel]})`],
            ["", ""],
            ["Filtros das visitas", F.visitas],
            ["Filtros das pendências", F.pend],
            ["", ""],
            ["Visitas", `${L.T.nv} · ${L.T.prev} preventiva(s) · ${L.T.corr} corretiva(s) · ${L.T.enc} encerrada(s)`],
            [
              "Pendências",
              `${L.T.np} · ${L.T.ab} em aberto · ${L.T.co} concluída(s)${L.T.media !== null ? " · média de " + L.T.media + " dia(s) até concluir" : ""}`,
            ],
          ].forEach((x) => r.addRow(x));
          r.getRow(1).font = { bold: true, size: 14 };
          r.getColumn(1).font = { bold: true };
          const tab = (nome, cols, rows) => {
            const w = wb.addWorksheet(nome, { views: [{ state: "frozen", ySplit: 1 }] });
            w.columns = cols.map(([h, k, wd, dt]) => ({ header: h, key: k, width: wd }));
            rows.forEach((x) => w.addRow(Object.fromEntries(cols.map(([h, k, wd, dt]) => [k, dt ? xd(x[k]) : x[k]]))));
            const hr = w.getRow(1);
            hr.font = { bold: true, color: { argb: "FFFFFFFF" } };
            hr.fill = red;
            hr.alignment = { vertical: "middle" };
            cols.forEach(([h, k, wd, dt], i) => {
              if (dt) w.getColumn(i + 1).numFmt = "dd/mm/yyyy";
            });
            if (cols.length) w.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
          };
          tab(
            "Visitas",
            [
              ["Data da visita", "data", 14, 1],
              ["Cliente", "cliente", 34],
              ["Equipe", "equipe", 24],
              ["Tipo", "tipo", 13],
              ["Situação", "sit", 15],
              ["Técnico", "tec", 24],
              ["Criada em", "criada", 13, 1],
              ["Encerrada em", "enc", 13, 1],
              ["Exceção", "exc", 34],
            ],
            L.visitas,
          );
          tab(
            "Pendências",
            [
              ["Cliente", "cliente", 34],
              ["Equipe", "equipe", 24],
              ["Sistema", "sis", 10],
              ["Equipamento", "eqp", 26],
              ["Título", "titulo", 38],
              ["Problema", "problema", 44],
              ["Status", "status", 22],
              ["Situação", "sit", 13],
              ["Criada em", "criada", 13, 1],
              ["Aberta por", "por", 24],
              ["Concluída em", "conc", 14, 1],
              ["Concluída por", "concPor", 24],
              ["Dias até concluir", "dias", 16],
            ],
            L.pend,
          );
          baixar(
            new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
            `relatorio_${hoje()}.xlsx`,
          );
          toast("Excel gerado");
        } catch (e) {
          console.error(e);
          toast("Erro ao gerar o Excel: " + (e.message || e.code));
        }
      }
      function logoDados() {
        return new Promise((ok) => {
          const i = new Image();
          i.onload = () => {
            const c = document.createElement("canvas");
            c.width = i.naturalWidth;
            c.height = i.naturalHeight;
            c.getContext("2d").drawImage(i, 0, 0);
            ok({ url: c.toDataURL("image/png"), w: i.naturalWidth, h: i.naturalHeight });
          };
          i.onerror = () => ok(null);
          i.src = "logo.png";
        });
      }
      async function relPdf() {
        try {
          await lib("jspdf");
          await lib("autotable");
          const L = relLinhas(),
            F = relFiltrosTxt(),
            doc = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" }),
            W = doc.internal.pageSize.getWidth(),
            H = doc.internal.pageSize.getHeight(),
            M = 12;
          const logo = await logoDados();
          let y = M;
          if (logo) {
            const w = 62,
              h = (w * logo.h) / logo.w;
            doc.addImage(logo.url, "PNG", M, y, w, h);
            y += h + 5;
          }
          doc.setFontSize(15);
          doc.setFont("helvetica", "bold");
          doc.text("Relatório de visitas e pendências", M, y + 4);
          y += 10;
          doc.setFontSize(9.5);
          doc.setFont("helvetica", "normal");
          const linhas = [
            `Equipe: ${relEquipeTxt()}   ·   Gerado em ${agoraTxt()} por ${S.me.nome}`,
            F.visitas,
            F.pend,
            `Visitas: ${L.T.nv} (${L.T.prev} preventiva(s), ${L.T.corr} corretiva(s), ${L.T.enc} encerrada(s))   ·   Pendências: ${L.T.np} (${L.T.ab} em aberto, ${L.T.co} concluída(s)${L.T.media !== null ? ", média de " + String(L.T.media).replace(".", ",") + " dia(s) até concluir" : ""})`,
          ];
          linhas.forEach((t) => {
            const q = doc.splitTextToSize(t, W - 2 * M);
            doc.text(q, M, y);
            y += q.length * 4.4;
          });
          y += 2;
          const head = (c) => [c],
            estilo = { fontSize: 8, cellPadding: 1.6, overflow: "linebreak" },
            cab = { fillColor: [200, 30, 44], textColor: 255 };
          const dd = (x) => (x ? bd(x) : "");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(11);
          doc.text(`Visitas (${L.visitas.length})`, M, y + 3);
          doc.autoTable({
            startY: y + 5,
            margin: { left: M, right: M, top: M, bottom: 14 },
            styles: estilo,
            headStyles: cab,
            head: head(["Data", "Cliente", "Equipe", "Tipo", "Situação", "Técnico", "Criada em", "Encerrada em", "Exceção"]),
            body: L.visitas.length
              ? L.visitas.map((v) => [dd(v.data), v.cliente, v.equipe, v.tipo, v.sit, v.tec, dd(v.criada), dd(v.enc), v.exc])
              : [["Nenhuma visita com esses filtros.", "", "", "", "", "", "", "", ""]],
          });
          let y2 = doc.lastAutoTable.finalY + 8;
          if (y2 > H - 40) {
            doc.addPage();
            y2 = M;
          }
          doc.setFont("helvetica", "bold");
          doc.setFontSize(11);
          doc.text(`Pendências (${L.pend.length})`, M, y2 + 3);
          doc.autoTable({
            startY: y2 + 5,
            margin: { left: M, right: M, top: M, bottom: 14 },
            styles: estilo,
            headStyles: cab,
            head: head(["Cliente", "Sistema / equipamento", "Título", "Status", "Situação", "Aberta por", "Criada em", "Concluída em", "Concluída por", "Dias"]),
            body: L.pend.length
              ? L.pend.map((p) => [
                  p.cliente,
                  [p.sis, p.eqp].filter(Boolean).join(" · "),
                  p.titulo,
                  p.status,
                  p.sit,
                  p.por,
                  dd(p.criada),
                  dd(p.conc),
                  p.concPor,
                  p.dias === "" ? "" : String(p.dias),
                ])
              : [["Nenhuma pendência com esses filtros.", "", "", "", "", "", "", "", "", ""]],
          });
          const n = doc.getNumberOfPages();
          for (let i = 1; i <= n; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(120);
            doc.text(`Controller BMS · ${relEquipeTxt()}`, M, H - 6);
            doc.text(`Página ${i} de ${n}`, W - M, H - 6, { align: "right" });
          }
          baixar(doc.output("blob"), `relatorio_${hoje()}.pdf`);
          toast("PDF gerado");
        } catch (e) {
          console.error(e);
          toast("Erro ao gerar o PDF: " + (e.message || e.code));
        }
      }

      function audEscuta() {
        S.aud = S.aud || { dia: hoje(), lista: null };
        const para = () => {
          if (S.audUn) {
            try {
              S.audUn();
            } catch (e) {}
            S.audUn = null;
          }
        };
        para();
        if (S.me && S.me.papel === "admin")
          S.audUn = DB.listen("auditoria", { dia: S.aud.dia }, null, (a) => {
            S.aud.lista = a;
            softRender(["config", "auditoria"]);
          });
        return para;
      }
      const audLinha = (x) =>
        `<div class="sm" style="border-top:1px solid var(--l);padding:5px 0"><b>${esc(x.hora)}</b> · ${esc(x.nome)} (${esc(x.papel)}) · ${esc(x.acao)}${x.col && x.col !== "sessao" ? " · " + esc(x.col) : ""}${x.det ? " · " + esc(x.det) : ""}</div>`;
      const audOrd = () => [...((S.aud && S.aud.lista) || [])].sort((a, b) => (b.ts || 0) - (a.ts || 0));
      function vAuditoria() {
        S.aud = S.aud || { dia: hoje(), lista: null };
        const l = audOrd();
        const hojeOk = S.aud.dia === hoje();
        return card(
          "Auditoria (só o administrador vê)",
          `<p class="sm">${hojeOk ? "Últimos eventos de hoje, atualizados em tempo real." : "Eventos de " + bd(S.aud.dia) + "."}</p>` +
            (S.aud.lista === null ? '<p class="sm">Carregando…</p>' : l.length ? l.slice(0, 8).map(audLinha).join("") : '<p class="sm">Nada registrado neste dia.</p>') +
            `<button class="b o s" data-a="audPag" style="margin-top:8px">Ver mais${l.length > 8 ? " (" + l.length + " eventos)" : ""}</button>`,
        );
      }
      function vAuditoriaPag() {
        if (S.me.papel !== "admin") return '<p class="center">Só o administrador vê a auditoria.</p>';
        S.aud = S.aud || { dia: hoje(), lista: null };
        const l = audOrd();
        return card(
          "Auditoria",
          `<div class="top"><button class="b o s" data-v="config" style="margin:0">Voltar</button><span class="chip ok">ao vivo</span></div>
  <p class="sm">Entradas, exclusões, mudanças de usuário e visitas encerradas. A lista se atualiza sozinha enquanto esta página está aberta.</p>
  <div class="g">${fIn("aud.dia", "Dia", { type: "date" })}</div><button class="b o s" data-a="audCarrega">Ver este dia</button>
  <p class="sm" style="margin-top:8px"><b>${l.length}</b> evento(s) em ${bd(S.aud.dia)}</p>` +
            (S.aud.lista === null ? '<p class="sm">Carregando…</p>' : l.length ? l.slice(0, 500).map(audLinha).join("") : '<p class="sm">Nada registrado neste dia.</p>'),
        );
      }
      function vConfig() {
        return (
          card(
            "Horários padrão das visitas",
            `<div class="g">${fIn("cfg.ini", "Início padrão", { type: "time" })}${fIn("cfg.fim", "Término padrão", { type: "time" })}${fIn("cfg.hora", "Hora padrão do cabeçalho", { type: "time" })}</div>`,
          ) +
          card(
            "Segurança",
            `<p class="sm">Técnicos e supervisores são desconectados ao fechar o navegador, ao entrar em outro aparelho e após ficar parados. O administrador não é afetado.</p>` +
              ro(
                `<div class="g">${fIn("cfg.inatividade", "Desconectar após inatividade (minutos)", { type: "number" })}</div>`,
                S.me.papel === "admin",
              ),
          ) +
          card(
            "Backup",
            `<p class="sm">Baixa um arquivo com catálogo, clientes, visitas e pendências${S.me.papel === "admin" && !S.eqSel ? " de todas as equipes" : " da equipe"}.</p><button class="b" data-a="backup">Baixar backup</button>`,
          ) +
          (S.me.papel === "admin" ? vAuditoria() : "") +
          card(
            "Conta",
            `<p class="sm">${esc(S.user ? S.user.email : "")}${DB.mode === "local" ? "<br>Modo local: os dados ficam só neste navegador. Preencha o config.js para usar o Firebase." : ""}</p>`,
          )
        );
      }

      function vUsuarios() {
        if (!S.usuarios) {
          carregaUsuarios();
          return '<p class="center">Carregando…</p>';
        }
        const adm = pode("usuarios.gerir"),
          eqOpts = [["", "— escolher —"], ...S.eq.map((e) => [e.id, e.nome])];
        let h = "";
        if (adm) {
          h += card(
            "Equipes",
            S.eq
              .map(
                (e, i) =>
                  `<div class="row">${fIn(`eq.${i}.nome`, "Nome da equipe (sai como emitente no relatório)")}<div style="flex:0 0 auto"><button class="b o s" data-a="delEquipe" data-i="${i}">Excluir</button></div></div>`,
              )
              .join("") + '<button class="b" data-a="addEquipe">+ nova equipe</button>',
          );
          if (!S.nu) S.nu = novoNU();
          h += card(
            "Novo usuário",
            `<div class="g">${fIn("nu.email", "E-mail (login)", { type: "email" })}${fIn("nu.senha", "Senha inicial (" + POLITICA_SENHA + ")")}${fIn("nu.nome", "Nome (aparece como técnico nos relatórios)")}${fSel("nu.papel", "Perfil", Object.entries(PAPEIS), { r: true })}</div>
      ${S.nu.papel !== "admin" ? fSel("nu.equipeId", "Equipe", eqOpts) : ""}${fChk("nu.trocar", "Obrigar a trocar a senha no primeiro acesso")}<button class="b" data-a="criarUser">Criar usuário</button>`,
          );
        }
        if (adm)
          h += card(
            "Senhas dos usuários",
            `<p class="sm">Política: <b>${esc(POLITICA_SENHA)}</b></p>
  <p class="sm">Por segurança, o navegador não consegue definir a senha de outra pessoa. O caminho é: exigir que cada um crie uma nova senha no próximo acesso (que já segue a política), ou enviar o e-mail de redefinição dentro de cada usuário.</p>
  <button class="b" data-a="exigeTodos">Exigir nova senha de todos</button><button class="b o" data-a="minhaSenha">Trocar a minha senha agora</button>`,
          );
        h += card(
          "Usuários",
          S.usuarios.length
            ? S.usuarios
                .map((u, i) => {
                  const eu = u.uid === S.me.uid,
                    chip = `<span class="chip ${u.ativo === false ? "red" : "ok"}">${u.ativo === false ? "desativado" : esc(PAPEIS[u.papel] || u.papel)}</span>`;
                  if (!adm)
                    return `<div class="li" style="cursor:default"><div class="t"><b>${esc(u.nome)}</b>${chip}</div><div class="sm" style="overflow-wrap:anywhere">${esc(u.email)} · ${esc(PAPEIS[u.papel] || u.papel)}</div></div>`;
                  return `<details class="eq" data-uid="${esc(u.uid)}"${u.uid === S.userAberto ? " open" : ""}><summary><span class="nm rd">${esc(u.nome || u.email)}${eu ? " (você)" : ""}</span> ${chip}${u.trocarSenha ? ' <span class="chip am">troca de senha pendente</span>' : ""}</summary><div class="sm" style="overflow-wrap:anywhere;margin-top:6px">${esc(u.email)}${u.equipeId ? " · " + esc(eqNome(u.equipeId)) : ""}</div>
      <div class="g">${fIn(`usuarios.${i}.nome`, "Nome")}${eu ? "" : fSel(`usuarios.${i}.papel`, "Perfil", Object.entries(PAPEIS), { r: true })}</div>
      ${u.papel !== "admin" ? fSel(`usuarios.${i}.equipeId`, "Equipe", eqOpts) : ""}
      ${eu ? "" : `<button class="b o s" data-a="toggleUser" data-i="${i}">${u.ativo === false ? "Reativar" : "Desativar"}</button><button class="b o s" data-a="delUser" data-i="${i}">Remover</button>`}<button class="b o s" data-a="resetUser" data-i="${i}">Enviar e-mail de nova senha</button>${eu ? "" : u.trocarSenha ? `<button class="b o s" data-a="exigeTroca" data-i="${i}" data-v0="0">Cancelar troca obrigatória</button>` : `<button class="b o s" data-a="exigeTroca" data-i="${i}">Exigir troca de senha</button>`}</details>`;
                })
                .join("")
            : '<p class="sm">Nenhum usuário.</p>',
        );
        return h;
      }


      /* ==================================================================
   SIMULADOS: documentos dos simulados SDAI já feitos (só supervisor e admin).
   Coleção "simulados" (um documento por simulado) + "simuladoArquivos" (o arquivo em partes de ~700 KB, por causa do limite de 1 MB do Firestore).
   ================================================================== */
      const SIM_PARTE = 700000,
        SIM_MAX = 15 * 1024 * 1024;
      const simB64 = (bytes) => {
        let t = "";
        for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(t);
      };
      const simDeB64 = (b) => {
        const t = atob(b),
          u = new Uint8Array(t.length);
        for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
        return u;
      };
      const SIM_MIME = {
        docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        doc: "application/msword",
        pdf: "application/pdf",
      };
      function vSimulados() {
        if (!pode("simulados") && !pode("simulado.fazer")) return '<p class="center">Sem acesso a esta aba.</p>';
        if (!pode("simulados")) return vRealizaSim() + '<p class="sm">O histórico dos simulados encerrados fica com o supervisor e o administrador.</p>';
        const F = S.simF,
          q = (S.simBusca || "").trim().toLowerCase();
        const anos = [...new Set(S.sim.map((x) => (x.data || "").slice(0, 4)).filter(Boolean))].sort().reverse();
        const l = S.sim.filter(
          (x) =>
            bateCli(q, x.clienteNome, (x.mp || "") + " " + cliMp(x.clienteId)) &&
            (!F.a || (x.data || "").startsWith(F.a)),
        );
        let h = vRealizaSim();
        h += `<div class="card"><div class="row"><div><label>Buscar cliente ou MP</label><input id="simbusca" value="${esc(S.simBusca || "")}" placeholder="Nome do cliente ou MP…"></div>
  ${fSel("simF.a", "Ano", [["", "Todos"], ...anos.map((a) => [a, a])], { r: true })}</div></div>`;
        h += `<div id="simLista">${vSimLista(l)}</div>`;
        h += `<details class="card" data-k="sim:novo"${S.ab["sim:novo"] ? " open" : ""}><summary><b>Anexar simulado já feito</b></summary>
  <p class="sm">Envie o relatório (Word ou PDF) de um simulado já realizado, para ficar guardado no cliente.</p>
  <div class="row">${fSel("simUp.cliId", "Cliente", [["", "— escolher —"], ...S.clientes.filter((c) => !c.arquivado).map((c) => [c.id, c.unidade])], { r: true })}
  ${fIn("simUp.data", "Data do simulado", { type: "date" })}${fIn("simUp.mp", "MP (opcional)")}</div>
  <label class="b" style="display:block;text-align:center;margin-top:10px">Escolher arquivo e enviar<input id="simfile" type="file" accept=".docx,.doc,.pdf" hidden></label>
  <p class="sm" id="simOcup">${esc(S.simOcup || "")}</p></details>`;
        return h;
      }

      /* ---- Realizar simulado: anexa o Word do simulado anterior, a MP e a data, e abre o simulado.html ---- */
      let simGoFile = null;
      function vRealizaSim() {
        const G = S.simGo;
        const ativos = S.clientes.filter((c) => !c.arquivado);
        const k = "sim:real";
        const and = G.andamento;
        return `<details class="card" data-k="${k}"${S.ab[k] || G.cliId ? " open" : ""}><summary><b>Realizar simulado</b></summary>
  <p class="sm">Escolha o cliente e toque em iniciar. O envio do Word do simulado anterior é feito dentro do simulado.</p>
  <div class="row">${fSel("simGo.cliId", "Cliente", [["", "— escolher —"], ...ativos.map((c) => [c.id, c.unidade])], { r: true })}</div>
  ${
    and
      ? `<div class="note">Já existe um simulado em andamento deste cliente (${bd(and.data)}). Continue por ele, para não perder o que já foi preenchido.</div><a class="b" href="simulado.html?c=${esc(G.cliId)}" style="display:inline-block;text-decoration:none">Continuar o simulado em andamento</a><button class="b o" data-a="simExcluiAnd" style="width:100%;margin-top:8px">Excluir o simulado em andamento</button>`
      : `<button class="b" data-a="simGoStart" style="width:100%;margin-top:10px">Iniciar simulado</button>`
  }
  <p class="sm" id="simGoMsg">${esc(G.ocup || "")}</p></details>`;
      }
      async function simGoCliente() {
        const G = S.simGo;
        G.base = null;
        G.andamento = null;
        if (!G.cliId) return render();
        try {
          const c = S.clientes.find((x) => x.id === G.cliId);
          const [b, l] = await Promise.all([DB.get("sdaiBases", G.cliId), DB.list("sdaiEnsaios", fCli(c))]);
          if (G.cliId !== c.id) return;
          G.base = b;
          G.andamento = l.find((e) => e.status === "andamento") || null;
          G.mp = normMp(c.mp) || (b && b.mp) || "";
        } catch (e) {
          console.error(e);
          toast("Não consegui consultar este cliente: " + (e.code || e.message));
        }
        render();
      }
      async function simExcluiAnd() {
        const G = S.simGo,
          a = G.andamento;
        if (!a) return;
        if (!confirm(`Excluir o simulado em andamento (${bd(a.data)})?\nO que foi preenchido e as fotos serão apagados e não dá para desfazer. O documento-base continua guardado, e você poderá começar de novo.`)) return;
        try {
          let r = {};
          try {
            r = JSON.parse(a.json || "{}");
          } catch (_) {}
          const fotos = Object.values(r.fotos || {}).flat();
          for (const f of fotos) if (f && f.id) await DB.del(SDGRANDE, f.id).catch(console.error);
          await DB.del("sdaiEnsaios", a.id);
          G.andamento = null;
          toast("Simulado em andamento excluído");
          render();
        } catch (e) {
          console.error(e);
          toast("Não consegui excluir: " + (e.code || e.message));
        }
      }
      function simGoStart() {
        const G = S.simGo;
        const c = S.clientes.find((x) => x.id === G.cliId);
        if (!c) return toast("Escolha o cliente.");
        if (G.andamento) return toast("Já existe um simulado em andamento deste cliente.");
        flushAll();
        location.href = "simulado.html?c=" + encodeURIComponent(c.id);
      }

      function vSimLista(l) {
        if (!l.length) return '<div class="card"><p class="sm">Nenhum simulado guardado ainda.</p></div>';
        const todasEq = S.me.papel === "admin" && !S.eqSel;
        const porEq = {};
        l.forEach((x) => ((porEq[x.equipeId || ""] = porEq[x.equipeId || ""] || []).push(x)));
        const eqs = Object.keys(porEq).sort((a, b) => eqNome(a).localeCompare(eqNome(b), "pt-BR"));
        return eqs
          .map((e) => {
            const porCli = {};
            porEq[e].forEach((x) => ((porCli[x.clienteId] = porCli[x.clienteId] || []).push(x)));
            const clis = Object.values(porCli).sort((a, b) => (a[0].clienteNome || "").localeCompare(b[0].clienteNome || "", "pt-BR"));
            return (
              (todasEq ? `<h3 style="margin:14px 4px 4px">${esc(eqNome(e))}</h3>` : "") +
              clis
                .map(
                  (g) =>
                    `<div class="card"><h2>${esc(g[0].clienteNome || "(cliente)")}</h2>` +
                    g
                      .sort((a, b) => String(b.data).localeCompare(String(a.data)) || (b.criadoEm || 0) - (a.criadoEm || 0))
                      .map(
                        (x) => `<div class="li" style="cursor:default"><div class="t"><b>${bd(x.data)}</b><span>${x.mp ? `<span class="chip">${esc(x.mp)}</span>` : ""}</span></div>
      <div class="sm">${esc(x.arquivo || "")} · enviado por ${esc(x.enviadoPorNome || "—")}</div>
      <button class="b s" data-a="simBaixa" data-id="${esc(x.id)}">Baixar</button><button class="b o s" data-a="simDel" data-id="${esc(x.id)}">Excluir</button></div>`,
                      )
                      .join("") +
                    `</div>`,
                )
                .join("")
            );
          })
          .join("");
      }
      function simMsg(t) {
        S.simOcup = t;
        const el = $("#simOcup");
        if (el) el.textContent = t;
      }
      async function simEnvia(file) {
        const U = S.simUp;
        if (!pode("simulados")) return;
        if (!file) return;
        const c = S.clientes.find((x) => x.id === U.cliId);
        if (!c) return toast("Escolha o cliente primeiro.");
        if (!U.data) return toast("Informe a data do simulado.");
        const ext = (file.name.split(".").pop() || "").toLowerCase();
        if (!SIM_MIME[ext]) return toast("Envie um arquivo Word (.docx) ou PDF.");
        if (file.size > SIM_MAX) return toast("Arquivo muito grande (máximo 15 MB).");
        if (DB.mode === "firebase" && navigator.onLine === false) return toast("Sem conexão. Envie quando tiver internet.");
        if (S.simOcup && /Enviando/.test(S.simOcup)) return;
        const id = uid();
        let N = 0;
        try {
          const b64 = simB64(new Uint8Array(await file.arrayBuffer()));
          N = Math.ceil(b64.length / SIM_PARTE);
          for (let i = 0; i < N; i++) {
            simMsg(`Enviando… parte ${i + 1} de ${N}. Não feche a página.`);
            await DB.set(SIMARQ, `${id}_${i}`, { id: `${id}_${i}`, simId: id, equipeId: c.equipeId || "", parte: i, b64: b64.slice(i * SIM_PARTE, (i + 1) * SIM_PARTE) });
          }
          await DB.set("simulados", id, {
            id,
            clienteId: c.id,
            clienteNome: c.unidade,
            equipeId: c.equipeId || "",
            data: U.data,
            mp: U.mp.trim(),
            arquivo: file.name,
            ext,
            partes: N,
            tam: file.size,
            enviadoPorId: S.user.uid,
            enviadoPorNome: meuNome(),
            criadoEm: Date.now(),
          });
          S.simUp = { cliId: "", data: "", mp: "" };
          simMsg("");
          toast("Simulado guardado");
          render();
        } catch (e) {
          console.error(e);
          for (let i = 0; i < N; i++) DB.del(SIMARQ, `${id}_${i}`).catch(() => {});
          simMsg("");
          toast("Não consegui enviar: " + (e.code || e.message));
        }
      }
      async function simBaixa(id) {
        const x = S.sim.find((y) => y.id === id);
        if (!x) return;
        try {
          toast("Preparando o arquivo…");
          const ps = await Promise.all(Array.from({ length: x.partes || 0 }, (_, i) => DB.get(SIMARQ, `${id}_${i}`)));
          if (!ps.length || ps.some((p) => !p || !p.b64)) throw new Error("o arquivo não foi encontrado");
          baixar(new Blob([simDeB64(ps.map((p) => p.b64).join(""))], { type: SIM_MIME[x.ext] || "application/octet-stream" }), x.arquivo || "simulado." + (x.ext || "docx"));
        } catch (e) {
          console.error(e);
          toast("Não consegui baixar: " + (e.code || e.message));
        }
      }
      async function simExclui(id) {
        const x = S.sim.find((y) => y.id === id);
        if (!x || !pode("simulados")) return;
        if (!confirm(`Excluir o simulado de ${bd(x.data)} (${x.clienteNome})? Não dá para desfazer.`)) return;
        try {
          await DB.del("simulados", id);
          for (let i = 0; i < (x.partes || 0); i++) await DB.del(SIMARQ, `${id}_${i}`);
          toast("Simulado excluído");
        } catch (e) {
          console.error(e);
          toast("Não consegui excluir: " + (e.code || e.message));
        }
      }


      /* ==================================================================
   PENDÊNCIAS CONCLUÍDAS (todos os clientes): cliente > sistema > equipamento > pendência
   ================================================================== */
      async function carregaConc() {
        const C = S.conc;
        C.carregando = true;
        C.erro = "";
        try {
          C.lista = await listaDesde("pendencias", filtro({ aberta: false }), "concluidaEm", C.per === "todos" ? "" : diasAtras(+(C.per || 180)));
        } catch (e) {
          console.error(e);
          C.lista = [];
          C.erro = "Não consegui carregar: " + (e.code || e.message);
        }
        C.pronto = true;
        C.carregando = false;
        if (S.view === "concluidas") render();
      }
      function vConcluidas() {
        if (!S.conc) S.conc = { pronto: false, carregando: false, lista: [], q: "", erro: "", per: "180" };
        const C = S.conc;
        const topo = `<div class="card"><div class="top"><button class="b o s" data-v="home" style="margin:0">Início</button><button class="b o s" data-a="concAtualiza" style="margin:0">Atualizar</button></div><h3 class="rd" style="margin-top:8px">Pendências concluídas</h3><div class="g">${fSel("conc.per", "Período", [["90", "Últimos 90 dias"], ["180", "Últimos 6 meses"], ["365", "Último ano"], ["todos", "Tudo (mais lento)"]], { r: true })}</div>${S.semIndice ? '<p class="sm">Índice do Firebase ainda não criado: lendo tudo.</p>' : ""}`;
        if (!C.pronto) {
          if (!C.carregando) carregaConc();
          return topo + '<p class="center">Carregando…</p></div>';
        }
        const q = (C.q || "").trim().toLowerCase();
        const cliDe = (id) => S.clientes.find((x) => x.id === id);
        const porCli = {};
        C.lista.forEach((p) => (porCli[p.clienteId] = porCli[p.clienteId] || []).push(p));
        const ids = Object.keys(porCli)
          .filter((id) => bateCli(q, cliNome(id), cliMp(id)))
          .sort((a, b) => cliNome(a).localeCompare(cliNome(b), "pt-BR"));
        let h = topo + (C.erro ? `<p class="err">${esc(C.erro)}</p>` : "") + `<label>Buscar cliente ou MP</label><input id="concbusca" value="${esc(C.q || "")}" placeholder="Nome do cliente ou MP…"></div>`;
        h += '<div id="concLista">' + vConcLista(ids, porCli, cliDe) + "</div>";
        return h;
      }
      function vConcLista(ids, porCli, cliDe) {
        if (!ids.length) return '<div class="card"><p class="sm">Nenhuma pendência concluída.</p></div>';
        const grupos = [...S.cat.sis.map((x) => [x.sigla, `${x.sigla} – ${x.nome}`]), ["", "Sem sistema definido"]];
        const plural = (n) => `${n} concluída${n > 1 ? "s" : ""}`;
        const linha = (p, c) => {
          const ex = ((c && c.eqs) || []).find((x) => x.id === p.eqId);
          return `<div class="li" style="cursor:default"><div class="t"><b>${esc(p.titulo || "(sem título)")}</b><span class="chip ok">${p.concluidaEm ? bd(p.concluidaEm) : "Concluída"}</span></div>
      <div class="sm">Aberta${p.criadaPorNome ? " por " + esc(p.criadaPorNome) : ""} em ${bd(p.criada)}${p.concluidaPorNome ? " · concluída por " + esc(p.concluidaPorNome) : ""}</div>
      ${p.solucao ? `<div class="sm" style="margin-top:4px">Solução: ${esc(p.solucao)}</div>` : ""}
      <button class="b o s" data-a="concAbre" data-id="${esc(p.clienteId)}">Abrir cliente</button></div>`;
        };
        return ids
          .map((id) => {
            const c = cliDe(id),
              L = porCli[id];
            const eqDe = (p) => ((c && c.eqs) || []).find((x) => x.id === p.eqId);
            const sisDe = (p) => {
              const e = eqDe(p);
              return (e ? tp(e.tipo).sis : p.tipoId ? tp(p.tipoId).sis : p.sis) || "";
            };
            const tipoDe = (p) => {
              const e = eqDe(p);
              return e ? e.tipo : p.tipoId || "";
            };
            const sis = grupos
              .map(([sigla, nome]) => {
                const g = L.filter((p) => sisDe(p) === sigla || (sigla === "" && !S.cat.sis.some((x) => x.sigla === sisDe(p))));
                if (!g.length) return "";
                const mapa = new Map();
                g.forEach((p) => {
                  const t = eqDe(p) ? "e:" + p.eqId : tipoDe(p) ? "t:" + tipoDe(p) : "";
                  if (!mapa.has(t)) mapa.set(t, []);
                  mapa.get(t).push(p);
                });
                const eqs = [...mapa.entries()]
                  .map(([t, l]) => {
                    l.sort((a, b) => String(b.concluidaEm || "").localeCompare(String(a.concluidaEm || "")));
                    if (!t) return l.map((p) => linha(p, c)).join("");
                    const k = `gq:${id}:${sigla}:${t}`;
                    const nome2 = t.startsWith("e:") ? nmEq(eqDe(l[0])) : tp(t.slice(2)).nome;
                    return `<details class="eq" data-k="${esc(k)}"${S.ab[k] ? " open" : ""}><summary class="sp"><b class="rd">${esc(nome2)}</b><span class="chip ok">${plural(l.length)}</span></summary><div style="margin-top:8px">${l.map((p) => linha(p, c)).join("")}</div></details>`;
                  })
                  .join("");
                const k = `gs:${id}:${sigla}`;
                return `<details class="eq" data-k="${esc(k)}"${S.ab[k] ? " open" : ""}><summary class="sp"><b class="rd">${esc(nome)}</b><span class="chip ok">${plural(g.length)}</span></summary><div style="margin-top:8px">${eqs}</div></details>`;
              })
              .join("");
            const k = `gc:${id}`;
            return `<div class="card"><details class="eq" data-k="${esc(k)}"${S.ab[k] ? " open" : ""}><summary class="sp"><b class="rd">${esc(cliNome(id))}</b><span class="chip ok">${plural(L.length)}</span></summary><div style="margin-top:8px">${sis}</div></details></div>`;
          })
          .join("");
      }

      const VIEWS = {
        home: vSimHome,
        sini: vSIni,
        smed: vSMed,
        spont: vSPont,
        schk: vSChk,
        spress: vSPress,
        sac: vSAc,
        snc: vSNc,
      };
      function render(keep = true) {
        const y = window.scrollY,
          app = $("#app");
        const pa = document.querySelector(".painel"),
          au = document.querySelector(".aux"),
          sPa = pa ? pa.scrollTop : 0,
          sAu = au ? au.scrollTop : 0,
          tela = pa ? pa.dataset.tela : "";
        if (S.fatal) {
          app.innerHTML = `<div class="card"><h2>Erro</h2><p>${esc(S.fatal)}</p><button class="b" data-recarrega>Tentar de novo</button></div>`;
          return;
        }
        if (!S.authChecked) {
          app.innerHTML = '<p class="center">Carregando…</p>';
          return;
        }
        if (DB.mode === "firebase" && !S.user) {
          app.innerHTML = vLogin();
          return;
        }
        if (S.semAcesso) {
          app.innerHTML = vSemAcesso();
          return;
        }
        if (S.trocaSenha) {
          app.innerHTML = vTrocaSenha();
          return;
        }
        if (!S.ready) {
          app.innerHTML = '<p class="center">Carregando dados…</p>';
          return;
        }
        const nomes = [...new Set([meuNome(), ...(S.usuarios || []).filter((u) => u.ativo !== false).map((u) => u.nome)].filter(Boolean))];
        app.innerHTML =
          vHeaderNovo() +
          `<div class="shell">` + vNav() +
          `<div class="main"><main class="painel" data-tela="${S.view === "home" ? "home" : "visita"}">` + VIEWS[S.view]() + "</main></div></div>" +
          `<datalist id="dlStatus">${STATUS_ITEM.map((x) => `<option value="${esc(x)}">`).join("")}</datalist><datalist id="dlTec">${nomes.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`;
        // celular: a barra de abas rola para o lado; deixa a aba aberta à vista
        for (const t of document.querySelectorAll(".tabs, .bnav")) {
          const on = t.scrollWidth > t.clientWidth && t.querySelector(".on");
          if (on) t.scrollLeft = on.getBoundingClientRect().left - t.getBoundingClientRect().left - (t.clientWidth - on.offsetWidth) / 2;
        }
        if (keep) {
          window.scrollTo(0, y);
          const np = document.querySelector(".painel");
          if (np && np.dataset.tela === tela) {
            np.scrollTop = sPa;
            const na = document.querySelector(".aux");
            if (na) na.scrollTop = sAu;
          }
        }
      }
      function go(view) {
        S.view = view;
        render(false);
        window.scrollTo(0, 0);
      }

      /* ==================================================================
   8. EDIÇÃO DE CAMPOS (salvamento automático)
   ================================================================== */
      function afterChange(p) {
        const root = p.split(".")[0];
        if (root === "visit") {
          const v = S.visit;
          if (!podeEditarVisita(v)) return;
          later("visit:" + v.id, () => gravar("visitas", v.id, v));
        } else if (root === "sd") {
          const e = S.sd;
          if (!sdEditavel()) return;
          later("sd:" + e.id, () => sdSalvaEnsaio(e));
        } else if (root === "cli") {
          const c = S.cli;
          later("cli:" + c.id, () => gravar("clientes", c.id, c));
        } else if (root === "cat") {
          const c = S.cat;
          later("cat", () => gravar("catalogo", "dados", c));
        } else if (root === "cfg") {
          const c = S.cfg;
          later("cfg", () => gravar("config", "dados", c));
        } else if (root === "usuarios") {
          const u = S.usuarios[+p.split(".")[1]];
          later("us:" + u.uid, () => gravar("usuarios", u.uid, u));
        } else if (root === "eq") {
          const e = S.eq[+p.split(".")[1]];
          later("eq:" + e.id, () => gravar("equipes", e.id, e));
        } else if (root === "pc") {
          const o = S.pc[+p.split(".")[1]];
          later("pc:" + o.id, () => commitPend(o), 900);
        }
      }
      const semTransitorios = ({ concluir, nova, _orig, ...r }) => r;
      // ao encerrar, só vai para o banco o que mudou NESTA visita (ver o diário, index.html)
      const CAMPOS_VISITA = ["titulo", "tipoId", "eqId", "problema", "diag", "acoes", "solucao", "obs", "texto", "status", "sis", "prioridade", "dispId", "dispSis", "dispTag", "dispIp", "dispPav", "dispStatus", "dispAplicado", "causa", "problemaId", "problemaNome"];
      const fotoPend = (p) => JSON.parse(JSON.stringify(Object.fromEntries(CAMPOS_VISITA.map((k) => [k, p[k] === undefined ? null : p[k]]))));
      const mudouNaVisita = (p, k) => (p._orig ? JSON.stringify(p[k] === undefined ? null : p[k]) !== JSON.stringify(p._orig[k] === undefined ? null : p._orig[k]) : ["acoes", "solucao", "obs", "texto"].includes(k));

      document.addEventListener("click", (e) => {
        const im = e.target.closest && e.target.closest(".sdf img");
        if (!im || !S.sd) return;
        let id = "";
        for (const [k, m] of sdFotoMem) if (m.url === im.src) id = k;
        if (!id) return;
        const l = document.createElement("div");
        l.className = "sdlb";
        l.innerHTML = `<img src="${im.src}" alt=""><div class="lbb">${sdEditavel() ? `<button class="b" data-a="lbGira" data-id="${esc(id)}">Girar</button>` : ""}<button class="b o" data-a="lbFecha">Fechar</button></div>`;
        document.body.appendChild(l);
      });
      document.addEventListener(
        "click",
        (e) => {
          const sm = e.target.closest && e.target.closest('details[data-k="sd:chk"] > summary, details[data-k^="sdc:"] > summary');
          if (!sm || !S.sd) return;
          const m = sdVistoMap(),
            kk = sm.parentElement.dataset.k;
          if (m[kk]) return;
          m[kk] = 1;
          try {
            localStorage.setItem("sdv:" + S.sd.id, JSON.stringify(m));
          } catch (_) {}
          sm.insertAdjacentHTML("beforeend", '<span class="vis" title="Já aberto">&#10004;</span>');
        },
        true,
      );
      window.addEventListener("offline", () => S.sd && render());
      window.addEventListener("online", () => S.sd && render());
      document.addEventListener("input", (e) => {
        const el = e.target;
        if (el.dataset && el.dataset.sdbusca) {
          const k = el.dataset.sdbusca;
          S.sdBusca = S.sdBusca || {};
          S.sdBusca[k] = el.value;
          const box = document.getElementById("sdl_" + k);
          if (box && S.sd) box.innerHTML = SD_MEDK.includes(k) ? sdMedRows(k) : sdListaRows(k);
          return;
        }
        if (el.id === "gbusca") {
          S.gq = el.value;
          const r = $("#gRes");
          if (r) r.innerHTML = gBuscaRes(S.gq);
          return;
        }
        if (el.id === "cbusca") {
          S.catBusca = el.value;
          $("#listaCat").innerHTML = S.catSis ? vCatTipos() : vCatLista();
          return;
        }
        if (el.id === "concbusca") {
          S.conc.q = el.value;
          const q = el.value.trim().toLowerCase();
          const porCli = {};
          S.conc.lista.forEach((p) => (porCli[p.clienteId] = porCli[p.clienteId] || []).push(p));
          const ids = Object.keys(porCli)
            .filter((id) => bateCli(q, cliNome(id), cliMp(id)))
            .sort((a, b) => cliNome(a).localeCompare(cliNome(b), "pt-BR"));
          $("#concLista").innerHTML = vConcLista(ids, porCli, (id) => S.clientes.find((x) => x.id === id));
          return;
        }
        if (el.id === "simbusca") {
          S.simBusca = el.value;
          const q = el.value.trim().toLowerCase();
          $("#simLista").innerHTML = vSimLista(
            S.sim.filter(
              (x) =>
                bateCli(q, x.clienteNome, (x.mp || "") + " " + cliMp(x.clienteId)) &&
                (!S.simF.a || (x.data || "").startsWith(S.simF.a)),
            ),
          );
          return;
        }
        if (el.id === "busca") {
          S.busca = el.value;
          $("#listaClientes").innerHTML = vListaClientes();
          return;
        }
        const p = el.dataset.p;
        if (!p) return;
        let v = el.type === "checkbox" ? el.checked : el.value;
        if ("inv" in el.dataset) v = !v;
        if ("l" in el.dataset)
          v = v
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean);
        if (/\.perfil$/.test(p)) v = +v;
        setPath(p, v);
        if (p === "simGo.cliId") {
          setTimeout(simGoCliente, 0);
          return;
        }
        if (p === "simUp.cliId") S.simUp.mp = cliMp(v);
        if (p === "rel.per") S.rel.pronto = false;
        if (p === "conc.per") S.conc.pronto = false;
        if (/\.eqId$/.test(p)) {
          const cl = p.startsWith("pc.") ? S.cli : S.vcli;
          const eq = ((cl && cl.eqs) || []).find((x) => x.id === v);
          if (eq) {
            setPath(p.replace(/eqId$/, "tipoId"), eq.tipo);
            setPath(p.replace(/eqId$/, "sis"), tp(eq.tipo).sis);
          }
          if (p.startsWith("pc.")) {
            S.pcAberto = S.pc[+p.split(".")[1]].id;
            render();
          }
        }
        if (/\.tipoId$/.test(p) && !/^cli\./.test(p)) {
          setPath(p.replace(/tipoId$/, "sis"), v ? tp(v).sis : "");
          if (p.startsWith("pc.")) {
            S.pcAberto = S.pc[+p.split(".")[1]].id;
            render();
          }
        }
        if (/^cli\.eqs\.\d+\.tipo$/.test(p)) setPath(p.replace(/tipo$/, "perfil"), 0);
        afterChange(p);
        if ("r" in el.dataset) render();
      });
      // lembra qual usuário está aberto na lista (os eventos "toggle" não sobem, por isso captura)
      document.addEventListener(
        "toggle",
        (e) => {
          const k = e.target.dataset && e.target.dataset.k;
          if (k !== undefined) {
            S.ab[k] = e.target.open;
            if (e.target.open && k.startsWith("sd:")) sdCarregaVisiveis();
            if (e.target.open && window.matchMedia("(min-width: 900px)").matches) {
              const pre = k.slice(0, k.lastIndexOf(":") + 1);
              document.querySelectorAll("details[data-k][open]").forEach((o) => {
                if (o !== e.target && o.dataset.k.startsWith(pre) && !o.contains(e.target) && !e.target.contains(o)) {
                  o.open = false;
                  S.ab[o.dataset.k] = false;
                }
              });
            }
          }
          const uid = e.target.dataset && e.target.dataset.uid;
          if (uid === undefined) return;
          if (e.target.open) S.userAberto = uid;
          else if (S.userAberto === uid) S.userAberto = "";
        },
        true,
      );
      // câmera/galeria: enquanto ela está aberta a tela pode ser redesenhada (sinal que voltou, dado do outro aparelho) e o campo original sai da página.
      // Ouvindo o próprio campo, a foto chega do mesmo jeito, e no item certo.
      document.addEventListener(
        "click",
        (e) => {
          const f = e.target;
          if (!f || f.type !== "file" || !f.dataset.sdfoto || !S.sd) return;
          f._cod = sdDonoFoto(S.sd, f.dataset.sdfoto, f.dataset.sddev);
          if (f._ouve) return;
          f._ouve = 1;
          f.addEventListener("change", (ev) => {
            ev.stopPropagation();
            const fs = Array.from(f.files || []);
            f.value = "";
            S.sdFab = false;
            sdFotoAdd(f.dataset.sdfoto, fs, "gal" in f.dataset, { cod: f._cod });
          });
        },
        true,
      );
      document.addEventListener("change", (e) => {
        const t0 = e.target;
        if (t0.dataset && t0.dataset.assin) {
          const f = (t0.files || [])[0];
          t0.value = "";
          sdAssinEnvia(t0.dataset.assin, t0.dataset.assnome || "", f);
          return;
        }
        if (t0.dataset && t0.dataset.sdfoto) {
          const fs = Array.from(t0.files || []);
          t0.value = "";
          S.sdFab = false;
          sdFotoAdd(t0.dataset.sdfoto, fs, "gal" in t0.dataset, t0.dataset.sddev);
          return;
        }
        if (S.sd) {
          if (t0.dataset && "sdtag" in t0.dataset) sdTagAuto(t0);
          sdChips();
        }
        if (e.target.id === "simgofile") {
          simGoFile = e.target.files[0] || null;
          e.target.value = "";
          render();
          return;
        }
        if (e.target.dataset && e.target.dataset.p === "simGo.cliId") {
          const v = e.target.value;
          setTimeout(() => {
            S.simGo.cliId = v;
            simGoCliente();
          }, 0);
        }
        if (e.target.id === "simfile") {
          const f = e.target.files[0];
          e.target.value = "";
          simEnvia(f);
          return;
        }
        if (e.target.id === "catfile") {
          const f = e.target.files[0];
          e.target.value = "";
          lerArquivoCatalogo(f);
          return;
        }
        if (e.target.id !== "eqsel") return;
        flushAll();
        S.eqSel = e.target.value;
        S.rel = null;
        S.sim = [];
        S.conc = null;
        S.cli = null;
        S.visit = null;
        S.clientes = [];
        S.pendAbertas = [];
        S.rascunhos = [];
        ouvir();
        go(S.view === "visita" || S.view === "cliente" ? "home" : S.view);
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target.id === "lsenha") A.login();
      });

      /* ==================================================================
   9. AÇÕES (cliques)
   ================================================================== */
      const novoCliente = (equipeId) => ({
        id: uid(),
        equipeId,
        unidade: "Novo cliente",
        empresa: "CONTROLLER BMS COMERCIO E SERVICOS PARA AUTOMACAO LTDA",
        area: "TEC_ADM_DOC/TECNICA",
        sisMan: "ADMINISTRATIVO",
        equipCab: "DOCUMENTACAO/CAMPO",
        areaVisita: "Comum/Técnica",
        eqs: [],
        arquivado: false,
        criado: Date.now(),
      });
      const porData = (a, b) => String(b.data).localeCompare(String(a.data)) || (b.criada || 0) - (a.criada || 0);
      const SENHA_MIN = 8;
      const validaSenha = (x) => {
        const f = [];
        x = x || "";
        if (x.length < SENHA_MIN) f.push("no mínimo " + SENHA_MIN + " caracteres");
        if (!/[a-z]/.test(x)) f.push("uma letra minúscula");
        if (!/[A-Z]/.test(x)) f.push("uma letra maiúscula");
        if (!/[0-9]/.test(x)) f.push("um número");
        if (!/[^A-Za-z0-9]/.test(x)) f.push("um caractere especial (ex.: ! @ # $ %)");
        return f.length ? "A senha precisa ter: " + f.join(", ") + "." : "";
      };
      const POLITICA_SENHA = "Mínimo " + SENHA_MIN + " caracteres, com letra maiúscula, letra minúscula, número e caractere especial.";
      const AUTH_ERR = {
        "auth/invalid-credential": "E-mail ou senha incorretos.",
        "auth/invalid-email": "E-mail inválido.",
        "auth/user-disabled": "Usuário desativado.",
        "auth/too-many-requests": "Muitas tentativas. Aguarde um pouco e tente de novo.",
        "auth/network-request-failed": "Sem conexão com a internet.",
        "auth/weak-password": "Senha fraca. " + POLITICA_SENHA,
        "auth/password-does-not-meet-requirements": "Esta senha não atende à política. " + POLITICA_SENHA + ' Se foi no login, toque em "Esqueci a senha" para criar uma nova.',
        "auth/operation-not-allowed": "O login por e-mail/senha não está ativado no Firebase.",
      };

      function carregaHist() {
        if (!S.cli || S.histLoading === S.cli.id) return;
        const id = S.cli.id;
        S.histLoading = id;
        DB.list("visitas", fCli(S.cli))
          .then((h) => {
            if (S.cli && S.cli.id === id) S.hist = h.sort(porData);
          })
          .catch((e) => {
            console.error(e);
            toast("Não consegui carregar as visitas deste cliente.");
            if (S.cli && S.cli.id === id) S.hist = [];
          })
          .finally(() => {
            if (S.histLoading === id) S.histLoading = null;
            if (S.view === "cliente" && S.cli && S.cli.id === id && S.tab === "visitas" && !document.activeElement.matches?.("input,textarea,select")) render();
          });
      }
      async function loadClientData(id) {
        const f = fCli(S.cli);
        // só as pendências vêm de início; as visitas (documentos grandes) só são lidas quando a aba "Visitas" é aberta
        const p = await DB.list("pendencias", f);
        if (!S.cli || S.cli.id !== id) return;
        if (S.cliExc) S.hist = [];
        S.pc = p;
        S.pcBase = {};
        p.forEach((x) => (S.pcBase[x.id] = baseP(x)));
        if (
          S.view === "cliente" &&
          (S.tab === "visitas" || S.tab === "pendencias" || S.tab === "concluidas") &&
          !document.activeElement.matches?.("input,textarea,select")
        )
          render();
      }
      async function openCli(id, tab = "dados") {
        const c = S.clientes.find((x) => x.id === id);
        if (!c) return;
        S.cli = clone(c);
        S.cli.eqs = S.cli.eqs || [];
        S.cliExc = null;
        S.autCli = null;
        S.tab = tab;
        S.vf = { d: "", m: "", a: "" };
        S.hist = null;
        S.pc = null;
        go("cliente");
        try {
          await loadClientData(id);
        } catch (e) {
          console.error(e);
          toast("Não consegui carregar o histórico deste cliente.");
        }
      }
      async function openCliExc(id) {
        const a = S.aut.find((x) => x.id === id);
        if (!a || !autValida(a)) return toast("Esta autorização não está mais válida.");
        try {
          const c = await DB.get("clientes", a.clienteId);
          if (!c) return toast("Cliente não encontrado.");
          S.cli = c;
          S.cli.eqs = S.cli.eqs || [];
          S.cliExc = a;
          S.tab = "dados";
          S.vf = { d: "", m: "", a: "" };
          S.hist = null;
          S.pc = null;
          go("cliente");
          await loadClientData(c.id);
        } catch (e) {
          console.error(e);
          toast("Não consegui abrir o cliente: " + (e.code || e.message));
        }
      }
      async function carregaAutCli() {
        try {
          S.autCli = (await DB.list("autorizacoes", { clienteId: S.cli.id, equipeDonaId: S.cli.equipeId })).sort(
            (a, b) => (b.criadaEm || 0) - (a.criadaEm || 0),
          );
        } catch (e) {
          console.error(e);
          S.autCli = [];
          toast("Não consegui carregar as exceções: " + (e.code || e.message));
        }
        if (S.view === "cliente" && S.tab === "acesso") render();
      }
      const autTxt = (a) =>
        a.status === "em_uso"
          ? `em uso por ${a.usadaPorNome}`
          : a.status === "concluida"
            ? "visita concluída"
            : a.status === "cancelada"
              ? "cancelada"
              : a.validaAteMs < Date.now()
                ? "expirada"
                : "aguardando a visita";
      async function newVisit(cliId, tipo, aut) {
        if (!cliId) return toast("Escolha o cliente");
        // fora do try: o catch precisa delas para devolver a autorização se algo falhar
        const vid = uid();
        let reservou = false;
        try {
          const c = await DB.get("clientes", cliId);
          if (!c) return toast("Cliente não encontrado");
          if (aut) {
            // exceção: reserva a autorização para esta visita (só uma pessoa da equipe consegue)
            const fresh = await DB.get("autorizacoes", aut.id);
            if (!fresh || fresh.status !== "aguardando" || fresh.validaAteMs < Date.now())
              return toast("Esta autorização não está mais disponível.");
            try {
              await DB.set("autorizacoes", aut.id, {
                ...fresh,
                status: "em_uso",
                visitaId: vid,
                usadaPorId: S.user.uid,
                usadaPorNome: S.me.nome,
                usadaEm: Date.now(),
              });
              reservou = true;
            } catch (e) {
              console.error(e);
              return toast("Não consegui iniciar: outra pessoa da equipe pode ter começado esta visita.");
            }
          }
          const pend = (await DB.list("pendencias", fCli(c)))
            .filter((p) => p.aberta && !p.desconsiderada)
            .sort((a, b) => String(a.criada).localeCompare(String(b.criada)))
            .map((p) => ({ ...clone(p), concluir: false, _orig: fotoPend(p) }));
          const v = {
            id: vid,
            excecao: !!aut,
            autorizacaoId: aut ? aut.id : "",
            clienteId: cliId,
            clienteNome: c.unidade,
            tipo,
            status: "rascunho",
            data: hoje(),
            equipeId: c.equipeId,
            autorId: S.user.uid,
            autorNome: meuNome(),
            equipeAutorId: S.me.equipeId || c.equipeId,
            tecnicos: meuNome(),
            ini: S.cfg.ini,
            fim: S.cfg.fim,
            hora: S.cfg.hora,
            corr: "Solucionada",
            custo: "",
            numero: "",
            sis: {},
            ver: {},
            itens: tipo === "corretiva" ? [novoItem()] : [],
            pend,
            obs: "",
            criada: Date.now(),
          };
          const ud = c.ultimaVisitaDados;
          if (tipo === "preventiva" && ud) {
            v.sis = clone(ud.sis || {});
            if (ud.ini) v.ini = ud.ini;
            if (ud.fim) v.fim = ud.fim;
            if (ud.hora) v.hora = ud.hora;
          }
          S.visit = v;
          S.vcli = c;
          gravar("visitas", v.id, v);
          go("visita");
          if (tipo === "preventiva" && ud && Object.values(ud.sis || {}).some(Boolean)) toast("Sistemas e horários copiados da última preventiva. Confira.");
        } catch (e) {
          console.error(e);
          if (reservou) {
            try {
              const a = await DB.get("autorizacoes", aut.id);
              if (a && a.status === "em_uso" && a.visitaId === vid)
                await DB.set("autorizacoes", a.id, { ...a, status: "aguardando", visitaId: "", usadaPorId: "", usadaPorNome: "", usadaEm: null });
            } catch (e2) {
              console.error(e2);
            }
          }
          toast("Não consegui iniciar a visita: " + (e.code || e.message));
        }
      }
      async function openVisit(id) {
        try {
          const v = await DB.get("visitas", id);
          if (!v) return toast("Visita não encontrada");
          try {
            S.vcli = await DB.get("clientes", v.clienteId);
          } catch (e) {
            S.vcli = null;
          }
          if (!S.vcli && v.excecao) S.vcli = { id: v.clienteId, unidade: v.clienteNome, eqs: [], equipeId: v.equipeId }; // sem acesso ao cliente depois da exceção
          S.visit = v;
          go("visita");
        } catch (e) {
          console.error(e);
          toast("Não consegui abrir a visita.");
        }
      }
      const CAMPOS_PEND = [["titulo","Equipamento / assunto"],["tipoId","Tipo"],["eqId","Equipamento do cliente"],["problema","Problema reportado"],["diag","Diagnóstico"],["acoes","Ações executadas"],["solucao","Solução proposta"],["obs","Observação técnica"],["texto","Texto livre"],["status","Status"]];
      const vTxt = (v) => (Array.isArray(v) ? v.join("; ") : v == null ? "" : String(v)).trim();
      const difPend = (a, b) => {
        const r = [];
        CAMPOS_PEND.forEach(([k, n]) => {
          const x = vTxt(a && a[k]), y = vTxt(b && b[k]);
          if (x !== y) r.push({ c: n, de: x.slice(0, 160), para: y.slice(0, 160) });
        });
        return r;
      };
      const baseP = (p) => { const o = {}; CAMPOS_PEND.forEach(([k]) => (o[k] = Array.isArray(p[k]) ? [...p[k]] : p[k])); return o; };
      const horaHM = () => { const d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
      // salva as alterações de uma pendência (concluída ou não) e registra no histórico o que mudou
      function commitPend(p) {
        S.pcBase = S.pcBase || {};
        const dif = difPend(S.pcBase[p.id], p);
        if (dif.length) {
          p.historico = [...(p.historico || []), { data: hoje(), hora: horaHM(), ts: Date.now(), status: "Atualizada", por: S.me.nome, alt: dif }];
          S.pcBase[p.id] = baseP(p);
        }
        gravar("pendencias", p.id, semTransitorios(p));
      }
      const pushHist = (p, e) => {
        p.historico = (p.historico || []).filter((h) => h.visitaId !== e.visitaId);
        p.historico.push(e);
      };

      async function encerrar() {
        if (!podeEditarVisita(S.visit)) return;
        flushAll();
        const v = S.visit,
          c = S.vcli,
          data = v.data;
        if (
          v.tipo === "preventiva" &&
          !Object.values(v.sis).some(Boolean) &&
          !confirm("Nenhum sistema foi selecionado. Gerar o relatório mesmo assim?")
        )
          return;
        if (
          v.tipo === "corretiva" &&
          !v.itens.some((i) => i.titulo || i.problema || i.diag || i.texto) &&
          !confirm("Nenhum atendimento foi preenchido. Gerar o relatório mesmo assim?")
        )
          return;
        {
          const falta = [];
          if (!String(v.tecnicos || "").trim()) falta.push("técnicos não informados");
          if (!v.ini || !v.fim) falta.push("horário de início ou fim vazio");
          if (v.tipo === "corretiva")
            v.itens.forEach((it, n) => {
              if ((it.titulo || it.problema || it.diag || it.texto) && !vTxt(it.acoes) && !vTxt(it.solucao)) falta.push("atendimento " + (n + 1) + (it.titulo ? " (" + it.titulo + ")" : "") + " sem ações nem solução");
            });
          if (falta.length && !confirm("Ainda falta:\n- " + falta.join("\n- ") + "\n\nGerar o relatório mesmo assim?")) return;
        }
        try {
          for (const p of v.pend) {
            // pendências já existentes (e novas digitadas na visita)
            if (!podeEditarPend(p)) {
              // pendência de outro técnico: ações, solução, observação e texto livre, sobre a versão atual do banco
              const cur = await DB.get("pendencias", p.id);
              if (!cur) continue;
              const antes = baseP(cur);
              ["acoes", "solucao", "obs", "texto"].forEach((k) => mudouNaVisita(p, k) && (cur[k] = p[k]));
              const dif = difPend(antes, cur);
              if (p.concluir && cur.aberta) {
                cur.aberta = false;
                cur.concluidaEm = data;
                cur.concluidaPorId = S.user.uid;
                cur.concluidaPorNome = S.me.nome;
                pushHist(cur, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: "Concluída", por: S.me.nome, alt: dif });
              } else if (dif.length) pushHist(cur, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: "Atualizada", por: S.me.nome, alt: dif });
              gravar("pendencias", cur.id, cur);
              continue;
            }
            const cur0 = p.nova ? null : await DB.get("pendencias", p.id).catch(() => null);
            if (!p.nova && !cur0) continue;
            if (cur0) {
              const base = { ...cur0, concluir: p.concluir };
              CAMPOS_VISITA.forEach((k) => mudouNaVisita(p, k) && (base[k] = p[k]));
              Object.keys(p).forEach((k) => delete p[k]);
              Object.assign(p, base);
            }
            if (cur0 && cur0.desconsiderada && !p.concluir) continue;
            const dif0 = cur0 ? difPend(cur0, p) : [];
            p.clienteId = c.id;
            p.equipeId = c.equipeId;
            p.aberta = !p.concluir;
            if (p.concluir) {
              p.concluidaEm = data;
              p.concluidaPorId = S.user.uid;
              p.concluidaPorNome = S.me.nome;
            } else {
              delete p.concluidaEm;
              delete p.concluidaPorId;
              delete p.concluidaPorNome;
            }
            pushHist(p, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: p.concluir ? "Concluída" : p.nova ? "Aberta" : "Atualizada", por: S.me.nome, alt: dif0 });
            gravar("pendencias", p.id, semTransitorios(p));
          }
          for (const it of v.itens) {
            // corretivas não resolvidas viram pendência
            const old = it.pendId ? await DB.get("pendencias", it.pendId) : null;
            if (!it.resolvido) {
              if (!it.pendId) it.pendId = uid();
              const p = old || {
                id: it.pendId,
                clienteId: c.id,
                equipeId: c.equipeId,
                criadaPorId: S.user.uid,
                criadaPorNome: S.me.nome,
                criada: data,
                origemVisita: v.id,
                historico: [],
              };
              const eqIt = c.eqs.find((x) => x.id === it.eqId);
              Object.assign(p, {
                eqId: it.eqId || "",
                tipoId: eqIt ? eqIt.tipo : it.tipoId || "",
                sis: eqIt ? tp(eqIt.tipo).sis : it.tipoId ? tp(it.tipoId).sis : "",
                titulo: it.titulo,
                problema: it.problema,
                diag: it.diag,
                acoes: it.acoes || [],
                solucao: it.solucao,
                obs: it.obs,
                texto: it.texto,
                status: it.status || "",
                aberta: true,
              });
              delete p.concluidaEm;
              pushHist(p, { data, visitaId: v.id, status: it.status || "" });
              gravar("pendencias", p.id, p);
            } else {
              // resolvida na própria visita: fica registrada como pendência concluída (aberta e concluída no mesmo dia)
              if (!old && !(it.titulo || it.problema || it.diag || it.texto || it.solucao)) continue;
              if (!it.pendId) it.pendId = uid();
              const eqIt = c.eqs.find((x) => x.id === it.eqId);
              const antes = old ? baseP(old) : null;
              const p = old || { id: it.pendId, clienteId: c.id, equipeId: c.equipeId, criadaPorId: S.user.uid, criadaPorNome: S.me.nome, criada: data, origemVisita: v.id, historico: [] };
              Object.assign(p, {
                eqId: it.eqId || "",
                tipoId: eqIt ? eqIt.tipo : it.tipoId || "",
                sis: eqIt ? tp(eqIt.tipo).sis : it.tipoId ? tp(it.tipoId).sis : "",
                titulo: it.titulo, problema: it.problema, diag: it.diag, acoes: it.acoes || [], solucao: it.solucao, obs: it.obs, texto: it.texto,
                status: it.status || "Concluída",
                aberta: false, concluidaEm: data, concluidaPorId: S.user.uid, concluidaPorNome: S.me.nome,
              });
              if (!old) pushHist(p, { data, hora: horaHM(), ts: Date.now() - 1, visitaId: v.id + ":a", status: "Aberta", por: S.me.nome });
              pushHist(p, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: "Concluída", por: S.me.nome, alt: old ? difPend(antes, p) : [] });
              gravar("pendencias", p.id, p);
            }
          }
          v.snap = makeSnap(v, c);
          v.status = "encerrada";
          v.encerradaEm = Date.now();
          v.clienteNome = c.unidade;
          gravar("visitas", v.id, v);
          const cf = await DB.get("clientes", c.id);
          if (cf && (!cf.ultimaVisita || cf.ultimaVisita < data)) {
            cf.ultimaVisita = data;
            if (v.tipo === "preventiva") cf.ultimaVisitaDados = { sis: clone(v.sis || {}), ini: v.ini || "", fim: v.fim || "", hora: v.hora || "" };
            gravar("clientes", c.id, cf);
          }
          await gerarDocx(v.snap);
          toast("Relatório gerado");
          render();
          if (v.excecao && v.autorizacaoId) {
            // termina o acesso temporário depois que tudo foi gravado
            await Promise.all([...gravPend]);
            const a = await DB.get("autorizacoes", v.autorizacaoId);
            if (a && a.status === "em_uso" && a.visitaId === v.id)
              await DB.set("autorizacoes", a.id, { ...a, status: "concluida", ativa: false, concluidaEm: Date.now() });
          }
        } catch (e) {
          console.error(e);
          toast("Erro ao encerrar: " + (e.code || e.message));
        }
      }

      function makeSnap(v, c) {
        const prev = v.tipo === "preventiva";
        const sistemas = prev
          ? S.cat.sis
              .filter((s) => v.sis[s.sigla])
              .map((s) => {
                const eqs = c.eqs.filter((e) => tp(e.tipo).sis === s.sigla);
                return {
                  sigla: s.sigla,
                  nome: s.nome,
                  previstos: eqs.filter((e) => !(v.ver[e.id] || {}).off).map(nmEq),
                  feitos: eqs
                    .filter((e) => !(v.ver[e.id] || {}).off)
                    .map((e) => {
                      const t = tp(e.tipo),
                        st = v.ver[e.id] || {};
                      return {
                        nome: nmEq(e),
                        atividades: atvDe(e).filter((a, k) => !(st.no || {})[k]),
                        dias: t.extra === "dias" ? st.dias || [] : [],
                        status: st.st || STATUS_EQ[0],
                      };
                    }),
                };
              })
          : [];
        return {
          tipo: v.tipo,
          data: v.data,
          hora: v.hora,
          numero: (v.numero || "").trim(),
          ini: v.ini,
          fim: v.fim,
          tecnicos: v.tecnicos,
          corr: v.corr,
          custo: v.custo,
          obs: v.obs,
          cab: {
            empresa: c.empresa,
            unidade: c.unidade,
            area: c.area,
            sisMan: c.sisMan,
            tipoOc: prev ? "PREVENTIVA" : "CORRETIVA",
            equipCab: c.equipCab,
            areaVisita: c.areaVisita || "Comum/Técnica",
            emitente: eqNome(v.equipeAutorId || c.equipeId),
            solic: eqNome(v.equipeAutorId || c.equipeId),
            exec: eqNome(v.equipeAutorId || c.equipeId),
          },
          sistemas,
          // pendência concluída nesta visita também entra nas ações corretivas, com a ressalva de quando/por quem foi aberta
          itens: [
            ...clone(v.itens),
            ...v.pend
              .filter((p) => p.concluir)
              .map((p) => ({
                ...clone(p),
                concluir: false,
                resolvido: true,
                status: "",
                ressalva: `Pendência aberta${p.criada ? " em " + bd(p.criada) : ""}${p.criadaPorNome ? " por " + p.criadaPorNome : ""}, concluída nesta visita (${bd(v.data)}).`,
              })),
          ],
          pend: clone(v.pend),
        };
      }

      async function backup() {
        try {
          const [clientes, visitas, pendencias] = await Promise.all([
            DB.list("clientes", filtro()),
            DB.list("visitas", filtro()),
            DB.list("pendencias", filtro()),
          ]);
          const blob = new Blob(
            [
              JSON.stringify(
                { gerado: new Date().toISOString(), equipes: S.eq, catalogo: S.cat, config: S.cfg, clientes, visitas, pendencias },
                null,
                1,
              ),
            ],
            { type: "application/json" },
          );
          baixar(blob, `backup_diario_${hoje()}.json`);
        } catch (e) {
          toast("Erro no backup: " + (e.code || e.message));
        }
      }
      function baixar(blob, nome) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = nome;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          URL.revokeObjectURL(a.href);
          a.remove();
        }, 1500);
      }

      const A = {
        async login() {
          const email = $("#lemail").value.trim(),
            senha = $("#lsenha").value,
            er = $("#lerr");
          er.style.color = "";
          er.textContent = "";
          if (!email || !senha) {
            er.textContent = "Preencha e-mail e senha.";
            return;
          }
          let L = {};
          try {
            L = JSON.parse(localStorage.getItem("loginTrava") || "{}");
          } catch (_) {}
          if (L.ate && Date.now() < L.ate) {
            er.textContent = "Muitas tentativas erradas. Aguarde " + Math.ceil((L.ate - Date.now()) / 60000) + " min e tente de novo, ou use \"Esqueci a senha\".";
            return;
          }
          S.aviso = "";
          S.loginFresh = true;
          try {
            await DB.authM.signInWithEmailAndPassword(DB.auth, email, senha);
            try {
              localStorage.removeItem("loginTrava");
            } catch (_) {}
          } catch (e) {
            S.loginFresh = false;
            if (e.code === "auth/invalid-credential" || e.code === "auth/wrong-password") {
              L.n = (L.ini && Date.now() - L.ini < 10 * 60000 ? L.n || 0 : 0) + 1;
              L.ini = L.n === 1 ? Date.now() : L.ini;
              if (L.n >= 5) {
                L.ate = Date.now() + 5 * 60000;
                L.n = 0;
              }
              try {
                localStorage.setItem("loginTrava", JSON.stringify(L));
              } catch (_) {}
            }
            er.textContent = AUTH_ERR[e.code] || "Erro: " + (e.code || e.message || "desconhecido");
          }
        },
        async trocaSenha() {
          const at = $("#tsatual").value,
            n1 = $("#tsnova").value,
            n2 = $("#tsnova2").value,
            er = $("#tserr");
          er.textContent = "";
          if (!at || !n1) return void (er.textContent = "Preencha a senha atual e a nova senha.");
          const fraca = validaSenha(n1);
          if (fraca) return void (er.textContent = fraca);
          if (n1 !== n2) return void (er.textContent = "As duas senhas novas não são iguais.");
          if (n1 === at) return void (er.textContent = "A nova senha precisa ser diferente da senha que você recebeu.");
          let senhaTrocada = false;
          try {
            const u = DB.auth.currentUser;
            await DB.authM.reauthenticateWithCredential(u, DB.authM.EmailAuthProvider.credential(u.email, at));
            await DB.authM.updatePassword(u, n1);
            senhaTrocada = true;
            await DB.set("usuarios", S.user.uid, { ...S.me, trocarSenha: false });
            if (DB.audit) DB.audit("trocou a própria senha", "usuarios", S.user.uid);
            S.trocaSenha = false;
            toast("Senha alterada");
            await start();
          } catch (e) {
            console.error(e);
            if (senhaTrocada) {   // a senha já mudou no login; só faltou registrar no banco
              er.textContent = "Sua senha FOI alterada, mas não consegui concluir o registro (" + (e.code || e.message) + "). Toque em Sair, entre com a NOVA senha e avise o administrador para publicar as regras do Firestore.";
              return;
            }
            er.textContent =
              e.code === "auth/invalid-credential" || e.code === "auth/wrong-password"
                ? "A senha atual está incorreta."
                : e.code === "auth/weak-password" || e.code === "auth/password-does-not-meet-requirements"
                  ? "Senha fraca. " + POLITICA_SENHA
                  : e.code === "permission-denied"
                    ? "Sem permissão para salvar. Avise o administrador (regras do Firestore)."
                    : AUTH_ERR[e.code] || "Erro: " + (e.code || e.message);
          }
        },
        async resetpw() {
          const email = $("#lemail").value.trim(),
            er = $("#lerr");
          er.style.color = "";
          if (!email) {
            er.textContent = 'Digite seu e-mail e toque em "Esqueci a senha" de novo.';
            return;
          }
          try {
            await DB.authM.sendPasswordResetEmail(DB.auth, email);
            er.style.color = "#1f8a3b";
            er.textContent = "Enviei um e-mail para redefinir a senha.";
          } catch (e) {
            er.style.color = "";
            er.textContent = AUTH_ERR[e.code] || "Erro: " + (e.code || e.message || "desconhecido");
          }
        },
        async logout() {
          await sair("");
        },
        newCli() {
          if (!pode("cliente.editar")) return;
          const eq = eqAtiva();
          if (!eq)
            return toast(
              S.eq.length
                ? "Escolha uma equipe no topo da tela antes de criar o cliente."
                : "Crie uma equipe na aba Usuários antes de cadastrar clientes.",
            );
          const c = novoCliente(eq);
          gravar("clientes", c.id, c);
          S.clientes = [...S.clientes, c].sort(byName);
          openCli(c.id);
        },
        openCli(el) {
          openCli(el.dataset.id, el.dataset.t || "dados");
        },
        tab(el) {
          S.tab = el.dataset.t;
          if (S.tab === "acesso") S.autCli = null;
          render();
          if (S.tab === "visitas" || S.tab === "pendencias" || S.tab === "concluidas") loadClientData(S.cli.id).catch(console.error);
        },
        archCli() {
          S.cli.arquivado = !S.cli.arquivado;
          afterChange("cli.x");
          render();
        },
        vfLimpa() {
          S.vf = { d: "", m: "", a: "" };
          render();
        },
        addEq(el) {
          const t = S.cat.tipos.find((x) => x.sis === el.dataset.s);
          S.cli.eqs.push({ id: uid(), tipo: t.id, perfil: 0, nome: "", local: "" });
          afterChange("cli.x");
          render();
        },
        delEq(el) {
          if (!confirm("Remover este equipamento?")) return;
          S.cli.eqs.splice(+el.dataset.i, 1);
          afterChange("cli.x");
          render();
        },
        nv() {
          newVisit(S.nv.cliId, S.nv.tipo);
        },
        verTodos(el) {
          const v = S.visit,
            c = S.vcli;
          if (!v || !c || !podeEditarVisita(v)) return;
          c.eqs
            .filter((e) => tp(e.tipo).sis === el.dataset.sg)
            .forEach((e) => {
              v.ver[e.id] = { ...(v.ver[e.id] || {}), off: el.dataset.m === "0" };
            });
          afterChange("visit.ver");
          render();
        },
        pf(el) {
          S.pf = el.dataset.f;
          render();
        },
        irSim() {
          go("simulados");
        },
        resumoCarrega() {
          carregaResumo();
        },
        nvCli(el) {
          newVisit(S.cli.id, el.dataset.tipo);
        },
        openVisit(el) {
          openVisit(el.dataset.id);
        },
        async delRascunho(el) {
          const r = S.rascunhos.find((x) => x.id === el.dataset.id);
          if (r && !podeEditarVisita(r)) return;
          if (!confirm("Descartar esta visita em andamento?")) return;
          try {
            await DB.del("visitas", el.dataset.id);
            if (r && r.excecao && r.autorizacaoId) {
              // a autorização volta a ficar disponível
              const a = await DB.get("autorizacoes", r.autorizacaoId);
              if (a && a.status === "em_uso" && a.visitaId === r.id)
                await DB.set("autorizacoes", a.id, {
                  ...a,
                  status: "aguardando",
                  visitaId: "",
                  usadaPorId: "",
                  usadaPorNome: "",
                  usadaEm: null,
                });
            }
          } catch (e) {
            console.error(e);
            toast("Erro ao descartar: " + (e.code || e.message));
          }
        },
        delVisit(el) {
          if (!pode("visita.excluir")) return;
          const id = el.dataset.id;
          if (
            !confirm(
              "Excluir esta visita?\nO relatório dela será apagado e não dá para desfazer. As pendências ligadas a ela continuam no cliente.",
            )
          )
            return;
          clearTimeout(timers["visit:" + id]);
          delete timers["visit:" + id];
          delete fns["visit:" + id];
          if (S.visit && S.visit.id === id) {
            S.visit = null;
            S.vcli = null;
          }
          DB.del("visitas", id).catch((e) => {
            console.error(e);
            toast("Erro ao excluir: " + (e.code || e.message));
          });
          S.hist = S.hist.filter((v) => v.id !== id);
          render();
          toast("Visita excluída");
        },
        dlVisit(el) {
          const v = S.hist.find((x) => x.id === el.dataset.id);
          if (v && v.snap) gerarDocx(v.snap);
        },
        dlAtual() {
          gerarDocx(S.visit.snap);
        },
        goHome() {
          flushAll();
          go("home");
        },
        addItem() {
          S.visit.itens.push(novoItem());
          afterChange("visit.x");
          render();
        },
        delItem(el) {
          if (!confirm("Remover este item?")) return;
          S.visit.itens.splice(+el.dataset.i, 1);
          afterChange("visit.x");
          render();
        },
        addPend() {
          S.visit.pend.push(novaPend(S.visit.clienteId, S.visit.equipeId));
          afterChange("visit.x");
          render();
        },
        delPend(el) {
          const i = +el.dataset.i,
            p = S.visit.pend[i];
          if (!podeEditarPend(p)) return;
          if (!p.nova) {
            if (!confirm("Excluir esta pendência?\nEla some do cliente e não dá para desfazer.")) return;
            apagaPend(p.id);
          }
          S.visit.pend.splice(i, 1);
          afterChange("visit.x");
          render();
        },
        pcDel(el) {
          const p = S.pc[+el.dataset.i];
          if (!podeEditarPend(p)) return;
          if (!confirm("Excluir esta pendência?\nEla some do cliente e não dá para desfazer.")) return;
          apagaPend(p.id);
          render();
          toast("Pendência excluída");
        },
        encerrar,
        audCarrega() {
          S.aud.lista = null;
          audEscuta();
          render();
        },
        audPag() {
          go("auditoria");
        },
        menuT() {
          S.menuAb = !S.menuAb;
          const n = document.querySelector(".shell > nav"),
            m = document.querySelector(".mbk");
          if (n && m) {
            n.classList.toggle("open", S.menuAb);
            m.classList.toggle("on", S.menuAb);
          } else render();
        },
        pcAdd() {
          const p = novaPend(S.cli.id, S.cli.equipeId);
          delete p.nova;
          delete p.concluir;
          S.pcAberto = p.id;
          p.historico = [{ data: hoje(), hora: horaHM(), ts: Date.now(), status: "Aberta", por: S.me.nome }];
          S.pc.push(p);
          S.pcBase = S.pcBase || {};
          S.pcBase[p.id] = baseP(p);
          gravar("pendencias", p.id, p);
          render();
        },
        pcClose(el) {
          const p = S.pc[+el.dataset.i];
          flushAll();
          commitPend(p);
          p.aberta = false;
          p.concluidaEm = hoje();
          p.concluidaPorId = S.user.uid;
          p.concluidaPorNome = S.me.nome;
          p.historico = [...(p.historico || []), { data: hoje(), hora: horaHM(), ts: Date.now(), status: "Concluída", por: S.me.nome }];
          gravar("pendencias", p.id, semTransitorios(p));
          toast("Pendência concluída. Ela está na aba Concluídas.");
          render();
        },
        pcReopen(el) {
          const p = S.pc[+el.dataset.i];
          if (!podeEditarPend(p)) return;
          p.aberta = true;
          delete p.concluidaEm;
          delete p.concluidaPorId;
          delete p.concluidaPorNome;
          p.historico = [...(p.historico || []), { data: hoje(), hora: horaHM(), ts: Date.now(), status: "Reaberta", por: S.me.nome }];
          gravar("pendencias", p.id, semTransitorios(p));
          toast("Pendência reaberta. Ela voltou para a aba Pendências.");
          render();
        },
        openCliExc(el) {
          openCliExc(el.dataset.id);
        },
        nvExc(el) {
          const a = S.aut.find((x) => x.id === (S.cliExc || {}).id);
          if (a) newVisit(S.cli.id, el.dataset.tipo, a);
        },
        async axCria() {
          const c = S.cli,
            x = S.ax;
          if (!pode("cliente.editar")) return;
          if (!x.data || !x.equipe) return toast("Escolha a data e a equipe.");
          const id = c.id + "_" + x.equipe;
          try {
            const atual = await DB.get("autorizacoes", id).catch(() => null);
            if (atual && atual.status === "em_uso")
              return alert("Essa equipe já está com uma visita em andamento neste cliente. Aguarde ela ser encerrada.");
            const [y, m, d] = x.data.split("-").map(Number),
              validaAteMs = new Date(y, m - 1, d + 1, 23, 59, 59).getTime();
            if (validaAteMs < Date.now()) return toast("Essa data já passou.");
            await DB.set("autorizacoes", id, {
              id,
              clienteId: c.id,
              clienteNome: c.unidade,
              equipeDonaId: c.equipeId,
              equipeAutorizadaId: x.equipe,
              data: x.data,
              validaAteMs,
              ativa: true,
              status: "aguardando",
              visitaId: "",
              usadaPorId: "",
              usadaPorNome: "",
              criadaPorId: S.user.uid,
              criadaPorNome: S.me.nome,
              criadaEm: Date.now(),
            });
            S.ax.equipe = "";
            S.autCli = null;
            toast("Exceção criada");
            render();
          } catch (e) {
            console.error(e);
            toast("Erro ao criar a exceção: " + (e.code || e.message));
          }
        },
        async axCancela(el) {
          const a = (S.autCli || []).find((x) => x.id === el.dataset.id);
          if (!a || !confirm("Cancelar esta exceção?")) return;
          try {
            await DB.set("autorizacoes", a.id, { ...a, status: "cancelada", ativa: false });
            S.autCli = null;
            render();
          } catch (e) {
            console.error(e);
            toast("Erro: " + (e.code || e.message));
          }
        },
        relAba(el) {
          S.rel.aba = el.dataset.t;
          render();
        },
        relAtualiza() {
          S.rel.pronto = false;
          render();
        },
        relAbreVisita(el) {
          openVisit(el.dataset.id);
        },
        relWord(el) {
          const v = S.rel.visitas.find((x) => x.id === el.dataset.id);
          if (v && v.snap) gerarDocx(v.snap);
        },
        relExcel,
        relPdf,
        concAtualiza() {
          S.conc = null;
          render();
        },
        concAbre(el) {
          openCli(el.dataset.id, "concluidas");
        },
        abreConc() {
          S.conc = null;
          go("concluidas");
        },
        simGoStart() {
          simGoStart();
        },
        simExcluiAnd() {
          simExcluiAnd();
        },
        simBaixa(el) {
          simBaixa(el.dataset.id);
        },
        simDel(el) {
          simExclui(el.dataset.id);
        },
        catSis(el) {
          S.catSis = el.dataset.s;
          S.catBusca = "";
          S.catAberto = el.dataset.t || "";
          render();
          window.scrollTo(0, 0);
        },
        impCancela() {
          S.imp = null;
          render();
        },
        impAplica() {
          const i = S.imp;
          if (!i || !pode("catalogo.editar")) return;
          const r = resumoImport(i.lista),
            subst = !!i.subst && pode("catalogo.excluir");
          r.sisNovos.forEach((x) => S.cat.sis.push({ sigla: x.sigla, nome: x.nome }));
          r.eqNovos.forEach((e) => S.cat.tipos.push({ id: uid(), sis: e.sigla, nome: e.t.nome, extra: /^nvr\b/i.test(e.t.nome) ? "dias" : "", perfis: clone(e.t.perfis) }));   // NVR tem o campo "dias de gravação" na visita
          if (subst) r.eqExistentes.forEach((e) => (e.ex.perfis = clone(e.t.perfis)));
          afterChange("cat.x");
          flushAll();
          S.imp = null;
          toast(`Importado: ${r.sisNovos.length} sistema(s), ${r.eqNovos.length} equipamento(s) novo(s)${subst ? `, ${r.eqExistentes.length} atualizado(s)` : ""}`);
          render();
        },
        catVolta() {
          S.catSis = "";
          S.catBusca = "";
          S.catAberto = "";
          render();
        },
        delSis() {
          if (!pode("catalogo.excluir")) return;
          const x = S.cat.sis.findIndex((v) => v.sigla === S.catSis);
          if (S.cat.tipos.some((t) => t.sis === S.catSis))
            return alert("Este sistema ainda tem equipamentos. Remova os equipamentos antes de excluir o sistema.");
          if (!confirm(`Excluir o sistema ${S.catSis}?`)) return;
          S.cat.sis.splice(x, 1);
          S.catSis = "";
          afterChange("cat.x");
          render();
        },
        addSis() {
          const sigla = (prompt("Sigla do novo sistema (ex.: CFTV):") || "").trim().toUpperCase();
          if (!sigla) return;
          if (S.cat.sis.some((s) => s.sigla === sigla)) return toast("Esse sistema já existe");
          const nome = (prompt("Nome por extenso:") || "").trim();
          S.cat.sis.push({ sigla, nome });
          S.catSis = sigla;
          S.catBusca = "";
          afterChange("cat.x");
          render();
        },
        addTipo(el) {
          const t = { id: uid(), sis: el.dataset.s, nome: "Novo equipamento", extra: "", perfis: [{ nome: "Padrão", atv: [] }] };
          S.cat.tipos.push(t);
          S.catAberto = t.id;
          S.catBusca = "";
          afterChange("cat.x");
          render();
        },
        addPerfil(el) {
          const t = S.cat.tipos[+el.dataset.i];
          t.perfis.push({ nome: "Novo perfil", atv: [] });
          S.catAberto = t.id;
          afterChange("cat.x");
          render();
        },
        delPerfil(el) {
          if (!pode("catalogo.excluir") || !confirm("Remover este perfil?")) return;
          S.catAberto = S.cat.tipos[+el.dataset.i].id;
          S.cat.tipos[+el.dataset.i].perfis.splice(+el.dataset.j, 1);
          afterChange("cat.x");
          render();
        },
        async delTipo(el) {
          if (!pode("catalogo.excluir")) return;
          const t = S.cat.tipos[+el.dataset.i];
          let todos = [];
          try {
            todos = await DB.list("clientes");
          } catch (e) {
            return toast("Não consegui conferir o uso: " + (e.code || e.message));
          }
          if (todos.some((c) => (c.eqs || []).some((e) => e.tipo === t.id)))
            return alert("Este tipo está em uso por algum cliente. Troque o tipo dos equipamentos antes de remover.");
          if (!confirm("Remover este tipo?")) return;
          S.cat.tipos.splice(+el.dataset.i, 1);
          afterChange("cat.x");
          render();
        },
        async delCli() {
          const c = S.cli;
          if (!c || !pode("cliente.editar")) return;
          if (!confirm(`Excluir o cliente "${c.unidade}"?\nAs visitas e as pendências dele também serão apagadas. Não dá para desfazer.`))
            return;
          if (!confirm("Confirma a exclusão definitiva deste cliente?")) return;
          try {
            const f = fCli(c);
            const [vs, ps] = await Promise.all([DB.list("visitas", f), DB.list("pendencias", f)]);
            [...vs.map((v) => "visit:" + v.id), ...ps.map((p) => "pc:" + p.id), "cli:" + c.id].forEach((k) => {
              clearTimeout(timers[k]);
              delete timers[k];
              delete fns[k];
            });
            await Promise.all([
              ...vs.map((v) => DB.del("visitas", v.id)),
              ...ps.map((p) => DB.del("pendencias", p.id)),
              DB.del("clientes", c.id),
            ]);
            S.clientes = S.clientes.filter((x) => x.id !== c.id);
            S.cli = null;
            S.hist = null;
            S.pc = null;
            toast("Cliente excluído");
            go("clientes");
          } catch (e) {
            console.error(e);
            toast("Erro ao excluir: " + (e.code || e.message));
          }
        },
        addEquipe() {
          const nome = (prompt("Nome da equipe (sai como emitente no relatório):", "") || "").trim();
          if (!nome) return;
          const e = { id: uid(), nome };
          S.eq.push(e);
          gravar("equipes", e.id, e);
          render();
        },
        async delEquipe(el) {
          const e = S.eq[+el.dataset.i];
          try {
            const [c, u] = await Promise.all([DB.list("clientes", { equipeId: e.id }), DB.list("usuarios", { equipeId: e.id })]);
            if (c.length || u.length)
              return alert(`Esta equipe não pode ser excluída: tem ${c.length} cliente(s) e ${u.length} usuário(s). Mude ou exclua antes.`);
            if (!confirm(`Excluir a equipe "${e.nome}"?`)) return;
            clearTimeout(timers["eq:" + e.id]);
            delete timers["eq:" + e.id];
            delete fns["eq:" + e.id];
            await DB.del("equipes", e.id);
            S.eq.splice(+el.dataset.i, 1);
            if (S.eqSel === e.id) S.eqSel = "";
            render();
          } catch (err) {
            console.error(err);
            toast("Erro: " + (err.code || err.message));
          }
        },
        async criarUser() {
          if (!pode("usuarios.gerir")) return;
          const n = S.nu,
            email = (n.email || "").trim(),
            nome = (n.nome || "").trim();
          if (!email || !nome) return toast("Preencha e-mail e nome.");
          const fracaN = validaSenha(n.senha);
          if (fracaN) return toast(fracaN);
          if (n.papel !== "admin" && !n.equipeId) return toast("Escolha a equipe do usuário.");
          try {
            const id = await DB.criaLogin(email, n.senha);
            await DB.set("usuarios", id, {
              uid: id,
              email,
              nome,
              papel: n.papel,
              equipeId: n.papel === "admin" ? "" : n.equipeId,
              ativo: true,
              trocarSenha: !!n.trocar, // se marcado, no primeiro acesso a pessoa precisa criar a própria senha
              criado: Date.now(),
            });
            S.nu = novoNU();
            await carregaUsuarios();
            toast("Usuário criado");
          } catch (e) {
            console.error(e);
            alert(
              e.code === "auth/invalid-credential"
                ? "Este e-mail já tem login no Firebase. Digite a senha atual dele para vincular, ou apague o login no Console do Firebase."
                : AUTH_ERR[e.code] || "Erro: " + (e.code || e.message),
            );
          }
        },
        async exigeTroca(el) {
          const u = S.usuarios[+el.dataset.i];
          if (!u || u.uid === S.me.uid || !pode("usuarios.gerir")) return;
          const liga = el.dataset.v0 !== "0";
          if (liga && !confirm(`Exigir que ${u.nome || u.email} crie uma nova senha no próximo acesso?`)) return;
          u.trocarSenha = liga;
          if (DB.audit) DB.audit(liga ? "exigiu troca de senha" : "cancelou exigência de troca de senha", "usuarios", u.uid, u.email);
          await gravar("usuarios", u.uid, u);
          toast(liga ? "Troca de senha exigida no próximo acesso" : "Exigência cancelada");
          render();
        },
        toggleUser(el) {
          const u = S.usuarios[+el.dataset.i];
          if (!u || u.uid === S.me.uid) return;
          if (u.ativo !== false && !confirm(`Desativar ${u.nome}? Ele não conseguirá mais usar o sistema.`)) return;
          u.ativo = u.ativo === false;
          gravar("usuarios", u.uid, u);
          render();
        },
        async delUser(el) {
          const u = S.usuarios[+el.dataset.i];
          if (!u || u.uid === S.me.uid || !pode("usuarios.gerir")) return;
          if (
            !confirm(
              `Remover ${u.nome} (${u.email}) do sistema?\nEle perde o acesso e some da lista. As visitas e pendências dele continuam com o nome dele.\nO login continua no Firebase: para apagá-lo, remova em Authentication > Users.`,
            )
          )
            return;
          try {
            clearTimeout(timers["us:" + u.uid]);
            delete timers["us:" + u.uid];
            delete fns["us:" + u.uid];
            await DB.del("usuarios", u.uid);
            S.usuarios.splice(+el.dataset.i, 1);
            render();
            toast("Usuário removido");
          } catch (e) {
            console.error(e);
            toast("Erro ao remover: " + (e.code || e.message));
          }
        },
        async exigeTodos() {
          if (!pode("usuarios.gerir")) return;
          const alvo = S.usuarios.filter((u) => u.uid !== S.me.uid && u.ativo !== false && u.trocarSenha !== true);
          if (!alvo.length) return toast("Todos já estão com a troca exigida (ou não há outros usuários).");
          if (!confirm(`Exigir nova senha de ${alvo.length} usuário(s) no próximo acesso?\nEles vão criar uma senha que siga a política (${SENHA_MIN}+ caracteres, maiúscula, minúscula, número e especial).`)) return;
          let n = 0;
          for (const u of alvo) {
            try {
              u.trocarSenha = true;
              await DB.set("usuarios", u.uid, u);
              n++;
            } catch (e) {
              console.error(e);
              u.trocarSenha = false;
            }
          }
          if (DB.audit) DB.audit("exigiu troca de senha de todos", "usuarios", "", n + " usuário(s)");
          toast(n + " usuário(s) vão criar nova senha no próximo acesso");
          render();
        },
        minhaSenha() {
          S.me.trocarSenha = true;
          S.trocaSenha = true;
          S.trocaVol = true;
          render();
        },
        cancelaTroca() {
          S.me.trocarSenha = false;
          S.trocaSenha = false;
          S.trocaVol = false;
          render();
        },
        async resetUser(el) {
          const u = S.usuarios[+el.dataset.i];
          try {
            await DB.authM.sendPasswordResetEmail(DB.auth, u.email);
            if (DB.audit) DB.audit("enviou e-mail de redefinição de senha", "usuarios", u.uid, u.email);
            toast("Enviei o e-mail de nova senha");
          } catch (e) {
            toast(AUTH_ERR[e.code] || "Não consegui enviar o e-mail: " + (e.code || e.message || "erro desconhecido"));
          }
        },
        backup,
      };
      document.addEventListener("click", (e) => {
        const b = e.target.closest("[data-a],[data-v]");
        if (!b) return;
        if (b.dataset.v) {
          flushAll();
          const fechando = S.menuAb && !!b.closest("nav");
          S.menuAb = false;
          if (b.dataset.v === "catalogo") {
            S.catSis = "";
            S.catBusca = "";
            S.catAberto = "";
          }
          if (fechando) {
            const n = document.querySelector(".shell > nav"),
              m = document.querySelector(".mbk");
            if (n) n.classList.remove("open");
            if (m) m.classList.remove("on");
            const v = b.dataset.v;
            return void setTimeout(() => go(v), 230);
          }
          return go(b.dataset.v);
        }
        const f = A[b.dataset.a];
        if (f) f(b);
      });

      /* ==================================================================
   10. GERAÇÃO DO WORD (a partir da cópia congelada da visita)
   ================================================================== */
      async function gerarDocx(sn) {
        if (typeof docx === "undefined") return toast("Biblioteca do Word não carregou. Verifique a internet.");
        const d = docx,
          F = "Arial",
          W = 10000,
          DX = d.WidthType.DXA;
        const ln = { style: d.BorderStyle.SINGLE, size: 6, color: "000000" },
          bo = { top: ln, bottom: ln, left: ln, right: ln };
        const R = (t, o) => new d.TextRun({ text: t, font: F, size: 16, ...o }),
          B = (t) => R(t, { bold: true });
        const P = (ch, o) => new d.Paragraph({ spacing: { before: 40, after: 40 }, children: [].concat(ch), ...o });
        const sh = (f) => ({ type: d.ShadingType.CLEAR, fill: f, color: "auto" });
        const C = (ch, w, o = {}) =>
          new d.TableCell({
            borders: bo,
            width: { size: w, type: DX },
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: ch.length ? ch : [P(R(""))],
            ...o,
          });
        const Lb = (t, w) => C([P(B(t))], w, { shading: sh("EDEDED") });
        const TR = (x) => new d.TableRow({ children: x });
        const Tb = (r, cols) =>
          new d.Table({
            width: { size: W, type: DX },
            columnWidths: cols,
            layout: d.TableLayoutType.FIXED,
            alignment: d.AlignmentType.CENTER,
            indent: { size: 0, type: DX },
            rows: r,
          });
        const gap = () => P(R("", { size: 8 }), { spacing: { before: 0, after: 0 } });
        const box = (ch) => Tb([TR([C(ch, W)])], [W]);
        const sec = (t, ch) =>
          Tb([new d.TableRow({ cantSplit: true, children: [C([P(B(t))], W, { shading: sh("EDEDED") })] }), TR([C(ch, W)])], [W]);
        const lines = (t) =>
          (t || "")
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((l) => P(R(l)));
        const cab = sn.cab,
          prev = sn.tipo === "preventiva",
          HS = 12; // respostas do cabeçalho: 6 pt (tópicos e resto do documento: 8 pt)

        // ---- cabeçalho (Detectada e Prioridade ficam em branco, para preencher no Word)
        const L = [
          ["Empresa:", cab.empresa],
          ["Unidade de Man.:", cab.unidade],
          ["Área:", cab.area],
          ["Sistema de Man.:", cab.sisMan],
          ["Detectada:", null],
          ["Prioridade:", null],
        ];
        const Rr = [
          ["Tipo de Ocorrência:", cab.tipoOc],
          ["Equipamento:", cab.equipCab],
          ["Capacidade:", ""],
          ["Marca:", ""],
          ["Modelo:", ""],
          ["Data / Hora:", bd(sn.data) + "   " + sn.hora],
        ];
        const cl = [1800, 2800, 650, 2150, 2600];
        const head = Tb(
          L.map((l, i) =>
            TR([
              Lb(l[0], cl[0]),
              C([P(R(l[1] || "", { size: HS }))], cl[1]),
              ...(i === 0
                ? [
                    new d.TableCell({
                      borders: bo,
                      rowSpan: 6,
                      width: { size: cl[2], type: DX },
                      verticalAlign: d.VerticalAlign.CENTER,
                      textDirection: d.TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT,
                      children: [P([B("Nº: "), R(sn.numero || "", { size: 32 })], { alignment: d.AlignmentType.CENTER })],
                    }),
                  ]
                : []),
              Lb(Rr[i][0], cl[3]),
              C([P(R(Rr[i][1], { size: HS }))], cl[4]),
            ]),
          ),
          cl,
        );

        // ---- itens de corretiva / pendência
        const rot = (r, t) => (t ? P([B(r + ": "), R(t)]) : null);
        function itemParas(it, rotStatus) {
          const o = [],
            est = it.problema || it.diag || (it.acoes || []).length || it.solucao || it.obs;
          if (it.titulo) o.push(P(est ? [B("Equipamento: "), R(it.titulo)] : B(it.titulo), { spacing: { before: 140, after: 40 } }));
          o.push(rot("Problema Reportado", it.problema), rot("Diagnóstico", it.diag));
          if ((it.acoes || []).length) {
            o.push(P(B("Ações Corretivas Executadas:")));
            it.acoes.forEach((a, k) => o.push(P(R(`${roman(k + 1)}.  ${a}`), { indent: { left: 500 } })));
          }
          o.push(rot("Solução proposta", it.solucao), rot("Observação técnica", it.obs));
          o.push(...lines(it.texto));
          if (it.ressalva) o.push(P(R("Ressalva: " + it.ressalva, { italics: true })));
          if (it.status) o.push(P(B(rotStatus + ": " + it.status)));
          return o.filter(Boolean);
        }
        const itens = sn.itens.filter((i) => i.titulo || i.problema || i.diag || i.texto || (i.acoes || []).length || i.solucao || i.obs);
        const pe = [];
        sn.pend
          .filter((p) => p.titulo || p.problema || p.diag || p.texto || (p.acoes || []).length || p.solucao || p.obs)
          .forEach((p) => pe.push(...itemParas({ ...p, status: p.concluir ? "Concluída em " + bd(sn.data) : p.status }, "Status")));

        // ---- início e final da visita
        const ini = [P(B("Início da Visita Técnica")), P([B("Técnicos: "), R(sn.tecnicos)]), P([B("Área: "), R(cab.areaVisita)])];
        const fin = [P(B("Final da Visita Técnica")), P([B("Técnicos: "), R(sn.tecnicos)])];
        if (prev) {
          ini.push(
            P(R("Estão previstas as realizações das seguintes atividades preventivas:", { bold: true, underline: {} }), {
              spacing: { before: 160, after: 80 },
            }),
          );
          sn.sistemas.filter((s) => s.previstos.length).forEach((s, n) => {
            ini.push(P(B(`${n + 1}.  ${s.sigla} (${s.nome})`), { indent: { left: 400 }, spacing: { before: 120, after: 40 } }));
            s.previstos.forEach((t) => ini.push(P(R("•   " + t), { indent: { left: 800 } })));
          });
          fin.push(
            P(R("Preventiva – Área: " + cab.areaVisita + "   Ações realizadas:", { bold: true, underline: {} }), {
              spacing: { before: 160, after: 80 },
            }),
          );
          sn.sistemas.forEach((s) => {
            if (!s.feitos.length) return;
            fin.push(P(B(`${s.sigla} (${s.nome})`), { spacing: { before: 160, after: 40 } }));
            s.feitos.forEach((e, n) => {
              fin.push(P(B(`${n + 1}.  ${e.nome}`), { indent: { left: 400 }, spacing: { before: 100, after: 40 } }));
              if (e.atividades.length) {
                fin.push(P(R("Atividades realizadas:"), { indent: { left: 800 } }));
                e.atividades.forEach((a, k) => {
                  fin.push(P(R(`${roman(k + 1)}.  ${a}`), { indent: { left: 1200 } }));
                  if (k === 0) e.dias.forEach((x) => fin.push(P(R("•   " + x), { indent: { left: 1700 } })));
                });
              }
              fin.push(P(B("Status: " + e.status), { indent: { left: 800 } }));
            });
          });
        } else {
          ini.push(P(R("Atendimento corretivo solicitado:", { bold: true, underline: {} }), { spacing: { before: 160, after: 80 } }));
          itens.forEach((i) => ini.push(P(R("•   " + [i.titulo, i.problema].filter(Boolean).join(": ")), { indent: { left: 400 } })));
          fin.push(
            P(R("Corretiva – Área: " + cab.areaVisita + "   Ações realizadas:", { bold: true, underline: {} }), {
              spacing: { before: 160, after: 80 },
            }),
          );
          itens.forEach((i) => fin.push(...itemParas(i, "Status Final")));
        }

        // ---- rodapé do relatório
        const mi = (s) => {
            const [h, m] = (s || "").split(":");
            return +h * 60 + +m;
          },
          tt = mi(sn.fim) - mi(sn.ini);
        const tot = isNaN(tt) || tt < 0 ? "" : pad(Math.floor(tt / 60)) + ":" + pad(tt % 60),
          fc = [1700, 3402, 1300, 1700, 1898];
        const foot = Tb(
          [
            TR([
              Lb("Solicitado por:", fc[0]),
              C([P(R(cab.solic))], fc[1]),
              Lb("INÍCIO", fc[2]),
              Lb("Data: " + bd(sn.data), fc[3]),
              C([P(R("Hora: " + sn.ini))], fc[4]),
            ]),
            TR([
              Lb("Executado por:", fc[0]),
              C([P(R(cab.exec))], fc[1]),
              Lb("TÉRMINO", fc[2]),
              Lb("Data: " + bd(sn.data), fc[3]),
              C([P(R("Hora: " + sn.fim))], fc[4]),
            ]),
            TR([
              Lb("Custo:", fc[0]),
              C([P(R("R$ " + (sn.custo || "")))], fc[1]),
              new d.TableCell({
                borders: bo,
                columnSpan: 3,
                width: { size: fc[2] + fc[3] + fc[4], type: DX },
                margins: { top: 60, bottom: 60, left: 100, right: 100 },
                children: [P(B("Tempo Total Trabalhado (Horas:Minutos): " + tot))],
              }),
            ]),
          ],
          fc,
        );

        let headers;
        try {
          const r = await fetch("logo.png");
          if (r.ok)
            headers = {
              default: new d.Header({
                children: [
                  P(
                    new d.ImageRun({
                      type: "png",
                      data: new Uint8Array(await r.arrayBuffer()),
                      transformation: { width: 220, height: 30 },
                    }),
                    { spacing: { after: 0 } },
                  ),
                ],
              }),
            };
        } catch (e) {}
        const corpo = [
          head,
          gap(),
          Tb([TR([Lb("OCORRÊNCIA", 1800), C([P(B("EMITENTE: " + cab.emitente))], W - 1800)])], [1800, W - 1800]),
          box(ini),
          gap(),
          Tb(
            [TR([Lb("CORREÇÃO", 1800), C([P(R(CORRECOES.map((x) => (x === sn.corr ? "(x) " : "( ) ") + x).join("        ")))], W - 1800)])],
            [1800, W - 1800],
          ),
          box(fin),
          gap(),
        ];
        if (prev)
          corpo.push(
            sec(
              "Corretivas técnicas:",
              itens.flatMap((i) => itemParas(i, "Status Final")),
            ),
            gap(),
          );
        corpo.push(sec("Pendências:", pe), gap());
        if (sn.obs) corpo.push(sec("Observação Técnica:", lines(sn.obs)), gap());
        corpo.push(foot);

        const doc = new d.Document({
          creator: "Controller BMS",
          title: "Relatório de Visita Técnica",
          styles: { default: { document: { run: { font: F, size: 16 } } } },
          sections: [
            {
              properties: {
                page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 851, left: 851, right: 851, header: 454 } },
              },
              headers,
              footers: {
                default: new d.Footer({
                  children: [
                    P(
                      [
                        R("Página ", { size: 16 }),
                        new d.TextRun({ children: [d.PageNumber.CURRENT], font: F, size: 16 }),
                        R(" de ", { size: 16 }),
                        new d.TextRun({ children: [d.PageNumber.TOTAL_PAGES], font: F, size: 16 }),
                      ],
                      { alignment: d.AlignmentType.RIGHT },
                    ),
                  ],
                }),
              },
              children: corpo,
            },
          ],
        });
        const nome = cab.unidade
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .replace(/[^\w]+/g, "_")
          .replace(/^_|_$/g, "");
        baixar(await d.Packer.toBlob(doc), `${nome}_Visita_Tecnica${prev ? "" : "_Corretiva"}_${bd(sn.data).replace(/\//g, "_")}.docx`);
      }

      /* ==================================================================
   11. SIMULADO SDAI — MOTOR DO WORD
   Lê o último relatório (.docx) do cliente e gera o próximo a partir dele,
   trocando só o que muda: datas, nomes, tabelas e fotos. O resto do Word fica igual.
   ================================================================== */
      const SDAI = (() => {
        const WNS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
        const W14 = "http://schemas.microsoft.com/office/word/2010/wordml";
        const MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
        const XMLDECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
        const CM = 360000; // 1 cm na unidade do Word

        // ---------- utilidades de XML ----------
        const els = (r, tag) => Array.from(r.getElementsByTagNameNS(WNS, tag));
        const eh = (n, tag) => n.nodeType === 1 && n.localName === tag && n.namespaceURI === WNS;
        const filhos = (e, tag) => Array.from(e.childNodes).filter((n) => eh(n, tag));
        const acima = (n, tag) => {
          for (let x = n.parentNode; x; x = x.parentNode) if (eh(x, tag)) return x;
          return null;
        };
        const norm = (s) =>
          String(s || "")
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toUpperCase()
            .replace(/\s+/g, " ")
            .trim();
        const rx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const br = (iso) => String(iso || "").split("-").reverse().join("/");
        const tsDe = (p) => els(p, "t").filter((t) => acima(t, "p") === p);
        const textoP = (p) => tsDe(p).map((t) => t.textContent).join("");
        // texto do parágrafo separado pelas quebras de linha (Shift+Enter): no cabeçalho, nome e endereço costumam vir no mesmo parágrafo
        const linhasP = (p) => {
          let t = "";
          for (const n of els(p, "*")) t += eh(n, "t") ? n.textContent : eh(n, "br") || eh(n, "cr") ? "\n" : eh(n, "tab") ? " " : "";
          return t.split("\n").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
        };
        const psDe = (tc) => els(tc, "p").filter((p) => acima(p, "tc") === tc);
        const textoTc = (tc) => psDe(tc).map(textoP).join(" ").replace(/\s+/g, " ").trim();
        const linhas = (tbl) => filhos(tbl, "tr");
        const celulas = (tr) => filhos(tr, "tc");
        const textoTr = (tr) => celulas(tr).map(textoTc);
        const estilo = (p) => {
          const pp = filhos(p, "pPr")[0],
            st = pp && filhos(pp, "pStyle")[0];
          return st ? st.getAttributeNS(WNS, "val") || "" : "";
        };
        const ehTitulo = (st) => /^(Ttulo|Titulo|Heading)\d$/i.test(st);
        const ehTitulo1 = (st) => /^(Ttulo|Titulo|Heading)1$/i.test(st);
        function mk(doc, tag, attrs) {
          const e = doc.createElementNS(WNS, "w:" + tag);
          if (attrs) for (const k in attrs) e.setAttributeNS(WNS, "w:" + k, attrs[k]);
          return e;
        }
        function run(doc, txt, rpr) {
          const r = mk(doc, "r");
          if (rpr) r.appendChild(rpr);
          const t = mk(doc, "t");
          t.textContent = txt;
          t.setAttribute("xml:space", "preserve");
          r.appendChild(t);
          return r;
        }
        const limpaIds = (n) =>
          [n, ...Array.from(n.getElementsByTagName("*"))].forEach((e) => {
            e.removeAttributeNS(W14, "paraId");
            e.removeAttributeNS(W14, "textId");
          });

        // troca um trecho do parágrafo mesmo quando o Word quebrou o texto em vários pedaços (mantém a formatação)
        function trocaP(p, re, fn) {
          const ts = tsDe(p);
          if (!ts.length) return false;
          const txt = ts.map((t) => t.textContent).join("");
          const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
          const ms = [];
          let m;
          while ((m = g.exec(txt))) {
            if (!m[0].length) {
              g.lastIndex++;
              continue;
            }
            ms.push([m.index, m.index + m[0].length, fn(m)]);
          }
          if (!ms.length) return false;
          for (let k = ms.length - 1; k >= 0; k--) {
            const [ini, fim, rep] = ms[k];
            let pos = 0,
              posto = false;
            for (const t of ts) {
              const s = t.textContent,
                a = pos,
                b = pos + s.length;
              pos = b;
              if (b <= ini || a >= fim) continue;
              t.textContent = s.slice(0, Math.max(ini, a) - a) + (posto ? "" : rep) + s.slice(Math.min(fim, b) - a);
              t.setAttribute("xml:space", "preserve");
              posto = true;
            }
          }
          return true;
        }

        // ---------- células e tabelas ----------
        function rprDe(tc) {
          const ps = psDe(tc);
          for (const p of ps) {
            const r = els(p, "r").find((x) => acima(x, "p") === p && filhos(x, "t").length && filhos(x, "rPr").length);
            if (r) return filhos(r, "rPr")[0];
          }
          for (const p of ps) {
            const pp = filhos(p, "pPr")[0],
              q = pp && filhos(pp, "rPr")[0];
            if (q) return q;
          }
          return null;
        }
        function setCell(doc, tc, txt, fb) {
          const ps = psDe(tc);
          if (!ps.length) return;
          const vazia = !textoTc(tc),
            rpr = rprDe(tc) || fb || null,
            p = ps[0];
          ps.slice(1).forEach((x) => x.parentNode.removeChild(x));
          Array.from(p.childNodes).forEach((c) => {
            if (!eh(c, "pPr")) p.removeChild(c);
          });
          const v = String(txt == null ? "" : txt);
          if (!v) return;
          const novo = rpr ? rpr.cloneNode(true) : null;
          if (novo && vazia) filhos(novo, "highlight").forEach((x) => novo.removeChild(x)); // célula que estava vazia: não herda marca-texto esquecido no modelo
          p.appendChild(run(doc, v, novo));
        }
        // formatação de reserva para células vazias: a de outra célula da mesma coluna
        const fbColuna = (rs, j) =>
          rs
            .map((r) => celulas(r)[j])
            .filter(Boolean)
            .map(rprDe)
            .find(Boolean) || null;
        // grava valores nas linhas que já existem, a partir da coluna c0
        function preencheFixa(doc, tbl, cab, dados, c0) {
          const rs = linhas(tbl).slice(cab);
          (dados || []).forEach((linha, i) => {
            if (!rs[i] || !linha) return;
            const tcs = celulas(rs[i]);
            linha.forEach((v, j) => {
              if (tcs[c0 + j]) setCell(doc, tcs[c0 + j], v, fbColuna(rs, c0 + j));
            });
          });
        }
        // refaz as linhas da tabela conforme a quantidade de itens (copia o formato da primeira linha)
        function preencheVar(doc, tbl, cab, dados) {
          const rs = linhas(tbl).slice(cab);
          if (!rs.length) return;
          const modelo = rs[0].cloneNode(true);
          limpaIds(modelo);
          const fb = celulas(rs[0]).map((_, j) => fbColuna(rs, j));
          rs.forEach((r) => tbl.removeChild(r));
          (dados && dados.length ? dados : [[]]).forEach((linha) => {
            const tr = modelo.cloneNode(true);
            celulas(tr).forEach((tc, j) => setCell(doc, tc, linha[j], fb[j]));
            tbl.appendChild(tr);
          });
        }

        // colunas de uma tabela de eventos pelo cabeçalho -> posição no formato do sistema
        // [0 data/hora, 1 tipo, 2 painel, 3 laço, 4 endereço, 5 TAG, 6 local, 7 status] (-1 = coluna sem uso)
        const CANON = [/DATA|HORA/, /TIPO/, /PAINEL/, /LACO|CIRCUITO/, /ENDERECO/, /IDENTIFICACAO|TAG/, /LOCAL/, /STATUS|SITUACAO/];
        function colsDe(t) {
          const r0 = t && linhas(t)[0];
          return r0 ? textoTr(r0).map((c) => CANON.findIndex((re) => re.test(norm(c)))) : [];
        }
        const colsPadrao = (cols) => cols.every((c, j) => c === j);
        const paraSistema = (row, cols) => {
          const o = Array(8).fill("");
          cols.forEach((c, j) => c >= 0 && (o[c] = row[j] || ""));
          return o[7] ? o : o.slice(0, 7);
        };
        const paraTabela = (row, cols) => cols.map((c) => (c < 0 ? "" : c === 7 ? row[7] || "NOK" : row[c] || ""));
        // avisadores (sirenes): [0 circuito, 1 TAG, 2 estado, 3 tipo de alerta, 4 local, 5 hora] — alguns Words têm a coluna DATA E HORA
        const CANON_AV = [/CIRCUITO/, /IDENTIFICACAO|TAG/, /ESTADO/, /TIPO/, /LOCAL/, /DATA|HORA/];
        function colsAv(t) {
          const r0 = t && linhas(t)[0];
          return r0 ? textoTr(r0).map((c) => CANON_AV.findIndex((re) => re.test(norm(c)))) : [];
        }
        const horaDeTxt = (t) => {
          const m = String(t || "").match(/(\d{1,2})\s*[h:]\s*(\d{2})/i);
          return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
        };

        // acha as tabelas do relatório pelo capítulo em que estão e pelo cabeçalho de cada uma
        function mapa(body) {
          const T = {};
          let h1 = "",
            h = "";
          const visita = (n) => {
            for (const c of Array.from(n.childNodes)) {
              if (c.nodeType !== 1) continue;
              if (eh(c, "p")) {
                const st = estilo(c);
                if (!ehTitulo(st)) continue;
                const t = norm(textoP(c));
                if (!t) continue;
                if (ehTitulo1(st)) h1 = t;
                h = t;
              } else if (eh(c, "tbl")) {
                const rs = linhas(c);
                if (!rs.length) continue;
                const cab = norm(textoTr(rs[0]).join(" "));
                const poe = (k) => {
                  if (!T[k]) T[k] = c;
                };
                const par = (a, b) => (T[a] ? poe(b) : poe(a));
                if (/LEVANTAMENTO BASICO/.test(h1)) poe("c4");
                else if (/AMBIENTE COBERTO/.test(h1)) par("c6a", "c6");
                else if (/INFRAESTR/.test(h1)) par("c7a", "c7");
                else if (/IMPOSSIBILIDADE DE ACESSO/.test(h1)) par("acA", "ac");
                else if (/^ALIMENTACAO ELETRICA/.test(cab)) poe("alim");
                else if (/^LACO\(S\)/.test(cab)) poe("lacos");
                else if (/^SINALIZACAO/.test(cab)) poe("sirenes");
                else if (/^DATA E HORA EVENTO/.test(cab)) {
                  // o assunto vem da legenda logo abaixo ("Tabela … Ensaio nos detectores") ou do texto logo acima; senão, do título
                  const perto = [c.nextElementSibling, c.nextElementSibling && c.nextElementSibling.nextElementSibling, c.previousElementSibling]
                    .filter((x) => x && eh(x, "p"))
                    .map((x) => norm(textoP(x)))
                    .join(" ");
                  const qual = (t) => (/DETECTOR/.test(t) ? "det" : /ACIONADOR/.test(t) ? "acion" : "");
                  const k = qual(perto) || qual(h);
                  k ? poe(k) : par("acion", "det");
                }
                else if (/^(DATA E HORA )?CIRCUITO\(S\) \/ SIRENE\(S\) IDENTIFICACAO/.test(cab)) poe("aviso");
                else if (/^DATA (E HORA )?TIPO (PAINEL )?LACO \/ CIRCUITO/.test(cab)) poe("nc");
                else if (/^DATA E HORA TIPO PAINEL/.test(cab)) poe("mod");
                else if (/^DATA E HORA ACIONADOR/.test(cab)) poe("press");
                else if (/^INTERFACE/.test(cab)) poe("inter");
                else if (/^MODELO IDENTIFICACAO/.test(cab)) poe("rep");
                else if (/^CONDICOES/.test(cab)) poe("c12");
              } else if (eh(c, "sdt") || eh(c, "sdtContent") || eh(c, "customXml")) visita(c);
            }
          };
          visita(body);
          return T;
        }

        // ---------- fotos ----------
        // a que assunto pertence a foto, pela legenda que está embaixo dela no Word
        function classifica(leg) {
          const t = norm(leg);
          const medida = /TENS|CORRENTE|MEDICA|MEDIDA|VALOR/.test(t);
          const dispositivo = /(^|[\s_\-–.])(AM|DF|DT|DV|DTV|MM|MC)([\s_\-–.\d]|$)/.test(t); // TAG de acionador/detector/módulo
          if ((/SIRENE|SINALIZ|AUDIOVIS/.test(t) && medida) || /\bNAC\b/.test(t)) return "sirenes";
          if (/LOOP|LACO/.test(t)) return "lacos";
          if (medida && /CENTRAL|ALIMENTA|FONTE|BATERIA/.test(t)) return "alim";
          if (/ALIMENTA/.test(t) && /CENTRAL|ENTRADA|FONTE|BATERIA/.test(t)) return "alim"; // ex.: "Alimentação de Entrada da Central"
          if (/CIRCUITO/.test(t) && /SIRENE/.test(t)) return "sirenes"; // ex.: "Circuito de Sirenes – Guarita"
          if (/ACIONADOR/.test(t)) return "acion";
          if (/DETECTOR/.test(t)) return "det";
          if (dispositivo) return "";
          if (/CATRACA/.test(t)) return "catracas";
          if (/ELEVADOR/.test(t)) return "elev";
          if (/REPETID/.test(t)) return "repet";
          if (/PRESSURIZ/.test(t)) return "press";
          return "";
        }
        const descLegenda = (leg) =>
          leg
            .replace(/^Figura\s*[\d‐‑\-–.]*\s*/i, "")
            .replace(/[,\s–-]*\d{2}\/\d{2}(\/\d{4})?.*$/, "")
            .trim();
        function desenho(doc, rid, id, nm, cx, cy) {
          const x = `<w:drawing xmlns:w="${WNS}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${esc(id)}" name="${nm}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${esc(id)}" name="${nm}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
          return doc.importNode(new DOMParser().parseFromString(x, "application/xml").documentElement, true);
        }
        // todas as fotos com a MESMA ALTURA (5,5 cm), sem distorcer: a largura acompanha a proporção
        // (foto deitada fica mais larga, foto em pé mais estreita). Só uma foto muito larga é reduzida para caber na linha.
        function tamanho(w, h) {
          const k = Math.min((5.5 * CM) / h, (15.5 * CM) / w);
          return [Math.round(w * k), Math.round(h * k)];
        }

        // ---------- marcações "x" dos checklists ----------
        const posMarca = (r, cols) => cols.findIndex((c) => (r[c] || "") !== "");
        const achaMarca = (rows, cols) => {
          for (const r of rows) for (const c of cols) if (r[c]) return r[c];
          return "x";
        };

        // ---------- endereço ----------
        const reRua = /^(av\.?|avenida|r\.|rua|al\.|alameda|rod\.?|rodovia|estr\.?|estrada|p[çc]a\.?|pra[çc]a|trav\.?|travessa|largo|via|viela|marginal)\s+\S.*\d/i;
        const endRuim = (t) => !String(t || "").trim() || /x{3,}|\bteste\b|\bexemplo\b|[[\]]|\blorem\b/i.test(t);
        const endChave = (t) => (norm(t).replace(/[.,–-]/g, " ").replace(/^(AVENIDA|AV|RUA|R|ALAMEDA|AL)\s+/, "").match(/^.*?\d+/) || [norm(t)])[0].replace(/\s+/g, " ");
        // o mesmo endereço aparece na capa, no cabeçalho de todas as páginas e na folha de rosto: não basta ler a capa (pode ter ficado com texto de exemplo)
        function escolheEndereco(capa, cabs, rosto) {
          const bom = (l) => l.filter((x) => !endRuim(x)).sort((a, b) => b.length - a.length)[0] || "",
            c = endRuim(capa) ? "" : capa,
            h = bom(cabs),
            r = bom(rosto);
          const fica = c && h && endChave(c) === endChave(h) ? (h.length > c.length ? h : c) : h || r || c;
          const outro = capa && fica && endChave(capa) !== endChave(fica) ? capa : "";
          return { endereco: fica, aviso: outro ? `No Word anterior, a capa tinha outro endereço (“${outro}”). Usei o do cabeçalho das páginas.` : "" };
        }
        // ---------- nomes ----------
        const TRAT = "(?:(?:Sra?|Dra?|Eng[ªa°º]?|Arq)\\.\\s*)*";
        const reRot = /^\s*(t[ée]cnicos?|executantes?|respons[áa]ve(?:l|is)(?:\s*\(is\))?)\s*(\(s\))?\s*(:|$)\s*/i;
        const soNomes = (l) => (l || []).map((t) => String(t || "").replace(reRot, "").trim()).filter(Boolean); // tira o rótulo "Técnicos:" do rodapé
        const respDe = (nome) => (/^(Sra|Dra)\b/i.test(nome) ? "da " : /^(Sr|Dr|Eng|Arq)\b/i.test(nome) ? "do " : "de ") + nome;
        // ---------- pressurização ----------
        // só foto com legenda no Word anterior (sem tabela): cada legenda diferente vira um item, com o local separado da identificação
        function pressDasFotos(slots) {
          return (slots || [])
            .filter((s) => /PRESSURIZ/.test(norm(s.tit)))
            .map((s) => {
              const t = String(s.tit || "").replace(/^[\s–-]+/, "").replace(/\s+/g, " ").trim(),
                m = t.match(/^(.*?)[\s,–-]+((?:\d+\s*[°ºª]?\s*(?:SS|SUBSOLO|PAV(?:IMENTO)?\.?|ANDAR))|T[ÉE]RREO|COBERTURA|SUBSOLO|[ÁA]TICO|BARRILETE)$/i);
              return ["", "", "", "", "", m ? m[1] : t, m ? m[2] : ""];
            });
        }

        /* ---------- 1) LER o último relatório ----------
           Devolve { info, bytes }: info = dados do cliente e do último ensaio; bytes = o Word pronto para servir de modelo
           (com os lugares das fotos marcados e sem as fotos antigas). */
        async function ler(buf, JSZip) {
          const zip = await JSZip.loadAsync(buf);
          if (!zip.file("word/document.xml")) throw new Error("Este arquivo não é um documento do Word (.docx).");
          const P = new DOMParser(),
            X = new XMLSerializer();
          const xml = async (n) => P.parseFromString((await zip.file(n).async("string")).replace(/^\uFEFF/, ""), "application/xml"); // tira o BOM que alguns Words salvam no começo
          const docX = await xml("word/document.xml"),
            body = els(docX, "body")[0];
          const info = { mp: "", nome: "", razao: "", dataAtual: "", dataAnt: "", horaIni: "", horaFim: "", exec: [], resp: "", respCliente: "", tem: {}, rot: {}, val: {}, marca: {}, slots: [] };
          let capaData = "",
            endCapa = "",
            passou = false;
          const endRosto = [],
            endCab = [];
          for (const p of els(body, "p")) {
            const t = textoP(p).replace(/\s+/g, " ").trim();
            if (!t) continue;
            let m;
            if (!info.mp && (m = t.match(/Refer[êe]ncia:\s*(MP\s?\d{3}\s?\d{3})/i))) info.mp = m[1].replace(/\s/g, "");
            if (!info.razao && (m = t.match(/^Raz[ãa]o Social:\s*(.+)$/i))) info.razao = m[1].trim();
            if (!info.nome && (m = t.match(/^Cliente:\s*(.+)$/i))) info.nome = m[1].trim();
            if (!endCapa && (m = t.match(/^Endere[çc]o:\s*(.+)$/i))) endCapa = m[1].trim();
            if (/^SUM[ÁA]RIO$/i.test(t)) passou = true;
            if (!passou && !/^Endere/i.test(t)) endRosto.push(...linhasP(p).filter((x) => reRua.test(x) && x.length < 160));
            if (!info.dataAnt && (m = t.match(/ensaio anterior[^.]*?(\d{2}\/\d{2}\/\d{4})/i))) info.dataAnt = m[1];
            if (!capaData && (m = t.match(/Data e hora:\s*(\d{2}\/\d{2}\/\d{4})/i))) capaData = m[1];
            if (!info.respCliente && /^De acordo com o descrito/i.test(t) && (m = t.match(new RegExp("responsabilidade d[eoa] (" + TRAT + "[^.]+)\\.", "i")))) info.respCliente = m[1].trim();
          }
          for (const n of Object.keys(zip.files)
            .filter((x) => /^word\/(header|footer)\d+\.xml$/.test(x))
            .sort()) {
            const x = await xml(n),
              tudo = els(x, "p").map(textoP).join(" ");
            if (/Erro!|Error!/.test(tudo)) continue; // variantes quebradas do cabeçalho/rodapé
            if (/footer/.test(n) && !info.exec.length) {
              const tc = els(x, "tc").find((c) => /^MP\s?\d{3}\s?\d{3}$/.test(textoTc(c)));
              if (tc) {
                const tcs = celulas(acima(tc, "tr")),
                  i = tcs.indexOf(tc);
                const nomes = (c) =>
                  c
                    ? psDe(c)
                        .map((p) => textoP(p).trim())
                        .filter(Boolean)
                    : [];
                info.exec = soNomes(nomes(tcs[i + 1]));
                info.resp = soNomes(nomes(tcs[i + 2])).join(" / ");
                if (!info.mp) info.mp = textoTc(tc).replace(/\s/g, "");
              }
            }
            if (/header/.test(n)) endCab.push(...els(x, "p").flatMap(linhasP).filter((t) => reRua.test(t) && t.length < 160));
            if (/header/.test(n) && !info.dataAtual) {
              let m = tudo.match(/(\d{2})\s*\/\s*(\d{2})\s*\/\s*(\d{4})\s*\|\s*(\d{2})\s*:\s*(\d{2})\s*h\s*[–-]\s*(\d{2})\s*:\s*(\d{2})/);
              if (m) {
                info.dataAtual = `${m[1]}/${m[2]}/${m[3]}`;
                info.horaIni = `${m[4]}:${m[5]}`;
                info.horaFim = `${m[6]}:${m[7]}`;
              } else if ((m = tudo.match(/(\d{2})\s*\/\s*(\d{2})\s*\/\s*(\d{4})/))) info.dataAtual = `${m[1]}/${m[2]}/${m[3]}`;
            }
          }
          if (!info.dataAtual) info.dataAtual = capaData;
          {
            const E = escolheEndereco(endCapa, endCab, endRosto);
            info.endereco = E.endereco;
            if (E.aviso) info.endAviso = E.aviso;
          }

          // tabelas: o que está como "ensaio atual" no Word vira o "anterior" do próximo ensaio
          const T = mapa(body);
          const dados = (t, cab) => linhas(t).slice(cab).map(textoTr);
          const cheia = (r) => r.some((x) => x !== "");
          if (T.alim) {
            const r = dados(T.alim, 2);
            info.tem.alim = 1;
            info.rot.alim = r.map((x) => x[0] || "");
            info.lab = info.lab || {};
            info.lab.alim = r.map((x) => [0, 1, 2, 3].map((j) => x[j] || ""));
            info.val.alim = r.map((x) => [x[7] || "", x[8] || "", x[9] || ""]);
          }
          for (const k of ["lacos", "sirenes"])
            if (T[k]) {
              const r = dados(T[k], 2);
              info.tem[k] = 1;
              info.rot[k] = r.map((x) => x[1] || x[0] || "");
              info.lab = info.lab || {};
              info.lab[k] = r.map((x) => [x[0] || "", x[1] || ""]);
              info.val[k] = r.map((x) => [x[6] || "", x[7] || "", x[8] || "", x[9] || ""]);
            }
          if (T.c4) {
            const r = dados(T.c4, 1).filter((x) => x.length >= 4);
            info.tem.c4 = 1;
            info.rot.c4 = r.map((x) => x[x.length - 4]);
            info.val.c4 = r.map((x) => ["S", "N", "NA"][posMarca(x, [x.length - 3, x.length - 2, x.length - 1])] || "");
            const n4 = r[0] ? r[0].length : 5;
            info.marca.c4 = achaMarca(r, [n4 - 3, n4 - 2, n4 - 1]);
          }
          for (const k of ["c6", "c7"])
            if (T[k]) {
              const r = dados(T[k], 2);
              info.tem[k] = 1;
              info.rot[k] = r.map((x) => x[0] || "");
              info.val[k] = r.map((x) => [["S", "N"][posMarca(x, [1, 2])] || "", x[3] || "", ["S", "N"][posMarca(x, [4, 5])] || ""]);
              info.marca[k] = achaMarca(r, [1, 2, 4, 5]);
            }
          if (T.c12) {
            const r = dados(T.c12, 1);
            info.tem.c12 = 1;
            info.rot.c12 = r.map((x) => x[0] || "");
            info.val.c12 = r.map((x) => ["S", "N"][posMarca(x, [1, 2])] || "");
            info.marca.c12 = achaMarca(r, [1, 2]);
          }
          if (T.press) info.tem.press = 1;
          for (const k of ["ac", "nc", "inter", "acion", "det", "aviso", "mod", "rep", "press"])
            if (T[k]) {
              info.tem[k] = 1;
              info.val[k] = dados(T[k], 1).filter(cheia);
            }
          // tabela de não conformidades com outra ordem de colunas (ex.: DATA | TIPO | LAÇO | TAG | LOCAL | STATUS)
          if (T.nc) {
            const cols = colsDe(T.nc);
            if (!colsPadrao(cols)) info.val.nc = (info.val.nc || []).map((r) => paraSistema(r, cols));
          }
          // apontamentos de não conformidade em texto, logo depois da tabela do SDAI (ex.: "Sirenes Deck Park - Durante o teste…")
          // viram uma lista editável (título em negrito + descrição + fotos); no Word ficam no mesmo lugar e formato
          if (T.nc) {
            const rprDe = (r) => filhos(r, "rPr")[0] || null;
            const runsTxt = (q) => filhos(q, "r").filter((r) => els(r, "t").length && textoP(q) && els(r, "t").some((t) => t.textContent.trim()));
            const negrito = (r) => {
              const b = r && rprDe(r) && filhos(rprDe(r), "b")[0];
              return !!b && !/^(0|false)$/i.test(b.getAttributeNS(WNS, "val") || "");
            };
            const itens = [],
              ps = [];
            let fim = null;
            for (let c = T.nc.nextElementSibling; c; c = c.nextElementSibling) {
              if (!eh(c, "p")) break;
              const t = textoP(c).replace(/\s+/g, " ").trim();
              if (ehTitulo(estilo(c)) || /^Nesses apontamentos/i.test(t)) {
                fim = c;
                break;
              }
              if (/^Tabela\b/i.test(t) && !ps.length) continue;
              if (c.getElementsByTagNameNS(WNS, "drawing").length || c.getElementsByTagNameNS(WNS, "pict").length) break;
              ps.push(c);
              if (!t || /^[.\s]*$/.test(t)) continue;
              const m = t.match(/^(.{3,80}?)\s+[-–]\s+(.+)$/);
              if (m && negrito(runsTxt(c)[0])) itens.push([m[1].trim(), m[2].trim()]);
              else if (itens.length) itens[itens.length - 1][1] += "\n" + t;
              else itens.push(["", t]);
            }
            const mp = ps.find((q) => textoP(q).trim()) || fim;
            if (mp && (ps.length || fim)) {
              const rs = runsTxt(mp),
                rT = rs[0] && negrito(rs[0]) ? rprDe(rs[0]) : null,
                rB = rs.length ? rprDe(rs[rs.length - 1]) : null;
              const np = mk(docX, "p"),
                pp = filhos(mp, "pPr")[0];
              if (pp) {
                const pc = pp.cloneNode(true);
                filhos(pc, "pageBreakBefore").forEach((x) => pc.removeChild(x));
                np.appendChild(pc);
              }
              let rpT = rT ? rT.cloneNode(true) : rB ? rB.cloneNode(true) : mk(docX, "rPr");
              if (!rT) rpT.appendChild(mk(docX, "b"));
              np.appendChild(run(docX, "[[NCTXT]]", rpT));
              np.appendChild(run(docX, "", rB ? rB.cloneNode(true) : null));
              (ps[0] || fim).parentNode.insertBefore(np, ps[0] || fim);
              ps.forEach((q) => q.parentNode && q.parentNode.removeChild(q));
              info.tem.nctx = 1;
              info.val.nctx = itens;
            }
          }
          // avisadores com a coluna DATA E HORA (ex.: Cidade Jardim, sirenes do shopping e do Deck Park em horários diferentes)
          if (T.aviso) {
            const cols = colsAv(T.aviso);
            if (!colsPadrao(cols)) {
              info.avisoHoraLinha = cols.includes(5) ? 1 : 0;
              info.val.aviso = (info.val.aviso || []).map((r) => {
                const o = Array(6).fill("");
                cols.forEach((c, j) => c >= 0 && (o[c] = c === 5 ? horaDeTxt(r[j]) : r[j] || ""));
                return o;
              });
            }
          }
          if (T.aviso) {
            let c = T.aviso.nextElementSibling;
            for (let i = 0; c && i < 3; i++, c = c.nextElementSibling) {
              const m = eh(c, "p") && /^Tabela/i.test(textoP(c).trim()) && textoP(c).match(/(\d{2})\s*:\s*(\d{2})\s*h?\s*$/);
              if (m) {
                info.val.avisoHora = `${m[1]}:${m[2]}`;
                break;
              }
            }
          }

          // arruma fotos fora do padrão "parágrafo da foto + parágrafo da legenda logo abaixo" (ex.: Cidade Jardim):
          // legenda no mesmo parágrafo da foto, legenda dentro de caixa de texto, ou com linhas vazias entre a foto e a legenda
          {
            const PICNS = "http://schemas.openxmlformats.org/drawingml/2006/picture";
            const temPic = (c) => !!(c.getElementsByTagNameNS(PICNS, "pic").length || c.getElementsByTagNameNS("urn:schemas-microsoft-com:vml", "imagedata").length);
            const temDesenho = (c) => !!(c.getElementsByTagNameNS(WNS, "drawing").length || c.getElementsByTagNameNS(WNS, "pict").length);
            const ehFig = (t) => /^\s*Figura/i.test(t || "");
            // texto da legenda: do próprio parágrafo ou, se estiver numa caixa de texto, do 1º parágrafo dela
            const legDe = (q) => {
              const t = textoP(q).replace(/\s+/g, " ").trim();
              if (ehFig(t)) return t;
              const dentro = els(q, "p").filter((x) => x !== q).map((x) => textoP(x).replace(/\s+/g, " ").trim()).find(ehFig);
              return dentro || "";
            };
            const novaLeg = (modelo, txt) => {
              const np = mk(docX, "p"),
                pp = filhos(modelo, "pPr")[0];
              if (pp) np.appendChild(pp.cloneNode(true));
              np.appendChild(run(docX, txt));
              return np;
            };
            const legPura = (q) => q && eh(q, "p") && !temDesenho(q) && ehFig(textoP(q));
            const fotos = els(body, "p").filter((q) => temPic(q) && (q.parentNode === body || eh(q.parentNode, "tc")));
            for (const q of fotos) {
              if (!q.parentNode) continue;
              const nx = q.nextElementSibling;
              const proprio = textoP(q).replace(/\s+/g, " ").trim();
              if (ehFig(proprio)) {
                // foto e legenda no mesmo parágrafo: separa
                if (!legPura(nx) || norm(textoP(nx)) !== norm(proprio)) q.parentNode.insertBefore(novaLeg(q, proprio), q.nextSibling);
                Array.from(q.childNodes).forEach((c) => {
                  if (!eh(c, "pPr") && !temPic(c)) q.removeChild(c);
                });
                continue;
              }
              if (legPura(nx)) continue;
              // procura a legenda logo abaixo, pulando linhas vazias (e caixas de texto vazias)
              const vazios = [];
              let c = nx,
                achou = null;
              for (let n = 0; c && n < 15; n++, c = c.nextElementSibling) {
                if (!eh(c, "p") || temPic(c) || ehTitulo(estilo(c))) break;
                const lg = legDe(c);
                if (lg) {
                  achou = [c, lg];
                  break;
                }
                if (textoP(c).trim()) break;
                vazios.push(c);
              }
              if (!achou) continue;
              const [qc, lg] = achou;
              q.parentNode.insertBefore(temDesenho(qc) ? novaLeg(qc, lg) : qc, q.nextSibling);
              if (temDesenho(qc) && qc.parentNode) qc.parentNode.removeChild(qc);
              vazios.forEach((v) => !temDesenho(v) && v.parentNode && v.parentNode.removeChild(v));
            }
          }
          // fotos logo depois da tabela de acionadores/detectores (ex.: Cidade Jardim, uma foto por dispositivo):
          // viram um lugar só ("acion"/"det"); as fotos novas saem 2 por linha com a legenda de cada dispositivo
          {
            const temFoto = (c) => !!(c.getElementsByTagNameNS(WNS, "drawing").length || c.getElementsByTagNameNS(WNS, "pict").length);
            const ehLeg = (c) => c && eh(c, "p") && !temFoto(c) && /^\s*Figura/i.test(textoP(c));
            const zonas = { acion: [], det: [] };
            let z = "";
            for (const c of Array.from(body.childNodes)) {
              if (c.nodeType !== 1) continue;
              if (eh(c, "tbl")) z = c === T.acion ? "acion" : c === T.det ? "det" : "";
              else if (eh(c, "p") && ehTitulo(estilo(c))) z = "";
              else if (eh(c, "p") && z && temFoto(c)) zonas[z].push(c);
            }
            for (const zk of ["acion", "det"]) {
              const L = zonas[zk];
              if (!L.length || info.slots.some((s) => s.k === zk)) continue;
              const p0 = L[0];
              let cap = p0.nextElementSibling;
              if (!ehLeg(cap)) {
                // legenda no mesmo parágrafo da foto: vira um parágrafo de legenda separado
                cap = p0.cloneNode(true);
                Array.from(cap.getElementsByTagNameNS(WNS, "r")).forEach((r) => {
                  if (temFoto(r) && r.parentNode) r.parentNode.removeChild(r);
                });
                p0.parentNode.insertBefore(cap, p0.nextSibling);
              }
              const tit = descLegenda(textoP(cap).replace(/\s+/g, " ").trim());
              L.slice(1).forEach((c) => {
                const lg = c.nextElementSibling;
                if (ehLeg(lg)) lg.parentNode.removeChild(lg);
                c.parentNode.removeChild(c);
              });
              Array.from(p0.childNodes).forEach((c) => {
                if (!eh(c, "pPr")) p0.removeChild(c);
              });
              p0.appendChild(run(docX, `[[F:${zk}]]`));
              info.slots.push({ k: zk, tit });
            }
          }
          // lugares de foto: parágrafo com imagem seguido da legenda "Figura …"
          const genericos = {};
          let nx = 0;
          for (const p of els(body, "p")) {
            const cap = p.nextElementSibling;
            if (!cap || !eh(cap, "p")) continue;
            const leg = textoP(cap).replace(/\s+/g, " ").trim();
            if (!/^Figura/i.test(leg)) continue;
            if (!p.getElementsByTagNameNS(WNS, "drawing").length && !p.getElementsByTagNameNS(WNS, "pict").length) continue;
            const desc = descLegenda(leg);
            let k = classifica(leg);
            // mesmo assunto em outro lugar do Word com outra legenda (ex.: repetidor do Deck Park x repetidora do shopping): lugar separado
            // (se uma legenda contém a outra, ex.: "Painel Pressurização 2°SS" e "Painel Pressurização", é o mesmo lugar: mesmas fotos)
            const semNum = (t) => norm(t).replace(/^[\d\s‐‑\-–.]+/, "");
            if (k) {
              const ja = info.slots.find((s) => s.k === k);
              const a = ja && semNum(ja.tit),
                b = semNum(desc);
              if (ja && a !== b && !a.includes(b) && !b.includes(a)) k = "";
            }
            if (!k) {
              const d = norm(desc);
              k = genericos[d] || (genericos[d] = "x" + ++nx);
            }
            if (!info.slots.some((s) => s.k === k)) info.slots.push({ k, tit: desc });
            Array.from(p.childNodes).forEach((c) => {
              if (!eh(c, "pPr")) p.removeChild(c);
            });
            p.appendChild(run(docX, `[[F:${k}]]`));
          }

          // lugares na ordem em que aparecem no Word
          {
            const tx = X.serializeToString(body),
              pos = (k) => tx.indexOf(`[[F:${k}]]`);
            info.slots.sort((a, b) => pos(a.k) - pos(b.k));
          }
          // pressurização: da tabela, se houver; senão, das fotos (muitos relatórios só trazem a foto do painel)
          if (!(info.val.press || []).length) info.val.press = pressDasFotos(info.slots);
          // tira do arquivo as fotos antigas (ficam as imagens fixas: capa, logos, matriz de causa e efeito)
          const relsN = "word/_rels/document.xml.rels";
          const rels = await xml(relsN),
            txt = X.serializeToString(docX),
            fora = [],
            emUso = new Set();
          // caminho do arquivo dentro do .docx a partir do Target (relativo à pasta word/; alguns Words usam "../media/…" ou "/media/…")
          const caminho = (tg) => {
            if (/^[a-z]+:/i.test(tg)) return "";
            const partes = (tg.startsWith("/") ? tg.slice(1) : "word/" + tg).split("/"),
              ok = [];
            for (const x of partes) x === ".." ? ok.pop() : x && x !== "." && ok.push(x);
            return ok.join("/");
          };
          Array.from(rels.documentElement.childNodes).forEach((r) => {
            if (r.nodeType !== 1) return;
            const tg = r.getAttribute("Target") || "",
              cam = caminho(tg);
            if (/(^|\/)media\//.test(cam) && r.getAttribute("TargetMode") !== "External" && !txt.includes('"' + r.getAttribute("Id") + '"')) {
              fora.push(cam);
              r.parentNode.removeChild(r);
            } else emUso.add(cam);
          });
          for (const n of Object.keys(zip.files))
            if (/^word\/_rels\/.+\.rels$/.test(n) && n !== relsN)
              (await zip.file(n).async("string")).replace(/Target="([^"]+)"/g, (_, t) => (emUso.add(caminho(t)), ""));
          fora.forEach((f) => {
            if (!emUso.has(f)) zip.remove(f);
          });
          zip.file(relsN, XMLDECL + X.serializeToString(rels).replace(/^<\?xml[^>]*\?>\s*/, ""));
          zip.file("word/document.xml", XMLDECL + txt.replace(/^<\?xml[^>]*\?>\s*/, ""));
          return { info, bytes: await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }) };
        }

        /* ---------- 1b) modelo padrão: leva do Word anterior a foto da fachada (capa) e a matriz de causa e efeito ---------- */
        async function transplanta(baseBuf, oldBuf, JSZip) {
          const zb = await JSZip.loadAsync(baseBuf),
            zo = await JSZip.loadAsync(oldBuf);
          const P = new DOMParser(),
            X = new XMLSerializer();
          const ld = async (z, n) => P.parseFromString((await z.file(n).async("string")).replace(/^\uFEFF/, ""), "application/xml");
          const dB = await ld(zb, "word/document.xml"),
            dO = await ld(zo, "word/document.xml"),
            rB = await ld(zb, "word/_rels/document.xml.rels"),
            rO = await ld(zo, "word/_rels/document.xml.rels");
          const ANS = "http://schemas.openxmlformats.org/drawingml/2006/main",
            WPNS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
            RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
            MCNS = "http://schemas.openxmlformats.org/markup-compatibility/2006";
          const temImg = (c) => c.getElementsByTagNameNS(ANS, "blip").length > 0;
          const topo = Array.from(els(dO, "body")[0].childNodes).filter((c) => c.nodeType === 1);
          const iSum = topo.findIndex((c) => eh(c, "p") && /^\s*Sum[áa]rio\s*$/i.test(textoP(c)));
          const capa = (iSum > 0 ? topo.slice(0, iSum) : []).filter((c) => eh(c, "p") && temImg(c));
          const fach = capa.length ? [capa[capa.length - 1]] : [];
          const mat = [];
          let dentro = false;
          for (const c of topo) {
            if (eh(c, "p") && ehTitulo(estilo(c)) && textoP(c).trim()) {
              if (dentro) break;
              dentro = /AP[ÊE]NDICE\s*A\b/i.test(textoP(c));
              continue;
            }
            if (dentro && (eh(c, "p") || eh(c, "tbl")) && temImg(c)) mat.push(c);
          }
          const alvo = {};
          for (const q of els(dB, "p")) {
            const m = textoP(q).trim().match(/^\[\[F:(fachada|matriz)\]\]$/);
            if (m) alvo[m[1]] = q;
          }
          const rels = {};
          Array.from(rO.documentElement.childNodes).forEach((r) => r.nodeType === 1 && (rels[r.getAttribute("Id")] = r.getAttribute("Target")));
          const caminho = (tg) => {
            const partes = (tg.startsWith("/") ? tg.slice(1) : "word/" + tg).split("/"),
              ok = [];
            for (const x of partes) x === ".." ? ok.pop() : x && x !== "." && ok.push(x);
            return ok.join("/");
          };
          let n = 0;
          const exts = new Set();
          const leva = async (fonte, chave, maxCx) => {
            const q = alvo[chave];
            if (!q || !fonte.length) return false;
            const runs = [];
            for (const c of fonte) for (const r of els(c, "r")) if (temImg(r) && !runs.some((x) => x.contains(r) || r.contains(x))) runs.push(r);
            if (!runs.length) return false;
            Array.from(q.childNodes).forEach((c) => !eh(c, "pPr") && q.removeChild(c));
            for (const r0 of runs) {
              const r = dB.importNode(r0, true);
              // versão nova da imagem (sem a alternativa antiga em VML)
              for (const ac of Array.from(r.getElementsByTagNameNS(MCNS, "AlternateContent"))) {
                const ch = Array.from(ac.childNodes).find((x) => x.localName === "Choice");
                if (ch) Array.from(ch.childNodes).forEach((x) => ac.parentNode.insertBefore(x, ac));
                ac.parentNode.removeChild(ac);
              }
              // imagem solta (âncora) vira imagem na linha do texto
              for (const an of Array.from(r.getElementsByTagNameNS(WPNS, "anchor"))) {
                const inl = dB.createElementNS(WPNS, "wp:inline");
                ["distT", "distB", "distL", "distR"].forEach((a) => inl.setAttribute(a, "0"));
                for (const tg of ["extent", "effectExtent", "docPr", "cNvGraphicFramePr"]) {
                  const x = Array.from(an.childNodes).find((y) => y.localName === tg);
                  if (x) inl.appendChild(x);
                }
                const g = an.getElementsByTagNameNS(ANS, "graphic")[0];
                if (g) inl.appendChild(g);
                an.parentNode.replaceChild(inl, an);
              }
              for (const dp of Array.from(r.getElementsByTagNameNS(WPNS, "docPr"))) dp.setAttribute("id", String(9000 + ++n));
              for (const b of Array.from(r.getElementsByTagNameNS(ANS, "blip"))) {
                const id = b.getAttributeNS(RNS, "embed"),
                  tg = rels[id];
                if (!tg) continue;
                const arq = zo.file(caminho(tg));
                if (!arq) continue;
                const ext = (tg.split(".").pop() || "png").toLowerCase(),
                  novo = `tx_${chave}_${n}_${Date.now() % 100000}.${ext}`,
                  nid = "rIdTx" + n + chave;
                exts.add(ext);
                zb.file("word/media/" + novo, await arq.async("uint8array"));
                const rel = rB.createElementNS(rB.documentElement.namespaceURI, "Relationship");
                rel.setAttribute("Id", nid);
                rel.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image");
                rel.setAttribute("Target", "media/" + novo);
                rB.documentElement.appendChild(rel);
                b.setAttributeNS(RNS, "r:embed", nid);
              }
              // tamanho máximo (a matriz ocupa no máximo a largura útil da página)
              const ex = r.getElementsByTagNameNS(WPNS, "extent")[0];
              if (ex && maxCx && +ex.getAttribute("cx") > maxCx) {
                const k = maxCx / +ex.getAttribute("cx");
                const esc2 = (el) => {
                  el.setAttribute("cx", String(Math.round(+el.getAttribute("cx") * k)));
                  el.setAttribute("cy", String(Math.round(+el.getAttribute("cy") * k)));
                };
                esc2(ex);
                Array.from(r.getElementsByTagNameNS(ANS, "ext")).forEach((e2) => e2.getAttribute("cx") && esc2(e2));
              }
              q.appendChild(r);
            }
            return true;
          };
          const ok = { fachada: await leva(fach, "fachada", 6120000), matriz: await leva(mat, "matriz", 5760000) };
          let ct = await zb.file("[Content_Types].xml").async("string");
          const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", emf: "image/x-emf", wmf: "image/x-wmf", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff" };
          for (const e of exts) if (!new RegExp('Extension="' + e + '"', "i").test(ct)) ct = ct.replace("</Types>", `<Default Extension="${e}" ContentType="${MIME[e] || "image/" + e}"/></Types>`);
          zb.file("[Content_Types].xml", ct);
          zb.file("word/document.xml", XMLDECL + X.serializeToString(dB).replace(/^<\?xml[^>]*\?>\s*/, ""));
          zb.file("word/_rels/document.xml.rels", XMLDECL + X.serializeToString(rB).replace(/^<\?xml[^>]*\?>\s*/, ""));
          return { ok, bytes: await zb.generateAsync({ type: "uint8array", compression: "DEFLATE" }) };
        }

        /* ---------- 2) GERAR o Word do ensaio a partir do modelo ---------- */
        async function gerar(tpl, d, JSZip) {
          const zip = await JSZip.loadAsync(tpl);
          const P = new DOMParser(),
            X = new XMLSerializer();
          const xml = async (n) => P.parseFromString((await zip.file(n).async("string")).replace(/^\uFEFF/, ""), "application/xml"); // tira o BOM que alguns Words salvam no começo
          const docX = await xml("word/document.xml"),
            body = els(docX, "body")[0];
          // marcadores de fotos de documentos lidos antes (ex.: [[F:x4]] -> [[F:alim]])
          if (d.alias && Object.keys(d.alias).length)
            for (const p of els(body, "p")) {
              const mA = textoP(p).match(/^\[\[F:(\w+)\]\]$/);
              if (mA && d.alias[mA[1]]) trocaP(p, /\[\[F:\w+\]\]/, () => `[[F:${d.alias[mA[1]]}]]`);
            }
          const M = d.modelo || {},
            ANT = d.ant || {},
            E = d.ev || {};
          const D = br(d.data),
            A = ANT.data ? br(ANT.data) : "";
          const [ano, mes] = d.data.split("-");
          const ex = (d.exec || []).map((s) => String(s || "").trim()),
            exOk = ex.filter(Boolean);
          const lista = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " e " + a[a.length - 1] : a[0] || "");
          const partes = [["word/document.xml", docX]];
          for (const n of Object.keys(zip.files)) if (/^word\/(header|footer)\d+\.xml$/.test(n)) partes.push([n, await xml(n)]);

          // 2.1) textos: datas, horário, mês da capa, MP e nomes
          const mB = /^\d{2}\/\d{2}\/\d{4}$/.test(M.dataAtual || "") ? M.dataAtual.split("/") : null;
          const reMes = mB ? new RegExp("(" + MES[+mB[1] - 1] + ")(\\s*\\/\\s*|\\s+(?:de\\s+)?)" + mB[2], "i") : null; // "Agosto/2026", "AGOSTO 2026" ou "agosto de 2026"
          const respNovo = String(d.resp || "").trim(),
            respVelho = String(M.resp || "").trim();
          // modelo padrão: campos entre colchetes recebem os dados do cliente e do simulado
          const CL = d.cli || {};
          const PH = d.padrao
            ? [
                ["[NOME DO CLIENTE]", CL.nome],
                ["[ENDEREÇO]", CL.endereco],
                ["[RAZÃO SOCIAL]", CL.razao],
                ["[Nome do responsável]", respNovo],
                ["[responsável pelo empreendimento]", String(d.respCliente || "").trim()],
              ]
            : [];
          for (const [n, x] of partes) {
            const rodape = /footer/.test(n);
            for (const p of els(x, "p")) {
              const tx = textoP(p);
              if (!tx.trim()) continue;
              if (rodape) {
                for (let i = 0; i < (M.exec || []).length; i++)
                  if (M.exec[i] && trocaP(p, new RegExp("^\\s*" + rx(M.exec[i]) + "\\s*$"), () => ex[i] || "")) break;
              } else if (/^\s*De acordo com o descrito/i.test(tx)) {
                trocaP(p, /nessa data de \d{2}\/\d{2}\/\d{4}(\s+\d{2}:\d{2}\s*h)?/i, () => `nessa data de ${D} ${d.horaIni}h`);
                if (exOk.length) trocaP(p, /\bos? técnicos? .+?(?=,? juntamente)/i, () => (exOk.length > 1 ? "os técnicos " : "o técnico ") + lista(exOk));
                if (d.respCliente) trocaP(p, new RegExp("responsabilidade d[eoa] " + TRAT + "[^.]+\\.", "i"), () => `responsabilidade ${respDe(d.respCliente)}.`);
              } else if (/\(Executante\b/i.test(tx)) {
                if (exOk[0]) trocaP(p, /^\s*[^(]+(?=\()/, () => exOk[0] + " ");
              } else {
                if (/Data e hora:/i.test(tx)) trocaP(p, /(Data e hora:\s*)\d[\d\s\/]*\d(?=\s*\|)/i, (m) => m[1] + D); // capa: vale a data do ensaio, mesmo se a do modelo estiver digitada errada
                trocaP(p, /\d{2}\s*\/\s*\d{2}\s*\/\s*\d{4}/, (m) => {
                  const v = m[0].replace(/\s/g, "");
                  return v === M.dataAtual ? D : v === M.dataAnt && A ? A : m[0];
                });
                trocaP(p, /\d{2}\s*:\s*\d{2}\s*h\s*[–-]\s*\d{2}\s*:\s*\d{2}\s*h/, () => `${d.horaIni}h – ${d.horaFim}h`);
                if (reMes)
                  trocaP(p, reMes, (m) => {
                    const nv = MES[+mes - 1];
                    return (m[1] === m[1].toUpperCase() ? nv.toUpperCase() : /^[A-ZÀ-Ý]/.test(m[1]) ? nv[0].toUpperCase() + nv.slice(1) : nv) + m[2] + ano;
                  });
              }
              if (d.ref) trocaP(p, /MP\s?\d{3}\s?\d{3}/, () => d.ref);
              if (respNovo && respVelho && respNovo !== respVelho) trocaP(p, new RegExp(rx(respVelho)), () => respNovo);
              for (const [k, v] of PH) if (v && textoP(p).includes(k)) trocaP(p, new RegExp(rx(k)), () => v);
            }
          }

          // 2.2) tabelas
          const T = mapa(body);
          for (const [k, cAnt, cAtu] of [
            ["alim", 4, 7],
            ["lacos", 2, 6],
            ["sirenes", 2, 6],
          ]) {
            if (!T[k]) continue;
            if (d.padrao) {
              const lab = (d.lab && d.lab[k]) || [];
              const nn = Math.max(lab.length, (ANT[k] || []).length, ((d.med || {})[k] || []).length, 1);
              const rs = linhas(T[k]).slice(2);
              if (rs.length) {
                const mdl = rs[rs.length - 1];
                for (let i = rs.length; i < nn; i++) {
                  const c = mdl.cloneNode(true);
                  limpaIds(c);
                  mdl.parentNode.appendChild(c);
                }
              }
              preencheFixa(docX, T[k], 2, lab, 0);
            }
            if (ANT[k]) preencheFixa(docX, T[k], 2, ANT[k], cAnt);
            if (d.med && d.med[k]) preencheFixa(docX, T[k], 2, d.med[k], cAtu);
          }
          const mar = d.marca || {};
          const checklist = (t, cab, vals, m, fn) => {
            if (!t || !vals) return;
            const rs = linhas(t).slice(cab);
            let fb = null;
            for (const r of rs) for (const tc of celulas(r).slice(1).reverse()) if (!fb && textoTc(tc)) fb = rprDe(tc); // formato de uma marcação que já existe
            rs.forEach((tr, i) => {
              if (vals[i] != null) fn(celulas(tr), vals[i], (tc, on) => tc && setCell(docX, tc, on === true ? m || "x" : on || "", fb));
            });
          };
          const C = d.chk || {};
          checklist(T.c4, 1, C.c4, mar.c4, (tcs, v, poe) => ["S", "N", "NA"].forEach((o, j) => poe(tcs[tcs.length - 3 + j], v === o)));
          const sn = (tcs, v, poe) => {
            if (tcs.length < 6) return;
            poe(tcs[1], v[0] === "S");
            poe(tcs[2], v[0] === "N");
            poe(tcs[3], v[1] || "");
            poe(tcs[4], v[2] === "S");
            poe(tcs[5], v[2] === "N");
          };
          checklist(T.c6, 2, C.c6, mar.c6, sn);
          checklist(T.c7, 2, C.c7, mar.c7, sn);
          checklist(T.c6a, 2, ANT.c6, mar.c6, sn);
          checklist(T.c7a, 2, ANT.c7, mar.c7, sn);
          checklist(T.c12, 1, C.c12, mar.c12, (tcs, v, poe) => {
            if (tcs.length < 3) return;
            poe(tcs[1], v === "S");
            poe(tcs[2], v === "N");
          });
          const lista2 = (t, rows) => {
            if (t && rows) preencheVar(docX, t, 1, rows);
          };
          lista2(T.acA, ANT.ac);
          // não conformidades por grupo: as linhas ligadas a um grupo (apontamento) saem numa tabela própria,
          // logo abaixo do título e da descrição do grupo; as sem grupo ficam na tabela geral
          const ncGrupos = {};
          let ncTpl = null,
            ncTiradaCap = false,
            ncCapTpl = null,
            ncCols = null;
          if (T.nc && E.nc && d.padrao) {
            const ordem = (E.nctx || []).map((it) => it[2]);
            const pos = (r) => {
              const i = ordem.indexOf(r[8]);
              return i < 0 ? 1e9 : i;
            };
            E.nc = E.nc
              .map((r, i) => [r, i])
              .sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1])
              .map((x) => x[0].slice(0, 8));
            const cols = colsDe(T.nc);
            if (!colsPadrao(cols)) E.nc = E.nc.map((r) => paraTabela(r, cols));
          } else if (T.nc && E.nc) {
            const ids = new Set((E.nctx || []).map((it) => it[2]).filter(Boolean));
            const soltas = [];
            for (const r of E.nc) {
              const g = r[8];
              if (g && ids.has(g)) (ncGrupos[g] = ncGrupos[g] || []).push(r.slice(0, 8));
              else soltas.push(r.slice(0, 8));
            }
            if (Object.keys(ncGrupos).length) {
              ncTpl = T.nc.cloneNode(true);
              limpaIds(ncTpl);
              const cp = T.nc.nextElementSibling;
              if (cp && eh(cp, "p") && /^\s*Tabela\b/i.test(textoP(cp))) {
                ncCapTpl = cp.cloneNode(true);
                limpaIds(ncCapTpl);
                Array.from(ncCapTpl.getElementsByTagNameNS(WNS, "bookmarkStart")).concat(Array.from(ncCapTpl.getElementsByTagNameNS(WNS, "bookmarkEnd"))).forEach((x) => x.parentNode.removeChild(x));
              }
            }
            E.nc = soltas;
            const cols = colsDe(T.nc);
            if (!colsPadrao(cols)) {
              ncCols = cols;
              E.nc = E.nc.map((r) => paraTabela(r, cols));
            }
          }
          if (T.aviso && E.aviso) {
            const cols = colsAv(T.aviso);
            if (!colsPadrao(cols)) E.aviso = E.aviso.map((r) => cols.map((c) => (c < 0 ? "" : c === 5 ? (r[5] ? `${D} – ${r[5]}h` : D) : r[c] || "")));
          }
          if (d.padrao) {
            // os itens da tela Pressurização e, depois, os módulos de pressurização que não estejam nela (mesma TAG ou mesmo painel/laço/endereço)
            const meus = E.press || [],
              tagP = (r) => norm(String(r[5] || "")).trim(),
              endP = (r) => (String(r[4] || "").trim() ? [r[2], r[3], r[4]].map((x) => String(x || "").trim()).join("|") : "");
            E.press = [...meus, ...(E.mod || []).filter((r) => /PRESSURIZ|PRESS\b|_PRESS/i.test(r.join(" ")) && !meus.some((m) => (tagP(m) && tagP(m) === tagP(r)) || (endP(m) && endP(m) === endP(r))))];
          }
          for (const k of ["ac", "nc", "inter", "acion", "det", "aviso", "mod", "rep", ...(d.padrao ? ["press"] : [])]) {
            // todas as não conformidades estão em grupos: a tabela geral sai (com a legenda e o parágrafo que a apresentava)
            if (k === "nc" && ncTpl && !E.nc.length) continue;
            lista2(T[k], E[k]);
          }
          if (T.nc && !els(body, "p").some((q) => /^\[\[NCTXT\]\]/.test(textoP(q))) && (E.nctx || []).some((it) => String(it[0] || it[1] || "").trim())) {
            // Word anterior sem apontamentos em texto: o lugar dos grupos fica logo abaixo da tabela (e da legenda)
            let ref = T.nc;
            const cp = T.nc.nextElementSibling;
            if (cp && eh(cp, "p") && /^\s*Tabela\b/i.test(textoP(cp))) ref = cp;
            const np = mk(docX, "p"),
              rb = mk(docX, "rPr");
            rb.appendChild(mk(docX, "b"));
            np.appendChild(run(docX, "[[NCTXT]]", rb));
            np.appendChild(run(docX, "", null));
            ref.parentNode.insertBefore(np, ref.nextSibling);
          }
          if (ncTpl && !E.nc.length) {
            const tira = (x) => x && x.parentNode && x.parentNode.removeChild(x);
            const cp = T.nc.nextElementSibling;
            if (cp && eh(cp, "p") && /^\s*Tabela\b/i.test(textoP(cp))) {
              tira(cp);
              ncTiradaCap = true;
            }
            // parágrafos logo acima da tabela no formato de apontamento ("Lojas não conformes - …") e vazios
            let a = T.nc.previousElementSibling;
            while (a && eh(a, "p") && !ehTitulo(estilo(a)) && !a.getElementsByTagNameNS(WNS, "drawing").length) {
              const t = textoP(a).trim(),
                ant = a.previousElementSibling;
              if (!t) tira(a);
              else if (/^.{3,80}?\s+[-–]\s+\S/.test(t)) {
                tira(a);
                break;
              } else break;
              a = ant;
            }
            tira(T.nc);
          }
          if (T.aviso && E.avisoHora) {
            let c = T.aviso.nextElementSibling;
            for (let i = 0; c && i < 3; i++, c = c.nextElementSibling)
              if (eh(c, "p") && /^Tabela/i.test(textoP(c).trim())) {
                trocaP(c, /\d{2}\s*:\s*\d{2}\s*h?\s*$/, () => E.avisoHora + "h");
                break;
              }
          }

          // 2.3) fotos (cada lugar marcado recebe as fotos do assunto; sem foto, o lugar e a legenda saem)
          const relsN = "word/_rels/document.xml.rels";
          const rels = await xml(relsN),
            relRoot = rels.documentElement;
          let nImg = 0,
            idDoc = 90000;
          const novos = [],
            rid = {};
          const TW = 4535; // largura de cada coluna (8 cm em twips; as duas somam a largura útil da página)
          // põe/troca/tira (attrs null) uma propriedade do parágrafo respeitando a ordem que o Word exige
          const PPR_ORD = ["pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl", "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs", "suppressAutoHyphens", "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind", "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange"];
          function poePPr(p, tag, attrs) {
            let pp = filhos(p, "pPr")[0];
            if (!pp) {
              if (attrs == null) return;
              pp = mk(docX, "pPr");
              p.insertBefore(pp, p.firstChild);
            }
            filhos(pp, tag).forEach((x) => pp.removeChild(x));
            if (attrs == null) return;
            const io = PPR_ORD.indexOf(tag);
            const dep = Array.from(pp.childNodes).find((c) => c.nodeType === 1 && PPR_ORD.indexOf(c.localName) > io);
            pp.insertBefore(mk(docX, tag, attrs), dep || null);
          }
          function tabelaFotos(itens, capModelo) {
            const W = `xmlns:w="${WNS}"`;
            const semBorda = ["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="nil"/>`).join("");
            const tbl = new DOMParser().parseFromString(
              `<w:tbl ${W}><w:tblPr><w:tblW w:w="${2 * TW}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${semBorda}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="57" w:type="dxa"/><w:right w:w="57" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${TW}"/><w:gridCol w:w="${TW}"/></w:tblGrid></w:tbl>`,
              "application/xml",
            ).documentElement;
            const t = docX.importNode(tbl, true);
            for (let i = 0; i < itens.length; i += 2) {
              const tr = mk(docX, "tr"),
                trPr = mk(docX, "trPr");
              trPr.appendChild(mk(docX, "cantSplit"));
              tr.appendChild(trPr);
              const daLinha = itens[i + 1] ? [itens[i], itens[i + 1]] : [itens[i]];
              for (const f of daLinha) {
                const tc = mk(docX, "tc"),
                  tcPr = mk(docX, "tcPr");
                // foto sozinha na linha: a célula ocupa as duas colunas e a foto fica centralizada
                tcPr.appendChild(mk(docX, "tcW", { w: String(daLinha.length === 1 ? 2 * TW : TW), type: "dxa" }));
                if (daLinha.length === 1) tcPr.appendChild(mk(docX, "gridSpan", { val: "2" }));
                tcPr.appendChild(mk(docX, "vAlign", { val: "bottom" }));
                tc.appendChild(tcPr);
                if (f) {
                  const pi = mk(docX, "p"),
                    pp = mk(docX, "pPr");
                  // sem "manter com o próximo": cada linha de fotos pode ir para a página seguinte sozinha
                  // (a foto e a legenda ficam juntas porque a linha da tabela não se divide)
                  pp.appendChild(mk(docX, "spacing", { before: "60", after: "0" }));
                  pp.appendChild(mk(docX, "jc", { val: "center" }));
                  pi.appendChild(pp);
                  const k2 = Math.min((7.6 * CM) / f.w, (5.5 * CM) / f.h);
                  const r = mk(docX, "r"),
                    rp = mk(docX, "rPr");
                  rp.appendChild(mk(docX, "noProof"));
                  r.appendChild(rp);
                  r.appendChild(desenho(docX, f.id, ++idDoc, "Foto", Math.round(f.w * k2), Math.round(f.h * k2)));
                  pi.appendChild(r);
                  tc.appendChild(pi);
                  const cp = capModelo.cloneNode(true);
                  Array.from(cp.childNodes).forEach((c) => {
                    if (!eh(c, "pPr")) cp.removeChild(c);
                  });
                  cp.setAttribute("data-leg", f.leg);
                  poePPr(cp, "keepNext", { val: "0" });
                  poePPr(cp, "pageBreakBefore", null);
                  poePPr(cp, "spacing", { before: "0", after: "80" });
                  tc.appendChild(cp);
                } else tc.appendChild(mk(docX, "p"));
                tr.appendChild(tc);
              }
              t.appendChild(tr);
            }
            return t;
          }
          const ridPar = {};
          for (const k of Object.keys(d.pares || {}))
            ridPar[k] = (d.pares[k] || []).map((f) => {
              nImg++;
              const arq = `sdai_${nImg}.jpg`,
                id = "rIdSdai" + nImg;
              novos.push([arq, f.bytes]);
              const r = rels.createElementNS(relRoot.namespaceURI, "Relationship");
              r.setAttribute("Id", id);
              r.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image");
              r.setAttribute("Target", "media/" + arq);
              relRoot.appendChild(r);
              return { id, w: f.w, h: f.h, leg: f.leg, dev: f.dev };
            });
          for (const k of Object.keys(d.fotos || {}))
            rid[k] = (d.fotos[k] || []).map((f) => {
              nImg++;
              const arq = `sdai_${nImg}.jpg`,
                id = "rIdSdai" + nImg;
              novos.push([arq, f.bytes]);
              const r = rels.createElementNS(relRoot.namespaceURI, "Relationship");
              r.setAttribute("Id", id);
              r.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image");
              r.setAttribute("Target", "media/" + arq);
              relRoot.appendChild(r);
              return { id, w: f.w, h: f.h, arq };
            });
          // documento padrão: foto de amostra (opcional) no fim de cada tópico de ensaio do capítulo 10
          if (d.padrao)
            for (const [k, , re] of SD_AMOSTRA) {
              if (!(rid[k] || []).length && !(ridPar[k] || []).length) continue;
              const h = els(body, "p").find((q) => ehTitulo(estilo(q)) && re.test(norm(textoP(q))));
              if (!h) continue;
              const nvH = +((estilo(h).match(/\d$/) || [9])[0]);
              let ref = h;
              for (let c = h.nextElementSibling; c; c = c.nextElementSibling) {
                if (eh(c, "p") && ehTitulo(estilo(c)) && textoP(c).trim() && +((estilo(c).match(/\d$/) || [9])[0]) <= nvH) break;
                if (c.getElementsByTagNameNS(WNS, "sectPr").length) break;
                if (eh(c, "tbl") || textoP(c).trim()) ref = c;
              }
              const modelo = els(body, "p").find((q) => /^\s*Figura/i.test(textoP(q)) && !q.getElementsByTagNameNS(WNS, "drawing").length && !acima(q, "tbl"));
              const mp = mk(docX, "p"),
                cp = mk(docX, "p"),
                ppM = mk(docX, "pPr");
              ppM.appendChild(mk(docX, "jc", { val: "center" }));
              mp.appendChild(ppM);
              mp.appendChild(run(docX, `[[F:${k}]]`));
              const pp = modelo && filhos(modelo, "pPr")[0];
              const ppC = pp ? pp.cloneNode(true) : mk(docX, "pPr");
              if (!pp) {
                ppC.appendChild(mk(docX, "pStyle", { val: "Legenda" }));
                ppC.appendChild(mk(docX, "jc", { val: "center" }));
              }
              cp.appendChild(ppC);
              cp.appendChild(run(docX, "Figura"));
              ref.parentNode.insertBefore(mp, ref.nextSibling);
              mp.parentNode.insertBefore(cp, mp.nextSibling);
            }
          // medições sem lugar de foto no Word anterior: as fotos novas entram logo abaixo da tabela da medição
          // (o mesmo para os pontuais sem foto no Word anterior: abaixo da tabela do apêndice de acionadores, detectores, avisadores, módulos)
          for (const [k, tk] of [["alim", "alim"], ["lacos", "lacos"], ["sirenes", "sirenes"], ["acion", "acion"], ["det", "det"], ["aviso", "aviso"], ["modulos", "mod"], ...(d.padrao ? [["press", "press"], ["repet", "rep"]] : [])]) {
            const tem = (rid[k] || []).length || (ridPar[k] || []).length || rid[`${k}__1`];
            if (!tem || !T[tk] || els(body, "p").some((q) => textoP(q) === `[[F:${k}]]`)) continue;
            let ref = T[tk];
            const nx = ref.nextElementSibling;
            if (nx && eh(nx, "p") && /^\s*Tabela/i.test(textoP(nx))) ref = nx;
            const modelo = els(body, "p").find((q) => /^\s*Figura/i.test(textoP(q)) && !q.getElementsByTagNameNS(WNS, "drawing").length && !acima(q, "tbl"));
            const mp = mk(docX, "p"),
              cp = mk(docX, "p"),
              ppM = mk(docX, "pPr");
            ppM.appendChild(mk(docX, "jc", { val: "center" }));
            mp.appendChild(ppM);
            mp.appendChild(run(docX, `[[F:${k}]]`));
            const pp = modelo && filhos(modelo, "pPr")[0];
            const ppC = pp ? pp.cloneNode(true) : mk(docX, "pPr");
            if (!pp && d.padrao) ppC.appendChild(mk(docX, "pStyle", { val: "Legenda" }));
            if (!pp) ppC.appendChild(mk(docX, "jc", { val: "center" }));
            cp.appendChild(ppC);
            cp.appendChild(run(docX, "Figura"));
            ref.parentNode.insertBefore(mp, ref.nextSibling);
            mp.parentNode.insertBefore(cp, mp.nextSibling);
          }
          for (const p of els(body, "p")) {
            const mm = textoP(p).match(/^\[\[F:(\w+)\]\]$/);
            if (!mm) continue;
            // fotos ligadas a dispositivos: tabela sem bordas, 2 fotos por linha, legenda embaixo de cada uma
            const c00 = p.nextElementSibling;
            if ((ridPar[mm[1]] || []).length && c00 && eh(c00, "p") && /^\s*Figura/i.test(textoP(c00)))
              p.parentNode.insertBefore(tabelaFotos(ridPar[mm[1]], c00), p);
            // (1ª passada) grupos extras do mesmo lugar (ex.: fotos de corrente): copia a figura logo abaixo
            const c0 = p.nextElementSibling;
            if (c0 && eh(c0, "p") && /^\s*Figura/i.test(textoP(c0))) {
              let depois = c0;
              for (let gi = 1; rid[`${mm[1]}__${gi}`]; gi++) {
                const np = p.cloneNode(true),
                  nc = c0.cloneNode(true);
                Array.from(np.childNodes).forEach((c) => {
                  if (!eh(c, "pPr")) np.removeChild(c);
                });
                np.appendChild(run(docX, `[[F:${mm[1]}__${gi}]]`));
                depois.parentNode.insertBefore(np, depois.nextSibling);
                np.parentNode.insertBefore(nc, np.nextSibling);
                depois = nc;
              }
            }
          }
          for (const p of els(body, "p")) {
            const mm = textoP(p).match(/^\[\[F:(\w+)\]\]$/);
            if (!mm) continue;
            const k = mm[1],
              cap = p.nextElementSibling,
              fs = rid[k] || [];
            if (!fs.length) {
              if (cap && eh(cap, "p") && /^\s*Figura/i.test(textoP(cap))) cap.parentNode.removeChild(cap);
              p.parentNode.removeChild(p);
              continue;
            }
            Array.from(p.childNodes).forEach((c) => {
              if (!eh(c, "pPr")) p.removeChild(c);
            });
            // parágrafo das fotos centralizado (no justificado o Word abre espaço entre as fotos)
            let ppr = Array.from(p.childNodes).find((c) => eh(c, "pPr"));
            if (!ppr) p.insertBefore((ppr = mk(docX, "pPr")), p.firstChild);
            Array.from(ppr.childNodes).forEach((c) => eh(c, "jc") && ppr.removeChild(c));
            const jc = mk(docX, "jc");
            jc.setAttributeNS(WNS, "w:val", "center");
            const antes = Array.from(ppr.childNodes).find((c) => ["rPr", "sectPr", "pPrChange"].some((t) => eh(c, t)));
            ppr.insertBefore(jc, antes || null);
            fs.forEach((f, i) => {
              const kk = Math.min((k === "matriz" ? 16 : 12) * CM / f.w, (k === "matriz" ? 22 : 9) * CM / f.h);
              const [cx, cy] = k === "matriz" || k === "fachada" ? [Math.round(f.w * kk), Math.round(f.h * kk)] : tamanho(f.w, f.h);
              const r = mk(docX, "r"),
                rp = mk(docX, "rPr");
              rp.appendChild(mk(docX, "noProof"));
              r.appendChild(rp);
              r.appendChild(desenho(docX, f.id, ++idDoc, "Foto " + i, cx, cy));
              if (i) {
                // espaço pequeno (4 pt) entre as fotos: ficam próximas, sem encostar
                const rp2 = mk(docX, "rPr");
                rp2.appendChild(mk(docX, "sz", { val: "8" }));
                rp2.appendChild(mk(docX, "szCs", { val: "8" }));
                p.appendChild(run(docX, " ", rp2));
              }
              p.appendChild(r);
            });
            // (fachada da capa e matriz de causa e efeito não têm legenda)
            if (cap && eh(cap, "p") && k !== "fachada" && k !== "matriz") {
              Array.from(cap.childNodes).forEach((c) => {
                if (!eh(c, "pPr")) cap.removeChild(c);
              });
              cap.setAttribute("data-leg", (d.legendas || {})[k] || "");
            }
          }
          // apontamentos de não conformidade (texto + fotos de cada um)
          const capPadrao = () => {
            const q = mk(docX, "p"),
              pp = mk(docX, "pPr");
            pp.appendChild(mk(docX, "pStyle", { val: "Legenda" }));
            pp.appendChild(mk(docX, "jc", { val: "center" }));
            q.appendChild(pp);
            q.appendChild(run(docX, "Figura"));
            return q;
          };
          for (const p of els(body, "p")) {
            const MKm = textoP(p).match(/^\[\[(NCTXT|INTTXT)\]\]/);
            if (!MKm) continue;
            const LST = MKm[1] === "NCTXT" ? E.nctx : E.intx,
              SLOT = MKm[1] === "NCTXT" ? "nctx" : "intx";
            const rsP = filhos(p, "r"),
              rpT = rsP[0] && filhos(rsP[0], "rPr")[0],
              rpB = rsP[1] && filhos(rsP[1], "rPr")[0],
              ppr = filhos(p, "pPr")[0];
            const capM =
              els(body, "p").find((q) => q.getAttribute("data-leg") != null || (/^\s*Figura/i.test(textoP(q)) && !q.getElementsByTagNameNS(WNS, "drawing").length)) || (d.padrao ? capPadrao() : null);
            const novoP = () => {
              const q = mk(docX, "p");
              if (ppr) q.appendChild(ppr.cloneNode(true));
              return q;
            };
            (LST || []).forEach((it, i) => {
              const tit = String(it[0] || "").trim(),
                linhasTx = String(it[1] || "").split("\n").map((x) => x.trim()).filter(Boolean);
              if (!tit && !linhasTx.length) return;
              if (d.padrao) {
                // padrão: título do grupo em negrito; embaixo a observação; depois as fotos (opcionais)
                const pars = [];
                if (tit) {
                  const q = novoP();
                  q.appendChild(run(docX, tit, rpT ? rpT.cloneNode(true) : null));
                  p.parentNode.insertBefore(q, p);
                  pars.push(q);
                }
                linhasTx.forEach((l, j) => {
                  const q2 = novoP();
                  q2.appendChild(run(docX, (j ? "" : "Observação: ") + l, rpB ? rpB.cloneNode(true) : null));
                  p.parentNode.insertBefore(q2, p);
                  pars.push(q2);
                });
                pars.forEach((x, j) => {
                  poePPr(x, "pageBreakBefore", null);
                  poePPr(x, "keepNext", null);
                  poePPr(x, "spacing", { before: j ? "0" : "160", after: "60" });
                });
                const fsP = (ridPar[SLOT] || []).filter((f) => String(f.dev) === String(i));
                if (fsP.length && capM) p.parentNode.insertBefore(tabelaFotos(fsP, capM), p);
                return;
              }
              const q = novoP();
              if (tit) q.appendChild(run(docX, tit + (linhasTx.length ? " - " : ""), rpT ? rpT.cloneNode(true) : null));
              if (linhasTx.length) q.appendChild(run(docX, linhasTx[0], rpB ? rpB.cloneNode(true) : null));
              p.parentNode.insertBefore(q, p);
              const pars = [q];
              linhasTx.slice(1).forEach((l) => {
                const q2 = novoP();
                q2.appendChild(run(docX, l, rpB ? rpB.cloneNode(true) : null));
                p.parentNode.insertBefore(q2, p);
                pars.push(q2);
              });
              // espaço menor entre o título do grupo e o que vem depois
              pars.forEach((x, j) => {
                poePPr(x, "pageBreakBefore", null);
                poePPr(x, "spacing", { before: j ? "0" : "160", after: "60" });
              });
              const fs = (ridPar.nctx || []).filter((f) => String(f.dev) === String(i));
              const rows = (it[2] && ncGrupos[it[2]]) || [];
              if (rows.length && ncTpl) {
                const tb = ncTpl.cloneNode(true);
                preencheVar(docX, tb, 1, ncCols ? rows.map((r) => paraTabela(r, ncCols)) : rows);
                p.parentNode.insertBefore(tb, p);
                if (ncCapTpl) {
                  const c2 = ncCapTpl.cloneNode(true);
                  if (!trocaP(c2, /Lista de n[aã]o.?conformidades?.*$/i, () => "Não conformidades – " + (tit || "grupo " + (i + 1))))
                    trocaP(c2, /(\d+\s*[-–]\s*\d+\s*).*$/, (m) => m[1] + "Não conformidades – " + (tit || "grupo " + (i + 1)));
                  poePPr(c2, "spacing", { before: "40", after: fs.length ? "60" : "120" });
                  c2.setAttribute("data-ncap", "1");
                  p.parentNode.insertBefore(c2, p);
                }
              }
              // título fica junto da tabela/fotos do grupo
              if (rows.length || fs.length) pars.forEach((x) => poePPr(x, "keepNext", {}));
              if (fs.length && capM) p.parentNode.insertBefore(tabelaFotos(fs, capM), p);
            });
            p.parentNode.removeChild(p);
          }
          if (d.padrao) {
            const nivel = (q) => +((estilo(q).match(/\d$/) || [9])[0]);
            const corta = (re) => {
              for (const q of els(body, "p")) {
                if (!q.parentNode || !ehTitulo(estilo(q)) || !re.test(norm(textoP(q)))) continue;
                const nv = nivel(q);
                let c = q.nextElementSibling;
                q.parentNode.removeChild(q);
                while (c) {
                  if (eh(c, "p") && ehTitulo(estilo(c)) && textoP(c).trim() && nivel(c) <= nv) break;
                  if (c.getElementsByTagNameNS(WNS, "sectPr").length) break;
                  const nx = c.nextElementSibling;
                  c.parentNode.removeChild(c);
                  c = nx;
                }
              }
            };
            const semFoto = (k) => !(rid[k] || []).length && !(ridPar[k] || []).length;
            if (!(E.rep || []).length && semFoto("repet") && semFoto("am_rep")) {
              corta(/^ENSAIO\W+REPETIDOR/);
              corta(/APENDICE G\W.*REPETIDOR/);
            }
            if (!(E.press || []).length && semFoto("press") && semFoto("am_press")) {
              corta(/^ENSAIO\W+INTEGRACAO AO FLUXO DE PRESSURIZACAO/);
              corta(/APENDICE H\W.*PRESSURIZACAO/);
            }
          }
          // assinaturas (imagem) acima das linhas "______" do fim do documento; um bloco por executante
          if (d.assin && d.assin.length) {
            const chave = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]+/g, " ").trim().split(/\s+/).filter(Boolean);
            const mesmo = (a, b) => {
              const x = chave(a),
                y = chave(b);
              if (!x.length || !y.length) return false;
              if (x.join(" ") === y.join(" ")) return true;
              return x[0] === y[0] && x[x.length - 1] === y[y.length - 1];
            };
            const linhaAss = (p) => eh(p, "p") && /^\s*_{8,}\s*$/.test(textoP(p));
            // executantes extras: copia o par "linha + nome" do executante para cada um
            const exs = (d.exec || []).map((x) => String(x || "").trim()).filter(Boolean);
            for (const p of els(body, "p")) {
              const nm = p.nextElementSibling;
              if (!linhaAss(p) || !nm || !eh(nm, "p") || !/\(Executante\b/i.test(textoP(nm))) continue;
              let depois = nm;
              for (const outro of exs.slice(1)) {
                const esp = mk(docX, "p"),
                  l2 = p.cloneNode(true),
                  n2 = nm.cloneNode(true);
                trocaP(n2, /^\s*[^(]+(?=\()/, () => outro + " ");
                depois.parentNode.insertBefore(esp, depois.nextSibling);
                esp.parentNode.insertBefore(l2, esp.nextSibling);
                l2.parentNode.insertBefore(n2, l2.nextSibling);
                depois = n2;
              }
              break;
            }
            let nSig = 0;
            for (const p of els(body, "p")) {
              const nm = p.nextElementSibling;
              if (!linhaAss(p) || !nm || !eh(nm, "p")) continue;
              const quem = textoP(nm).replace(/\(.*$/, "").replace(/\.\s*$/, "").trim();
              const a = d.assin.find((x) => mesmo(x.nome, quem));
              if (!a) continue;
              nSig++;
              const arq = `assin_${nSig}.png`,
                id = "rIdAssin" + nSig;
              novos.push([arq, a.bytes]);
              const r0 = rels.createElementNS(relRoot.namespaceURI, "Relationship");
              r0.setAttribute("Id", id);
              r0.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image");
              r0.setAttribute("Target", "media/" + arq);
              relRoot.appendChild(r0);
              const k3 = Math.min((6 * CM) / a.w, (1.8 * CM) / a.h);
              const pi = mk(docX, "p"),
                pp = mk(docX, "pPr");
              pp.appendChild(mk(docX, "keepNext"));
              pp.appendChild(mk(docX, "spacing", { before: "0", after: "0" }));
              pp.appendChild(mk(docX, "jc", { val: "center" }));
              pi.appendChild(pp);
              const r = mk(docX, "r");
              r.appendChild(desenho(docX, id, ++idDoc, "Assinatura", Math.round(a.w * k3), Math.round(a.h * k3)));
              pi.appendChild(r);
              // ocupa o parágrafo vazio logo acima da linha, para não empurrar o resto da página
              const ant = p.previousElementSibling;
              if (ant && eh(ant, "p") && !textoP(ant).trim() && !ant.getElementsByTagNameNS(WNS, "drawing").length) ant.parentNode.removeChild(ant);
              p.parentNode.insertBefore(pi, p);
            }
          }
          // página: quebras de página manuais que sobraram do Word anterior (o conteúdo mudou de tamanho) e
          // linhas vazias empilhadas antes de um título saem; o título passa a começar a página sozinho
          {
            const ps0 = filhos(body, "p");
            const ini = ps0.findIndex((q) => ehTitulo1(estilo(q)) && norm(textoP(q)) && norm(textoP(q)) !== "SUMARIO");
            const vazio = (q) => q && eh(q, "p") && !textoP(q).trim() && !["drawing", "pict", "br", "sectPr", "fldChar", "object"].some((t) => q.getElementsByTagNameNS(WNS, t).length) && !q.getElementsByTagNameNS("urn:schemas-microsoft-com:vml", "shape").length;
            const soQuebra = (q) => q && eh(q, "p") && !textoP(q).trim() && !q.getElementsByTagNameNS(WNS, "drawing").length && !q.getElementsByTagNameNS(WNS, "sectPr").length && Array.from(q.getElementsByTagNameNS(WNS, "br")).some((b) => b.getAttributeNS(WNS, "type") === "page");
            if (ini >= 0) {
              const todos = Array.from(body.childNodes).filter((c) => c.nodeType === 1);
              const i0 = todos.indexOf(ps0[ini]);
              for (let i = i0 + 1; i < todos.length; i++) {
                const c = todos[i];
                if (!eh(c, "p") || !ehTitulo(estilo(c))) continue;
                let a = c.previousElementSibling,
                  nV = 0,
                  quebra = false;
                const lixo = [];
                while (a && (vazio(a) || soQuebra(a))) {
                  if (soQuebra(a)) quebra = true;
                  else nV++;
                  lixo.push(a);
                  a = a.previousElementSibling;
                }
                if (quebra || nV >= 2) {
                  lixo.forEach((x) => x.parentNode.removeChild(x));
                  poePPr(c, "pageBreakBefore", {});
                }
              }
              // quebra manual no meio do conteúdo (não antes de um título): sai, para a página aproveitar o espaço
              for (const q of filhos(body, "p")) {
                if (!soQuebra(q)) continue;
                let n = q.nextElementSibling;
                while (n && vazio(n)) n = n.nextElementSibling;
                if (n && eh(n, "p") && ehTitulo(estilo(n))) continue;
                if (filhos(body, "p").indexOf(q) <= ini) continue;
                q.parentNode.removeChild(q);
              }
            }
          }
          // numeração das tabelas quando entram tabelas novas (uma por grupo de não conformidade):
          // só o capítulo das não conformidades é renumerado; nas demais, o número geral anda o tanto que entrou/saiu
          if (ncTpl) {
            const ehCap = (p) =>
              !p.getElementsByTagNameNS(WNS, "hyperlink").length && !p.getElementsByTagNameNS(WNS, "instrText").length && !/ndice|TableofFigures|Sum[aá]rio|TOC/i.test(estilo(p));
            const RE = /^(\s*Tabela\s+)(?:(\d+)(\s+))?(\d+)(\s*[-–]\s*)(\d+)/;
            const novas = els(body, "p").filter((p) => p.getAttribute("data-ncap") != null);
            const m0 = novas.length && textoP(novas[0]).match(RE);
            if (m0) {
              const ch = m0[4];
              let ativo = false,
                off = ncTiradaCap ? -1 : 0,
                ultG = null,
                seq = 0;
              for (const p of els(body, "p")) {
                const m = textoP(p).match(RE);
                if (!m || !ehCap(p)) continue;
                const nova = p.getAttribute("data-ncap") != null;
                if (m[4] === ch && !ativo) ativo = true;
                if (!ativo) continue;
                let g = m[2] != null ? +m[2] : null;
                if (g != null) {
                  if (nova) {
                    g = ultG == null ? g : ultG + 1;
                    if (ultG != null) off++;
                  } else g = g + off;
                  ultG = g;
                }
                let sq = m[6];
                if (m[4] === ch) sq = String(++seq);
                const novo = m[1] + (m[2] != null ? g + m[3] : "") + m[4] + m[5] + sq;
                trocaP(p, RE, () => novo);
              }
            }
            novas.forEach((p) => p.removeAttribute("data-ncap"));
          }
          // numeração das figuras: capítulo-sequência, como no original
          let cap1 = 0,
            nfig = 0;
          for (const p of els(body, "p")) {
            const st = estilo(p);
            if (ehTitulo1(st)) {
              const t = norm(textoP(p));
              if (t && t !== "SUMARIO") {
                cap1++;
                nfig = 0;
              }
              continue;
            }
            const leg = p.getAttribute("data-leg");
            if (leg != null) {
              nfig++;
              p.removeAttribute("data-leg");
              p.appendChild(run(docX, "Figura " + cap1));
              const h = mk(docX, "r");
              h.appendChild(mk(docX, "noBreakHyphen"));
              p.appendChild(h);
              p.appendChild(run(docX, nfig + " " + leg));
            } else if (/^(Legenda|Caption)/i.test(st) && /^\s*Figura/i.test(textoP(p))) nfig++;
          }

          // 2.4) grava
          const grava = (n, x) => zip.file(n, XMLDECL + X.serializeToString(x).replace(/^<\?xml[^>]*\?>\s*/, ""));
          for (const [n, x] of partes) grava(n, x);
          grava(relsN, rels);
          novos.forEach(([n, b]) => zip.file("word/media/" + n, b));
          const ct = await zip.file("[Content_Types].xml").async("string");
          let ct2 = ct;
          if (!/Extension="jpg"/i.test(ct2)) ct2 = ct2.replace(/<Default /, '<Default Extension="jpg" ContentType="image/jpeg"/><Default ');
          if (!/Extension="png"/i.test(ct2)) ct2 = ct2.replace(/<Default /, '<Default Extension="png" ContentType="image/png"/><Default ');
          if (ct2 !== ct) zip.file("[Content_Types].xml", ct2);
          return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
        }
        // datas (dd/mm/aaaa) que aparecem no texto do Word, com a quantidade de vezes: serve para conferir se sobrou alguma data antiga
        async function datas(bytes, JSZ) {
          const zip = await JSZ.loadAsync(bytes),
            out = {};
          for (const n of Object.keys(zip.files)) {
            if (!/^word\/(document|header\d*|footer\d*)\.xml$/.test(n)) continue;
            const x = await zip.file(n).async("string");
            for (const p of x.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []) {
              const t = (p.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((s) => s.replace(/<[^>]+>/g, "")).join("");
              for (const m of t.matchAll(/\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{4}/g)) {
                const k = m[0].replace(/\s/g, "");
                out[k] = (out[k] || 0) + 1;
              }
            }
          }
          return out;
        }
        const trat = (v) => /^\s*(Sra?|Dra?|Eng[ªa°º]?|Arq)\.?\s*$/i.test(v || ""); // só o tratamento, sem o nome
        return { ler, gerar, datas, classifica, transplanta, endRuim, soNomes, pressDasFotos, trat };
      })();

      /* ==================================================================
   12. SIMULADO SDAI — TELAS E AÇÕES
   Cada cliente tem um relatório-base (o último Word do simulado). O ensaio novo nasce dele:
   traz os dados do ensaio anterior, recebe as medições, as tabelas e as fotos, e gera o Word.
   Coleções: sdaiBases (um por cliente), sdaiEnsaios, sdaiArquivos (modelo do Word em partes + fotos).
   ================================================================== */
      const SD_PARTE = 700000; // cada parte do modelo (o Firestore aceita até 1 MB por documento)
      const normMP = (s) =>
        String(s || "")
          .toUpperCase()
          .replace(/\s+/g, "");
      const isoBR = (b) => (/^\d{2}\/\d{2}\/\d{4}$/.test(b || "") ? b.split("/").reverse().join("-") : "");
      const horaDe = (d) => pad(d.getHours()) + ":" + pad(d.getMinutes());
      const horaAgora = () => horaDe(new Date());
      const paraB64 = (u8) => {
        let s = "";
        for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
        return btoa(s);
      };
      const deB64 = (s) => {
        const b = atob(s),
          u = new Uint8Array(b.length);
        for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        return u;
      };
      const nomeArquivo = (s) =>
        String(s || "")
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .replace(/[^\w]+/g, "_")
          .replace(/^_|_$/g, "");
      // Quem altera o ensaio: quem criou, o supervisor e o admin (igual às visitas). Os demais só veem e baixam o Word.
      const sdPodeEditar = (e) => pode("visita.editarTodas") || (!!e.autorId && e.autorId === S.user.uid);
      const sdPodeExcluir = (e) => pode("visita.excluir") || (!!e.autorId && e.autorId === S.user.uid && e.status !== "encerrado");
      const sdEditavel = () => !!S.sd && sdPodeEditar(S.sd) && S.sd.status !== "encerrado";
      const sdMP = (c, b) => normMP(c && c.mp) || (b && (b.mp || (b.info && b.info.mp))) || "";
      const sdOrdem = (a, b) => String(b.data).localeCompare(String(a.data)) || (b.criadoEm || 0) - (a.criadoEm || 0);
      const sdMsgErro = (e) => {
        const m = (e && (e.code || e.message)) || "erro";
        return /permission|insufficient/i.test(m)
          ? "Sem permissão no banco de dados. Publique as regras novas do Firestore (arquivo firestore.rules) para liberar o Simulado SDAI."
          : "Não consegui carregar: " + m;
      };

      /* ---- ensaio <-> documento do banco (o conteúdo vai como texto: o Firestore não aceita lista dentro de lista) ---- */
      const SD_TOPO = ["id", "clienteId", "equipeId", "mp", "status", "data", "autorId", "autorNome", "criadoEm", "encerradoEm", "encerradoPor"];
      /* ---- dois aparelhos no mesmo simulado (regras em junta.js) ----
         sdBase = última versão em comum com o banco; sdRemoto = a mais nova que veio do banco.
         Salvar lê o banco, junta e grava numa operação só. Sem sinal, o que falta enviar fica no aparelho (localStorage) e vai depois. */
      const sdIdDe = new WeakMap(); // item da lista -> código (vai para e.rid)
      let sdBase = null,
        sdRemoto = null,
        sdFila = Promise.resolve(),
        sdSolto = null,
        sdTecla = 0,
        sdSeq = 0,
        sdCriando = Promise.resolve();
      const sdVers = new Map(), // versões já vistas (rev -> conteúdo): ajuda a entender o que foi gravado por um aparelho com o programa antigo
        sdRev = (r) => +(r && r.rev) || 0;
      function sdViu(r) {
        if (!sdVers.has(sdRev(r))) sdVers.set(sdRev(r), r);
        if (sdVers.size > 40) sdVers.delete([...sdVers.keys()][5]);
        return r;
      }
      function sdIds(e) {
        for (const k of JUNTA.LISTAS) JUNTA.ids(e, k, (e.ev[k] || []).length).forEach((id, i) => sdIdDe.set(e.ev[k][i], id));
        for (const k of JUNTA.MED) JUNTA.ids(e, k, (e.med[k] || []).length).forEach((id, i) => sdIdDe.set(e.med[k][i], id));
      }
      const sdPlano = (e) => {
        const cod = (l) => (l || []).map((r) => sdIdDe.get(r) || (sdIdDe.set(r, uid()), sdIdDe.get(r)));
        const rid = Object.fromEntries([...JUNTA.LISTAS.map((k) => [k, cod(e.ev[k])]), ...JUNTA.MED.map((k) => [k, cod(e.med[k])])]);
        return clone({ ...e, rid, fotosDel: e.fotosDel || [] });
      };
      function sdApagaFoto(e, id) {
        e.fotosDel = [...new Set([...(e.fotosDel || []), id])];
      }
      // item a que a foto pertence, pelo código (a posição pode mudar enquanto a câmera está aberta)
      const sdListaFoto = (e, k) => (SD_MEDK.includes(k) ? e.med[k] : e.ev[SD_FOTO_EV[k]]);
      function sdDonoFoto(e, k, i) {
        if (i == null || i === "") return "";
        const l = sdListaFoto(e, k),
          r = l && l[+i];
        if (!l) return "#" + i;
        if (r && !sdIdDe.has(r)) sdIdDe.set(r, uid());
        return r ? sdIdDe.get(r) : "";
      }
      function sdPosDono(e, k, cod) {
        if (!cod) return "";
        if (cod[0] === "#") return cod.slice(1);
        const i = (sdListaFoto(e, k) || []).findIndex((r) => sdIdDe.get(r) === cod);
        return i < 0 ? "" : String(i);
      }
      const sdDoBanco = (d) => sdPlano(sdDeDoc(d));
      const sdChaveFalta = (id) => "sdpend:" + id;
      function sdGuardaFalta(id, v) {
        try {
          v ? localStorage.setItem(sdChaveFalta(id), JSON.stringify(v)) : localStorage.removeItem(sdChaveFalta(id));
          return true;
        } catch (x) {
          return false;
        }
      }
      // passa o ensaio aberto a acompanhar o banco (d = documento de lá); recupera o que ficou por enviar neste aparelho
      function sdAcompanha(e, d) {
        sdBase = d ? sdDoBanco(d) : sdPlano(e);
        sdRemoto = sdBase;
        sdVers.clear();
        sdViu(sdBase);
        let falta = null;
        try {
          falta = JSON.parse(localStorage.getItem(sdChaveFalta(e.id)) || "null");
        } catch (x) {}
        if (falta && falta.meu) {
          sdTroca(e, JUNTA.junta(falta.base, falta.meu, sdPlano(e)));
          sdSalvaEnsaio(e);
        }
        if (sdSolto) sdSolto();
        sdSolto = DB.listen("sdaiEnsaios", fCli(S.sdCli), null, (l) => {
          const x = l.find((y) => y.id === e.id);
          if (!x || S.sd !== e) return;
          const r = sdDoBanco(x);
          if (sdRev(r) < sdRev(sdRemoto)) {
            // número menor que o já visto: cópia atrasada, ou outro aparelho com o programa antigo gravou por cima. Salvar resolve: lê o que está lá e junta
            if (!sdVers.has(sdRev(r)) || !JUNTA.mesmo(sdVers.get(sdRev(r)), r)) later("sd:" + e.id, () => sdSalvaEnsaio(e));
            return;
          }
          sdRemoto = sdViu(r);
          sdAplica();
        });
      }
      function sdTroca(e, novo) {
        Object.keys(e).forEach((k) => delete e[k]);
        Object.assign(e, clone(novo));
        sdIds(e);
      }
      // traz para a tela o que o outro aparelho escreveu; espera a pessoa parar de digitar (trocar a tela no meio atrapalharia)
      function sdAplica(ja) {
        clearTimeout(sdAplica.t);
        const e = S.sd;
        if (!e || !sdRemoto || sdRemoto === sdBase || sdRemoto.id !== e.id) return;
        const el = document.activeElement,
          digita = !!(el && el.closest && el.closest(".painel") && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(checkbox|radio|file)$/.test(el.type || "") && Date.now() - sdTecla < (window.matchMedia("(min-width: 900px)").matches ? 5000 : 30000)); // no celular, trocar a tela fecha o teclado
        if (!ja && (digita || timers["sd:" + e.id])) {
          sdAplica.t = setTimeout(sdAplica, 1000);
          return;
        }
        const antes = sdPlano(e),
          novo = JUNTA.junta(sdBase, antes, sdRemoto);
        sdBase = sdRemoto;
        if (JUNTA.mesmo(novo, antes)) {
          e.rev = novo.rev;
          return;
        }
        sdTroca(e, novo);
        const p = el && el.dataset && el.dataset.p,
          v = el && el.value;
        render();
        const n = p && Array.from(document.querySelectorAll(".painel [data-p]")).find((x) => x.dataset.p === p);
        if (n && n.value === v && window.matchMedia("(min-width: 900px)").matches) n.focus({ preventScroll: true });
        toast("Atualizado com o que foi feito no outro aparelho");
      }
      document.addEventListener("input", () => (sdTecla = Date.now()), true);
      const SD_SEM_REDE = /unavailable|deadline|network|sem resposta|offline|failed to get document|aborted|internal|cancelled/i;
      function sdSalvaEnsaio(e) {
        if (!sdBase || sdBase.id !== e.id) return gravar("sdaiEnsaios", e.id, sdDoc(sdPlano(e)));
        sdSeq++;
        sdGuardaFalta(e.id, { base: sdBase, meu: sdPlano(e), clienteId: e.clienteId, cliente: (S.sdCli && S.sdCli.unidade) || "", ts: Date.now() });
        if (!gravando) gravIni = Date.now();
        gravando++;
        showSave();
        const p = (sdFila = sdFila.then(() => sdEnvia(e))).finally(() => {
          gravando--;
          if (!gravando) gravIni = 0;
          showSave();
          gravPend.delete(p);
        });
        gravPend.add(p);
        return p;
      }
      async function sdEnvia(e) {
        clearTimeout(sdEnvia.t);
        try {
          await sdCriando;
          if (S.sd !== e) return false; // saiu deste simulado: o que faltava está guardado e volta quando ele for aberto
          const base = sdBase,
            meu = sdPlano(e),
            seq = sdSeq;
          let junto = null,
            igual = false;
          if (navigator.onLine === false && DB.mode === "firebase") throw Object.assign(new Error("offline"), { code: "unavailable" });
          const envia = () =>
            comLimite(
              DB.atualiza("sdaiEnsaios", e.id, (d) => {
                const lido = sdDoBanco(d),
                  velho = sdRev(lido) < sdRev(sdRemoto); // gravado por cima por um aparelho com o programa antigo
                junto = velho ? JUNTA.junta(sdVers.get(sdRev(lido)) || {}, JUNTA.junta(base, meu, sdRemoto), lido) : JUNTA.junta(base, meu, lido);
                junto.id = e.id;
                igual = !velho && JUNTA.mesmo(junto, lido) && junto.fotosDel.length === (lido.fotosDel || []).length;
                if (!velho) sdViu(lido);
                if (igual) return false; // nada novo para gravar
                junto.rev = Math.max(sdRev(lido), sdRev(sdRemoto)) + 1;
                const n = sdDoc(junto);
                Object.keys(d).forEach((k) => delete d[k]);
                Object.assign(d, n);
              }),
              15000,
            );
          let ok = (await envia()) || igual;
          if (!ok && DB.tudoEnviado) {
            // criado sem sinal e ainda a caminho do banco
            await DB.tudoEnviado(8000);
            ok = (await envia()) || igual;
          }
          if (!ok) {
            toast("Este simulado foi excluído em outro aparelho.");
            return false;
          }
          sdFalta = false;
          if (sdSeq === seq) sdGuardaFalta(e.id, null); // nada novo escrito enquanto enviava
          if (S.sd !== e) return true;
          if (sdBase === base) sdBase = meu; // daqui para a frente, o que mudar nesta tela é comparado com o que acabou de ser enviado
          if (sdRev(sdRemoto) <= sdRev(junto)) sdRemoto = sdViu(junto);
          sdAplica();
          return true;
        } catch (x) {
          console.warn("simulado", x.code || x.message);
          sdFalta = true;
          if (!SD_SEM_REDE.test((x.code || "") + " " + (x.message || ""))) toast("Ainda não consegui salvar no banco (" + (x.code || x.message) + "). Está guardado neste aparelho e vou tentar de novo.");
          sdEnvia.t = setTimeout(() => S.sd === e && sdSalvaEnsaio(e), 15000);
          return false;
        }
      }
      window.addEventListener("online", () => sdFalta && S.sd && sdSalvaEnsaio(S.sd));
      // envia o que falta e traz o que o outro aparelho fez (antes de gerar o Word, de encerrar e de atualizar a página)
      async function sdSincroniza(ms = 40000) {
        const e = S.sd;
        if (!e) return true;
        const falta0 = sdFalta && !timers["sd:" + e.id];
        flushAll();
        if (falta0) sdSalvaEnsaio(e);
        const foi = await Promise.race([sdFila.then(() => true), sleep(ms).then(() => false)]);
        if (!sdBase || sdBase.id !== e.id) return true;
        if (!foi || sdFalta) return false;
        try {
          const d = await comLimite(DB.get("sdaiEnsaios", e.id), Math.min(ms, 10000));
          const r = d && sdDoBanco(d);
          if (r && sdRev(r) >= sdRev(sdRemoto)) sdRemoto = sdViu(r);
          sdAplica(true);
        } catch (x) {
          console.warn("simulado", x.code || x.message);
        }
        return !sdFalta;
      }
      function sdDoc(e) {
        const d = {},
          r = {};
        for (const k in e) (SD_TOPO.includes(k) ? d : r)[k] = e[k];
        d.tecnicos = (e.exec || []).filter(Boolean).join(", ");
        d.nFotos = Object.values(e.fotos || {}).reduce((n, l) => n + l.length, 0);
        d.json = JSON.stringify(r);
        return d;
      }
      function sdDeDoc(d) {
        let r = {};
        try {
          r = JSON.parse(d.json || "{}");
        } catch (e) {}
        const { json, tecnicos, nFotos, ...t } = d;
        const e = { ...r, ...t };
        e.exec = e.exec || [];
        e.ant = e.ant || {};
        e.med = e.med || {};
        e.chk = e.chk || {};
        e.ev = e.ev || {};
        e.fotos = e.fotos || {};
        e.leg = e.leg || {};
        for (const k of ["alim", "lacos", "sirenes"]) {
          e.med[k] = e.med[k] || [];
          e.ant[k] = e.ant[k] || [];
        }
        for (const k of ["acion", "det", "aviso", "mod", "rep", "press", "ac", "nc", "inter", "nctx", "intx"]) e.ev[k] = e.ev[k] || [];
        for (const k of ["nctx", "intx"]) e.ev[k].forEach((it, i) => it && !it[2] && (it[2] = "g" + i)); // igual em todos os aparelhos
        sdIds(e);
        if (e.padrao) {
          e.lab = e.lab || {};
          e.cli = e.cli || {};
          for (const k of ["alim", "lacos", "sirenes"]) e.lab[k] = e.lab[k] || [];
        }
        for (const k of ["c4", "c6", "c7", "c12"]) e.chk[k] = e.chk[k] || [];
        return e;
      }
      const sdBaseDe = (doc) => {
        if (!doc) return null;
        let info = {};
        try {
          info = JSON.parse(doc.info || "{}");
        } catch (e) {}
        info.tem = info.tem || {};
        info.rot = info.rot || {};
        info.val = info.val || {};
        info.slots = info.slots || [];
        info.exec = info.exec || [];
        // documentos lidos antes de o sistema reconhecer alguma legenda: a foto "Outras" vira o lugar certo (ex.: medição da bateria -> Alimentação)
        const alias = {};
        const semNum = (t) =>
          String(t || "")
            .toUpperCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/^[^A-Z]*(S\s+\d+\s+)?/, "")
            .replace(/^[\d\s‐‑\-–.:]+/, "")
            .trim();
        const dup = new Set();
        for (const sl of info.slots) {
          if (!/^x\d+$/.test(sl.k)) continue;
          const nk = SDAI.classifica("Figura " + (sl.tit || ""));
          if (!["alim", "lacos", "sirenes"].includes(nk)) continue;
          const ja = info.slots.find((t) => t.k === nk);
          if (!ja) {
            alias[sl.k] = nk;
            sl.k = nk;
          } else {
            // o mesmo lugar repetido em outra parte do Word (ex.: seção 10 e apêndice): recebe as mesmas fotos
            const a = semNum(ja.tit),
              b = semNum(sl.tit);
            if (a && b && (a.includes(b) || b.includes(a))) {
              alias[sl.k] = nk;
              dup.add(sl);
            }
          }
        }
        info.slots = info.slots.filter((sl) => !dup.has(sl));
        return { ...doc, info, alias };
      };
      // fotos já tiradas no lugar antigo ("Outras") passam para o lugar reconhecido
      function sdMigraAlias(e, b) {
        const al = (b && b.alias) || {};
        for (const [velho, novo] of Object.entries(al)) {
          if (e.fotos[velho]) {
            e.fotos[novo] = (e.fotos[novo] || []).concat(e.fotos[velho]);
            delete e.fotos[velho];
          }
          if (e.leg[velho] && !e.leg[novo]) e.leg[novo] = e.leg[velho];
          delete e.leg[velho];
        }
        return e;
      }

      /* ---- fotos: ficam na memória enquanto o ensaio está aberto; no banco, uma foto por documento ---- */
      const sdFotoMem = new Map(), // id  { url, bytes }
        sdFotoPend = new Map();
      function sdPoeFoto(id, bytes) {
        sdFotoMem.set(id, { url: URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" })), bytes });
        return sdFotoMem.get(id);
      }
      function sdCarregaFoto(id) {
        if (sdFotoMem.has(id)) return Promise.resolve(sdFotoMem.get(id));
        if (!sdFotoPend.has(id))
          sdFotoPend.set(
            id,
            DB.get(SDGRANDE, id)
              .then((d) => {
                if (!d || !d.b64) throw new Error("foto não encontrada");
                return sdPoeFoto(id, deB64(d.b64));
              })
              .finally(() => sdFotoPend.delete(id)),
          );
        return sdFotoPend.get(id);
      }
      // ao trocar de ensaio, solta da memória as fotos do ensaio anterior
      function sdLimpaFotos(id) {
        for (const [k, m] of sdFotoMem)
          if (!k.startsWith("f_" + id + "_")) {
            URL.revokeObjectURL(m.url);
            sdFotoMem.delete(k);
          }
      }
      const sdThumb = (f) => {
        const m = sdFotoMem.get(f.id);
        return m ? `<img src="${esc(m.url)}" alt="">` : `<span class="sdph" data-fid="${esc(f.id)}">carregando…</span>`;
      };
      // busca só as fotos das seções que estão abertas
      function sdCarregaVisiveis() {
        document.querySelectorAll('.painel details[open] [data-fid]').forEach((el) => {
          const id = el.dataset.fid;
          sdCarregaFoto(id)
            .then((m) => document.querySelectorAll("[data-fid]").forEach((x) => x.dataset.fid === id && (x.outerHTML = `<img src="${esc(m.url)}" alt="">`)))
            .catch(() => (el.textContent = "sem foto"));
        });
      }
      // reduz a foto (lado maior de 1200 px, JPEG) para caber no banco e não pesar no Word
      function sdReduz(file) {
        return new Promise((ok, no) => {
          const url = URL.createObjectURL(file),
            im = new Image();
          im.onload = async () => {
            try {
              const k = Math.min(1, 1200 / Math.max(im.width, im.height)),
                w = Math.max(1, Math.round(im.width * k)),
                h = Math.max(1, Math.round(im.height * k));
              const c = document.createElement("canvas");
              c.width = w;
              c.height = h;
              const g = c.getContext("2d");
              g.fillStyle = "#fff";
              g.fillRect(0, 0, w, h);
              g.drawImage(im, 0, 0, w, h);
              URL.revokeObjectURL(url);
              let bytes = null;
              for (const q of [0.72, 0.62, 0.52, 0.42, 0.32]) {
                const b = await new Promise((r) => c.toBlob(r, "image/jpeg", q));
                bytes = new Uint8Array(await b.arrayBuffer());
                if (bytes.length <= 380000) break; // ~380 KB: cabe com folga no limite de 1 MB do banco e pesa menos nas leituras
              }
              ok({ bytes, w, h });
            } catch (e) {
              no(e);
            }
          };
          im.onerror = () => {
            URL.revokeObjectURL(url);
            no(new Error("imagem inválida"));
          };
          im.src = url;
        });
      }
      async function sdFotoAdd(k, arquivos, galeria, dev) {
        const e = S.sd;
        if (!e || !arquivos.length) return;
        if (!sdEditavel()) return toast("Este simulado está encerrado: a foto não foi guardada. Reabra o simulado e escolha a foto pela Galeria.");
        const dono = dev && dev.cod !== undefined ? dev.cod : sdDonoFoto(e, k, dev);
        let falhas = 0;
        for (const f of arquivos) {
          try {
            const r = await sdReduz(f),
              id = "f_" + e.id + "_" + uid();
            if (S.sd !== e) return; // saiu do ensaio no meio do caminho
            sdPoeFoto(id, r.bytes);
            (e.fotos[k] = e.fotos[k] || []).push({ id, w: r.w, h: r.h, med: sdMedPadrao(k), dev: sdPosDono(e, k, dono), hora: (S.sdHora && S.sdHora[k]) || (galeria && f.lastModified ? horaDe(new Date(f.lastModified)) : horaAgora()) });
            gravar(SDGRANDE, id, { id, tipo: "foto", ensaioId: e.id, clienteId: e.clienteId, equipeId: e.equipeId || "", b64: paraB64(r.bytes), criadoEm: Date.now() });
            afterChange("sd"); // uma a uma: se o app fechar no meio, as que já entraram estão na lista
          } catch (err) {
            console.error(err);
            falhas++;
          }
        }
        afterChange("sd");
        render();
        if (falhas) toast(`Não consegui ler ${falhas} foto(s).`);
      }

      async function sdModelo(b) {
        if (sdTplMem && sdTplMem.ver === b.ver) return sdTplMem.bytes;
        const ps = await Promise.all(Array.from({ length: b.partes || 0 }, (_, i) => DB.get(SDGRANDE, `b_${b.clienteId}_${b.ver}_${i}`)));
        if (!ps.length || ps.some((p) => !p || !p.b64)) throw new Error("o modelo do relatório não foi encontrado. Envie o relatório-base de novo");
        const bytes = deB64(ps.map((p) => p.b64).join(""));
        sdTplMem = { ver: b.ver, bytes };
        return bytes;
      }
      const sdLinhaMed = (r) =>
        r.every((x) => /^-*$/.test(String(x || ""))) && r.some((x) => /-/.test(String(x || ""))) ? r.map((x) => x || "-") : [r[0] || "OK", r[1] || "Trouble", "", ""];
      function sdDadosWord(e, b, bytesDe) {
        const I = b.info,
          D = bd(e.data);
        const comData = (rows) => (rows || []).map((r) => [r[0] ? `${D} – ${r[0]}h` : D, ...r.slice(1)]);
        const fotos = {},
          legendas = {},
          pares = {};
        for (const s of [...sdSlotsTodos(I), ...(sdTemNctx(I) ? [{ k: "nctx", tit: "" }] : []), ...(I.padrao ? [{ k: "intx", tit: "" }] : [])]) {
          const l0 = (e.fotos[s.k] || []).filter((f) => bytesDe[f.id]);
          // fotos ligadas a um dispositivo pontual: saem 2 por linha, cada uma com a legenda do dispositivo
          const devs = sdDevs(e, s.k),
            dv = (f) => (devs && f.dev !== "" && f.dev != null ? devs[+f.dev] : null),
            ligada = (f) => !!dv(f) || (!devs && String(f.desc || "").trim() !== "");
          const ordM = (f) => (sdMedDe(s.k, f) === "corrente" ? 1 : 0);
          const lig = l0.filter(ligada).sort((a, b) => (devs ? +a.dev - +b.dev : 0) || ordM(a) - ordM(b));
          const nomeLeg = (f) => {
            const d = dv(f);
            if (!d) return String(f.desc || "").trim();
            if (SD_FOTO_EV[s.k]) {
              // módulo que caiu no lugar de catracas/elevador mas não é catraca/elevador: legenda "Módulo"
              let tt = SD_DEV_TIT[s.k] || "Dispositivo";
              if (s.k === "catracas" || s.k === "elev") {
                const lin = ((e.ev.mod || [])[+f.dev] || []).join(" ").toUpperCase();
                if (!(s.k === "catracas" ? /CATRACA/ : /ELEV/).test(lin)) tt = "Módulo";
              }
              return `${tt} – ${d.nome || "item " + (+f.dev + 1)}`;
            }
            const m = sdMedDe(s.k, f);
            return (m ? (m === "corrente" ? "Corrente" : "Tensão") + " – " : "") + d.nome;
          };
          if (lig.length)
            pares[s.k] = lig.map((f) => ({
              bytes: bytesDe[f.id],
              w: f.w,
              h: f.h,
              dev: f.dev,
              // documento padrão: legenda enxuta "TAG, data, hora"
              leg: I.padrao ? `${sdTagFoto(e, s.k, f)}, ${D}${f.hora ? ", " + f.hora + "h" : ""}` : `${nomeLeg(f)}, ${D}${f.hora ? " – " + f.hora + "h" : ""}`,
            }));
          const l = l0.filter((f) => !ligada(f));
          const desc0 = String(e.leg[s.k] || s.tit || "").trim();
          // fotos separadas por medição (tensão / corrente): cada grupo vira uma figura com a sua legenda
          const ordem = [];
          for (const f of l) {
            const m = sdMedDe(s.k, f);
            if (!ordem.includes(m)) ordem.push(m);
          }
          const grupos = ordem.map((m) => l.filter((f) => sdMedDe(s.k, f) === m));
          const misto = ordem.length > 1;
          (grupos.length ? grupos : [[]]).forEach((g, gi) => {
            const k = gi ? `${s.k}__${gi}` : s.k;
            fotos[k] = g.map((f) => ({ bytes: bytesDe[f.id], w: f.w, h: f.h }));
            const horas = [...new Set(g.map((f) => f.hora).filter(Boolean))].map((x) => x + "h");
            const desc = misto || ordem[0] === "corrente" ? sdLegMed(desc0, ordem[gi]) : desc0;
            legendas[k] = I.padrao
              ? desc + (desc ? ", " : "") + D + (horas.length ? ", " + horas.join(" e ") : "")
              : desc + (!desc ? "" : /[.:]$/.test(desc) ? " " : ", ") + D + (horas.length ? " – " + horas.join(" e ") : "");
          });
        }
        return {
          data: e.data,
          horaIni: e.horaIni,
          horaFim: e.horaFim,
          ref: e.mp,
          exec: e.exec,
          resp: e.resp,
          respCliente: e.respCliente,
          modelo: { dataAnt: I.dataAnt, dataAtual: I.dataAtual, exec: I.exec, resp: I.resp },
          marca: I.marca,
          ant: e.ant,
          med: e.med,
          chk: e.chk,
          ev: { ...e.ev, acion: comData(e.ev.acion), det: comData(e.ev.det), mod: comData(e.ev.mod), press: comData(e.ev.press), nc: comData(e.ev.nc) },
          fotos,
          legendas,
          pares,
          alias: (b && b.alias) || {},
          padrao: !!I.padrao,
          lab: e.lab || null,
          cli: e.cli || {},
          assin: (S.assin || []).filter((a) => a.img).map((a) => ({ nome: a.nome, w: a.w, h: a.h, bytes: deB64(String(a.img).split(",")[1] || "") })),
        };
      }
      /* ---- tela: ensaio ---- */
      // colunas de cada lista: [posição na linha da tabela do Word, rótulo, largura (de 6), tipo]
      const SD_EVT = [
        [0, "Hora", 2, "time"],
        [2, "Painel", 1, "num"],
        [3, "Laço", 1, "num"],
        [4, "Endereço", 2, "num"],
        [5, "Identificação / TAG", 4, "tag"],
        [6, "Local", 2],
      ];
      const SD_COLS = {
        acion: SD_EVT,
        det: SD_EVT,
        mod: [...SD_EVT, [1, "Tipo", 6, "dlSdMod"]],
        press: [...SD_EVT, [1, "Acionador (o que disparou)", 6]],
        nc: [[0, "Hora", 2, "time"], [1, "Tipo", 4], ...SD_EVT.slice(1)],
        aviso: [
          [5, "Hora", 2, "time", "avisoHoraLinha"],
          [1, "Identificação / TAG", 4],
          [4, "Local", 2],
          [0, "Circuito", 2],
          [2, "Estado", 2, "dlSdSat"],
          [3, "Tipo de alerta", 2],
        ],
        rep: [
          [0, "Modelo", 3],
          [1, "Identificação / TAG", 3],
          [2, "Estado", 2, "dlSdSat"],
          [3, "Tipo", 2],
          [4, "Local", 2],
        ],
        ac: [
          [0, "Local", 3],
          [1, "Causa / motivo", 3],
          [2, "Identificação / TAG", 3],
          [3, "Zona / laço / circuito", 3],
          [4, "Apresenta falha / trouble?", 6],
        ],
        nctx: [
          [0, "Título (sai em negrito)", 6],
          [1, "Descrição", 6, "area"],
        ],
        inter: [
          [0, "Interface / sistema", 3],
          [3, "Local", 3],
          [1, "Causa / motivo", 6],
          [2, "Descrição", 6],
          [4, "Responsabilidade", 6],
          [5, "Ação", 6],
        ],
      };
      const SD_NOVA = {
        acion: () => [horaAgora(), "ALARME", "", "", "", "", ""],
        det: () => [horaAgora(), "ALARME", "", "", "", "", ""],
        mod: () => [horaAgora(), "MODULO COMANDO", "", "", "", "", ""],
        press: () => [horaAgora(), "", "", "", "", "", ""],
        nc: () => [horaAgora(), "", "", "", "", "", ""],
        aviso: () => ["Sirene", "", "Satisfatório", "Audiovisual", "", ...(S.sdB && S.sdB.info && S.sdB.info.avisoHoraLinha ? [horaAgora()] : [])],
        rep: () => ["", "", "Satisfatório", "Ativo", ""],
        ac: () => ["", "", "", "", ""],
        inter: () => ["", "", "", "", "", ""],
        nctx: () => ["", "", uid()],
      };
      const SD_FOTO = { alim: "centrais", lacos: "laços", sirenes: "laço das sirenes", acion: "acionadores", det: "detectores", aviso: "avisadores", modulos: "módulos", catracas: "catracas", elev: "elevadores", repet: "repetidora", press: "pressurização" };
      // fotos ligadas a um dispositivo pontual: lugar da foto -> lista de eventos de onde vem o dispositivo
      const SD_FOTO_EV = { acion: "acion", det: "det", aviso: "aviso", catracas: "mod", elev: "mod", modulos: "mod", repet: "rep", press: "press", nctx: "nctx", intx: "intx" };
      const SD_DEV_TIT = { acion: "Acionador manual", det: "Detector", aviso: "Avisador", catracas: "Catraca", elev: "Elevador", modulos: "Módulo", repet: "Repetidora", press: "Pressurização", nctx: "Não conformidade", intx: "Interface" };
      function sdDevNome(evk, r) {
        if (!r) return "";
        if (evk === "nctx" || evk === "intx") return (String(r[0] || "").trim() || String(r[1] || "").split("\n")[0].trim()).slice(0, 90).replace(/[.;,\s]+$/, "");
        if (evk === "aviso") return [String(r[1] || "").trim(), String(r[4] || "").trim()].filter(Boolean).join(" – ") || String(r[0] || "").trim();
        const tag = String((evk === "rep" ? r[1] : r[5]) || "").trim(),
          loc = String((evk === "rep" ? r[4] : r[6]) || "").trim(),
          end = evk === "rep" ? "" : String(r[4] || "").trim();
        return [tag || (end ? "End. " + end : ""), loc].filter(Boolean).join(" – ");
      }
      const SD_MED_TIT = { alim: "Central", lacos: "Laço", sirenes: "Circuito de sirenes" };
      // lista de "dispositivos" de um lugar de foto: pontuais (eventos) ou linhas de medição; null = lugar sem dispositivos
      function sdDevs(e, k) {
        const evk = SD_FOTO_EV[k];
        if (evk) return (e.ev[evk] || []).map((r) => ({ nome: sdDevNome(evk, r), pre: evk !== "rep" && evk !== "nctx" && evk !== "intx" && evk !== "aviso" ? r[0] || "" : "" }));
        if (["alim", "lacos", "sirenes"].includes(k)) {
          const rot = sdRot(e, k);
          return (e.med[k] || []).map((_, i) => ({ nome: rot[i] || "Linha " + (i + 1), pre: "" }));
        }
        return null;
      }
      // em que lugar de foto cai a foto tirada a partir de uma linha de eventos
      function sdSlotDoEv(evk, r, i) {
        const tem = (x) => S.sdB && (sdSlotsTodos(S.sdB.info).some((y) => y.k === x) || (x === "nctx" && sdTemNctx(S.sdB.info)) || (x === "intx" && S.sdB.info.padrao));
        const op = Object.keys(SD_FOTO_EV).filter((x) => SD_FOTO_EV[x] === evk && tem(x));
        if (op.length < 2) return op[0] || "";
        // a linha já tem foto num dos lugares: continua nele (não "some" foto já tirada)
        if (i != null) {
          const ja = op.find((x) => ((S.sd && S.sd.fotos[x]) || []).some((f) => String(f.dev ?? "") === String(i)));
          if (ja) return ja;
        }
        const t = (r || []).join(" ").toUpperCase();
        if (/CATRACA/.test(t) && op.includes("catracas")) return "catracas";
        if (/ELEV/.test(t) && op.includes("elev")) return "elev";
        return op[0];
      }
      const SD_SEG = { dlSdEst: ["OK", "Falha", "-"], dlSdSup: ["Trouble", "Normal", "-"], dlSdSat: ["Satisfatório", "Insatisfatório"] };
      const sdIn = (p, l, w, tipo, dica) => {
        if (SD_SEG[tipo]) {
          const v = String(val(p) || "").toLowerCase();
          const cl = (o) => (o.toLowerCase() === v ? " on" + (tipo === "dlSdSup" ? "" : /^(falha|insatisf)/i.test(o) ? " bad" : " good") : "");
          return `<div class="sg"><label>${l}</label><div class="seg">${SD_SEG[tipo].map((o) => `<button type="button" class="${cl(o).trim()}" data-a="sdSeg" data-sp="${p}" data-sv="${esc(o)}">${o === "-" ? "—" : esc(o)}</button>`).join("")}</div></div>`;
        }
        if (tipo === "area") return `<div class="s${w || 6}"><label>${l}</label><textarea ${at(p)} rows="3">${esc(val(p))}</textarea></div>`;
        const a =
          tipo === "time"
            ? 'type="time"'
            : tipo === "num"
              ? 'type="text" inputmode="numeric"'
              : tipo === "dec"
                ? 'type="text" inputmode="decimal"'
                : tipo === "tag"
                  ? 'type="text" list="dlSdTag" data-sdtag autocapitalize="characters" autocomplete="off"'
                  : tipo
                    ? `type="text" list="${tipo}"`
                    : 'type="text"';
        return `<div class="s${w || 6}"><label>${l}</label><input ${a} ${at(p)} value="${esc(val(p))}"${dica ? ` placeholder="${dica}"` : ""}></div>`;
      };
      const sdTraco = (r) => r.every((x) => /^-*$/.test(String(x || ""))) && r.some((x) => /-/.test(String(x || "")));
      // dispositivos conhecidos (do relatório-base e dos ensaios já feitos): ao escolher a TAG, o resto da linha se completa
      function sdDic() {
        const m = new Map(),
          e = S.sd;
        const poe = (r) => {
          const t = String((r && r[5]) || "")
            .trim()
            .toUpperCase();
          if (t && !m.has(t) && [2, 3, 4, 6].some((j) => String(r[j] || "").trim())) m.set(t, r);
        };
        if (sdHist.cli === e.clienteId) sdHist.rows.forEach(poe);
        const V = (S.sdB && S.sdB.info.val) || {};
        for (const k of ["acion", "det", "mod", "nc"]) (V[k] || []).forEach(poe);
        return m;
      }
      function sdTagAuto(el) {
        const m = /^sd\.ev\.(\w+)\.(\d+)\.5$/.exec(el.dataset.p || "");
        if (!m || !sdEditavel()) return;
        const r = S.sd.ev[m[1]][+m[2]],
          d = sdDic().get(
            String(el.value || "")
              .trim()
              .toUpperCase(),
          );
        if (!r || !d) return;
        let mudou = false;
        for (const j of [2, 3, 4, 6])
          if (!String(r[j] || "").trim() && d[j]) {
            r[j] = d[j];
            mudou = true;
            const x = document.querySelector(`[data-p="sd.ev.${m[1]}.${m[2]}.${j}"]`);
            if (x) x.value = d[j];
          }
        if (mudou) afterChange("sd");
      }
      // resumo de cada seção (aparece à direita do título): [classe, texto]
      // não conformidades: dispositivos, apontamentos em texto, interfaces da tabela e interfaces em texto (menu e seção usam esta mesma conta)
      const sdTotalNc = (e) => ["nc", "nctx", "inter", "intx"].reduce((n, k) => n + ((e.ev || {})[k] || []).length, 0);
      function sdResumo(k) {
        const e = S.sd;
        const nf = (...ks) => ks.reduce((n, x) => n + (e.fotos[x] || []).length, 0);
        const tem = (...ks) => ks.some((x) => S.sdB && sdSlotsTodos(S.sdB.info).some((y) => y.k === x));
        const ft = (...ks) => {
          const n = nf(...ks);
          return n ? `${n} foto${n > 1 ? "s" : ""}` : tem(...ks) ? "sem foto" : "";
        };
        const junta = (...a) => a.filter(Boolean).join(" · ");
        const R = (c, t) => [c || (/sem foto/.test(t) ? "warn" : ""), t];
        if (k === "cab") return ["", bd(e.data)];
        if (k === "docp") return [e.ant.data ? "" : "warn", e.ant.data ? "anterior " + bd(e.ant.data) : "sem data do anterior"];
        if (k === "alim" || k === "lacos" || k === "sirenes") {
          const rs = e.med[k].filter((r) => !sdTraco(r)),
            ok = rs.filter((r) => String(r[k === "alim" ? 1 : 2] || "").trim()).length;
          return R(rs.length && ok === rs.length && nf(k) ? "ok" : "", junta(`${ok}/${rs.length}`, ft(k)));
        }
        if (k === "mod") return R("", junta(String(e.ev.mod.length), ft("catracas", "elev", "modulos")));
        if (k === "rep") return R("", junta(String(e.ev.rep.length), ft("repet")));
        if (k === "press") return R(nf("press") ? "ok" : "", e.padrao && !(e.ev.press || []).length && !nf("press") ? "" : junta(e.padrao ? String((e.ev.press || []).length) : "", ft("press") || "sem foto"));
        if (k === "nc") {
          const n = sdTotalNc(e);
          return [n ? "red" : "", String(n)];
        }
        if (k === "outras") return R("", ft(...Object.keys(e.fotos).filter((x) => /^x\d+$/.test(x))) || "sem foto");
        if (k === "chk") return ["", ""];
        return R("", junta(String((e.ev[k] || []).length), ft(k)));
      }
      function sdChips() {
        if (S.view === "home" || !S.sd) return;
        document.querySelectorAll("[data-sdchip]").forEach((el) => {
          const [c, t] = sdResumo(el.dataset.sdchip);
          el.textContent = t;
          el.className = "chip " + c;
          el.style.display = t ? "" : "none";
        });
      }
      const sdSec = (k, tit, corpo) => {
        const [c, t] = sdResumo(k);
        return `<div class="card"><details class="eq" data-k="sd:${k}"${S.ab["sd:" + k] ? " open" : ""}><summary class="sp"><b class="rd">${tit}</b><span class="chip ${c}" data-sdchip="${k}"${t ? "" : ' style="display:none"'}>${esc(t)}</span>${k === "chk" && sdVistoMap()["sd:chk"] ? '<span class="vis" title="Já aberto">&#10004;</span>' : ""}</summary><div style="margin-top:8px">${corpo}</div></details></div>`;
      };
      const SD_MEDK = ["alim", "lacos", "sirenes"];
      // lugares de foto do documento + os das medições (fontes/baterias, laços, sirenes), que existem sempre:
      // se o relatório anterior não tinha foto da medição, a foto nova entra logo abaixo da tabela da medição
      const SD_MED_LEG = { alim: "Medição de tensão e corrente – fonte primária e baterias", lacos: "Medição de tensão e corrente dos laços", sirenes: "Medição de tensão e corrente dos circuitos de sirenes" };
      // grupos de não conformidade (apontamentos): existem quando o Word tem a tabela de NC ou apontamentos em texto
      const sdTemNctx = (I) => !!(I && I.tem && (I.tem.nctx || I.tem.nc));
      const SD_NC_GRUPOS = ["Acionadores manuais", "Detectores de fumaça", "Sirenes / avisadores", "Módulos"];
      const SD_PONTK = [["acion", "acion"], ["det", "det"], ["aviso", "aviso"], ["modulos", "mod"]];
      const SD_PONT_LEG = { acion: "Acionadores manuais", det: "Detectores", aviso: "Avisadores", modulos: "Módulos" };
      // nome de cada linha de medição: do documento lido ou digitado no simulado (documento padrão)
      function sdRot(e, k) {
        if (e && e.lab) return (e.lab[k] || []).map((r) => String((k === "alim" ? r[0] : r[1] || r[0]) || "").trim());
        return (S.sdB && S.sdB.info.rot[k]) || [];
      }
      // TAG de um dispositivo para a legenda da foto (padrão: "TAG, data, hora")
      function sdTagFoto(e, k, f) {
        const evk = SD_FOTO_EV[k],
          dev = f.dev;
        if (evk === "nctx" || evk === "intx") return String(f.desc || "").trim() || sdDevNome(evk, (e.ev[evk] || [])[+dev]);
        if (evk) {
          const r = (e.ev[evk] || [])[+dev];
          if (!r) return String(f.desc || "").trim();
          const t = ["acion", "det", "mod", "press"].includes(evk) ? r[5] : evk === "aviso" || evk === "rep" ? r[1] : "";
          return String(t || "").trim() || sdDevNome(evk, r);
        }
        if (SD_MEDK.includes(k)) return sdRot(e, k)[+dev] || "item " + (+dev + 1);
        return String(f.desc || "").trim();
      }
      // fotos de amostra (opcionais) dos tópicos de ensaio do capítulo 10 do documento padrão
      const SD_AMOSTRA = [
        ["am_acion", "Amostra do ensaio dos acionadores manuais", /^ENSAIO\W+ACIONADORES/],
        ["am_det", "Amostra do ensaio dos detectores", /^ENSAIO\W+DETECTORES/],
        ["am_aviso", "Amostra do ensaio dos avisadores", /^ENSAIO\W+AVISADORES/],
        ["am_mod", "Amostra do ensaio dos módulos", /^ENSAIO\W+MODULOS/],
        ["am_rep", "Amostra do ensaio do(s) repetidor(es)", /^ENSAIO\W+REPETIDOR/],
        ["am_press", "Amostra do ensaio de integração à pressurização", /^ENSAIO\W+INTEGRACAO AO FLUXO DE PRESSURIZACAO/],
      ];
      function sdSlotsTodos(I) {
        I = I || (S.sdB && S.sdB.info) || { slots: [], tem: {} };
        const l = [...(I.slots || [])];
        SD_MEDK.forEach((k) => {
          if (!l.some((s) => s.k === k) && I.tem && I.tem[k]) l.push({ k, tit: SD_MED_LEG[k], auto: 1 });
        });
        // pontuais (acionadores, detectores, avisadores, módulos): foto sempre disponível em cada dispositivo;
        // se o relatório anterior não tinha foto, as fotos novas entram logo abaixo da tabela do apêndice
        SD_PONTK.forEach(([k, tb]) => {
          if (I.tem && I.tem[tb] && !l.some((s) => SD_FOTO_EV[s.k] === tb)) l.push({ k, tit: SD_PONT_LEG[k], auto: 1 });
        });
        if (I.padrao) {
          if (I.tem.rep && !l.some((s) => s.k === "repet")) l.push({ k: "repet", tit: "Repetidores", auto: 1 });
          if (!l.some((s) => s.k === "press")) l.push({ k: "press", tit: "Pressurização", auto: 1 });
          SD_AMOSTRA.forEach(([k, tit]) => l.push({ k, tit, auto: 1, amostra: 1 }));
        }
        return l;
      }
      const sdBuscaBox = (k, n) =>
        n >= 6
          ? `<div class="sdbar"><input class="sdbusca" data-sdbusca="${k}" value="${esc((S.sdBusca || {})[k] || "")}" placeholder="Buscar por TAG ou local…" autocomplete="off">${SD_MEDK.includes(k) ? `<button type="button" class="b o s${(S.sdSoPend || {})[k] ? " on" : ""}" data-a="sdSoPend" data-k="${k}">Só pendentes</button>` : ""}</div>`
          : "";
      function sdMedRows(k) {
        const e = S.sd,
          rot = sdRot(e, k),
          q = String((S.sdBusca || {})[k] || "").trim().toLowerCase(),
          so = !!(S.sdSoPend || {})[k];
        if (e.lab) return sdMedRowsPadrao(k);
        const html = e.med[k]
          .map((r, i) => {
            const a = e.ant[k][i] || [],
              p = `sd.med.${k}.${i}`,
              al = k === "alim";
            const pend = !sdTraco(r) && !String(r[al ? 1 : 2] || "").trim();
            if (so && !pend) return "";
            if (q && !(String(rot[i] || "") + " " + r.join(" ")).toLowerCase().includes(q)) return "";
            return `<div class="eq sdl${pend ? " sdpend" : ""}"><div class="t"><b>${esc(rot[i] || "Linha " + (i + 1))}</b><span class="sm">anterior: ${esc(a[al ? 1 : 2] || "—")} V · ${esc(a[al ? 2 : 3] || "—")} A</span></div><div class="sdg">${
              al
                ? sdIn(p + ".1", "Tensão (V)", 2, "dec", "V") + sdIn(p + ".2", "Corrente (A)", 2, "dec", "A") + sdIn(p + ".0", "Estado", 2, "dlSdEst")
                : sdIn(p + ".2", "Tensão", "q", "dec", "V") + sdIn(p + ".3", "Corrente", "q", "dec", "A") + sdIn(p + ".0", "Estado", 1, "dlSdEst") + sdIn(p + ".1", "Supervisão", 2, "dlSdSup")
            }</div>${sdDevFotosSlot(k, i)}</div>`;
          })
          .join("");
        return html || '<p class="sm">Nada para mostrar com este filtro.</p>';
      }
      // documento padrão: cada linha tem o nome do dispositivo/circuito e os valores do ensaio anterior editáveis
      function sdMedRowsPadrao(k) {
        const e = S.sd,
          ed = sdEditavel(),
          al = k === "alim";
        const LB = al
          ? [[0, "Dispositivo", 2], [1, "Modelo", 2], [2, "Data de substituição", 1], [3, "Linha estável?", 1]]
          : [[0, "Circuito / laço", 2], [1, "Identificação", 4]];
        const AN = al
          ? [[0, "Estado", 2, "dlSdEst"], [1, "Tensão (V)", 2, "dec"], [2, "Corrente (A)", 2, "dec"]]
          : [[0, "Estado", 1, "dlSdEst"], [1, "Supervisão", 2, "dlSdSup"], [2, "Tensão (V)", 1, "dec"], [3, "Corrente (A)", 2, "dec"]];
        const html = (e.lab[k] || [])
          .map((_, i) => {
            const nome = sdRot(e, k)[i] || "Linha " + (i + 1);
            return `<div class="eq sdl"><div class="t"><b>${esc(nome)}</b></div>
    <div class="sdg">${LB.map(([j, l, w]) => sdIn(`sd.lab.${k}.${i}.${j}`, l, w)).join("")}</div>
    <p class="sm" style="margin:6px 0 2px">Ensaio anterior</p><div class="sdg">${AN.map(([j, l, w, tp]) => sdIn(`sd.ant.${k}.${i}.${j}`, l, w, tp)).join("")}</div>
    <p class="sm" style="margin:6px 0 2px">Ensaio atual</p><div class="sdg">${
              al
                ? sdIn(`sd.med.${k}.${i}.1`, "Tensão (V)", 2, "dec", "V") + sdIn(`sd.med.${k}.${i}.2`, "Corrente (A)", 2, "dec", "A") + sdIn(`sd.med.${k}.${i}.0`, "Estado", 2, "dlSdEst")
                : sdIn(`sd.med.${k}.${i}.2`, "Tensão", "q", "dec", "V") + sdIn(`sd.med.${k}.${i}.3`, "Corrente", "q", "dec", "A") + sdIn(`sd.med.${k}.${i}.0`, "Estado", 1, "dlSdEst") + sdIn(`sd.med.${k}.${i}.1`, "Supervisão", 2, "dlSdSup")
            }</div>${sdDevFotosSlot(k, i)}${ed ? `<button class="b o s" data-a="sdMedRm" data-k="${k}" data-i="${i}">remover linha</button>` : ""}</div>`;
          })
          .join("");
        return (html || '<p class="sm">Nenhuma linha. Adicione cada fonte/bateria, laço ou circuito medido.</p>') + (ed ? `<button class="b o s" data-a="sdMedAdd" data-k="${k}">+ linha</button>` : "");
      }
      function sdMed(k) {
        return sdBuscaBox(k, S.sd.med[k].length) + `<div id="sdl_${k}">${sdMedRows(k)}</div>`;
      }
      // colunas da lista; algumas só existem quando o Word do cliente tem aquela coluna (ex.: hora de cada sirene)
      const sdCols = (k) => SD_COLS[k].filter((c) => !c[4] || (S.sdB && S.sdB.info && S.sdB.info[c[4]]));
      function sdListaRows(k) {
        const l = S.sd.ev[k],
          q = String((S.sdBusca || {})[k] || "").trim().toLowerCase();
        return l
          .map((r, i) =>
            q && !r.join(" ").toLowerCase().includes(q)
              ? ""
              : `<div class="eq sdl"><div class="sdg">${sdCols(k).map(([j, t, w, tp]) => sdIn(`sd.ev.${k}.${i}.${j}`, t, w, tp)).join("")}</div>${sdDevFotos(k, i, r)}<button class="b o s" data-a="sdRm" data-k="${k}" data-i="${i}">remover</button></div>`,
          )
          .join("");
      }
      // fotos do próprio dispositivo (pontuais): tirar / galeria direto na linha, já ligadas a ele
      function sdDevFotos(k, i, r) {
        const sk = sdSlotDoEv(k, r, i);
        return sk ? sdDevFotosSlot(sk, i) : "";
      }
      function sdDevFotosSlot(sk, i) {
        if (!S.sdB || !(sdSlotsTodos(S.sdB.info).some((y) => y.k === sk) || (sk === "nctx" && sdTemNctx(S.sdB.info)) || (sk === "intx" && S.sdB.info.padrao))) return "";
        const todas = S.sd.fotos[sk] || [],
          fs = todas.filter((f) => String(f.dev ?? "") === String(i));
        // cada foto com o botão × para apagar (só esta foto)
        const del = (f) => (sdEditavel() ? `<button class="b o s" data-a="sdFotoDel" data-k="${esc(sk)}" data-i="${todas.indexOf(f)}" title="Apagar esta foto">×</button>` : "");
        return `<div class="sddev"><span class="sm">${fs.length ? `<span class="chip ok">${fs.length} foto${fs.length > 1 ? "s" : ""}</span>` : '<span class="chip warn">sem foto</span>'}</span>${fs.map((f) => `<span class="sdf1">${sdThumb(f)}${del(f)}</span>`).join("")}<label class="b s sdcam">Tirar foto<input type="file" accept="image/*" capture="environment" data-sdfoto="${esc(sk)}" data-sddev="${i}" hidden></label><label class="b o s sdcam">Galeria<input type="file" accept="image/*" multiple data-sdfoto="${esc(sk)}" data-sddev="${i}" data-gal hidden></label></div>`;
      }
      // não conformidades do SDAI por grupo: cada grupo = título + descrição + tabela dos dispositivos + fotos
      function sdNcBlocos(comTabela) {
        const e = S.sd,
          ed = sdEditavel(),
          G = e.ev.nctx;
        G.forEach((it) => !it[2] && (it[2] = uid()));
        const ids = new Set(G.map((it) => it[2]));
        const selG = (i) =>
          `<div class="s6"><label>Grupo</label><select ${at(`sd.ev.nc.${i}.8`, true)}><option value="">— sem grupo (tabela geral) —</option>${G.map(
            (it, j) => `<option value="${esc(it[2])}"${it[2] === e.ev.nc[i][8] ? " selected" : ""}>${esc(String(it[0] || "").trim() || "Grupo " + (j + 1))}</option>`,
          ).join("")}</select></div>`;
        const linha = (r, i) =>
          `<div class="eq sdl"><div class="sdg">${sdCols("nc").map(([j, t, w, tp]) => sdIn(`sd.ev.nc.${i}.${j}`, t, w, tp)).join("")}${selG(i)}</div>${ed ? `<button class="b o s" data-a="sdRm" data-k="nc" data-i="${i}">remover</button>` : ""}</div>`;
        const blocos = G.map((it, gi) => {
          const meus = comTabela ? e.ev.nc.map((r, i) => [r, i]).filter(([r]) => r[8] === it[2]) : [];
          return `<div class="eq sdgrupo"><div class="sdg">${sdIn(`sd.ev.nctx.${gi}.0`, "Título do grupo (sai em negrito)", 6)}${sdIn(`sd.ev.nctx.${gi}.1`, S.sdB && S.sdB.info.padrao ? "Observação" : "Descrição", 6, "area")}</div>${
            comTabela
              ? `<p class="sm" style="margin:8px 0 4px"><b>Dispositivos deste grupo</b> (saem na tabela do grupo)</p>${meus.map(([r, i]) => linha(r, i)).join("") || '<p class="sm">Nenhum dispositivo — o grupo sai só com o texto e as fotos.</p>'}${ed ? `<button class="b o s" data-a="sdAdd" data-k="nc" data-g="${esc(it[2])}">+ dispositivo neste grupo</button>` : ""}`
              : ""
          }<p class="sm" style="margin:10px 0 4px"><b>Fotos do grupo</b> (saem logo abaixo da tabela)</p>${sdDevFotosSlot("nctx", gi)}${ed ? `<button class="b o s" data-a="sdRm" data-k="nctx" data-i="${esc(gi)}" style="margin-top:6px">remover grupo</button>` : ""}</div>`;
        });
        const soltas = comTabela ? e.ev.nc.map((r, i) => [r, i]).filter(([r]) => !r[8] || !ids.has(r[8])) : [];
        return (
          (S.sdB && S.sdB.info.padrao
            ? '<p><b>No SDAI</b></p><p class="sm">No Word: uma tabela geral com todos os dispositivos (em sequência por grupo) e, abaixo dela, cada grupo com o título em negrito, a observação e as fotos (opcionais).</p>'
            : '<p><b>No SDAI</b></p><p class="sm">Cada grupo sai no Word assim: título em negrito e a descrição, a tabela com os dispositivos do grupo e, logo abaixo, as fotos.</p>') +
          (blocos.join("") || '<p class="sm">Nenhum grupo ainda.</p>') +
          (ed ? `<div class="sdgadd">${SD_NC_GRUPOS.map((t) => `<button class="b o s" data-a="sdNcG" data-t="${esc(t)}">+ ${esc(t)}</button>`).join("")}<button class="b o s" data-a="sdNcG" data-t="">+ outro grupo</button></div>` : "") +
          (comTabela && (soltas.length || !G.length)
            ? `<p style="margin-top:14px"><b>Sem grupo</b> <span class="sm">(saem na tabela geral, antes dos grupos)</span></p>${soltas.map(([r, i]) => linha(r, i)).join("") || '<p class="sm">Nenhuma.</p>'}${ed ? '<button class="b o s" data-a="sdAdd" data-k="nc">+ dispositivo sem grupo</button>' : ""}`
            : "")
        );
      }
      const SD_INT_GRUPOS = ["Elevadores", "Controle de acesso / catracas", "Portas corta-fogo", "Pressurização", "Central de monitoramento"];
      function sdIntBlocos() {
        const e = S.sd,
          ed = sdEditavel();
        e.ev.intx = e.ev.intx || [];
        const G = e.ev.intx;
        G.forEach((it) => !it[2] && (it[2] = uid()));
        const blocos = G.map(
          (it, gi) =>
            `<div class="eq sdgrupo"><div class="sdg">${sdIn(`sd.ev.intx.${gi}.0`, "Interface (título do grupo, sai em negrito)", 6)}${sdIn(`sd.ev.intx.${gi}.1`, "Observação", 6, "area")}</div><p class="sm" style="margin:10px 0 4px"><b>Fotos</b> (opcionais, saem logo abaixo da observação)</p>${sdDevFotosSlot("intx", gi)}${
              ed ? `<button class="b o s" data-a="sdRm" data-k="intx" data-i="${esc(gi)}" style="margin-top:6px">remover grupo</button>` : ""
            }</div>`,
        );
        return (
          '<p style="margin-top:14px"><b>Observações por interface</b></p><p class="sm">Saem abaixo da tabela das interfaces: título em negrito, a observação e, se quiser, as fotos.</p>' +
          (blocos.join("") || '<p class="sm">Nenhum grupo ainda.</p>') +
          (ed ? `<div class="sdgadd">${SD_INT_GRUPOS.map((t) => `<button class="b o s" data-a="sdIntG" data-t="${esc(t)}">+ ${esc(t)}</button>`).join("")}<button class="b o s" data-a="sdIntG" data-t="">+ outra interface</button></div>` : "")
        );
      }
      function sdLista(k, vazio) {
        const l = S.sd.ev[k];
        return (l.length ? "" : `<p class="sm">${vazio || "Nenhum item."}</p>`) + sdBuscaBox(k, l.length) + `<div id="sdl_${k}">${sdListaRows(k)}</div>` + `<button class="b o" data-a="sdAdd" data-k="${k}">+ adicionar</button>`;
      }
      // medição de cada foto: tensão ou corrente (escolhida pelo técnico em cada foto)
      const SD_MED = [["", "Medição: —"], ["tensao", "Tensão"], ["corrente", "Corrente"]];
      const sdMedPadrao = (k) => (["alim", "lacos", "sirenes"].includes(k) ? "tensao" : "");
      const sdMedDe = (k, f) => (f.med != null ? f.med : sdMedPadrao(k));
      function sdLegMed(desc, med) {
        if (!med) return desc;
        const nome = med === "corrente" ? "corrente" : "tensão";
        if (/tens[aã]o|corrente/i.test(desc))
          return desc.replace(/tens[aã]o(\s+e\s+corrente)?|corrente/i, (m) => (/^[A-ZÁ]/.test(m) ? nome[0].toUpperCase() + nome.slice(1) : nome));
        return desc ? `${desc} – ${nome}` : `Medição de ${nome}`;
      }
      function sdDevSel(k, i, f) {
        const l = sdDevs(S.sd, k) || [],
          cur = String(f.dev ?? "");
        return `<select ${at(`sd.fotos.${k}.${i}.dev`)} title="Dispositivo desta foto"><option value="">Dispositivo: —</option>${l
          .map((d, j) => `<option value="${j}"${String(j) === cur ? " selected" : ""}>${esc((d.pre ? d.pre + " " : "") + (d.nome || "Item " + (j + 1)))}</option>`)
          .join("")}</select>`;
      }
      function sdFotos(k) {
        const e = S.sd,
          s = S.sdB && sdSlotsTodos(S.sdB.info).find((x) => x.k === k);
        if (!s) return "";
        const fs = e.fotos[k] || [];
        return `<div class="sdfotos"><div class="sm"><b>Fotos${SD_FOTO[k] ? " – " + SD_FOTO[k] : /^x\d+$/.test(k) && s.tit ? " – " + esc(s.tit) : ""}</b>${fs.length ? ` <span class="chip">${fs.length}</span>` : ' <span class="chip warn"> sem foto</span>'}</div>
    <div class="sdthumbs">${fs.map((f, i) => `<div class="sdf">${sdThumb(f)}<label class="sdhl">Hora</label><input type="time" ${at(`sd.fotos.${k}.${i}.hora`)} value="${esc(f.hora)}" title="Hora da foto">${SD_FOTO_EV[k] ? "" : SD_MEDK.includes(k) ? `<select ${at(`sd.fotos.${k}.${i}.med`)} title="O que esta foto mede">${SD_MED.map(([v, t]) => `<option value="${v}"${v === sdMedDe(k, f) ? " selected" : ""}>${t}</option>`).join("")}</select>` : ""}${sdDevs(S.sd, k) ? sdDevSel(k, i, f) : `<input ${at(`sd.fotos.${k}.${i}.desc`)} value="${esc(f.desc || "")}" placeholder="Descrição" title="Descrição desta foto (vira a legenda)">`}<button class="b o s" data-a="sdFotoDel" data-k="${k}" data-i="${i}" title="Remover a foto">×</button></div>`).join("")}</div>
    <div class="sdhn"><label>Hora das próximas fotos (opcional)</label><input type="time" ${at(`sdHora.${k}`)} value="${esc((S.sdHora && S.sdHora[k]) || "")}"><span class="sm">Vazio = a hora em que a foto foi tirada. Depois de anexada, dá para ajustar a hora de cada foto.</span></div><label class="b sdcam">Tirar foto<input type="file" accept="image/*" capture="environment" data-sdfoto="${k}" hidden></label><label class="b o sdcam">Galeria<input type="file" accept="image/*" multiple data-sdfoto="${k}" data-gal hidden></label>
    <div class="sdg">${sdIn("sd.leg." + k, "Legenda (a data e a hora de cada foto entram sozinhas)", 6)}</div></div>`;
      }
      function sdVistoMap() {
        const id = S.sd && S.sd.id;
        if (S._svId !== id) {
          S._svId = id;
          try {
            S.sdVisto = JSON.parse(localStorage.getItem("sdv:" + id) || "{}");
          } catch (_) {
            S.sdVisto = {};
          }
        }
        return S.sdVisto || (S.sdVisto = {});
      }
      function sdChk() {
        const e = S.sd,
          R = (S.sdB && S.sdB.info.rot) || {},
          T = (S.sdB && S.sdB.info.tem) || {};
        const SN = [
          ["", "—"],
          ["S", "Sim"],
          ["N", "Não"],
        ];
        const sub = (k, tit, corpo) => `<details class="eq" data-k="sdc:${k}"${S.ab["sdc:" + k] ? " open" : ""}><summary class="sp"><b>${tit}</b>${sdVistoMap()["sdc:" + k] ? '<span class="vis" title="Já aberto">&#10004;</span>' : ""}</summary><div style="margin-top:6px">${corpo}</div></details>`;
        const pergunta = (k, ops) => e.chk[k].map((_, i) => `<div class="sdq"><span>${esc((R[k] || [])[i] || "Item " + (i + 1))}</span><select ${at(`sd.chk.${k}.${i}`)}>${ops.map(([v, t]) => `<option value="${v}"${v === e.chk[k][i] ? " selected" : ""}>${t}</option>`).join("")}</select></div>`).join("");
        const dupla = (k, a, b2) =>
          e.chk[k]
            .map(
              (_, i) =>
                `<div class="eq sdl"><b>${esc((R[k] || [])[i] || "Item " + (i + 1))}</b><div class="sdg"><div class="s3">${fSel(`sd.chk.${k}.${i}.0`, a, SN).slice(5, -6)}</div><div class="s3">${fSel(`sd.chk.${k}.${i}.2`, b2, SN).slice(5, -6)}</div>${sdIn(`sd.chk.${k}.${i}.1`, "Local", 6)}</div></div>`,
            )
            .join("");
        return (
          '<p class="sm">Vêm marcados como no ensaio anterior. Altere só o que mudou.</p>' +
          (T.c4 && e.chk.c4.length ? sub("4", "Levantamento básico do local", pergunta("c4", [...SN, ["NA", "N/A"]])) : "") +
          (T.c6 && e.chk.c6.length ? sub("6", "Ambiente coberto pelo SDAI", dupla("c6", "Alteração / não conforme?", "O ensaio engloba?")) : "") +
          (T.c7 && e.chk.c7.length ? sub("7", "Infraestrutura do SDAI", dupla("c7", "Danos?", "Poderá haver ensaio?")) : "") +
          (T.c12 && e.chk.c12.length ? sub("12", "Treinamento da equipe operacional", pergunta("c12", SN)) : "")
        );
      }

      /* ==================================================================
   SIMULADO.HTML — abre o simulado de um cliente (?c=ID), lê o Word anterior, troca as datas e leva ao formulário
   Menus: Início · Medições · Pontuais
   ================================================================== */
      let sdTplMem = null,
        sdHist = { cli: "", rows: [] };
      const GRUPO = { cab: "ini", alim: "med", lacos: "med", sirenes: "med", chk: "chk", press: "press", ac: "ac", nc: "nc" };
      const ABAS = [
        ["sini", "Início"],
        ["smed", "Medições"],
        ["spont", "Pontuais"],
        ["schk", "Checklist"],
        ["spress", "Pressurização"],
        ["sac", "Locais sem acesso"],
        ["snc", "Não conformidades"],
      ];
      const abrePadrao = () => ["cab", "docp", "chk", "press", "ac", "nc"].forEach((k) => (S.ab["sd:" + k] = true));
      async function simBoot() {
        S.sdErro = "";
        S.sd = null;
        S.sdB = null;
        S.sdOcup = "Abrindo o simulado…";
        render();
        try {
          const cid = new URLSearchParams(location.search).get("c");
          if (!pode("simulados") && !pode("simulado.fazer")) throw new Error("Sem acesso ao simulado.");
          if (!cid) throw new Error("Abra o simulado pelo botão “Realizar simulado”, na aba Simulados do diário.");
          const c = await DB.get("clientes", cid);
          if (!c) throw new Error("Cliente não encontrado.");
          if (S.me.papel !== "admin" && c.equipeId !== S.me.equipeId) throw new Error("Este cliente não é da sua equipe.");
          const [bdoc, ens] = await Promise.all([DB.get("sdaiBases", cid), DB.list("sdaiEnsaios", fCli(c))]);
          S.sdCli = c;
          S.sdSemBase = false;
          S.simGo.mp = normMp(c.mp) || (bdoc && bdoc.mp) || S.simGo.mp || "";
          S.simGo.data = S.simGo.data || hoje();
          S.sdl = ens.sort(sdOrdem);
          sdHist = {
            cli: c.id,
            rows: ens.flatMap((d) => {
              const x = sdDeDoc(d);
              return ["acion", "det", "mod", "press", "nc"].flatMap((k) => x.ev[k]);
            }),
          };
          const and = S.sdl.find((e) => e.status === "andamento");
          let b = sdBaseDe(bdoc),
            novo = false;
          if (and) {
            // já existe simulado em andamento: abre ele (o diário avisa antes de anexar outro documento)
            S.sdB = bdoc && bdoc.pendente ? null : b;
            if (!S.sdB && bdoc) S.sdB = await simPrepara(c, bdoc);
            S.sd = sdMigraAlias(sdDeDoc(and), S.sdB);
          } else if (bdoc && bdoc.pendente) {
            b = await simPrepara(c, bdoc);
            S.sdB = b;
            S.sd = sdCria(c, b, bdoc.dataNova || hoje());
            novo = true;
          } else S.sdB = b;
          S.sdOcup = "";
          if (!b && !and) S.sdSemBase = true;
          if (S.sd) {
            sdLimpaFotos(S.sd.id);
            abrePadrao();
            if (!novo) sdAcompanha(S.sd, and);
            const volta = ATUALIZA.volta("simulado", cid);
            if (volta && volta.ab) Object.assign(S.ab, volta.ab);
            go(volta && VIEWS[volta.view] ? volta.view : "sini");
            lib("jszip").catch(() => {});
            if (novo) toast("Documento lido. As datas já foram atualizadas.");
          } else render();
        } catch (e) {
          console.error(e);
          S.sdOcup = "";
          S.sdErro = /permission|insufficient/i.test(e.code || e.message || "") ? sdMsgErro(e) : e.message || String(e.code);
          render();
        }
      }
      /* ---- documento padrão (modelos/simulado_base.docx): todo simulado novo é gerado em cima dele ----
         Do Word anterior vêm só os dados (datas, medições, listas, não conformidades, nomes) e as imagens fixas
         (foto da fachada e matriz de causa e efeito). Sem Word anterior, começa do zero. */
      let sdBasePadrao = null;
      async function sdModeloPadrao() {
        if (!sdBasePadrao) {
          const r = await fetch("modelos/simulado_base.docx", { cache: "no-cache" });
          if (!r.ok) throw new Error("não encontrei o documento padrão do simulado (modelos/simulado_base.docx).");
          sdBasePadrao = new Uint8Array(await r.arrayBuffer());
        }
        return sdBasePadrao;
      }
      const sdBuf = (u8) => u8.slice().buffer;
      // checklist do modelo padrão: os valores do Word anterior entram pela pergunta (o texto), não pela posição
      const sdNorm = (t) =>
        String(t || "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toUpperCase()
          .replace(/\s+/g, " ")
          .trim();
      const sdPalavras = (t) => new Set(sdNorm(t).match(/[A-Z0-9]+/g) || []);
      function sdParecido(a, b) {
        const x = sdPalavras(a),
          y = sdPalavras(b),
          c = [...x].filter((w) => y.has(w)).length,
          num = (s) => [...s].filter((w) => /^\d+$/.test(w)).sort().join();
        return x.size >= 5 && num(x) === num(y) && c / (x.size + y.size - c) >= 0.85;
      }
      function sdPorRotulo(ib, io) {
        for (const k of ["c4", "c6", "c7", "c12"]) {
          const rT = (ib.rot || {})[k] || [],
            rO = ((io && io.rot) || {})[k] || [],
            vO = ((io && io.val) || {})[k] || [];
          const vazio = k === "c6" || k === "c7" ? ["", "", ""] : "";
          ib.val[k] = rT.map((t) => {
            let j = rO.findIndex((o) => sdNorm(o) === sdNorm(t));
            if (j < 0) j = rO.findIndex((o) => sdParecido(o, t)); // pergunta com uma palavra a mais ou a menos (ex.: "o que houve no capítulo" x "o que no capítulo")
            return j >= 0 && vO[j] != null ? vO[j] : clone(vazio);
          });
        }
      }
      async function sdMontaPadrao(velho, infoVelho) {
        await lib("jszip");
        const base = await sdModeloPadrao();
        let tpl = base,
          doc = null,
          fixas = {};
        if (velho) {
          doc = (await SDAI.ler(sdBuf(velho), JSZip)).info;
          if (infoVelho) {
            // documento já guardado (lido antes): as listas e textos lidos naquela vez valem mais que a releitura
            doc.val = { ...doc.val, ...(infoVelho.val || {}) };
            ["dataAtual", "dataAnt", "horaIni", "horaFim", "exec", "resp", "respCliente", "mp", "nome", "razao", "avisoHoraLinha"].forEach((k) => {
              const v = infoVelho[k];
              if (v == null || v === "" || (k === "respCliente" && SDAI.trat(v))) return; // "Sr" sozinho: leitura antiga cortou o nome no ponto
              doc[k] = k === "exec" ? SDAI.soNomes(v) : v;
            });
            if (!(doc.val.press || []).length) doc.val.press = SDAI.pressDasFotos(infoVelho.slots);
          }
          doc.val.nctx = (doc.val.nctx || []).filter((it) => !/\[\[/.test((it || []).join(" ")));
          const t = await SDAI.transplanta(sdBuf(base), sdBuf(velho), JSZip);
          tpl = t.bytes;
          fixas = t.ok;
        }
        const { info, bytes } = await SDAI.ler(sdBuf(tpl), JSZip);
        info.padrao = 1;
        info.val = {};
        for (const [k, tit] of [
          ["fachada", "Foto da fachada (capa)"],
          ["matriz", "Matriz de causa e efeito (Apêndice A)"],
        ])
          if (!fixas[k]) info.slots.push({ k, tit, fixa: 1 });
        if (doc) {
          info.doc = { dataAtual: doc.dataAtual, dataAnt: doc.dataAnt, horaIni: doc.horaIni, horaFim: doc.horaFim, exec: doc.exec, resp: doc.resp, respCliente: doc.respCliente, mp: doc.mp, nome: doc.nome, razao: doc.razao, endereco: doc.endereco || "", endAviso: doc.endAviso || "", press: (doc.val.press || []).length ? 1 : 0 };
          info.val = clone(doc.val || {});
          info.lab = clone(doc.lab || {});
          info.temCli = doc.tem;
          info.rotDoc = doc.rot || {};
          info.marca = { ...(info.marca || {}), ...(doc.marca || {}) };
          if (doc.avisoHoraLinha) info.avisoHoraLinha = doc.avisoHoraLinha;
        } else {
          info.doc = {};
          info.lab = {};
        }
        info.mp = (doc && doc.mp) || "";
        sdPorRotulo(info, doc);
        return { info, bytes };
      }
      // guarda o modelo do cliente (em partes) e as informações lidas
      async function sdGuardaBase(c, bdoc, info, bytes, extra) {
        const b64 = paraB64(bytes),
          N = Math.ceil(b64.length / SD_PARTE);
        if (N > 24) throw new Error("Este documento ficou grande demais para guardar (mais de 16 MB só de imagens fixas). Diminua as imagens no Word e anexe de novo.");
        const ver = uid();
        for (let i = 0; i < N; i++)
          await DB.set(SDGRANDE, `b_${c.id}_${ver}_${i}`, { id: `b_${c.id}_${ver}_${i}`, tipo: "base", clienteId: c.id, equipeId: c.equipeId || "", parte: i, b64: b64.slice(i * SD_PARTE, (i + 1) * SD_PARTE), criadoEm: Date.now() });
        const { info: _i, alias: _a, ...bd0 } = bdoc || {};
        const doc = { id: c.id, clienteId: c.id, equipeId: c.equipeId || "", ...bd0, ...(extra || {}), ver, partes: N, tam: bytes.length, pendente: false, mpDoc: info.mp || "", info: JSON.stringify(info) };
        await DB.set("sdaiBases", c.id, doc);
        if (bdoc && bdoc.ver && bdoc.ver !== ver) for (let i = 0; i < (bdoc.partes || 0); i++) DB.del(SDGRANDE, `b_${c.id}_${bdoc.ver}_${i}`).catch(console.error);
        sdTplMem = { ver, bytes };
        return sdBaseDe(doc);
      }
      // lê o Word anexado e monta o modelo do cliente em cima do documento padrão
      async function simPrepara(c, bdoc) {
        S.sdOcup = "Lendo o documento anterior e montando o documento padrão…";
        render();
        await lib("jszip");
        const ps = await Promise.all(Array.from({ length: bdoc.partes || 0 }, (_, i) => DB.get(SDGRANDE, `b_${c.id}_${bdoc.ver}_${i}`)));
        if (!ps.length || ps.some((p) => !p || !p.b64)) throw new Error("o documento anexado não foi encontrado. Anexe o Word de novo.");
        const orig = deB64(ps.map((p) => p.b64).join(""));
        const teste = await SDAI.ler(sdBuf(orig), JSZip);
        if (!teste.info.dataAtual || (Object.keys(teste.info.tem).length < 3 && !teste.info.slots.length))
          throw new Error("Não reconheci este documento como um relatório de simulado do SDAI. Confira o arquivo ou comece do zero.");
        const { info, bytes } = await sdMontaPadrao(orig);
        return sdGuardaBase(c, bdoc, info, bytes);
      }
      // documento guardado no formato antigo: passa para o documento padrão (os dados continuam os mesmos)
      async function sdConvertePadrao(c, b) {
        S.sdOcup = "Passando o documento deste cliente para o documento padrão…";
        render();
        const tpl = await sdModelo(b);
        const { info, bytes } = await sdMontaPadrao(new Uint8Array(tpl), b.info);
        return sdGuardaBase(c, b.doc || b, info, bytes);
      }
      // simulado feito no formato antigo -> documento padrão (mesmos dados; rótulos e perguntas vêm do documento guardado)
      function sdMigraPadrao(e0, b, c) {
        const I = b.info,
          e = clone(e0);
        if (e.padrao || !I.padrao) return e;
        e.padrao = 1;
        e.modo = e.modo || "antigo";
        const L = I.lab || {};
        e.lab = {};
        e.ant = e.ant || {};
        e.med = e.med || {};
        for (const k of ["alim", "lacos", "sirenes"]) {
          const al = k === "alim",
            n = Math.max((L[k] || []).length, (e.ant[k] || []).length, (e.med[k] || []).length);
          e.lab[k] = Array.from({ length: n }, (_, i) => clone((L[k] || [])[i] || (al ? ["", "", "", ""] : ["", ""])));
          e.ant[k] = Array.from({ length: n }, (_, i) => (e.ant[k] || [])[i] || (al ? ["", "", ""] : ["", "", "", ""]));
          e.med[k] = Array.from({ length: n }, (_, i) => (e.med[k] || [])[i] || (al ? ["", "", ""] : ["", "", "", ""]));
        }
        const D = I.doc || {};
        e.cli = { nome: (e.cli && e.cli.nome) || D.nome || (c && c.unidade) || "", endereco: (e.cli && e.cli.endereco) || D.endereco || "", razao: (e.cli && e.cli.razao) || D.razao || "" };
        e.ev = e.ev || {};
        e.ev.intx = e.ev.intx || [];
        if (I.rotDoc) {
          const tmp = { rot: I.rot, val: {} };
          sdPorRotulo(tmp, { rot: I.rotDoc, val: e.chk || {} });
          e.chk = tmp.val;
        }
        for (const k of ["c4", "c6", "c7", "c12"]) {
          const nR = ((I.rot || {})[k] || []).length,
            vz = k === "c6" || k === "c7" ? ["", "", ""] : "";
          e.chk[k] = Array.from({ length: nR }, (_, i) => (e.chk[k] || [])[i] ?? clone(vz));
        }
        e.leg = e.leg || {};
        e.fotos = e.fotos || {};
        return e;
      }
      // passa o simulado aberto para o documento padrão (e o documento guardado do cliente, se ainda for o antigo)
      async function sdPassaPadrao() {
        const e = S.sd,
          c = S.sdCli;
        if (!e || !c || e.padrao || !S.sdB) return false;
        if (!S.sdB.info.padrao) S.sdB = await sdConvertePadrao(c, S.sdB);
        S.sdOcup = "";
        const n = sdMigraPadrao(e, S.sdB, c);
        Object.keys(e).forEach((k) => delete e[k]);
        Object.assign(e, n);
        await sdSalvaEnsaio(e);
        return true;
      }
      // ensaio novo: nasce do último ensaio encerrado (se for mais novo que o documento) ou do documento anexado
      function sdCria(c, b, dataIso, opt) {
        opt = opt || {};
        const I = b.info,
          V = I.val,
          Dd = I.padrao ? I.doc || {} : I,
          baseIso = opt.dataAnt || (Dd.dataAtual ? isoBR(Dd.dataAtual) : "");
        const ult = S.sdl.filter((e) => e.status === "encerrado").sort(sdOrdem)[0];
        const P = ult && ult.data > baseIso ? sdDeDoc(ult) : null;
        const cp = (x) => clone(x || []);
        const semHora = (rows) => cp(rows).map((r) => ["", ...r.slice(1)]);
        const ant = P
          ? { data: P.data, alim: cp(P.med.alim), lacos: cp(P.med.lacos), sirenes: cp(P.med.sirenes), c6: cp(P.chk.c6), c7: cp(P.chk.c7), ac: cp(P.ev.ac) }
          : { data: baseIso, alim: cp(V.alim), lacos: cp(V.lacos), sirenes: cp(V.sirenes), c6: cp(V.c6), c7: cp(V.c7), ac: cp(V.ac) };
        const de = (k) => (P ? P.ev[k] : V[k]);
        // pressurização é instalação fixa, como os módulos: vem do ensaio anterior para testar de novo (hora em branco)
        const pressAnt = P && P.ev.press.length ? P.ev.press : (V.press || []).length ? V.press : P && (P.fotos.press || []).length ? SDAI.pressDasFotos([{ tit: P.leg.press && /pressuriz/i.test(P.leg.press) ? P.leg.press : "Pressurização" }]) : [];
        const n = Math.max(1, (Dd.exec || []).length),
          ex = P ? P.exec : Dd.exec || [];
        const e = {
          id: uid(),
          clienteId: c.id,
          equipeId: c.equipeId || "",
          mp: sdMP(c, b) || (I.padrao ? S.simGo.mp || "" : ""),
          status: "andamento",
          data: dataIso,
          autorId: S.user.uid,
          autorNome: meuNome(),
          criadoEm: Date.now(),
          encerradoEm: 0,
          encerradoPor: "",
          horaIni: (P && P.horaIni) || Dd.horaIni || "07:00",
          horaFim: (P && P.horaFim) || Dd.horaFim || "15:00",
          exec: Array.from({ length: n }, (_, i) => ex[i] || ""),
          resp: (P && P.resp) || Dd.resp || "",
          respCliente: (P && P.respCliente) || Dd.respCliente || "",
          ant,
          med: { alim: ant.alim.map((r) => [r[0] || "Ok", "", ""]), lacos: ant.lacos.map(sdLinhaMed), sirenes: ant.sirenes.map(sdLinhaMed) },
          chk: P ? clone(P.chk) : { c4: cp(V.c4), c6: cp(V.c6), c7: cp(V.c7), c12: cp(V.c12) },
          ev: { acion: [], det: [], press: semHora(pressAnt), aviso: cp(de("aviso")).map((r) => (r.length > 5 ? [...r.slice(0, 5), ""] : r)), avisoHora: "", mod: semHora(de("mod")), rep: cp(de("rep")), ac: cp(de("ac")), nc: semHora(de("nc")), nctx: cp(de("nctx")), inter: cp(de("inter")) },
          fotos: {},
          leg: Object.fromEntries(I.slots.map((x) => [x.k, (P && P.leg[x.k]) || x.tit || ""])),
        };
        if (I.padrao) {
          e.padrao = 1;
          e.modo = opt.modo || (I.doc && I.doc.dataAtual ? "antigo" : "zero");
          if (opt.dataAnt) e.ant.data = opt.dataAnt;
          const L = P && P.lab ? P.lab : I.lab || {};
          e.lab = {};
          for (const k of ["alim", "lacos", "sirenes"]) {
            const al = k === "alim";
            e.lab[k] = clone(L[k] || []);
            const n2 = e.lab[k].length;
            e.ant[k] = Array.from({ length: n2 }, (_, i) => (e.ant[k] || [])[i] || (al ? ["", "", ""] : ["", "", "", ""]));
            e.med[k] = Array.from({ length: n2 }, (_, i) => (al ? [(e.ant[k][i] || [])[0] || "OK", "", ""] : sdLinhaMed(e.ant[k][i] || [])));
          }
          const pc = (P && P.cli) || {};
          e.cli = { nome: pc.nome || (I.doc && I.doc.nome) || c.unidade || "", endereco: pc.endereco || (I.doc && I.doc.endereco) || "", razao: pc.razao || (I.doc && I.doc.razao) || "" };
          e.ev.intx = P ? clone(P.ev.intx || []) : [];
          // checklists do modelo padrão: uma resposta por pergunta do modelo
          // (vindas de um simulado no formato antigo: casa pela pergunta)
          if (P && !P.padrao && I.rotDoc) {
            const tmp = { rot: I.rot, val: {} };
            sdPorRotulo(tmp, { rot: I.rotDoc, val: P.chk });
            e.chk = tmp.val;
          }
          for (const k of ["c4", "c6", "c7", "c12"]) {
            const nR = ((I.rot || {})[k] || []).length;
            const vz = k === "c6" || k === "c7" ? ["", "", ""] : "";
            e.chk[k] = Array.from({ length: nR }, (_, i) => (e.chk[k] || [])[i] ?? clone(vz));
          }
        }
        const d0 = sdDoc(sdPlano(e));
        sdCriando = gravar("sdaiEnsaios", e.id, d0);
        S.sdl = [d0, ...S.sdl];
        sdAcompanha(e, d0);
        return e;
      }

      /* ---- geração do Word ---- */
      async function sdGera(e, c, b) {
        // simulado antigo com o documento do cliente já no padrão: sai no padrão
        if (!e.padrao && b.info && b.info.padrao) e = sdMigraPadrao(e, b, c);
        await lib("jszip");
        const tpl = await sdModelo(b);
        const ids = Object.values(e.fotos).flat().map((f) => f.id),
          bytesDe = {};
        let faltou = 0;
        for (let i = 0; i < ids.length; i += 4)
          await Promise.all(
            ids.slice(i, i + 4).map((id) =>
              sdCarregaFoto(id)
                .then((m) => (bytesDe[id] = m.bytes))
                .catch(() => faltou++),
            ),
          );
        await sdAssinCarrega(true);
        const out = await SDAI.gerar(tpl, sdDadosWord(e, b, bytesDe), JSZip);
        return { out, faltou, nome: `${nomeArquivo(c.unidade)}_RSDAI_${bd(e.data).replace(/\//g, "_")}.docx` };
      }
      const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      async function sdWord(previa) {
        const e = S.sd,
          c = S.sdCli,
          b = S.sdB;
        if (!e || !c || !b) return;
        try {
          toast("Gerando o Word…");
          await sdSincroniza(6000);
          const { out, faltou, nome } = await sdGera(e, c, b);
          S.sdDatas = await SDAI.datas(out, JSZip);
          baixar(new Blob([out], { type: DOCX }), previa ? nome.replace(/\.docx$/, "_PREVIA.docx") : nome);
          toast(faltou ? `Word gerado, mas ${faltou} foto(s) não foram encontradas.` : "Word gerado");
          if (S.view === "sini") render();
        } catch (err) {
          console.error(err);
          toast("Não consegui gerar o Word: " + (err.message || err.code));
        }
      }
      // guarda o Word pronto na lista de simulados do diário (coleções simulados + simuladoArquivos)
      async function sdGuardaNoDiario(e, c, b) {
        const { out, nome } = await sdGera(e, c, b);
        const b64 = paraB64(out),
          N = Math.ceil(b64.length / SD_PARTE),
          id = e.simId || uid();
        for (let i = 0; i < N; i++) await DB.set(SIMARQ, `${id}_${i}`, { id: `${id}_${i}`, simId: id, equipeId: c.equipeId || "", parte: i, b64: b64.slice(i * SD_PARTE, (i + 1) * SD_PARTE) });
        await DB.set("simulados", id, { id, clienteId: c.id, clienteNome: c.unidade, equipeId: c.equipeId || "", data: e.data, mp: e.mp, arquivo: nome, ext: "docx", partes: N, tam: out.length, enviadoPorId: S.user.uid, enviadoPorNome: meuNome(), criadoEm: Date.now(), origem: "simulado" });
        return id;
      }

      /* ---- telas ---- */

      document.addEventListener("click", (e) => {
        const l = e.target.closest && e.target.closest("[data-sdsai]");
        if (l && !sdSai()) e.preventDefault();
      });
      function sdSai() {
        try {
          flushAll();
        } catch (_) {}
        return true;
      }
      function sdTopo() {
        const e = S.sd,
          c = S.sdCli,
          b = S.sdB;
        const edita = sdPodeEditar(e),
          aberto = e.status !== "encerrado";
        return `<div class="card cinl sdtopo"><a class="b volta s" href="index.html" data-sdsai>Cancelar e voltar ao diário</a>
  ${navigator.onLine === false ? '<div class="note" style="flex:1 1 100%">Sem internet: o que você preencher fica salvo no aparelho e é enviado quando a conexão voltar. Gerar o Word e encerrar precisam de internet.</div>' : ""}<h3>${esc(c.unidade)}</h3><span class="chip ${aberto ? "warn" : "ok"}">${aberto ? "Em andamento" : "Encerrado"}</span><div class="sm" style="flex:1 1 100%">${esc(e.mp || "sem MP")}, simulado de ${bd(e.data)}, ensaio anterior: ${bd(e.ant.data) || "—"}</div>
  ${!edita ? `<div class="note">Simulado de ${esc(e.autorNome || "outro usuário")}. Você pode ver e baixar o Word, mas não alterar.</div>` : !aberto ? '<div class="note">Simulado encerrado. Para alterar, toque em "Reabrir" na tela Início.</div>' : ""}${b ? "" : '<div class="note">Este cliente está sem o documento-base. Use "Realizar simulado" no diário e anexe o Word.</div>'}</div>`;
      }
      function sdSecs() {
        const e = S.sd,
          b = S.sdB;
        const I = (b && b.info) || { tem: {}, rot: {}, slots: [], exec: [] };
        const tem = (k) => !!I.tem[k] || (e.med[k] || e.ev[k] || []).length > 0;
        const slot = (k) => I.slots.some((s) => s.k === k);
        const trazida = '<p class="sm">Lista trazida do ensaio anterior. Confira e ajuste o que mudou.</p>';
        const secs = [];
        const P = (k, t, x) => secs.push([GRUPO[k] || "pont", k, t, x]);
        if (tem("alim")) P("alim", "Alimentação (fontes e baterias)", sdMed("alim") + sdFotos("alim"));
        if (tem("lacos")) P("lacos", "Laços", sdMed("lacos") + sdFotos("lacos"));
        if (tem("sirenes")) P("sirenes", "Circuitos das sirenes", sdMed("sirenes") + sdFotos("sirenes"));
        if (tem("acion")) P("acion", "Acionadores manuais", sdLista("acion", "Adicione cada acionador testado. A hora entra sozinha.") + sdFotos("acion"));
        if (tem("det")) P("det", "Detectores", sdLista("det", "Adicione cada detector testado. A hora entra sozinha.") + sdFotos("det"));
        if (tem("aviso")) P("aviso", "Avisadores (sirenes)", trazida + `<div class="sdg">${sdIn("sd.ev.avisoHora", "Hora do teste das sirenes", 3, "time")}</div>` + sdLista("aviso") + sdFotos("aviso"));
        if (tem("mod") || slot("catracas") || slot("elev")) P("mod", "Módulos", trazida + sdLista("mod") + sdFotos("catracas") + sdFotos("elev") + sdFotos("modulos"));
        if (tem("rep") || slot("repet")) P("rep", "Repetidora", trazida + sdLista("rep") + sdFotos("repet"));
        // fotos de pressurização: o lugar "press" e os outros lugares de pressurização que vêm depois dele no Word (ex.: Apêndice H)
        const iP = I.slots.findIndex((s) => s.k === "press");
        const pressX = iP < 0 ? [] : I.slots.slice(iP + 1).filter((s) => /^x\d+$/.test(s.k) && /PRESSURIZ/i.test(s.tit || ""));
        // no documento padrão existe sempre (sem item e sem foto, o tópico e o Apêndice H não saem no Word)
        if (I.padrao || slot("press") || pressX.length)
          P(
            "press",
            "Pressurização",
            (I.padrao ? (I.doc && I.doc.press && e.ev.press.length ? trazida : "") + sdLista("press", (sdTemPress(e) ? "<b>Este local tem pressurização: adicione os itens testados, senão o capítulo não sai no Word.</b> " : "") + "Adicione cada painel, ventilador ou ponto da pressurização testado. A hora entra sozinha. Se o local não tem pressurização, deixe vazio.") : "") + (I.padrao || slot("press") ? sdFotos("press") : "") + pressX.map((s) => sdFotos(s.k)).join(""),
          );
        if (tem("ac")) P("ac", "Locais sem acesso", trazida + sdLista("ac", "Nenhum local sem acesso neste ensaio."));
        if (tem("nc") || tem("inter") || tem("nctx"))
          P(
            "nc",
            "Não conformidades",
            trazida + (tem("nc") || tem("nctx") ? sdNcBlocos(tem("nc")) : "") + (tem("inter") ? '<p style="margin-top:14px"><b>Nas interfaces</b></p>' + sdLista("inter", "Nenhuma não conformidade nas interfaces.") + (I.padrao ? sdIntBlocos() : "") : ""),
          );        if (["c4", "c6", "c7", "c12"].some((k) => I.tem[k] && e.chk[k].length)) P("chk", "Checklists", sdChk());
        if (I.padrao)
          P(
            "amostra",
            "Fotos de amostra dos ensaios (opcional)",
            '<p class="sm">Opcional. A foto entra no fim do tópico do ensaio, no capítulo 10 do Word. Sem foto, o tópico fica só com o texto.</p>' + SD_AMOSTRA.map(([k]) => sdFotos(k)).join(""),
          );
        const outras = I.slots.filter((s) => /^x\d+$/.test(s.k) && !pressX.includes(s));
        if (outras.length) P("outras", "Outras fotos", outras.map((s) => sdFotos(s.k)).join(""));
        return secs;
      }
      const sdListas = () => {
        const dl = (id, l) => `<datalist id="${esc(id)}">${l.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`;
        return (
          dl("dlSdEst", ["OK", "Falha", "-"]) +
          dl("dlSdSup", ["Trouble", "Normal", "-"]) +
          dl("dlSdSat", ["Satisfatório", "Insatisfatório"]) +
          dl("dlSdMod", ["MODULO COMANDO", "MODULO MONITOR"]) +
          dl("dlSdTag", [...sdDic().values()].map((r) => r[5]))
        );
      };
      // ícones da barra do celular: traço único, na cor do texto
      const SD_ICO = Object.fromEntries(
        Object.entries({
          sini: '<path d="M4 11 12 4l8 7v8.5h-5.5V14h-5v5.5H4z"/>',
          smed: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 17 4-5"/><path d="M4 17h2M18 17h2M12 9V7"/>',
          spont: '<path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
          schk: '<path d="m4 7 1.8 1.8L9 5.5M4 16l1.8 1.8L9 14.500M12.500 7.500H20M12.500 16.500H20"/>',
          spress: '<path d="M3 9h10.500a2.500 2.500 0 1 0-2.400-3.200M3 13h15a2.700 2.700 0 1 1-2.600 3.500M3 17h7.500a2 2 0 1 1-1.900 2.600"/>',
          sac: '<rect x="5" y="11" width="14" height="9" rx="1.500"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
          snc: '<path d="M12 4 2.800 19.500h18.400z"/><path d="M12 10v4.500M12 17v.3"/>',
        }).map(([k, p]) => [k, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`]),
      );
      const SD_GRP = { smed: "med", spont: "pont", schk: "chk", spress: "press", sac: "ac", snc: "nc" };
      function sdProg() {
        const e = S.sd,
          P = {};
        if (!e) return P;
        const f = (v) => (String(v == null ? "" : v).trim() ? 1 : 0);
        const ini = f(e.data) + f(e.horaIni) + f(e.horaFim) + f(e.exec[0]) + f(e.resp) + f(e.respCliente);
        P.sini = [ini === 6 ? "ok" : ini ? "warn" : "", `${ini}/6`];
        let tot = 0,
          ok = 0;
        for (const k of ["alim", "lacos", "sirenes"])
          e.med[k].forEach((r) => {
            if (!sdTraco(r)) {
              tot++;
              ok += f(r[k === "alim" ? 1 : 2]);
            }
          });
        P.smed = [tot && ok === tot ? "ok" : ok ? "warn" : "", tot ? `${ok}/${tot}` : ""];
        const np = ["acion", "det", "aviso", "mod", "rep"].reduce((n, k) => n + (e.ev[k] || []).length, 0);
        P.spont = [np ? "ok" : "", np ? String(np) : ""];
        let ct = 0,
          co = 0;
        for (const k of ["c4", "c12"]) (e.chk[k] || []).forEach((v) => ((ct++), (co += f(v))));
        for (const k of ["c6", "c7"]) (e.chk[k] || []).forEach((r) => ((ct++), (co += f(r[0]) || f(r[2]))));
        P.schk = [ct && co === ct ? "ok" : co ? "warn" : "", ct ? `${co}/${ct}` : ""];
        const hasP = S.sdB && sdSlotsTodos(S.sdB.info).some((x) => x.k === "press"),
          nP = (e.fotos.press || []).length,
          nI = (e.ev.press || []).length;
        // vazio no documento padrão: cobra se o relatório anterior tinha ou se o checklist diz que o local tem pressurização
        P.spress = nP ? ["ok", `${nP} foto(s)`] : nI || (hasP && !e.padrao) ? ["warn", "sem foto"] : sdTemPress(e) ? ["warn", "preencher"] : ["", ""];
        P.sac = ["", (e.ev.ac || []).length ? String(e.ev.ac.length) : ""];
        const nn = sdTotalNc(e);
        P.snc = [nn ? "red" : "", nn ? String(nn) : ""];
        return P;
      }
      function sdNavHtml() {
        const P = sdProg();
        const bt = (v, n, ic) => {
          const [c, t] = P[v] || ["", ""];
          return `<button class="${S.view === v ? "on" : ""}" data-v="${v}">${ic ? `<span class="ic">${SD_ICO[v] || ""}</span>` : ""}<span class="tx">${n}</span>${t ? `<i class="pg ${c}">${esc(t)}</i>` : ""}</button>`;
        };
        return `<div class="mbk${S.menuAb ? " on" : ""}" data-a="menuT"></div><nav class="${S.menuAb ? "open" : ""}">${ABAS.map(([v, n]) => bt(v, n)).join("")}${vUserBox()}</nav><div class="bnav">${ABAS.map(([v, n]) => bt(v, n, true)).join("")}</div>`;
      }
      function sdProx() {
        const i = ABAS.findIndex((x) => x[0] === S.view),
          n = ABAS[i + 1];
        return n ? `<button class="b" data-v="${n[0]}" style="width:100%;margin:14px 0 4px">Próximo: ${n[1]}</button>` : "";
      }
      // botão fixo da câmera: com mais de uma seção de fotos na aba, abre a lista para escolher onde a foto entra
      function sdFab(grupo) {
        if (!sdEditavel() || !S.sdB) return "";
        const SL = { alim: ["alim"], lacos: ["lacos"], sirenes: ["sirenes"], acion: ["acion"], det: ["det"], mod: ["catracas", "elev"], rep: ["repet"], press: ["press"] };
        const lista = [];
        sdSecs()
          .filter((g) => g[0] === grupo)
          .forEach(([, k, t]) => {
            const ks = k === "outras" ? S.sdB.info.slots.filter((x) => /^x\d+$/.test(x.k)).map((x) => x.k) : SL[k] || [];
            ks.forEach((sk) => {
              const sl = sdSlotsTodos(S.sdB.info).find((x) => x.k === sk);
              if (sl) lista.push([sk, SD_FOTO[sk] ? t + " – " + SD_FOTO[sk] : sl.tit || t]);
            });
          });
        if (!lista.length) return "";
        const inp = (k) => `<input type="file" accept="image/*" capture="environment" data-sdfoto="${k}" hidden>`;
        if (lista.length === 1) return `<label class="fab" title="Tirar foto: ${esc(lista[0][1])}">Foto${inp(lista[0][0])}</label>`;
        return `<button type="button" class="fab" data-a="sdFabT">${S.sdFab ? "Fechar" : "Foto"}</button>${S.sdFab ? `<div class="fabp"><div class="sm"><b>Tirar foto para:</b></div>${lista.map(([k, t]) => `<label class="b">${esc(t)}${inp(k)}</label>`).join("")}</div>` : ""}`;
      }
      // o que ainda falta antes de encerrar
      // o local tem pressurização? (relatório anterior com pressurização, ou checklist respondido "Sim")
      function sdTemPress(e) {
        const I = (S.sdB && S.sdB.info) || {};
        return !!(e.padrao && ((I.doc && I.doc.press) || ((I.rot || {}).c4 || []).some((q, i) => /SISTEMA DE PRESSURIZACAO/.test(sdNorm(q)) && (e.chk.c4 || [])[i] === "S")));
      }
      const sdEndRuim = (e) => !!e.padrao && SDAI.endRuim((e.cli || {}).endereco);
      function sdFaltas() {
        const e = S.sd,
          r = [];
        if (sdEndRuim(e)) r.push("endereço do cliente vazio ou com texto de teste (Início › Documento padrão)");
        if (e.padrao && (!String(e.respCliente || "").trim() || SDAI.trat(e.respCliente))) r.push("nome do responsável do cliente incompleto (Início › Dados do simulado)");
        if (sdTemPress(e) && !(e.ev.press || []).length && !(e.fotos.press || []).length) r.push("PRESSURIZAÇÃO vazia: o local tem, e assim o capítulo NÃO sai no Word");
        const semH = [["mod", "módulo(s)"], ["press", "item(ns) de pressurização"]].map(([k, n]) => [(e.ev[k] || []).filter((x) => !String(x[0] || "").trim()).length, n]).filter((x) => x[0]);
        if (semH.length) r.push(semH.map(([n, t]) => `${n} ${t}`).join(" e ") + " sem a hora do teste");
        const semR = e.padrao ? ["c4", "c12"].reduce((n, k) => n + (e.chk[k] || []).filter((x) => !x).length, 0) + ["c6", "c7"].reduce((n, k) => n + (e.chk[k] || []).filter((x) => !x[0] && !x[2]).length, 0) : 0;
        if (semR) r.push(`${semR} pergunta(s) do checklist sem resposta`);
        const sem = ["alim", "lacos", "sirenes"].reduce((n, k) => n + e.med[k].filter((x) => !sdTraco(x) && !String(x[k === "alim" ? 1 : 2] || "").trim()).length, 0);
        if (sem) r.push(`${sem} medição(ões) sem a tensão`);
        const SF = Object.assign({ catracas: "catracas", elev: "elevadores", repet: "repetidora" }, SD_FOTO);
        const semFoto = ((S.sdB && S.sdB.info.slots) || []).filter((x) => !(e.fotos[x.k] || []).length).map((x) => SF[x.k] || x.tit || x.k);
        if (semFoto.length) r.push("sem foto em: " + semFoto.join(", "));
        if (e.data <= (e.ant.data || "")) r.push("a data do simulado não é depois do ensaio anterior");
        if (!String(e.exec[0] || "").trim()) r.push("técnico não informado");
        if (!e.horaIni || !e.horaFim) r.push("horário de início ou término vazio");
        // acionadores e detectores começam vazios: o técnico adiciona cada um testado
        const I = (S.sdB && S.sdB.info) || { tem: {} };
        if (I.tem && I.tem.acion && !(e.ev.acion || []).length) r.push("nenhum acionador manual adicionado (Pontuais › Acionadores manuais)");
        if (I.tem && I.tem.det && !(e.ev.det || []).length) r.push("nenhum detector adicionado (Pontuais › Detectores)");
        return r;
      }
      // gira a foto 90° (grava de novo)
      async function sdFotoGira(id) {
        const e = S.sd;
        if (!sdEditavel()) return;
        const m = await sdCarregaFoto(id);
        const bmp = await createImageBitmap(new Blob([m.bytes], { type: "image/jpeg" }));
        const c = document.createElement("canvas");
        c.width = bmp.height;
        c.height = bmp.width;
        const g = c.getContext("2d");
        g.translate(c.width, 0);
        g.rotate(Math.PI / 2);
        g.drawImage(bmp, 0, 0);
        const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
        const bytes = new Uint8Array(await b.arrayBuffer());
        URL.revokeObjectURL(m.url);
        sdPoeFoto(id, bytes);
        for (const k of Object.keys(e.fotos)) (e.fotos[k] || []).forEach((f) => f.id === id && ([f.w, f.h] = [f.h, f.w]));
        gravar(SDGRANDE, id, { id, tipo: "foto", ensaioId: e.id, clienteId: e.clienteId, equipeId: e.equipeId || "", b64: paraB64(bytes), criadoEm: Date.now() });
        afterChange("sd");
        render();
      }
      function sdVista(grupo) {
        const e = S.sd;
        if (!e) return vSimHome();
        const edita = sdPodeEditar(e),
          aberto = e.status !== "encerrado";
        const corpo = sdSecs()
          .filter((g) => g[0] === grupo)
          .map(([, k, t, x], i) => sdSec(k, `${i + 1}. ${t}`, x))
          .join("");
        queueMicrotask(sdCarregaVisiveis);
        return sdTopo() + '<div class="aux">' + ro(corpo || '<div class="card"><p class="sm">Este documento não tem esta parte.</p></div>', edita && aberto) + sdListas() + sdProx() + "</div>" + sdFab(grupo);
      }
      function vSMed() {
        return sdVista("med");
      }
      function vSPont() {
        return sdVista("pont");
      }
      function vSChk() {
        return sdVista("chk");
      }
      function vSPress() {
        return sdVista("press");
      }
      function vSAc() {
        return sdVista("ac");
      }
      function vSNc() {
        return sdVista("nc");
      }
      function vSIni() {
        const e = S.sd,
          b = S.sdB;
        if (!e) return vSimHome();
        const edita = sdPodeEditar(e),
          aberto = e.status !== "encerrado";
        const nEx = Math.max(e.exec.length, 1);
        const cab = sdSec(
          "cab",
          "Dados do simulado",
          `<div class="g">${fIn("sd.data", "Data do simulado", { type: "date" })}<div><label>MP (referência)</label><input value="${esc(e.mp)}" disabled></div>${fIn("sd.horaIni", "Início", { type: "time" })}${fIn("sd.horaFim", "Término", { type: "time" })}</div>
    <div class="g">${Array.from({ length: nEx }, (_, i) => fIn("sd.exec." + i, "Técnico " + (i + 1), { list: "dlTec" })).join("")}${fIn("sd.resp", "Responsável (Controller)", { list: "dlTec" })}${fIn("sd.respCliente", "Responsável do cliente")}</div>`,
        );
        const aviso = e.data <= (e.ant.data || "") ? `<div class="note">Atenção: a data do simulado (${bd(e.data)}) não é depois da data do ensaio anterior (${bd(e.ant.data)}). Confira.</div>` : "";
        // conferência das datas do Word gerado
        let conf = "";
        if (S.sdDatas) {
          const lista = Object.entries(S.sdDatas).sort(),
            D = bd(e.data),
            A = bd(e.ant.data);
          const ok = ([k]) => k === D || k === A;
          conf = `<p class="sm" style="margin-top:8px"><b>Datas encontradas no Word gerado:</b></p>` + lista.map(([k, n]) => `<div class="sm">${esc(k)} · ${n}×${k === D ? " (este simulado)" : k === A ? " (ensaio anterior)" : ' <b class="rd">(confira: não é nem a data deste simulado nem a do anterior)</b>'}</div>`).join("");
          if (lista.every(ok)) conf += '<div class="sm" style="color:var(--ok)">Todas as datas do documento estão corretas.</div>';
        }
        const datas = card(
          "Datas do documento",
          `<p class="sm">Documento anterior: <b>${esc(b ? b.arquivo || "" : "")}</b>${b && b.info ? (b.info.padrao ? (b.info.doc && b.info.doc.dataAtual ? " · ensaio de " + esc(b.info.doc.dataAtual) : "") : " · ensaio de " + esc(b.info.dataAtual)) : ""}.</p>
    <p class="sm">No Word novo, o que era “ensaio atual” vira <b>${bd(e.data)}</b> e o que era “ensaio anterior” vira <b>${bd(e.ant.data)}</b>. Datas, horários, MP, nomes e legendas das fotos são trocados sozinhos.</p>
    <button class="b o" data-a="sdPrevia">Baixar Word com as datas atualizadas (prévia)</button>${conf}`,
        );
        const acoes = card(
          "Word e encerramento",
          `${!e.padrao && edita && aberto ? '<div class="note">Este simulado está no formato antigo do Word.</div><button class="b" data-a="sdPadraoJa">Passar para o documento padrão</button>' : ""}<button class="b" data-a="sdGerar">Gerar Word</button>${edita ? (aberto ? '<button class="b o" data-a="sdEncerra">Encerrar simulado</button>' : '<button class="b o" data-a="sdReabre">Reabrir simulado</button>') : ""}${edita && aberto ? '<button class="b o" data-a="sdDel">Excluir este simulado</button>' : ""}
    <p class="sm">“Cancelar e voltar ao diário” não apaga nada: o simulado fica em andamento e você continua depois pelo botão “Realizar simulado”. Enquanto estiver em andamento dá para excluir (para refazer do zero); se já encerrou, toque em Reabrir primeiro.</p>
    <p class="sm">Ao encerrar, o Word fica guardado na aba Simulados do diário e os valores de hoje passam a ser o “ensaio anterior” do próximo. As notas e os textos da conclusão saem como no documento anterior: ajuste no Word se precisar.</p>`,
        );
        // documento padrão: data do ensaio anterior, dados do cliente que vão no cabeçalho e na capa, foto da fachada e matriz
        const docP =
          e.padrao && b && b.info.padrao
            ? sdSec(
                "docp",
                "Documento padrão: capa e ensaio anterior",
                `<div class="g">${fIn("sd.ant.data", "Data do ensaio anterior", { type: "date" })}</div>
    <div class="g">${fIn("sd.cli.nome", "Nome do cliente (capa e cabeçalho)")}${fIn("sd.cli.razao", "Razão social")}</div>
    <div class="g">${fIn("sd.cli.endereco", "Endereço")}</div>
    ${sdEndRuim(e) ? '<p class="sm"><span class="chip warn">confira</span> O endereço está vazio ou com texto de teste.</p>' : (b.info.doc || {}).endAviso && (e.cli || {}).endereco === b.info.doc.endereco ? `<p class="sm"><span class="chip warn">confira</span> ${esc(b.info.doc.endAviso)}</p>` : ""}
    ${sdFotos("fachada")}${sdFotos("matriz")}
    <p class="sm">${b.info.slots.some((x) => x.k === "fachada") ? "" : "A foto da fachada veio do Word anterior. "}${b.info.slots.some((x) => x.k === "matriz") ? "" : "A matriz de causa e efeito veio do Word anterior."}</p>`,
              )
            : "";
        return sdTopo() + '<div class="aux">' + aviso + ro(cab, edita && aberto) + ro(docP, edita && aberto) + sdAssinCard(e) + datas + acoes + sdProx() + "</div>";
      }
      /* ---- assinaturas (imagem) ----
         Coleção "assinaturas/{uid}": { uid, nome, img (PNG em base64, fundo transparente), w, h, atualizadaEm }.
         Cada um envia a sua; o administrador pode enviar/trocar a de qualquer usuário. */
      async function sdAssinCarrega(forca) {
        if (S.assin && !forca) return S.assin;
        if (S._assinP && !forca) return S._assinP;
        S._assinP = DB.list("assinaturas")
          .then((l) => (S.assin = l))
          .catch((err) => {
            console.error(err);
            return (S.assin = S.assin || []);
          })
          .finally(() => (S._assinP = null));
        return S._assinP;
      }
      const sdAssinDe = (uid) => (S.assin || []).find((a) => a.uid === uid && a.img);
      const sdAssinNome = (nome) => {
        const k = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]+/g, " ").trim().split(/\s+/).filter(Boolean);
        const y = k(nome);
        return (S.assin || []).find((a) => {
          const x = k(a.nome);
          return a.img && x.length && y.length && (x.join(" ") === y.join(" ") || (x[0] === y[0] && x[x.length - 1] === y[y.length - 1]));
        });
      };
      function sdAssinLinha(uid, nome, podeMexer) {
        const a = sdAssinDe(uid);
        return `<div class="sdass"><div class="sdassimg">${a ? `<img src="${esc(a.img)}" alt="Assinatura de ${esc(nome)}">` : '<span class="sm">sem assinatura</span>'}</div><div><b>${esc(nome)}</b>${
          podeMexer
            ? `<div><label class="b s sdcam">${a ? "Trocar imagem" : "Enviar imagem"}<input type="file" accept="image/*" data-assin="${esc(uid)}" data-assnome="${esc(nome)}" hidden></label>${a ? `<button class="b o s" data-a="sdAssinDel" data-uid="${esc(uid)}">Remover</button>` : ""}</div>`
            : ""
        }</div></div>`;
      }
      function sdAssinCard(e) {
        if (!S.assin) {
          sdAssinCarrega().then(() => S.sd && render());
          return card("Assinaturas", '<p class="sm">Carregando…</p>');
        }
        const adm = pode("usuarios.gerir");
        if (adm && !S.usuarios) carregaUsuarios();
        const nomes = [...(e.exec || []), e.resp].map((x) => String(x || "").trim()).filter(Boolean);
        const status = nomes.length
          ? nomes.map((n) => `<span class="chip ${sdAssinNome(n) ? "ok" : "warn"}">${esc(n)}: ${sdAssinNome(n) ? "assinatura ok" : "sem assinatura"}</span>`).join(" ")
          : '<span class="sm">Preencha os técnicos e o responsável em "Dados do simulado".</span>';
        const meus = sdAssinLinha(S.user.uid, S.me.nome || "Você", true);
        const outros =
          adm && S.usuarios
            ? `<details class="eq" style="margin-top:8px"><summary><b>Assinaturas dos outros usuários</b></summary>${S.usuarios
                .filter((u) => u.uid !== S.user.uid && u.ativo !== false)
                .map((u) => sdAssinLinha(u.uid, u.nome || u.email, true))
                .join("")}</details>`
            : "";
        return card(
          "Assinaturas",
          `<p class="sm">A assinatura de cada técnico e do responsável entra sozinha no Word, acima da linha de assinatura, pelo nome. Use uma imagem da assinatura em fundo branco (foto ou escaneada); o fundo branco é tirado sozinho.</p>
    <div style="margin:6px 0">${status}</div>
    <p class="sm" style="margin-top:8px"><b>Minha assinatura</b></p>${meus}${outros}`,
        );
      }
      // imagem -> PNG com fundo transparente, recortado na assinatura
      async function sdAssinPrepara(file) {
        const url = URL.createObjectURL(file);
        try {
          const img = await new Promise((ok, no) => {
            const i = new Image();
            i.onload = () => ok(i);
            i.onerror = () => no(new Error("Não consegui abrir a imagem."));
            i.src = url;
          });
          const k = Math.min(1, 900 / img.width, 400 / img.height);
          const W = Math.max(1, Math.round(img.width * k)),
            H = Math.max(1, Math.round(img.height * k));
          const c = document.createElement("canvas");
          c.width = W;
          c.height = H;
          const g = c.getContext("2d");
          g.drawImage(img, 0, 0, W, H);
          const px = g.getImageData(0, 0, W, H),
            dt = px.data;
          let x0 = W,
            y0 = H,
            x1 = -1,
            y1 = -1;
          for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
              const o = (y * W + x) * 4,
                lum = 0.299 * dt[o] + 0.587 * dt[o + 1] + 0.114 * dt[o + 2];
              if (dt[o + 3] < 20 || lum > 190) dt[o + 3] = 0;
              else {
                if (lum > 120) dt[o + 3] = Math.round(dt[o + 3] * (190 - lum) / 70);
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
              }
            }
          if (x1 < 0) throw new Error("Não encontrei a assinatura na imagem (ela está muito clara?).");
          g.putImageData(px, 0, 0);
          const m = 6;
          x0 = Math.max(0, x0 - m);
          y0 = Math.max(0, y0 - m);
          x1 = Math.min(W - 1, x1 + m);
          y1 = Math.min(H - 1, y1 + m);
          const c2 = document.createElement("canvas");
          c2.width = x1 - x0 + 1;
          c2.height = y1 - y0 + 1;
          c2.getContext("2d").drawImage(c, x0, y0, c2.width, c2.height, 0, 0, c2.width, c2.height);
          return { img: c2.toDataURL("image/png"), w: c2.width, h: c2.height };
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      async function sdAssinEnvia(uid, nome, file) {
        if (!file) return;
        if (uid !== S.user.uid && !pode("usuarios.gerir")) return toast("Só o administrador pode trocar a assinatura de outra pessoa.");
        try {
          const r = await sdAssinPrepara(file);
          if (r.img.length > 600000) return toast("A imagem ficou grande demais. Recorte só a assinatura e tente de novo.");
          const doc = { uid, nome, img: r.img, w: r.w, h: r.h, atualizadaEm: Date.now(), porId: S.user.uid };
          await DB.set("assinaturas", uid, doc);
          S.assin = (S.assin || []).filter((a) => a.uid !== uid).concat(doc);
          toast("Assinatura salva.");
          render();
        } catch (err) {
          console.error(err);
          toast(err && err.code === "permission-denied" ? "Sem permissão para salvar a assinatura (as regras do Firebase precisam ser atualizadas)." : (err && err.message) || "Não consegui salvar a assinatura.");
        }
      }
      // começar um simulado novo: documento guardado, Word anterior ou do zero (sempre no documento padrão)
      function sdFormNovo() {
        const G = S.simGo,
          b = S.sdB,
          temDoc = !!(b && b.info);
        const fileInp = `<label class="b o" style="display:block;text-align:center;margin-top:8px">${simGoFile ? "Trocar o Word anexado" : "Anexar o Word do simulado anterior (.docx)"}<input id="simgofile" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" style="display:none"></label>${simGoFile ? `<p class="sm">Anexado: <b>${esc(simGoFile.name)}</b></p>` : ""}`;
        return `<p class="sm">O Word sai sempre no <b>documento padrão</b>. Escolha de onde vêm os dados do ensaio anterior.</p>
  <div class="row">${fIn("simGo.mp", "MP do cliente")}${fIn("simGo.data", "Data deste simulado", { type: "date" })}</div>
  ${
    temDoc
      ? `<div class="eq" style="margin-top:12px"><b>Usar o documento guardado</b><p class="sm">${esc(b.arquivo || "Documento do cliente")}${b.info.doc && b.info.doc.dataAtual ? " · ensaio de " + esc(b.info.doc.dataAtual) : b.info.dataAtual && !b.info.padrao ? " · ensaio de " + esc(b.info.dataAtual) : ""}. Os valores do último simulado encerrado viram o “ensaio anterior”.</p><button class="b" data-a="sdIniciaHoje" style="width:100%">Começar com o documento guardado</button></div>`
      : ""
  }
  <div class="eq" style="margin-top:12px"><b>Anexar o Word do simulado anterior</b><p class="sm">O sistema lê datas, medições, listas, não conformidades, a foto da fachada e a matriz de causa e efeito, e monta tudo no documento padrão.</p>${fileInp}<button class="b${temDoc ? " o" : ""}" data-a="sdAnexa" style="width:100%;margin-top:8px">Ler o Word e começar</button></div>
  <div class="eq" style="margin-top:12px"><b>Começar do zero</b><p class="sm">Documento padrão em branco: você preenche tudo no sistema. Informe a data do ensaio anterior (se houver) e a data deste simulado.</p><div class="row">${fIn("simGo.dataAnt", "Data do ensaio anterior", { type: "date" })}</div><button class="b o" data-a="sdZero" style="width:100%;margin-top:8px">Começar do zero</button></div>
  <p class="sm" id="simGoMsg">${esc(G.ocup || "")}</p>`;
      }
      function vSimHome() {
        const topo = (t) => `<div class="card"><h2>Simulado SDAI</h2>${t}</div>`;
        if (S.sdOcup) return topo(`<p class="center">${esc(S.sdOcup)}</p>`);
        if (S.sdErro) return topo(`<div class="note">${esc(S.sdErro)}</div><a class="b" href="index.html" style="display:inline-block;text-decoration:none">Voltar ao diário</a>`);
        if (S.sdCli)
          return topo(
            `<p><b>${esc(S.sdCli.unidade)}</b>${S.sdB && S.sdB.mp ? " · " + esc(S.sdB.mp) : ""}</p>` +
              sdFormNovo() +
              `<a class="b o" href="index.html" style="text-decoration:none;margin-top:8px">Voltar ao diário</a>`,
          );
        return topo('<p class="center">Carregando…</p>');
      }

      /* ---- ações ---- */
      const sdSolta = (id) => {
        clearTimeout(timers["sd:" + id]);
        delete timers["sd:" + id];
        delete fns["sd:" + id];
      };
      Object.assign(A, {
        sdSeg(el) {
          if (!sdEditavel()) return;
          setPath(el.dataset.sp, el.dataset.sv);
          afterChange("sd");
          render();
        },
        sdSoPend(el) {
          S.sdSoPend = S.sdSoPend || {};
          S.sdSoPend[el.dataset.k] = !S.sdSoPend[el.dataset.k];
          render();
        },
        sdFabT() {
          S.sdFab = !S.sdFab;
          render();
        },
        lbFecha() {
          const l = document.querySelector(".sdlb");
          if (l) l.remove();
        },
        async lbGira(el) {
          await sdFotoGira(el.dataset.id);
          const l = document.querySelector(".sdlb img"),
            m = sdFotoMem.get(el.dataset.id);
          if (l && m) l.src = m.url;
        },
        async sdAnexa() {
          const G = S.simGo,
            c = S.sdCli;
          const msg = (t) => {
            G.ocup = t;
            const el = $("#simGoMsg");
            if (el) el.textContent = t;
          };
          if (!c) return;
          const mp = String(G.mp || "").toUpperCase().replace(/\s+/g, "");
          if (!mp) return toast("Informe a MP do cliente.");
          if (!G.data) return toast("Informe a data do simulado.");
          if (!simGoFile) return toast("Anexe o Word do simulado anterior.");
          if (!/\.docx$/i.test(simGoFile.name)) return toast("O documento precisa ser Word (.docx).");
          if (simGoFile.size > 20 * 1024 * 1024) return toast("Arquivo muito grande (máximo 20 MB).");
          if ((S.sdl || []).some((x) => x.status === "andamento")) return toast("Já existe um simulado em andamento deste cliente.");
          if (DB.mode === "firebase" && navigator.onLine === false) return toast("Sem conexão. Tente quando tiver internet.");
          if (/Enviando/.test(G.ocup || "")) return;
          try {
            const b64 = simB64(new Uint8Array(await simGoFile.arrayBuffer()));
            const N = Math.ceil(b64.length / SIM_PARTE);
            const ver = uid(),
              eq = c.equipeId || "";
            for (let i = 0; i < N; i++) {
              msg(`Enviando o documento… parte ${i + 1} de ${N}. Não feche a página.`);
              await DB.set(SDGRANDE, `b_${c.id}_${ver}_${i}`, { id: `b_${c.id}_${ver}_${i}`, tipo: "base", clienteId: c.id, equipeId: eq, parte: i, b64: b64.slice(i * SIM_PARTE, (i + 1) * SIM_PARTE), criadoEm: Date.now() });
            }
            const velho = S.sdB;
            await DB.set("sdaiBases", c.id, { id: c.id, clienteId: c.id, equipeId: eq, mp, arquivo: simGoFile.name, ver, partes: N, tam: simGoFile.size, enviadoEm: Date.now(), enviadoPorId: S.user.uid, enviadoPorNome: meuNome(), pendente: true, dataNova: G.data, info: "" });
            if (velho && velho.ver && velho.ver !== ver) for (let i = 0; i < (velho.partes || 0); i++) DB.del(SDGRANDE, `b_${c.id}_${velho.ver}_${i}`).catch(() => {});
            simGoFile = null;
            msg("");
            await simBoot();
          } catch (e) {
            console.error(e);
            msg("");
            S.sdOcup = "";
            toast("Não consegui enviar o documento: " + (e.code || e.message));
            render();
          }
        },
        sdAdd(el) {
          const k = el.dataset.k;
          if (!sdEditavel() || !SD_NOVA[k]) return;
          const r = SD_NOVA[k]();
          if (k === "nc" && el.dataset.g) {
            while (r.length < 8) r.push("");
            r[8] = el.dataset.g;
          }
          S.sd.ev[k].push(r);
          afterChange("sd");
          render();
        },
        sdIntG(el) {
          if (!sdEditavel()) return;
          S.sd.ev.intx = S.sd.ev.intx || [];
          S.sd.ev.intx.push([el.dataset.t || "", "", uid()]);
          afterChange("sd");
          render();
        },
        sdMedAdd(el) {
          const e = S.sd,
            k = el.dataset.k;
          if (!sdEditavel() || !e.lab) return;
          const al = k === "alim";
          e.lab[k] = e.lab[k] || [];
          e.lab[k].push(al ? ["", "", "", ""] : ["", ""]);
          e.ant[k].push(al ? ["", "", ""] : ["", "", "", ""]);
          e.med[k].push(al ? ["OK", "", ""] : ["OK", "Normal", "", ""]);
          afterChange("sd");
          render();
        },
        sdMedRm(el) {
          const e = S.sd,
            k = el.dataset.k,
            i = +el.dataset.i;
          if (!sdEditavel() || !e.lab) return;
          const nf = (e.fotos[k] || []).filter((f) => String(f.dev) === String(i)).length;
          if (!confirm(`Remover esta linha${nf ? ` e as ${nf} foto(s) dela` : ""}?`)) return;
          for (const l of [e.lab[k], e.ant[k], e.med[k]]) l.splice(i, 1);
          e.fotos[k] = (e.fotos[k] || [])
            .filter((f) => {
              if (String(f.dev) !== String(i)) return true;
              sdApagaFoto(e, f.id);
              return false;
            })
            .map((f) => (f.dev !== "" && f.dev != null && +f.dev > i ? { ...f, dev: String(+f.dev - 1) } : f));
          afterChange("sd");
          render();
        },
        sdNcG(el) {
          if (!sdEditavel()) return;
          S.sd.ev.nctx.push([el.dataset.t || "", "", uid()]);
          afterChange("sd");
          render();
        },
        async sdAssinDel(el) {
          const uid = el.dataset.uid;
          if (uid !== S.user.uid && !pode("usuarios.gerir")) return;
          if (!confirm("Remover esta assinatura?")) return;
          try {
            await DB.del("assinaturas", uid);
            S.assin = (S.assin || []).filter((a) => a.uid !== uid);
            render();
          } catch (err) {
            console.error(err);
            toast("Não consegui remover a assinatura.");
          }
        },
        sdRm(el) {
          if (!sdEditavel()) return;
          const rk = el.dataset.k,
            ri = +el.dataset.i;
          if (rk === "nctx") {
            const g = (S.sd.ev.nctx[ri] || [])[2],
              n = (S.sd.ev.nc || []).filter((r) => g && r[8] === g).length;
            if (!confirm(n ? `Remover este grupo? Os ${n} dispositivo(s) dele voltam para "sem grupo" e as fotos do grupo ficam sem dono.` : "Remover este grupo?")) return;
            (S.sd.ev.nc || []).forEach((r) => g && r[8] === g && (r[8] = ""));
          }
          S.sd.ev[rk].splice(ri, 1);
          for (const sk of Object.keys(SD_FOTO_EV))
            if (SD_FOTO_EV[sk] === rk)
              (S.sd.fotos[sk] || []).forEach((f) => {
                if (f.dev === "" || f.dev == null) return;
                const d = +f.dev;
                if (d === ri) f.dev = "";
                else if (d > ri) f.dev = String(d - 1);
              });
          afterChange("sd");
          render();
        },
        sdFotoDel(el) {
          const e = S.sd,
            k = el.dataset.k,
            f = e && (e.fotos[k] || [])[+el.dataset.i];
          if (!sdEditavel() || !f || !confirm("Remover esta foto?")) return;
          e.fotos[k].splice(+el.dataset.i, 1);
          sdApagaFoto(e, f.id);
          const m = sdFotoMem.get(f.id);
          if (m) {
            URL.revokeObjectURL(m.url);
            sdFotoMem.delete(f.id);
          }
          DB.del(SDGRANDE, f.id).catch(console.error);
          afterChange("sd");
          render();
        },
        sdGerar() {
          flushAll();
          const falta = S.sd && sdEditavel() ? sdFaltas() : [];
          if (falta.length && !confirm("Ainda falta:\n- " + falta.join("\n- ") + "\n\nGerar o Word mesmo assim?")) return;
          sdWord(false);
        },
        sdPrevia() {
          flushAll();
          sdWord(true);
        },
        async sdIniciaHoje() {
          const c = S.sdCli,
            G = S.simGo;
          let b = S.sdB;
          if (!c || !b || S.sdl.some((x) => x.status !== "encerrado") || S.sdOcup) return;
          try {
            if (!b.info.padrao) b = S.sdB = await sdConvertePadrao(c, b);
            S.sdOcup = "";
            S.sd = sdCria(c, b, G.data || hoje(), { modo: "antigo" });
            abrePadrao();
            go("sini");
          } catch (err) {
            console.error(err);
            S.sdOcup = "";
            toast("Não consegui abrir o documento guardado: " + (err.message || err.code));
            render();
          }
        },
        async sdZero() {
          const c = S.sdCli,
            G = S.simGo;
          if (!c || S.sdOcup) return;
          if (!G.data) return toast("Informe a data deste simulado.");
          if (G.dataAnt && G.dataAnt >= G.data) return toast("A data do ensaio anterior precisa ser antes da data deste simulado.");
          if ((S.sdl || []).some((x) => x.status === "andamento")) return toast("Já existe um simulado em andamento deste cliente.");
          if (DB.mode === "firebase" && navigator.onLine === false) return toast("Sem conexão. Tente quando tiver internet.");
          try {
            if (S.sdB && S.sdB.ver && !confirm("Começar do zero troca o documento guardado deste cliente pelo documento padrão em branco. Continuar?")) return;
            S.sdOcup = "Montando o documento padrão em branco…";
            render();
            const { info, bytes } = await sdMontaPadrao(null);
            const mp = String(G.mp || "").toUpperCase().replace(/\s+/g, "");
            S.sdB = await sdGuardaBase(c, S.sdB && S.sdB.ver ? S.sdB : null, info, bytes, { mp, arquivo: "Documento padrão (começou do zero)", enviadoEm: Date.now(), enviadoPorId: S.user.uid });
            S.sdOcup = "";
            S.sd = sdCria(c, S.sdB, G.data, { modo: "zero", dataAnt: G.dataAnt || "" });
            abrePadrao();
            go("sini");
            toast("Simulado começado do zero no documento padrão.");
          } catch (err) {
            console.error(err);
            S.sdOcup = "";
            toast("Não consegui começar do zero: " + (err.message || err.code));
            render();
          }
        },
        async sdEncerra() {
          const e = S.sd;
          if (!sdEditavel()) return;
          const falta = sdFaltas();
          if (!confirm((falta.length ? "Ainda falta:\n- " + falta.join("\n- ") + "\n\n" : "") + 'Encerrar o simulado?\nO Word fica guardado na aba Simulados do diário e os valores de hoje passam a ser o "ensaio anterior" do próximo.')) return;
          try {
            toast("Gerando e guardando o Word…");
            if (!(await sdSincroniza())) return toast("Sem conexão com o banco: não encerrei para não deixar nada de fora. Tente de novo quando o topo mostrar \"Salvo\".");
            e.simId = await sdGuardaNoDiario(e, S.sdCli, S.sdB);
            e.status = "encerrado";
            e.encerradoEm = Date.now();
            e.encerradoPor = meuNome();
            sdSolta(e.id);
            sdSalvaEnsaio(e);
            toast("Simulado encerrado e guardado no diário");
            render();
          } catch (err) {
            console.error(err);
            toast("Não consegui encerrar: " + (err.message || err.code));
          }
        },
        sdReabre() {
          const e = S.sd;
          if (!e || !sdPodeEditar(e) || e.status !== "encerrado") return;
          e.status = "andamento";
          e.encerradoEm = 0;
          e.encerradoPor = "";
          sdSalvaEnsaio(e);
          render();
          if (!e.padrao && confirm("Este simulado está no formato antigo.\n\nPassar para o documento padrão novo? (OK = documento padrão, Cancelar = manter o formato antigo)")) A.sdPadraoJa();
        },
        async sdPadraoJa() {
          const e = S.sd;
          if (!e || e.padrao || !sdPodeEditar(e) || e.status === "encerrado") return;
          try {
            await sdPassaPadrao();
            abrePadrao();
            toast("Simulado passado para o documento padrão");
          } catch (err) {
            console.error(err);
            S.sdOcup = "";
            toast("Não consegui passar para o documento padrão: " + (err.message || err.code));
          }
          render();
        },
        sdDel() {
          const e = S.sd;
          if (!e || !sdPodeEditar(e) || e.status === "encerrado") return;
          if (!confirm(`Excluir o simulado de ${bd(e.data)}?\nOs dados e as fotos dele serão apagados e não dá para desfazer.`)) return;
          sdSolta(e.id);
          Object.values(e.fotos).flat().forEach((f) => DB.del(SDGRANDE, f.id).catch(console.error));
          DB.del("sdaiEnsaios", e.id).catch((x) => toast("Erro ao excluir: " + (x.code || x.message)));
          S.sdl = S.sdl.filter((x) => x.id !== e.id);
          if (sdSolto) sdSolto();
          sdSolto = sdBase = sdRemoto = null;
          sdFalta = false;
          sdGuardaFalta(e.id, null);
          S.sd = null;
          S.sdDatas = null;
          go("home");
        },
      });

      // botão Atualizar (atualiza.js): só recarrega depois de enviar tudo
      ATUALIZA.antes = async () => {
        const ok = await sdSincroniza();
        if (S.sd) ATUALIZA.guarda("simulado", S.sd.clienteId, { view: S.view, ab: S.ab });
        if (!ok) return "O que você preencheu está guardado neste aparelho, mas ainda não foi enviado. Espere o topo mostrar “Salvo” e toque de novo.";
        if (DB.tudoEnviado && !(await DB.tudoEnviado(10000))) return "Ainda enviando fotos. Espere um pouco e toque de novo.";
        return "";
      };
      boot();

      // Corretor ortográfico (pt-BR) em todos os campos de texto, inclusive os criados depois
      (function () {
        const sel = 'textarea, input:not([type]), input[type="text"], input[type="search"]';
        const aplica = (root) =>
          (root.querySelectorAll ? root.querySelectorAll(sel) : []).forEach((el) => {
            el.setAttribute("spellcheck", "true");
            el.setAttribute("lang", "pt-BR");
            el.setAttribute("autocorrect", "on");
            if (!el.hasAttribute("autocapitalize")) el.setAttribute("autocapitalize", "sentences");
          });
        aplica(document);
        new MutationObserver((m) =>
          m.forEach((x) =>
            x.addedNodes.forEach((n) => {
              if (n.nodeType === 1) {
                if (n.matches && n.matches(sel)) aplica({ querySelectorAll: () => [n] });
                aplica(n);
              }
            }),
          ),
        ).observe(document.body, { childList: true, subtree: true });
      })();
