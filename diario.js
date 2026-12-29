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
      const NOME_COL = { clientes: "clientes", pendencias: "pendências", visitas: "visitas", autorizacoes: "acessos temporários", simulados: "simulados", auditoria: "auditoria" };
      function avisaRede(c, e) {
        console.error("listen " + c, e);
        S.ultFalha = { col: c, code: (e && e.code) || "", em: new Date().toLocaleTimeString("pt-BR") };
        if (Date.now() - _avisoRede > 30000) {
          _avisoRede = Date.now();
          // diz o que falhou e o código, para dar para achar a causa
          toast(`Não consegui atualizar ${NOME_COL[c] || c} (${(e && e.code) || "erro"}). ${e && e.code === "permission-denied" ? "Acesso recusado pelo Firebase." : "Verifique a internet."}`);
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
            if (c === SIMARQ || c === SDGRANDE || c === VSARQ) return (await arq("readonly", (s) => s.get(id))) || null;
            const d = read(c)[id];
            return d ? clone(d) : null;
          },
          async set(c, id, data) {
            if (c === SIMARQ || c === SDGRANDE || c === VSARQ) return arq("readwrite", (s) => s.put(clone(data), id));
            const o = read(c);
            o[id] = clone(data);
            write(c, o);
            notify(c);
          },
          async del(c, id) {
            if (c === SIMARQ || c === SDGRANDE || c === VSARQ) return arq("readwrite", (s) => s.delete(id));
            const o = read(c);
            delete o[id];
            write(c, o);
            notify(c);
          },
          // altera só os campos passados (undefined apaga o campo) e acrescenta itens em listas
          async muda(c, id, campos, lista = {}) {
            const o = read(c);
            if (!o[id]) throw Object.assign(new Error("documento não existe mais"), { code: "not-found" });
            Object.entries(clone({ c: campos }).c).forEach(([k, v]) => (o[id][k] = v));
            Object.keys(campos).forEach((k) => campos[k] === undefined && delete o[id][k]);
            Object.entries(lista).forEach(([k, l]) => l.length && (o[id][k] = [...(o[id][k] || []), ...clone(l)]));
            write(c, o);
            notify(c);
          },
          // lê, altera e grava numa operação só (fn altera o documento e devolve false para não gravar)
          async atualiza(c, id, fn) {
            const o = read(c);
            if (!o[id]) return false;
            const d = clone(o[id]);
            if (fn(d) === false) return false;
            o[id] = d;
            write(c, o);
            notify(c);
            return true;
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
        // App Check: a primeira leitura só sai depois do "atestado" do aparelho (senão o Firebase recusa com permission-denied)
        let renovaAC = async () => {};
        if (window.FIREBASE_APPCHECK_KEY) {
          try {
            const acM = await import(base + "firebase-app-check.js");
            if (location.hostname === "localhost" || location.hostname === "127.0.0.1") self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
            const ac = acM.initializeAppCheck(app, { provider: window.FIREBASE_APPCHECK_TIPO === "enterprise" ? new acM.ReCaptchaEnterpriseProvider(window.FIREBASE_APPCHECK_KEY) : new acM.ReCaptchaV3Provider(window.FIREBASE_APPCHECK_KEY), isTokenAutoRefreshEnabled: true });
            renovaAC = (forcar) => Promise.race([acM.getToken(ac, !!forcar), new Promise((r) => setTimeout(r, 8000))]).catch((e) => console.warn("App Check", e));
            await renovaAC(false);
          } catch (e) {
            console.warn("App Check não iniciou", e);
          }
        }
        // falha passageira (atestado vencido, rede oscilando): tenta de novo antes de mostrar erro
        const PASSAGEIRO = ["permission-denied", "unavailable", "unauthenticated", "deadline-exceeded", "sem resposta da rede"];
        const espera = (ms) => new Promise((r) => setTimeout(r, ms));
        async function tenta(fn) {
          for (let i = 0; ; i++) {
            try {
              return await fn();
            } catch (e) {
              if (i >= 2 || !PASSAGEIRO.includes(e.code)) throw e;
              console.warn("tentando de novo", e.code);
              if (e.code === "permission-denied") await renovaAC(true);
              await espera(1200 * (i + 1));
            }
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
            const s = await tenta(() => comLimite(fsM.getDoc(fsM.doc(db, c, id))));
            return s.exists() ? s.data() : null;
          },
          async set(c, id, data) {
            const d = clone(data);
            await tenta(() => fsM.setDoc(fsM.doc(db, c, id), d));
          },
          async del(c, id) {
            await fsM.deleteDoc(fsM.doc(db, c, id));
          },
          // altera só os campos passados (undefined apaga o campo) e acrescenta itens em listas; funciona sem internet, como o set
          async muda(c, id, campos, lista = {}) {
            const d = {};
            Object.entries(campos).forEach(([k, v]) => (d[k] = v === undefined ? fsM.deleteField() : v && typeof v === "object" ? clone(v) : v));
            Object.entries(lista).forEach(([k, l]) => l.length && (d[k] = fsM.arrayUnion(...clone(l))));
            if (Object.keys(d).length) await tenta(() => fsM.updateDoc(fsM.doc(db, c, id), d));
          },
          // lê, altera e grava numa operação só: se outra pessoa salvou no meio, o Firestore refaz com a versão nova
          async atualiza(c, id, fn) {
            const ref = fsM.doc(db, c, id);
            return tenta(() =>
              fsM.runTransaction(db, async (t) => {
                const s = await t.get(ref);
                if (!s.exists()) return false;
                const d = clone(s.data());
                if (fn(d) === false) return false;
                t.set(ref, d);
                return true;
              }),
            );
          },
          async list(c, f, v) {
            const s = await tenta(() => comLimite(fsM.getDocs(q(c, f, v))));
            return s.docs.map((d) => d.data());
          },
          // atualização em tempo real que cai por falha passageira é reaberta sozinha
          listen(c, f, v, cb) {
            let un = null,
              parado = false,
              falhas = 0;
            const abre = () => {
              un = fsM.onSnapshot(
                q(c, f, v),
                (s) => {
                  falhas = 0;
                  cb(s.docs.map((d) => d.data()));
                },
                async (e) => {
                  if (parado) return;
                  if (PASSAGEIRO.includes(e.code) && falhas < 6) {
                    falhas++;
                    console.warn("reabrindo " + c, e.code);
                    if (e.code === "permission-denied") await renovaAC(true);
                    await espera(1500 * falhas);
                    if (!parado) abre();
                  } else avisaRede(c, e);
                },
              );
            };
            abre();
            return () => {
              parado = true;
              if (un) un();
            };
          },
        };
      }

      /* ---- auditoria: registra exclusões, mudanças de usuário e encerramento de visitas (quem, o quê, quando) ---- */
      const AUD_DEL = ["clientes", "visitas", "pendencias", "usuarios", "equipes", "simulados", "sdaiEnsaios", "autorizacoes", "catalogo", "scaVistorias"];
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
      let gravando = 0;
      const timers = {},
        fns = {};
      let gravIni = 0;
      const saveLabel = () =>
        !navigator.onLine && !(gravando || Object.keys(timers).length)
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
      // Catálogo: antes de salvar, junta os tipos que foram criados em outro lugar (ex.: pelo inventário)
      // e que este aparelho ainda não tem, para não apagá-los sem querer. Tipos excluídos aqui não voltam.
      async function juntaCatalogo(local) {
        try {
          const srv = await DB.get("catalogo", "dados");
          if (srv && Array.isArray(srv.tipos) && Array.isArray(local.tipos)) {
            const tem = new Set(local.tipos.map((t) => t.id)),
              del = S.catDel || new Set();
            srv.tipos.forEach((t) => {
              if (!tem.has(t.id) && !del.has(t.id)) local.tipos.push(t);
            });
          }
        } catch (e) {
          console.warn("catálogo: não consegui juntar com o servidor", e);
        }
        return local;
      }
      /* dono = { base: como o documento estava no banco quando esta tela o abriu }. Com ele, só o que mudou AQUI é gravado
         (o resto fica como está no banco: o inventário ou outra pessoa podem ter alterado o mesmo documento). Sem ele, grava o documento inteiro. */
      const filaPrep = {}; // prepara as gravações do mesmo documento na ordem em que foram pedidas (sem esperar a rede)
      function gravar(col, id, data, dono) {
        if (!gravando) gravIni = Date.now();
        gravando++;
        showSave();
        const chave = col + "/" + id;
        const prep = (filaPrep[chave] || Promise.resolve())
          .then(() => (col === "catalogo" ? juntaCatalogo(data) : data))
          .then((d) => {
            /* a pendência é gravada PRIMEIRO (vale até sem internet); a situação do dispositivo vai para o inventário depois, porque
               depende de rede. "?" = ainda não chegou ao inventário: retomaDisp tenta de novo quando o sistema abre ou a rede volta */
            const falta = col === "pendencias" && faltaDisp(d);
            if (falta) d.dispAplicado = "?";
            const leva = falta ? d : null;
            if (!dono || !dono.base) {
              if (dono) dono.base = clone(d);
              return { ack: DB.set(col, id, d), leva };
            }
            const base = dono.base,
              dif = REGRAS.difDoc(base, clone(d), ["historico"]);
            if (dif.vazio) return { ack: null, leva };
            dono.base = clone(d);
            return {
              leva,
              ack: DB.muda(col, id, dif.campos, dif.lista).catch((e) => {
                dono.base = base; // não gravou: a próxima gravação manda de novo o que mudou
                throw e.code === "not-found" ? new Error("este registro foi excluído em outro lugar") : e;
              }),
            };
          });
        const livre = prep.then(() => {}, () => {});
        filaPrep[chave] = livre;
        livre.then(() => filaPrep[chave] === livre && delete filaPrep[chave]);
        const p = prep
          .then((x) => Promise.all([x.ack, x.leva && levaDisp(x.leva, dono)]))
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
      // pendências das telas gerais (Início, busca, resumo): sem as de clientes arquivados, que não aparecem nas listas
      const pendVivas = () => {
        const arq = new Set(S.clientes.filter((c) => c.arquivado).map((c) => c.id));
        return S.pendAbertas.filter((p) => !arq.has(p.clienteId));
      };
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
        SDGRANDE = "sdaiArquivos", // modelo do Word e fotos do simulado em andamento (coleções tratadas à parte no modo local)
        VSARQ = "scaArquivos"; // fotos da vistoria de segurança do SCA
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
            "position:fixed;left:10px;right:10px;top:10px;z-index:90;background:#fdf0d5;border:1px solid #e3c486;color:#4d3204;border-radius:8px;padding:12px;font-size:14px;text-align:center;box-shadow:0 4px 14px rgba(0,0,0,.2)";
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
        ouvir();
        S.ready = true;
        if (DB.audit && !S.audLogin) {
          S.audLogin = true;
          DB.audit("entrou", "sessao", S.user.uid);
        }
        render();
        voltaTela(ATUALIZA.volta("diario"));
      }
      // depois do botão Atualizar: abre de novo a visita ou o cliente em que a pessoa estava
      async function voltaTela(v) {
        if (!v) return;
        if (v.view === "visita" && v.visita) return openVisit(v.visita);
        if (v.view !== "cliente" || !v.cli) return;
        for (let i = 0; i < 40 && S.view === "home"; i++) {
          if (S.clientes.some((c) => c.id === v.cli)) return openCli(v.cli, v.tab || "dados");
          await sleep(200);
        }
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
            S.pendAbertas = a.filter((x) => REGRAS.pendAberta(x)); // desconsideradas (dispositivo VAZIO) não contam como abertas
            softRender(["home", "clientes"]);
          }),
          DB.listen("visitas", filtro({ status: "rascunho" }), null, (a) => {
            S.rascProp = a;
            mergeRasc();
          }),
        ];
        setTimeout(retomaDisp, 5000);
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
      const TITULO = { home: "Início", clientes: "Clientes", cliente: "Clientes", visita: "Visita", catalogo: "Catálogo", relatorios: "Relatórios", simulados: "Simulados", usuarios: "Usuários", config: "Configurações", auditoria: "Auditoria", concluidas: "Pendências concluídas" };
      function vHeaderNovo() {
        const eqs = S.me.papel === "admin" ? `<label class="heq">Equipe<select id="eqsel"><option value="">Todas</option>${S.eq.map((e) => `<option value="${esc(e.id)}"${e.id === S.eqSel ? " selected" : ""}>${esc(e.nome)}</option>`).join("")}</select></label>` : "";
        return `<header class="hnew"><button class="burger" data-a="menuT" aria-label="Menu">&#9776;</button><img src="logo-branca.png" class="logo" alt="Controller BMS"><h1 class="tela">${TITULO[S.view] || ""}</h1>
  <div class="hdir">${DB.mode === "firebase" ? '<button class="b o s hsair" data-a="logout">Sair</button>' : '<span class="chip warn">modo local</span>'}
  <div class="hinfo"><span id="savestat" class="chip ok">${saveLabel()}</span><button class="b o s hatual" data-atualiza title="Salva tudo e recarrega com a versão mais nova">Atualizar</button>${eqs}</div></div></header>`;
      }
      function vUserBox() {
        const eq = S.me.equipeId ? " · " + eqNome(S.me.equipeId) : "";
        return `<div class="nuser"><span class="ncargo">${esc(PAPEIS[S.me.papel] || "")}${esc(eq)}</span><b class="nnome">${esc(meuNome())}</b></div>`;
      }
      function vNav() {
        const t = [
          ["home", "Início"],
          ["clientes", "Clientes"],
          ["inventario", "Inventário"],
          ["catalogo", "Catálogo"],
          ...(pode("relatorios") ? [["relatorios", "Relatórios"]] : []),
          ...(pode("simulados") || pode("simulado.fazer") ? [["simulados", "Simulados"]] : []),
          ...(pode("usuarios.ver") ? [["usuarios", "Usuários"]] : []),
          ...(pode("config") ? [["config", "Configurações"]] : []),
        ];
        return `<div class="mbk${S.menuAb ? " on" : ""}" data-a="menuT"></div><nav class="${S.menuAb ? "open" : ""}">${t.map(([v, n]) => `<button class="${S.view === v || (v === "clientes" && S.view === "cliente") || (v === "config" && S.view === "auditoria") || (v === "home" && S.view === "concluidas") ? "on" : ""}" data-v="${v}">${n}</button>`).join("")}${vUserBox()}</nav>`;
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
        if (S.me.papel !== "admin") return "";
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

      const idadeD = (iso) => REGRAS.idade(iso, hoje()); // dias corridos pela data (aberta ontem = 1 dia, a qualquer hora)
      const idadeTxt = (iso) => {
        const n = idadeD(iso);
        return n === 0 ? "aberta hoje" : n === 1 ? "aberta há 1 dia" : "aberta há " + n + " dias";
      };
      function gBuscaRes(q) {
        q = (q || "").trim().toLowerCase();
        if (q.length < 2) return '<p class="sm">Digite ao menos 2 letras (cliente, MP, equipamento ou assunto da pendência).</p>';
        const cl = S.clientes.filter((c) => bateCli(q, c.unidade, c.mp)).slice(0, 8);
        const pe = pendVivas().filter((p) => [p.titulo, p.problema, p.diag, cliNome(p.clienteId)].join(" ").toLowerCase().includes(q)).slice(0, 8);
        const vi = S.rascunhos.filter((v) => (v.clienteNome || cliNome(v.clienteId)).toLowerCase().includes(q)).slice(0, 5);
        let h = "";
        if (cl.length) h += "<b class=\"sm\">Clientes</b>" + cl.map((c) => `<div class="li" data-a="openCli" data-id="${esc(c.id)}"><div class="t"><b>${esc(c.unidade)}</b>${normMp(c.mp) ? `<span class="chip">${esc(normMp(c.mp))}</span>` : ""}</div></div>`).join("");
        if (pe.length) h += "<b class=\"sm\">Pendências em aberto</b>" + pe.map((p) => `<div class="li" data-a="openCli" data-id="${esc(p.clienteId)}" data-t="pendencias"><div class="t"><b>${esc(p.titulo || "(sem título)")}</b><span class="chip red">${esc(idadeTxt(p.criada))}</span></div><div class="sm">${esc(cliNome(p.clienteId))}</div></div>`).join("");
        if (vi.length) h += "<b class=\"sm\">Visitas em andamento</b>" + vi.map((v) => `<div class="li" data-a="openVisit" data-id="${esc(v.id)}"><div class="t"><b>${esc(v.clienteNome || cliNome(v.clienteId))}</b></div><div class="sm">${bd(v.data)}</div></div>`).join("");
        return h || '<p class="sm">Nada encontrado.</p>';
      }
      function vAtalhos() {
        const meu = S.rascunhos.filter((v) => v.autorId === S.user.uid && podeEditarVisita(v));
        const pv = pendVivas();
        const mp = pv.filter((p) => p.criadaPorId === S.user.uid).length;
        const vel = pv.filter((p) => idadeD(p.criada) > 30).length;
        const n = (q) => ` <span class="n">${q}</span>`;
        let b = "";
        if (meu.length) b += `<button class="b" data-a="openVisit" data-id="${esc(meu[0].id)}">Continuar visita: ${esc(meu[0].clienteNome || cliNome(meu[0].clienteId))}</button>`;
        if (pode("simulados") || pode("simulado.fazer")) b += '<button class="b o" data-a="irSim">Realizar simulado</button>';
        b += `<button class="b o" data-a="pf" data-f="minhas">Minhas pendências${n(mp)}</button>`;
        if (vel) b += `<button class="b o" data-a="pf" data-f="antigas">Pendências com mais de 30 dias${n(vel)}</button>`;
        return `<div class="card"><input id="gbusca" class="busca-geral" value="${esc(S.gq || "")}" placeholder="Buscar cliente, MP, equipamento ou assunto" aria-label="Buscar em tudo" autocomplete="off"><div id="gRes">${S.gq ? gBuscaRes(S.gq) : ""}</div>
  <div class="atalhos" style="margin-top:14px">${b}</div></div>`;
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
        const pv = pendVivas();
        const antigas = pv.filter((p) => idadeD(p.criada) > 30).length;
        return card(
          "Resumo dos últimos 30 dias",
          `<p><b>${v.length}</b> visita(s): ${prev} preventiva(s) e ${v.length - prev} corretiva(s). Pendências abertas: <b>${pv.length}</b>${antigas ? `, sendo <b>${antigas}</b> com mais de 30 dias` : ""}.</p>
  <b class="sm">Visitas por técnico</b>${lin(cont(v, (x) => x.autorNome || "(sem nome)"))}
  <b class="sm">Visitas por cliente</b>${lin(cont(v, (x) => x.clienteNome || cliNome(x.clienteId)))}
  <b class="sm">Pendências abertas por cliente</b>${lin(cont(pv, (p) => cliNome(p.clienteId)))}
  <button class="b o s" data-a="resumoCarrega">Atualizar</button>`,
        );
      }

      function vHome() {
        let h = `<div class="inicio"><div class="i-topo">${vAtalhos()}</div><div class="i-lado">`;
        h += card("Nova visita", vNovaVisita());
        h += vAutLista();
        h += card(
          "Visitas em andamento",
          S.rascunhos.length
            ? S.rascunhos
                .map(
                  (
                    v,
                  ) => `<div class="li"><div class="t"><b>${esc(v.clienteNome || cliNome(v.clienteId))}</b><span class="chip ${v.tipo === "corretiva" ? "am" : ""}">${v.tipo === "corretiva" ? "Corretiva" : "Preventiva"}</span></div>
    <div class="sm">${bd(v.data)} · ${esc(v.autorNome || v.tecnicos || "")}</div>
    <button class="b s" data-a="openVisit" data-id="${esc(v.id)}">${podeEditarVisita(v) ? "Continuar" : "Ver"}</button>${podeEditarVisita(v) ? `<button class="b o s" data-a="delRascunho" data-id="${esc(v.id)}">Descartar</button>` : ""}</div>`,
                )
                .join("")
            : '<p class="sm">Nenhuma visita em andamento.</p>',
        );
        h += vResumo() + '</div><div class="i-lista">';
        const PF = S.pf || "todas";
        const pfOk = (p) => (PF === "minhas" ? p.criadaPorId === S.user.uid : PF === "antigas" ? idadeD(p.criada) > 30 : true);
        const gr = {};
        pendVivas().filter(pfOk).forEach((p) => (gr[p.clienteId] = gr[p.clienteId] || []).push(p));
        Object.values(gr).forEach((l) => l.sort((a, b) => String(a.criada).localeCompare(String(b.criada))));
        const ids = Object.keys(gr).sort((a, b) => String(gr[a][0].criada).localeCompare(String(gr[b][0].criada)) || cliNome(a).localeCompare(cliNome(b), "pt-BR"));
        const filtros = [["todas", "Todas"], ["minhas", "Minhas"], ["antigas", "Mais de 30 dias"]].map(([k, n]) => `<button class="b s ${PF === k ? "" : "o"}" data-a="pf" data-f="${k}">${n}</button>`).join("");
        h += `<div class="card"><div class="cab-card"><h2>Pendências em aberto</h2><div class="opcoes">${filtros}</div></div>${
          (ids.length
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
            : '<p class="sm">Nenhuma pendência neste filtro.</p>')
        }</div>`;
        h += '<button class="b o" data-a="abreConc" style="margin:0">Ver pendências concluídas</button></div></div>';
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
              ["vistoria", "Vistoria SCA"],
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
        let h = `<div class="card cinl"><div class="top"><button class="b volta s" data-v="clientes" style="margin:0">Clientes</button>${c.arquivado ? '<span class="chip">arquivado</span>' : ""}${exc ? '<span class="chip am">temporário</span>' : ""}</div>
  <h3 class="rd">${esc(c.unidade)}</h3><div class="cacts">${topo}</div></div>
  <div class="tabs">${tabs.map(([t, n]) => `<button class="${S.tab === t ? "on" : ""}" data-a="tab" data-t="${t}">${n}</button>`).join("")}</div>`;
        h += '<div class="aux">';
        if (S.tab === "dados") h += ro(vCliDados(), editaCli);
        else if (S.tab === "equip") {
          const soLocal = !editaCli && !exc && (S.me || {}).papel === "tecnico";
          h += soLocal ? '<div class="note">Você pode alterar o <b>Local</b> de cada equipamento. Os demais dados só o supervisor altera.</div>' + vCliEquip(true) : (editaCli && !exc ? vPuxaInv(c) : "") + ro(vCliEquip(), editaCli);
        }
        else if (S.tab === "visitas" && !exc) h += vCliVisitas();
        else if (S.tab === "acesso" && !exc) h += vCliAcesso();
        else if (S.tab === "vistoria" && !exc) h += vCliVistoria();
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
      /* ---- Equipamentos do cliente puxados do Inventário (inventario.html) ----
         tipos marcados "Todos" no inventário ou com até 3 dispositivos: 1 equipamento por dispositivo (nome = TAG, local = pavimento);
         os demais viram 1 equipamento agrupado por tipo ("Câmeras fixas (80)"). Puxar SUBSTITUI a lista: equipamentos criados à mão
         (ou ligados a dispositivos/tipos que saíram do inventário) são apagados; fica só o que vem do inventário. */
      function planoPuxa(c) {
        // canal/posição VAZIO não é equipamento: não entra nem na contagem dos grupos
        const todos = REGRAS.ativos(invDoCliente(c));
        const L = todos.filter((d) => d.tipoCat && S.cat.tipos.some((t) => t.id === d.tipoCat));
        const semTipo = todos.length - L.length;
        const grupos = {};
        L.forEach((d) => (grupos[d.tipoCat] = grupos[d.tipoCat] || []).push(d));
        const eqs = c.eqs || [];
        const novos = [],
          muda = [],
          usados = new Set();
        for (const [tid, ds] of Object.entries(grupos)) {
          const t = tp(tid);
          // quadros/switches, NVRs e centrais entram sempre um a um (cada um tem nome e situação próprios)
          const indiv = (S.invSel || {})[tid] === "todos" || ds.length <= 3 || ds.every((d) => ehQuadroD(d) || /\b(NVR|DVR|CENTRAL)\b/.test(semAc(d.tipo).toUpperCase()));
          if (indiv)
            ds.forEach((d) => {
              const ex = eqs.find((e) => e.invId === d.id) || eqs.find((e) => !e.invId && !e.invTipo && e.tipo === tid && semAc(e.nome).trim().toUpperCase() === semAc(d.tag).trim().toUpperCase());
              const alvo = { invId: d.id, tipo: tid, nome: d.tag || d.id, local: d.pav || "" };
              if (ex) usados.add(ex);
              if (!ex) novos.push(alvo);
              else if (ex.invId !== d.id || ex.nome !== alvo.nome || (!ex.local && alvo.local)) muda.push([ex, alvo]);
            });
          else {
            const nome = `${t.nome} (${ds.length})`;
            const pavs = [...new Set(ds.map((d) => d.pav).filter(Boolean))];
            const alvo = { invTipo: tid, tipo: tid, nome, local: pavs.length && pavs.length <= 4 ? pavs.join(", ") : pavs.length ? pavs.length + " pavimentos" : "" };
            const ex = eqs.find((e) => e.invTipo === tid);
            if (ex) usados.add(ex);
            if (!ex) novos.push(alvo);
            else if (ex.nome !== nome) muda.push([ex, alvo]);
          }
        }
        const remove = eqs.filter((e) => !usados.has(e));
        return { total: L.length, semTipo, novos, muda, remove };
      }
      function vPuxaInv(c) {
        if (!S.invCli[c.id]) invDoCliente(c);
        const ci = S.invCli[c.id];
        if (!ci || !ci.ok) return '<div class="card"><p class="sm">Verificando o inventário deste cliente…</p></div>';
        if (!ci.itens.length)
          return `<div class="card"><b class="rd">Inventário</b><p class="sm" style="margin:4px 0 8px">${ci.erro ? `Não consegui ler o inventário deste cliente (${esc(ci.erro)}).` : "Este cliente ainda não tem inventário. Importe a planilha ou crie pelo catálogo no Inventário; depois os equipamentos podem ser puxados para cá."}</p><a class="b o s" href="inventario.html" style="display:inline-block;text-decoration:none">Abrir o Inventário</a></div>`;
        const P = planoPuxa(c);
        const ab = S.puxaAb;
        const lista = (l, f) => l.map(f).join("");
        return `<div class="card"><div class="t" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><span><b class="rd">Inventário</b> <span class="sm">${P.total} dispositivo(s) com tipo do catálogo${P.semTipo ? ` · ${P.semTipo} sem tipo (ligue na aba Catálogo do inventário)` : ""}</span></span>
  ${P.novos.length || P.muda.length || P.remove.length ? `<button class="b s" data-a="puxaVer" style="margin:0">${ab ? "Fechar" : `Puxar do inventário (${P.novos.length} novo(s)${P.muda.length ? ", " + P.muda.length + " a atualizar" : ""}${P.remove.length ? ", " + P.remove.length + " a apagar" : ""})`}</button>` : '<span class="chip ok">em dia com o inventário</span>'}</div>
  ${
    ab && (P.novos.length || P.muda.length || P.remove.length)
      ? `<p class="sm" style="margin-top:8px">A lista de equipamentos é substituída pelo inventário. Tipos com até 3 dispositivos (ou marcados "Todos" no inventário) entram um a um, com a TAG como nome e o pavimento como local. Os outros entram agrupados por tipo. Equipamentos criados à mão aqui, ou que não existem mais no inventário, são apagados.</p>
  ${P.novos.length ? `<b class="sm">Novos</b>${lista(P.novos, (x) => `<div class="sm">+ ${esc(tp(x.tipo).sis)} · ${esc(tp(x.tipo).nome)} — <b>${esc(x.nome)}</b>${x.local ? " · " + esc(x.local) : ""}</div>`)}` : ""}
  ${P.muda.length ? `<b class="sm">Atualizar</b>${lista(P.muda, ([e, x]) => `<div class="sm">~ ${e.nome === x.nome ? `<b>${esc(x.nome)}</b> (passa a ficar ligado ao inventário)` : `${esc(e.nome || "(sem nome)")} → <b>${esc(x.nome)}</b>`}${x.local && !e.local ? " · local " + esc(x.local) : ""}</div>`)}` : ""}
  ${P.remove.length ? `<b class="sm rd">Apagar</b>${lista(P.remove, (e) => `<div class="sm">− ${esc(tp(e.tipo).sis)} · ${esc(tp(e.tipo).nome)} — <b>${esc(e.nome || "(sem nome)")}</b>${e.local ? " · " + esc(e.local) : ""}${(e.atv || []).length ? " <i>(tem atividades próprias)</i>" : ""}</div>`)}` : ""}
  <button class="b" data-a="puxaInv" style="margin-top:8px">Confirmar</button>`
      : ""
  }</div>`;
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
      ) => `<div class="li"><div class="t"><b>${bd(v.data)}</b><span><span class="chip ${v.tipo === "corretiva" ? "am" : ""}">${v.tipo === "corretiva" ? "Corretiva" : "Preventiva"}</span> <span class="chip ${v.status === "encerrada" ? "ok" : "warn"}">${v.status === "encerrada" ? "Encerrada" : "Rascunho"}</span></span></div>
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
      /* ---- Inventário (inventario.html): a pendência escolhe o dispositivo e pode mudar a situação dele ---- */
      const SIT_DISP = ["ONLINE", "OPERANDO", "FALHA", "OFFLINE"];
      // causas de falha (a mesma lista está no inventário). O "problema" é o caso real (ex.: Fibra 01 – ETE), guardado no inventário do cliente.
      const { CAUSAS, ST_OK: SIT_OK, sisCat: sisCatDe, ehQuadro: ehQuadroD } = REGRAS; // mesmas regras do inventário (regras.js)
      const nomeCausa = (id) => REGRAS.causaDe(id).n;
      function campoCausa(b, c) {
        const sel = fSel(b + ".causa", "Causa do problema", CAUSAS.map((x) => [x.id, x.g === "—" ? x.n : `${x.g} · ${x.n}`]));
        const ci = c && S.invCli[c.id];
        if (!ci || !ci.temMeta) return sel;
        const atual = val(b + ".problemaId") || "";
        const probs = (ci.probs || []).filter((x) => x.status !== "resolvido" || x.id === atual);
        return sel + fSel(b + ".problemaId", "Faz parte do problema (opcional)", [["", "— nenhum —"], ...probs.map((x) => [x.id, x.nome + (x.status === "resolvido" ? " (resolvido)" : "")]), ["__novo", "+ novo problema…"]]);
      }
      // cria um problema novo no inventário do cliente (a partir da pendência)
      async function criaProblema(c, nome, causa) {
        const x = { id: uid(), causa: causa || "diag", nome, status: "aberto", obs: "", localId: "", localTag: "", criadoEm: hoje(), criadoPor: S.me.nome || "", atualizadoEm: bd(hoje()), atualizadoPor: S.me.nome || "" };
        // sobre o que está no banco agora: não apaga problema ou decisão que outra pessoa acabou de salvar
        if (!(await DB.atualiza("inventarioMeta", c.id, (meta) => void (meta.problemas = [...(meta.problemas || []), x])))) throw new Error("o cliente não tem inventário");
        const ci = S.invCli[c.id];
        if (ci) ci.probs = [...(ci.probs || []), x];
        if (DB.audit) DB.audit("registrou problema", "inventarioMeta", c.id, `${c.unidade || ""} · ${nome}`);
        return x;
      }
      const semAc = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      S.invCli = {}; // clienteId -> { itens: [...] } (dispositivos do inventário, carregados quando precisa)
      function invDoCliente(c) {
        if (!c || !c.id) return [];
        const x = S.invCli[c.id];
        if (x && Date.now() - x.t < 600000) return x.itens; // relê o inventário a cada 10 minutos
        S.invCli[c.id] = { itens: x ? x.itens : [], t: Date.now() };
        (async () => {
          try {
            const [docs, cfg, meta] = await Promise.all([DB.list("inventario", fCli(c)), DB.get("inventarioConfig", "geral").catch(() => null), DB.get("inventarioMeta", c.id).catch(() => null)]);
            const mapa = (cfg && cfg.mapa) || {};
            S.invSel = (cfg && cfg.selecao) || {};
            const itens = [];
            docs.forEach((d) =>
              (d.itens || []).forEach((it) =>
                itens.push({ id: it.id, sis: d.sistema, tag: it.tag || "", ip: it.ip || "", pav: it.pav || "", tipo: it.tipo || "", status: REGRAS.normStatus(it.status), quadro: it.quadro || "", tipoCat: it.tipoCat || mapa[`${d.sistema}|${String(it.tipo || "").toUpperCase()}`] || "" }),
              ),
            );
            const probs = ((meta && meta.problemas) || []).filter((x) => !x.excluido);
            const mudou = JSON.stringify([itens, probs]) !== JSON.stringify([S.invCli[c.id].itens, S.invCli[c.id].probs]) || !S.invCli[c.id].ok;
            S.invCli[c.id] = { itens, probs, temMeta: !!meta, t: Date.now(), ok: true };
            if (mudou) render();
          } catch (e) {
            console.warn("inventário do cliente", e.code || e.message);
            S.invCli[c.id] = { itens: [], t: Date.now(), ok: true, erro: e.code || e.message };
            render();
          }
        })();
        return [];
      }
      const cliDoPath = (b) => (b.startsWith("pc.") ? S.cli : S.vcli);
      // dispositivos oferecidos para a pendência: só os do sistema dela, com os do mesmo tipo primeiro
      function listaDisp(b, c) {
        const L = invDoCliente(c);
        const tId = val(b + ".tipoId"),
          t = tId && S.cat.tipos.find((x) => x.id === tId),
          sis = (t && t.sis) || val(b + ".sis") || "";
        const doSis = sis ? L.filter((d) => sisCatDe(d.sis) === sis) : L;
        return { L, sis, tId, lista: doSis.length ? doSis : L, filtrou: !!sis && doSis.length > 0 };
      }
      function opcoesDisp(b, c, filtro) {
        const { L, tId, lista } = listaDisp(b, c);
        const atualId = val(b + ".dispId") || "";
        const f = semAc(filtro || "").toUpperCase().trim();
        const txt = (d) => [d.tag || "(sem TAG)", d.ip, d.pav, d.id].filter(Boolean).join(" · ");
        let l = f ? lista.filter((d) => semAc(txt(d) + " " + d.tipo).toUpperCase().includes(f)) : lista;
        const atual = L.find((d) => d.id === atualId);
        if (atual && !l.includes(atual)) l = [atual, ...l]; // o escolhido continua aparecendo
        const grupos = new Map();
        l.forEach((d) => {
          const g = (d.sis ? d.sis + " · " : "") + (d.tipo || "Sem tipo");
          (grupos.get(g) || grupos.set(g, { g, mesmo: !!tId && d.tipoCat === tId, it: [] }).get(g)).it.push(d);
        });
        const gs = [...grupos.values()].sort((x, y) => y.mesmo - x.mesmo || x.g.localeCompare(y.g, "pt-BR"));
        gs.forEach((x) => x.it.sort((a, z) => String(a.tag || a.id).localeCompare(String(z.tag || z.id), "pt-BR", { numeric: true })));
        return (
          `<option value="">${f && !l.length ? "— nada encontrado —" : "— escolha o dispositivo —"}</option>` +
          gs.map((x) => `<optgroup label="${esc(x.g + (x.mesmo ? " (tipo da pendência)" : "") + " · " + x.it.length)}">${x.it.map((d) => `<option value="${esc(d.id)}"${d.id === atualId ? " selected" : ""}>${esc(txt(d))}</option>`).join("")}</optgroup>`).join("")
        );
      }
      function campoDisp(b, c) {
        const { L, sis, lista, filtrou } = listaDisp(b, c);
        if (!L.length) return { inp: "", sit: "" };
        const atual = L.find((d) => d.id === val(b + ".dispId"));
        const rot = filtrou ? `Dispositivo do inventário · ${esc(sis)} (${lista.length})` : `Dispositivo do inventário (${L.length})`;
        const inp = `<div><label>${rot}</label>${lista.length > 25 ? `<input data-dfil="${esc(b)}" placeholder="Filtrar a lista: TAG, IP, pavimento ou tipo" autocomplete="off" style="margin-bottom:6px">` : ""}<select data-disp="${esc(b)}">${opcoesDisp(b, c)}</select>${atual ? `<div class="sm" data-dsit="${esc(atual.id)}">${esc(atual.sis)} · situação no inventário: <b>${esc(atual.status || "—")}</b></div>` : !filtrou ? '<div class="sm">Escolha o tipo de equipamento para ver só os dispositivos do sistema da pendência.</div>' : ""}</div>`;
        let sit = atual ? fSel(b + ".dispStatus", "Situação do dispositivo (vai para o inventário)", [["", "— não alterar —"], ...SIT_DISP.map((x) => [x, x])]) : "";
        if (atual && ehQuadroD(atual)) {
          const lig = ligadosD(L, atual),
            sr = lig.filter(REGRAS.semRede);
          sit += `<div class="sm" style="grid-column:1/-1">Quadro de distribuição: ${lig.length} dispositivo(s) ligado(s), <b>${sr.length} sem rede</b>${sr.length ? ": " + sr.slice(0, 40).map((d) => esc(d.tag || d.id)).join(", ") + (sr.length > 40 ? "…" : "") : ""}. Ao marcar ONLINE, o sistema pergunta se eles voltam junto.</div>`;
        }
        return { inp, sit };
      }
      // quadros de distribuição: dispositivos do tipo QUADRO…; os outros dizem de qual quadro recebem rede (campo quadro = TAG do quadro)
      const ligadosD = (L, q) => REGRAS.ligadosAo({ x: { itens: L } }, q).map((x) => x.it); // sem os VAZIO
      // quadro voltou: pergunta e devolve para ONLINE os dispositivos ligados a ele que estavam sem rede
      // situação mudada pelo diário: acerta também o resumo do inventário (cartões da lista de inventários e comando de voz)
      async function ajustaResumoD(clienteId, trocas) {
        if (!clienteId || !trocas.length) return;
        try {
          await DB.atualiza("inventarioMeta", clienteId, (m) => {
            if (!m.resumo || !m.resumo.status) return false;
            trocas.forEach(([sis, a, b]) => REGRAS.trocaNoResumo(m.resumo, sis, a, b));
            const d = new Date();
            m.atualizadoEm = `${bd(hoje())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
            m.atualizadoPor = S.me.nome || "";
          });
        } catch (e) {
          console.warn("resumo do inventário", e.code || e.message);
        }
      }
      async function cascataQuadroD(p) {
        const ci = S.invCli[p.clienteId],
          L = ci ? ci.itens : [];
        const q = L.find((d) => d.id === p.dispId);
        if (!q || !ehQuadroD(q)) return;
        const sr = ligadosD(L, q).filter(REGRAS.semRede);
        if (!sr.length || !confirm(`O quadro ${q.tag} voltou (${p.dispStatus}).\n\nMarcar também como ONLINE os ${sr.length} dispositivo(s) ligados a ele que estão sem rede?`)) return;
        const porSis = {};
        sr.forEach((d) => (porSis[d.sis] = porSis[d.sis] || []).push(d.id));
        const d0 = new Date(),
          quando = `${bd(hoje())} ${pad(d0.getHours())}:${pad(d0.getMinutes())}`;
        let n = 0;
        const trocas = [];
        for (const [sis, ids] of Object.entries(porSis))
          await naFila(async () => {
            const id = `${p.clienteId}__${semAc(sis).toUpperCase()}`;
            let k = 0;
            let tr = [];
            await DB.atualiza("inventario", id, (doc) => {
              k = 0;
              tr = [];
              (doc.itens || []).forEach((it) => {
                if (!ids.includes(it.id) || !REGRAS.semRede(it)) return;
                tr.push([sis, it.status, "ONLINE"]);
                it.statusOrigem = { pendId: p.id, titulo: "Quadro " + q.tag + " voltou", antes: it.status, depois: "ONLINE", em: quando, por: S.me.nome || "" };
                it.status = "ONLINE";
                it.alteradoEm = quando;
                it.alteradoPor = S.me.nome || "";
                k++;
              });
              if (!k) return false;
              doc.atualizadoEm = quando;
              doc.atualizadoPor = S.me.nome || "";
            });
            n += k;
            trocas.push(...tr);
          });
        await ajustaResumoD(p.clienteId, trocas);
        // as pendências abertas desses dispositivos passam a mostrar a situação nova (a conclusão continua com quem atender)
        const volta = new Set(sr.map((d) => d.id));
        for (const x of S.pendAbertas.filter((y) => y.clienteId === p.clienteId && y.id !== p.id && volta.has(y.dispId)))
          await DB.muda("pendencias", x.id, { dispStatus: "ONLINE", dispAplicado: `${x.dispId}|ONLINE` }, { historico: [{ data: hoje(), hora: horaHM(), ts: Date.now(), status: "Atualizada", por: S.me.nome || "", alt: [{ c: "Situação do dispositivo", de: x.dispStatus || "", para: "ONLINE" }] }] }).catch((e) => console.warn("situação na pendência", x.id, e.code || e.message));
        sr.forEach((d) => (d.status = "ONLINE"));
        if (DB.audit) DB.audit("quadro voltou: dispositivos ligados para ONLINE", "inventario", p.clienteId, `${q.tag} · ${n}`);
        toast(`${n} dispositivo(s) do quadro ${q.tag} voltaram para ONLINE no inventário`);
      }
      // grava no inventário a situação escolhida na pendência (só quando muda; não impede salvar a pendência)
      const dispEmCurso = new Map();
      let filaInv = Promise.resolve(); // uma gravação de inventário por vez (várias pendências podem mexer no mesmo documento)
      const naFila = (fn) => (filaInv = filaInv.then(fn, fn));
      const chaveDisp = (p) => `${p.dispId}|${p.dispStatus}`;
      const faltaDisp = (p) => !!(p && p.dispId && p.dispStatus && p.dispSis && p.clienteId) && p.dispAplicado !== chaveDisp(p);
      // leva a situação ao inventário e anota na pendência que chegou lá
      async function levaDisp(p, dono, ate) {
        const chave = chaveDisp(p);
        await aplicaDisp(p, ate);
        if (p.dispAplicado !== chave) return false;
        if (dono && dono.base && chaveDisp(dono.base) === chave) dono.base.dispAplicado = chave;
        await DB.muda("pendencias", p.id, { dispAplicado: chave });
        return true;
      }
      // situações que ficaram sem chegar ao inventário (rede caiu, página fechada): tenta de novo ao abrir o sistema e quando a internet volta
      let retomando = false;
      async function retomaDisp() {
        if (retomando || !S.ready || !S.me || !navigator.onLine) return;
        retomando = true;
        try {
          for (const p of await DB.list("pendencias", filtro({ dispAplicado: "?" }))) {
            if (!faltaDisp(p)) continue;
            const h = (p.historico || []).map((x) => +x.ts || 0);
            await levaDisp(p, null, Math.max(0, ...h)).catch((e) => console.warn("situação do dispositivo", p.id, e.code || e.message));
          }
        } catch (e) {
          console.warn("situações pendentes", e.code || e.message);
        } finally {
          retomando = false;
        }
      }
      window.addEventListener("online", () => setTimeout(retomaDisp, 3000));
      const msDe = (s) => {
        const m = String(s || "").match(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/); // "28/12/2026 17:57"
        return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]).getTime() : 0;
      };
      // ate = hora da última alteração da pendência: se o dispositivo foi alterado no inventário DEPOIS disso, vale o que está lá
      async function aplicaDisp(p, ate) {
        if (!faltaDisp(p)) return p;
        const chave = chaveDisp(p);
        const k = p.id + "|" + chave;
        if (dispEmCurso.has(k)) {
          if (await dispEmCurso.get(k)) p.dispAplicado = chave;
          return p;
        }
        let fim;
        dispEmCurso.set(k, new Promise((r) => (fim = r)));
        try {
          const id = `${p.clienteId}__${semAc(p.dispSis).toUpperCase()}`;
          await naFila(async () => {
            let achou = false,
              antes = "";
            const mudou = await DB.atualiza("inventario", id, (doc) => {
              const it = (doc.itens || []).find((x) => x.id === p.dispId);
              achou = !!it;
              if (!it || it.status === p.dispStatus) return false; // não achou ou já está assim: nada a gravar
              if (ate && msDe(it.alteradoEm) > ate + 60000) return false; // tentativa atrasada: o inventário já foi atualizado depois
              const d = new Date(),
                quando = `${bd(hoje())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
              antes = it.status || "";
              it.statusOrigem = { pendId: p.id, titulo: p.titulo || "", antes, depois: p.dispStatus, em: quando, por: S.me.nome || "" };
              it.status = p.dispStatus;
              it.alteradoEm = quando;
              it.alteradoPor = S.me.nome || "";
              doc.atualizadoEm = quando;
              doc.atualizadoPor = S.me.nome || "";
            });
            if (!achou) throw new Error("dispositivo não encontrado no inventário");
            if (mudou && DB.audit) DB.audit("situação do dispositivo pela pendência", "inventario", id, `${p.dispId} ${antes || "—"} → ${p.dispStatus} · ${p.titulo || ""}`);
            if (mudou) await ajustaResumoD(p.clienteId, [[p.dispSis, antes, p.dispStatus]]);
          });
          p.dispAplicado = chave;
          [...(S.pc || []), ...((S.visit && S.visit.pend) || [])].forEach((x) => x.id === p.id && (x.dispAplicado = chave));
          const ci = S.invCli[p.clienteId],
            xi = ci && ci.itens.find((y) => y.id === p.dispId);
          if (xi) xi.status = p.dispStatus;
          document.querySelectorAll("[data-dsit]").forEach((el) => el.dataset.dsit === p.dispId && (el.querySelector("b").textContent = p.dispStatus));
          fim(true);
          if (SIT_OK.includes(p.dispStatus)) cascataQuadroD(p).catch((e) => console.warn(e));
        } catch (e) {
          console.warn(e);
          fim(false);
          toast("A pendência foi salva. A situação do dispositivo ainda não chegou ao inventário (" + (e.code === "permission-denied" ? "sem permissão" : e.code === "unavailable" || !navigator.onLine ? "sem internet: vou tentar de novo sozinho" : e.code || e.message) + ")");
        } finally {
          dispEmCurso.delete(k);
        }
        return p;
      }
      // ao concluir: se o dispositivo ficou como OFFLINE/FALHA, pergunta se volta para ONLINE
      function perguntaOnline(p, cliId) {
        if (!p || !p.dispId) return false;
        const ci = S.invCli[cliId || p.clienteId],
          L = ci ? ci.itens : [];
        const d = L.find((x) => x.id === p.dispId);
        // vale a situação escolhida agora na pendência; se ela já foi aplicada, vale a do inventário (pode ter mudado depois)
        const pedida = p.dispStatus && p.dispAplicado !== `${p.dispId}|${p.dispStatus}` ? p.dispStatus : "";
        const agora = pedida || (d ? d.status : p.dispStatus) || "";
        if (!agora || SIT_OK.includes(agora) || agora === "VAZIO") return false;
        if (!confirm(`O dispositivo ${p.dispTag || p.dispId} está como ${agora} no inventário.\n\nMarcar como ONLINE ao concluir?`)) return false;
        p.dispStatus = "ONLINE";
        return true;
      }
      const itemFields = (b, semStatus, soSolucao, c) => {
        const dsp = campoDisp(b, c);
        const a1 =
          '<div class="g">' +
          fIn(b + ".titulo", "Equipamento / assunto") +
          fSel(b + ".tipoId", "Tipo de equipamento (todos do catálogo)", [["", "— nenhum / assunto geral —"], ...S.cat.tipos.map((t) => [t.id, `${t.sis} · ${t.nome}`])]) +
          (c && c.eqs && c.eqs.length ? fSel(b + ".eqId", "Equipamento do cliente (opcional)", eqOpcoes(c)) : "") +
          "</div>" +
          (dsp.inp ? `<div class="g">${dsp.inp}${soSolucao ? "" : dsp.sit}</div>` : "") +
          (soSolucao ? "" : `<div class="g">${campoCausa(b, c)}</div>`) +
          fTa(b + ".problema", "Problema reportado", { rows: 2 }) +
          fTa(b + ".diag", "Diagnóstico", { rows: 2 });
        const ac = fTa(b + ".acoes", "Ações executadas (uma por linha)", { lines: true, rows: 3 });
        const sol = fTa(b + ".solucao", "Solução proposta", { rows: 2 });
        const ob = fTa(b + ".obs", "Observação técnica", { rows: 2 }) + fTa(b + ".texto", "Texto livre (opcional)", { rows: 2 });
        const st = semStatus ? "" : fIn(b + ".status", "Status", { list: "dlStatus" });
        // quem conclui a pendência de outro técnico escreve ações, solução, observação e texto livre; o resto fica travado
        return soSolucao ? ro(a1, false) + `<div class="g">${dsp.sit || ""}${campoCausa(b, c)}</div>` + ac + sol + ob + ro(st, false) : a1 + ac + sol + ob + st;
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
    <div class="sm" style="margin:6px 0">Aberta${p.criadaPorNome ? " por " + esc(p.criadaPorNome) : ""} em ${bd(p.criada)}${p.status ? " · " + esc(p.status) : ""}${p.dispId ? ` · Dispositivo: <b>${esc(p.dispTag || p.dispId)}</b>${p.dispStatus ? ` (${esc(p.dispStatus)})` : ""}` : ""}${p.causa && p.causa !== "diag" ? ` · Causa: <b>${esc(nomeCausa(p.causa))}</b>` : ""}${p.problemaNome ? ` · Problema: <b>${esc(p.problemaNome)}</b>` : ""}</div>
    ${full ? "" : '<p class="sm">Você pode preencher ações executadas, solução proposta, observação técnica e texto livre, e concluir. O restante só quem abriu, o supervisor e o admin alteram.</p>'}
    ${itemFields(`pc.${i}`, false, !full, c)}
    ${(p.historico || []).length ? `<details class="hist"><summary>Histórico de alterações (${p.historico.length})</summary>${[...p.historico].sort((x, y) => (x.ts || 0) - (y.ts || 0) || String(x.data || "").localeCompare(String(y.data || ""))).map((h) => `<div class="hl"><b>${bd(h.data)}${h.hora ? " " + esc(h.hora) : ""}</b> · ${esc(h.status || "")}${h.por ? " · " + esc(h.por) : ""}${(h.alt || []).map((a) => `<div class="sm hlc"><i>${esc(a.c)}:</i> ${a.de ? "<s>" + esc(legHist(a.c, a.de)) + "</s> para " : ""}${esc(legHist(a.c, a.para)) || "(vazio)"}</div>`).join("")}</div>`).join("")}</details>` : ""}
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
        let h = `<div class="card cinl"><button class="b volta s" data-a="goHome">Início</button><h3>${esc(c.unidade)}</h3><span class="chip${prev ? "" : " am"}">${prev ? "Preventiva" : "Corretiva"}</span>${v.status === "encerrada" && edita ? '<div class="note">Visita encerrada. Se alterar algo, gere o Word de novo para atualizar o relatório.</div>' : ""}
  ${v.excecao ? `<div class="note">Visita em exceção: cliente da ${esc(eqNome(v.equipeId))}. O relatório sai com o nome da ${esc(eqNome(v.equipeAutorId))}.</div>` : ""}${edita ? "" : `<div class="note">Visita de ${esc(v.autorNome || v.tecnicos || "outro usuário")}. Você pode ver e baixar o Word, mas não alterar.</div>${v.snap ? '<button class="b" data-a="dlAtual">Baixar Word</button>' : ""}`}</div>`;
        let b = `<div class="card"><div class="g">${fIn("visit.data", "Data", { type: "date" })}${fIn("visit.tecnicos", "Técnicos", { list: "dlTec" })}${fIn("visit.ini", "Início", { type: "time" })}${fIn("visit.fim", "Término", { type: "time" })}${fIn("visit.numero", "Nº do relatório")}${fIn("visit.hora", "Hora (cabeçalho)", { type: "time" })}${fIn("visit.custo", "Custo (R$)")}${fSel(
    "visit.corr",
    "Correção",
    CORRECOES.map((x) => [x, x]),
  )}</div></div>`;
        if (prev) b += vSistemasVisita();
        b += `<div class="card"><h2>${prev ? "Corretivas técnicas" : "Atendimento corretivo"}</h2>${prev ? '<p class="sm">Preencha só se houve correção nesta visita. Se desmarcar "Resolvido", o item vira pendência do cliente.</p>' : '<p class="sm">Se desmarcar "Resolvido", o item vira pendência do cliente.</p>'}
  ${v.itens.map((it, i) => `<div class="eq">${itemFields("visit.itens." + i, false, false, c)}${fChk(`visit.itens.${i}.resolvido`, "Resolvido nesta visita")}<button class="b o s" data-a="delItem" data-i="${i}">remover</button></div>`).join("")}
  <button class="b o" data-a="addItem">+ ${prev ? "corretiva" : "item atendido"}</button></div>`;
        b += `<div class="card"><h2>Pendências do cliente</h2>${v.pend.length ? "" : '<p class="sm">Nenhuma pendência em aberto.</p>'}
  ${v.pend
    .map((p, i) => {
      const full = podeEditarPend(p);
      return `<div class="eq"><b>${esc(p.titulo || "(sem título)")}</b>${p.dispId ? ` <span class="sm">· ${esc(p.dispTag || p.dispId)}${p.dispStatus ? " (" + esc(p.dispStatus) + ")" : ""}</span>` : ""}${full ? fIn(`visit.pend.${i}.status`, "Status", { list: "dlStatus" }) : `<p class="sm">Status: ${esc(p.status || "")} · aberta por ${esc(p.criadaPorNome || "outro usuário")}. Aqui você só escreve a solução e conclui.</p>`}${fChk(`visit.pend.${i}.concluir`, "Concluída nesta visita")}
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
          const doSis = c.eqs.filter((e) => tp(e.tipo).sis === s.sigla);
          const compacto = doSis.length > 25; // muitos equipamentos: atividades recolhidas (a tela fica leve)
          h += card(
            esc(s.sigla),
            `<p class="sm">Fica no relatório só o que estiver marcado. Desmarque os equipamentos em que <b>não</b> foi feita a preventiva.${compacto ? ` São ${doSis.length} equipamentos: as atividades do perfil já contam como feitas; toque em "Atividades e status" só no equipamento em que algo for diferente.` : ""}</p><div class="row" style="margin-bottom:6px"><button class="b o s" data-a="verTodos" data-sg="${esc(s.sigla)}" data-m="1" style="margin:0">Marcar todos</button><button class="b o s" data-a="verTodos" data-sg="${esc(s.sigla)}" data-m="0" style="margin:0">Desmarcar todos</button></div>` +
            c.eqs
              .filter((e) => tp(e.tipo).sis === s.sigla)
              .map((e) => {
                const t = tp(e.tipo),
                  st = v.ver[e.id] || {};
                const fechado = compacto && !(S.eqAtvAb || {})[e.id];
                return (
                  `<div class="eq">${fChk(`visit.ver.${e.id}.off`, `<b>${esc(nomeEq(c, e))}</b> <small>${esc(e.local)}</small>`, { inv: true, r: true })}` +
                  (compacto && !st.off ? `<button class="b o s" data-a="eqAtv" data-e="${esc(e.id)}" style="margin:2px 0 4px">${fechado ? "Atividades e status" : "Fechar"}</button>${fechado && (Object.values(st.no || {}).some(Boolean) || (st.st && st.st !== STATUS_EQ[0])) ? ' <span class="chip warn">alterado</span>' : ""}` : "") +
                  (st.off || fechado
                    ? ""
                    : selInvBloco(e, st) +
                      atvDe(e)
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

      /* ---- preventiva em parte de um grupo do inventário ("Câmeras fixas (80)"):
         o técnico marca em quais dispositivos fez a preventiva; todos recebem as mesmas atividades.
         Fica em visit.ver[eqId].sel = [ids do inventário]. Vazio = ainda não escolhidos (relatório sai só com o grupo). */
      function dispsDoGrupo(c, e) {
        return invDoCliente(c)
          .filter((d) => d.tipoCat === e.invTipo && !REGRAS.ehVazio(d))
          .sort((a, b) => REGRAS.cmpPav(a.pav, b.pav) || String(a.tag).localeCompare(String(b.tag), "pt", { numeric: true }));
      }
      // nome do equipamento; no grupo do inventário a quantidade é contada agora (o nome gravado pode ser de antes de um dispositivo virar VAZIO)
      const nomeEq = (c, e) => {
        const n = e.invTipo ? dispsDoGrupo(c, e).length : 0;
        return n ? `${tp(e.tipo).nome} (${n})` : e.nome;
      };
      function selInvBloco(e, st) {
        if (!e.invTipo) return "";
        const c = S.vcli;
        const ds = dispsDoGrupo(c, e);
        const ci = S.invCli[c.id];
        if (!ds.length) return ci && ci.ok ? "" : '<p class="sm">Carregando os dispositivos do inventário…</p>';
        const sel = new Set(st.sel || []);
        const n = ds.filter((d) => sel.has(d.id)).length;
        const ab = S.selAb === e.id;
        const q = ((S.selQ || {})[e.id] || "").trim().toLowerCase();
        const chave = (d) => [d.tag, d.pav, d.ip, d.status].join(" ").toLowerCase();
        let lista = "";
        if (ab) {
          const porPav = {};
          ds.forEach((d) => (porPav[d.pav || "Sem pavimento"] = porPav[d.pav || "Sem pavimento"] || []).push(d));
          lista =
            `<div class="row" style="margin:6px 0;align-items:center"><input data-selq="${esc(e.id)}" value="${esc((S.selQ || {})[e.id] || "")}" placeholder="Filtrar: TAG, pavimento, IP ou situação" autocomplete="off" style="flex:1;min-width:180px;margin:0">` +
            `<button class="b o s" data-a="selTodos" data-e="${esc(e.id)}" data-m="1" style="margin:0">Marcar ${q ? "os filtrados" : "todos"}</button><button class="b o s" data-a="selTodos" data-e="${esc(e.id)}" data-m="0" style="margin:0">Desmarcar ${q ? "os filtrados" : "todos"}</button></div>` +
            `<div style="max-height:360px;overflow:auto;border:1px solid #e3e3e3;border-radius:8px;padding:6px 8px">` +
            Object.entries(porPav)
              .map(
                ([pv, l]) =>
                  `<div data-selpav><div class="sm" style="font-weight:700;margin:6px 0 2px">${esc(pv)}</div>` +
                  l
                    .map(
                      (d) =>
                        `<label data-selt="${esc(chave(d))}" style="display:flex;gap:8px;align-items:center;margin:2px 0;font-weight:400${q && !chave(d).includes(q) ? ";display:none" : ""}"><input type="checkbox" data-selinv="${esc(e.id)}" value="${esc(d.id)}"${sel.has(d.id) ? " checked" : ""} style="width:auto;margin:0"> <span>${esc(d.tag || d.id)}</span>${d.status && d.status !== "ONLINE" && d.status !== "OPERANDO" ? ` <span class="chip warn">${esc(d.status)}</span>` : ""}</label>`,
                    )
                    .join("") +
                  "</div>",
              )
              .join("") +
            "</div>";
        }
        return (
          `<div class="note info"><div class="row" style="align-items:center;margin:0"><span><b>Dispositivos com preventiva:</b> <span data-selcnt="${esc(e.id)}" data-tot="${ds.length}">${n} de ${ds.length}</span></span>` +
          `<button class="b ${ab ? "o " : ""}s" data-a="selAbre" data-e="${esc(e.id)}" style="margin:0">${ab ? "Fechar lista" : "Escolher dispositivos"}</button></div>` +
          (n ? "" : '<div class="sm">Ainda não escolhidos: o relatório sai só com o nome do grupo. Escolha em quais foi feita a preventiva; todos recebem as atividades marcadas abaixo.</div>') +
          lista +
          "</div>"
        );
      }
      // nome e TAGs do grupo no relatório quando a preventiva foi em parte dele
      function grupoNoRelatorio(c, e, st) {
        if (!e.invTipo) return null;
        const ds = dispsDoGrupo(c, e);
        const m = new Map(ds.map((d) => [d.id, d]));
        const ord = new Map(ds.map((d, i) => [d.id, i]));
        // dispositivo marcado que virou VAZIO ou saiu do inventário não entra no relatório
        const sel = (st.sel || []).filter((id) => !ds.length || m.has(id));
        if (!sel.length) return { nome: nmEq({ ...e, nome: nomeEq(c, e) }), disp: [] };
        const tags = sel
          .slice()
          .sort((a, b) => (ord.has(a) ? ord.get(a) : 1e9) - (ord.has(b) ? ord.get(b) : 1e9))
          .map((id) => (m.get(id) ? m.get(id).tag || id : id));
        return { nome: `${tp(e.tipo).nome} (${tags.length} de ${ds.length || tags.length})${e.local ? " (" + e.local + ")" : ""}`, disp: tags };
      }

      function vCatalogo() {
        const edita = pode("catalogo.editar");
        if (!S.catSis) {
          // nível 1: só os sistemas
          return `<div class="card"><label style="margin-top:0">Buscar equipamento no catálogo</label><input id="cbusca" value="${esc(S.catBusca)}" placeholder="Ex.: NVR, câmera, controladora…" autocomplete="off">
    ${edita ? '<button class="b" data-a="addSis">+ novo sistema</button>' : ""}<p class="sm">Tudo que está aqui vale para todas as equipes e clientes. Mudanças não alteram relatórios já encerrados.</p></div><div id="listaCat" class="card">${vCatLista()}</div>${edita ? vCatImport() : ""}`;
        }
        const si = S.cat.sis.findIndex((x) => x.sigla === S.catSis),
          sis = S.cat.sis[si];
        if (!sis) {
          S.catSis = "";
          return vCatalogo();
        }
        return `<div class="card"><div class="top"><button class="b volta s" data-a="catVolta" style="margin:0">Sistemas</button>${pode("catalogo.excluir") ? '<button class="b o s" data-a="delSis" style="margin:0">Excluir sistema</button>' : ""}</div>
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
      const diasEntre = REGRAS.diasEntre;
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
            listaDesde("pendencias", filtro({ aberta: false }), "concluidaEm", desde).then((l) => l.filter((x) => !x.desconsiderada)),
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
        const media = REGRAS.diasParaConcluir(p);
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
          media: media === null ? null : Math.round(media * 10) / 10,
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
                    ) => `<div class="li" style="cursor:default"><div class="t"><b>${bd(v.data)} · ${esc(nomeCliRel(v.clienteId, v.clienteNome))}</b><span><span class="chip ${v.tipo === "corretiva" ? "am" : ""}">${v.tipo === "corretiva" ? "Corretiva" : "Preventiva"}</span> <span class="chip ${v.status === "encerrada" ? "ok" : "warn"}">${v.status === "encerrada" ? "Encerrada" : "Em andamento"}</span>${v.excecao ? ' <span class="chip am">exceção</span>' : ""}</span></div>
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
          `<div class="top"><button class="b volta s" data-v="config" style="margin:0">Configurações</button><span class="chip ok">ao vivo</span></div>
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
            `<p class="sm">Baixa um arquivo com catálogo, clientes, visitas, pendências e inventário (sem logins e senhas)${S.me.papel === "admin" && !S.eqSel ? " de todas as equipes" : " da equipe"}.</p><button class="b" data-a="backup">Baixar backup</button>`,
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
          C.lista = (await listaDesde("pendencias", filtro({ aberta: false }), "concluidaEm", C.per === "todos" ? "" : diasAtras(+(C.per || 180)))).filter((x) => !x.desconsiderada);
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
        const topo = `<div class="card"><div class="top"><button class="b volta s" data-v="home" style="margin:0">Início</button><button class="b o s" data-a="concAtualiza" style="margin:0">Atualizar</button></div><div class="g">${fSel("conc.per", "Período", [["90", "Últimos 90 dias"], ["180", "Últimos 6 meses"], ["365", "Último ano"], ["todos", "Tudo (mais lento)"]], { r: true })}</div>${S.semIndice ? '<p class="sm">Índice do Firebase ainda não criado: lendo tudo.</p>' : ""}`;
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
        home: vHome,
        clientes: vClientes,
        cliente: vCliente,
        visita: vVisita,
        catalogo: vCatalogo,
        config: vConfig,
        usuarios: vUsuarios,
        relatorios: vRelatorios,
        simulados: vSimulados,
        concluidas: vConcluidas,
        auditoria: vAuditoriaPag,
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
          `<div class="main"><main class="painel" data-tela="${S.view}">` + VIEWS[S.view]() + "</main></div></div>" +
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
        } else if (root === "cli") {
          const c = S.cli;
          const dono = S.cliDono;
          later("cli:" + c.id, () => gravar("clientes", c.id, c, dono));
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
        } else if (root === "vs") {
          const v = S.vs;
          if (!v || v.status === "concluida") return;
          v.atualizadoEm = Date.now();
          v.atualizadoPor = (S.me && S.me.nome) || "";
          later("vs:" + v.id, () => gravar("scaVistorias", v.id, v));
        } else if (root === "pc") {
          const o = S.pc[+p.split(".")[1]];
          later("pc:" + o.id, () => commitPend(o), 900);
        }
      }
      const semTransitorios = ({ concluir, nova, _orig, ...r }) => r;
      // campos de pendência que a visita pode alterar; ao encerrar, só vai para o banco o que mudou NESTA visita
      // (o resto fica como está no banco — causa/problema/situação podem ter sido mudados no inventário enquanto a visita estava aberta)
      const CAMPOS_VISITA = ["titulo", "tipoId", "eqId", "problema", "diag", "acoes", "solucao", "obs", "texto", "status", "sis", "prioridade", "dispId", "dispSis", "dispTag", "dispIp", "dispPav", "dispStatus", "dispAplicado", "causa", "problemaId", "problemaNome"];
      const CAMPOS_OUTRO = ["acoes", "solucao", "obs", "texto", "dispStatus", "dispAplicado", "causa", "problemaId", "problemaNome"]; // pendência de outro técnico
      const fotoPend = (p) => JSON.parse(JSON.stringify(Object.fromEntries(CAMPOS_VISITA.map((k) => [k, p[k] === undefined ? null : p[k]]))));
      const mudouNaVisita = (p, k) => (p._orig ? JSON.stringify(p[k] === undefined ? null : p[k]) !== JSON.stringify(p._orig[k] === undefined ? null : p._orig[k]) : ["acoes", "solucao", "obs", "texto"].includes(k));

      document.addEventListener("input", (e) => {
        const el = e.target;
        if (el.dataset && el.dataset.selq !== undefined) {
          S.selQ = S.selQ || {};
          S.selQ[el.dataset.selq] = el.value;
          const q = el.value.trim().toLowerCase();
          document.querySelectorAll(`[data-selinv="${CSS.escape(el.dataset.selq)}"]`).forEach((cb) => {
            const lb = cb.closest("label");
            lb.style.display = !q || lb.dataset.selt.includes(q) ? "flex" : "none";
          });
          el.parentNode.querySelectorAll("[data-a=selTodos]").forEach((b) => (b.textContent = (b.dataset.m === "1" ? "Marcar " : "Desmarcar ") + (q ? "os filtrados" : "todos")));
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
        if (el.dataset.dfil !== undefined) {
          const b = el.dataset.dfil,
            sel = [...document.querySelectorAll("select[data-disp]")].find((x) => x.dataset.disp === b);
          if (sel) sel.innerHTML = opcoesDisp(b, cliDoPath(b), el.value);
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
        if (/\.problemaId$/.test(p)) {
          const b = p.replace(/\.problemaId$/, ""),
            cl = p.startsWith("pc.") ? S.cli : S.vcli;
          if (v === "__novo") {
            setPath(p, "");
            const nome = (prompt("Nome do problema (ex.: Fibra 01 – ETE, Falta de energia no rack do 2º andar):") || "").trim();
            if (nome)
              criaProblema(cl, nome, val(b + ".causa"))
                .then((x) => {
                  setPath(p, x.id);
                  setPath(b + ".problemaNome", x.nome);
                  if (!val(b + ".causa") || val(b + ".causa") === "diag") setPath(b + ".causa", x.causa);
                  if (p.startsWith("pc.")) S.pcAberto = S.pc[+p.split(".")[1]].id;
                  afterChange(p);
                  render();
                  toast("Problema criado");
                })
                .catch((e) => toast("Não consegui criar o problema: " + (e.code === "permission-denied" ? "sem permissão" : e.code || e.message)));
            else render();
            return;
          }
          const pr = ((S.invCli[cl && cl.id] || {}).probs || []).find((x) => x.id === v);
          setPath(b + ".problemaNome", pr ? pr.nome : "");
          if (pr && (!val(b + ".causa") || val(b + ".causa") === "diag")) setPath(b + ".causa", pr.causa);
          if (p.startsWith("pc.")) S.pcAberto = S.pc[+p.split(".")[1]].id;
          afterChange(p);
          render();
          return;
        }
        // marcou "Concluída nesta visita" / "Resolvido nesta visita": oferece voltar o dispositivo para ONLINE
        if (v === true && /^visit\.(pend\.\d+\.concluir|itens\.\d+\.resolvido)$/.test(p) && perguntaOnline(val(p.replace(/\.\w+$/, "")), S.vcli && S.vcli.id)) {
          afterChange(p);
          render();
          return;
        }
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
      document.addEventListener("change", (e) => {
        if (e.target.dataset && e.target.dataset.vsfoto !== undefined) {
          const fs = Array.from(e.target.files || []);
          e.target.value = "";
          vsFotoAdd(e.target.dataset.vsfoto, fs);
          return;
        }
        if (e.target.dataset && e.target.dataset.selinv !== undefined) {
          const v = S.visit,
            id = e.target.dataset.selinv;
          if (!v || !podeEditarVisita(v)) return;
          const st = (v.ver[id] = { ...(v.ver[id] || {}) });
          const s = new Set(st.sel || []);
          e.target.checked ? s.add(e.target.value) : s.delete(e.target.value);
          st.sel = [...s];
          afterChange("visit.ver");
          const cnt = document.querySelector(`[data-selcnt="${CSS.escape(id)}"]`);
          if (cnt) cnt.textContent = `${document.querySelectorAll(`[data-selinv="${CSS.escape(id)}"]:checked`).length} de ${cnt.dataset.tot}`;
          return;
        }
        if (e.target.dataset && e.target.dataset.disp !== undefined) {
          const b = e.target.dataset.disp,
            t = e.target.value.trim();
          const cliP = cliDoPath(b);
          const L = invDoCliente(cliP);
          const d = L.find((x) => x.id === t);
          // um dispositivo = uma pendência aberta (do MESMO cliente: os IDs do inventário se repetem entre clientes, ex.: CFTV-0028)
          const meuId = val(b + ".id") || val(b + ".pendId") || "";
          const outra = d && [...(S.pendAbertas || []), ...(S.pc || []), ...((S.visit && S.visit.pend) || [])].find((p) => REGRAS.pendAberta(p) && p.dispId === d.id && p.id !== meuId && (!p.clienteId || !cliP || p.clienteId === cliP.id));
          if (outra && b.startsWith("visit.") && REGRAS.pendAuto(outra)) toast(`${d.tag || d.id} já tem pendência aberta pelo inventário: este atendimento vai entrar nela, sem abrir outra.`);
          else if (outra) {
            // central, painel, controladora, NVR/DVR e servidor podem ter vários problemas diferentes ao mesmo tempo (ex.: laços de uma central)
            const multiplo = REGRAS.variasPendencias(d);
            if (!multiplo || !confirm(`${d.tag || d.id} já tem pendência aberta ("${outra.titulo || "sem título"}").\n\nÉ um problema DIFERENTE neste equipamento? OK para abrir outra pendência; Cancelar para usar a que já existe.`)) {
              e.target.value = val(b + ".dispId") || "";
              return void toast(`${d.tag || d.id} já tem pendência aberta ("${outra.titulo || "sem título"}"). Use essa pendência em vez de abrir outra.`);
            }
          }
          if (d) {
            [["dispId", d.id], ["dispSis", d.sis], ["dispTag", d.tag], ["dispIp", d.ip], ["dispPav", d.pav]].forEach(([k, v]) => setPath(b + "." + k, v));
            if (!val(b + ".tipoId") && d.tipoCat && S.cat.tipos.some((x) => x.id === d.tipoCat)) {
              setPath(b + ".tipoId", d.tipoCat);
              setPath(b + ".sis", tp(d.tipoCat).sis);
            } else if (!val(b + ".sis")) setPath(b + ".sis", sisCatDe(d.sis));
            if (!String(val(b + ".titulo") || "").trim()) setPath(b + ".titulo", d.tag || d.id);
          } else if (!t) ["dispId", "dispSis", "dispTag", "dispIp", "dispPav", "dispStatus"].forEach((k) => setPath(b + "." + k, ""));
          else {
            toast("Escolha um dispositivo da lista");
            return;
          }
          if (b.startsWith("pc.")) S.pcAberto = S.pc[+b.split(".")[1]].id;
          afterChange(b + ".dispId");
          render();
          return;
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
        // pendência "desconsiderada" (dispositivo marcado como VAZIO no inventário) não é aberta nem concluída: fica fora das listas
        // o que acabou de ser alterado aqui vai antes de reler (sem internet não espera: o banco local já tem)
        if (gravPend.size && navigator.onLine !== false) await Promise.race([Promise.all([...gravPend]), sleep(3000)]);
        const p = (await DB.list("pendencias", f)).filter((x) => REGRAS.pendVale(x));
        if (!S.cli || S.cli.id !== id) return;
        if (S.cliExc) S.hist = [];
        S.pc = p;
        S.pcBase = {};
        S.pcDono = {};
        p.forEach((x) => {
          S.pcBase[x.id] = baseP(x);
          S.pcDono[x.id] = { base: clone(x) };
        });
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
        S.cliDono = { base: clone(c) };
        S.cli.eqs = S.cli.eqs || [];
        invDoCliente(S.cli); // já busca o inventário (lista de dispositivos pronta quando precisar)
        S.cliExc = null;
        S.autCli = null;
        S.tab = tab;
        S.vf = { d: "", m: "", a: "" };
        S.hist = null;
        S.pc = null;
        S.vsL = null;
        S.vs = null;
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
          S.cliDono = { base: clone(c) };
          S.cli.eqs = S.cli.eqs || [];
          invDoCliente(S.cli);
          S.cliExc = a;
          S.vsL = S.vs = null;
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
          invDoCliente(c);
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
          if (S.vcli && !v.excecao) invDoCliente(S.vcli);
          S.visit = v;
          go("visita");
        } catch (e) {
          console.error(e);
          toast("Não consegui abrir a visita.");
        }
      }
      const CAMPOS_PEND = [["titulo","Equipamento / assunto"],["tipoId","Tipo"],["eqId","Equipamento do cliente"],["problema","Problema reportado"],["diag","Diagnóstico"],["acoes","Ações executadas"],["solucao","Solução proposta"],["obs","Observação técnica"],["texto","Texto livre"],["status","Status"],["dispTag","Dispositivo do inventário"],["dispStatus","Situação do dispositivo"],["causa","Causa"],["problemaNome","Problema"]];
      const vTxt = (v) => (Array.isArray(v) ? v.join("; ") : v == null ? "" : String(v)).trim();
      // no histórico, tipo e equipamento aparecem pelo nome (não pelo código interno)
      const nomeTipo = (id) => {
        const t = id && ((S.cat && S.cat.tipos) || []).find((x) => x.id === id);
        return t ? `${t.sis} · ${t.nome}` : id || "";
      };
      const nomeEqId = (id) => {
        const e = id && [...((S.cli && S.cli.eqs) || []), ...((S.vcli && S.vcli.eqs) || [])].find((x) => x.id === id);
        return e ? nmEq(e) : id || "";
      };
      const legHist = (c, v) => (c === "Tipo" ? nomeTipo(v) : c === "Equipamento do cliente" ? nomeEqId(v) : c === "Causa" && CAUSAS.some((x) => x.id === v) ? nomeCausa(v) : v);
      const difPend = (a, b) => {
        const r = [];
        CAMPOS_PEND.forEach(([k, n]) => {
          const f = k === "tipoId" ? nomeTipo : k === "eqId" ? nomeEqId : k === "causa" ? (z) => (z ? nomeCausa(z) : "") : (z) => z;
          const x = vTxt(f(a && a[k])), y = vTxt(f(b && b[k]));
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
        gravaPc(p);
      }
      // grava a pendência aberta na tela do cliente (só o que mudou desde que ela veio do banco)
      const gravaPc = (p) => gravar("pendencias", p.id, semTransitorios(p), ((S.pcDono = S.pcDono || {})[p.id] = S.pcDono[p.id] || { base: null }));
      const dispDe = (it) => ({ dispId: it.dispId || "", dispSis: it.dispSis || "", dispTag: it.dispTag || "", dispIp: it.dispIp || "", dispPav: it.dispPav || "", dispStatus: it.dispStatus || "", causa: it.causa || "diag", problemaId: it.problemaId || "", problemaNome: it.problemaNome || "" });
      const pushHist = (p, e) => {
        p.historico = (p.historico || []).filter((h) => h.visitaId !== e.visitaId);
        p.historico.push(e);
      };

      /* põe o atendimento da visita (it) na pendência p.
         junta = a pendência já tinha conteúdo ou é de outra pessoa: só completa e acrescenta, não troca nada.
         Sem junta, os campos são os da visita; se a visita for encerrada de novo, só o que mudou NELA depois do primeiro encerramento
         é trocado (it.gravado), para não desfazer o que alguém escreveu na pendência nesse meio-tempo. */
      function poeAtendimento(p, it, junta, existia) {
        const vazia = (x) => !vTxt(x);
        const eq = ((S.vcli && S.vcli.eqs) || []).find((x) => x.id === it.eqId);
        const tipo = eq ? eq.tipo : it.tipoId || "";
        const novo = {
          eqId: it.eqId || "", tipoId: tipo, sis: tipo ? tp(tipo).sis : "", ...dispDe(it),
          titulo: it.titulo || "", problema: it.problema || "", diag: it.diag || "", acoes: it.acoes || [], solucao: it.solucao || "", obs: it.obs || "", texto: it.texto || "", status: it.status || "",
        };
        const igual = (a, b) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");
        if (junta) {
          if (igual(it.gravado, novo)) return; // encerrada de novo sem mudar este atendimento
          p.acoes = [...new Set([...(p.acoes || []), ...novo.acoes])];
          const extra = [novo.problema && REGRAS.chave(novo.problema) !== REGRAS.chave(p.problema) ? "Problema: " + novo.problema : "", novo.diag ? "Diagnóstico: " + novo.diag : "", novo.solucao && !vazia(p.solucao) ? "Solução: " + novo.solucao : "", novo.texto, novo.obs].filter(Boolean).join("\n");
          if (vazia(p.solucao) && novo.solucao) p.solucao = novo.solucao;
          if (extra && !String(p.obs || "").includes(extra)) p.obs = [p.obs, `Visita de ${bd(S.visit.data)}: ${extra}`].filter(Boolean).join("\n");
          if ((!p.causa || p.causa === "diag") && novo.causa !== "diag") p.causa = novo.causa;
          if (!p.problemaId && novo.problemaId) Object.assign(p, { problemaId: novo.problemaId, problemaNome: novo.problemaNome });
          if (novo.dispStatus) p.dispStatus = novo.dispStatus;
        } else {
          for (const [k, x] of Object.entries(novo)) {
            if (existia && it.gravado && igual(it.gravado[k], x)) continue;
            // o que ficou em branco na visita não apaga o que a pendência já tinha
            if (existia && !it.gravado && (vazia(x) || (k === "causa" && x === "diag")) && !vazia(p[k])) continue;
            p[k] = x;
          }
          if (p.origem === "inventário") p.origem = "visita"; // deixou de ser automática: tem atendimento escrito
        }
        it.gravado = clone(novo);
      }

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
          const fora = new Set(); // pendências que saem do relatório: excluídas ou desconsideradas (dispositivo VAZIO) com a visita aberta
          // concluída por outra pessoa enquanto esta visita estava aberta (não foi nesta visita): continua concluída
          let juntadas = 0,
            foraIt = 0;
          const criadasAqui = [];
          // um dispositivo = uma pendência aberta (central, painel, controladora, NVR e servidor: uma por problema)
          const abertasCli = (await DB.list("pendencias", fCli(c)).catch(() => S.pendAbertas || [])).filter((x) => x.clienteId === c.id && REGRAS.pendAberta(x));
          const jaAberta = async (x) => {
            const ex = REGRAS.pendJaAberta([...criadasAqui, ...abertasCli], { ...x, clienteId: c.id }, invDoCliente(c).find((d) => d.id === x.dispId));
            if (!ex || criadasAqui.includes(ex)) return ex;
            const cur = await DB.get("pendencias", ex.id).catch(() => ex);
            return cur && REGRAS.pendAberta(cur) ? cur : undefined;
          };
          const concFora = (cur) => !cur.aberta && !(cur.historico || []).some((h) => h.visitaId === v.id && h.status === "Concluída");
          for (const p of v.pend) {
            // pendências já existentes (e novas digitadas na visita)
            const ex = p.nova && !p.concluir && (await jaAberta(p));
            if (ex) {
              // nova digitada na visita para um dispositivo que já tem pendência aberta: entra na que existe
              const dono = { base: clone(ex) },
                antes = baseP(ex),
                junta = !(REGRAS.pendAuto(ex) && podeEditarPend(ex));
              poeAtendimento(ex, p, junta, true);
              pushHist(ex, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: "Atualizada", por: S.me.nome + (junta ? " (atendimento da visita juntado: mesmo dispositivo)" : ""), alt: difPend(antes, ex) });
              gravar("pendencias", ex.id, clone(ex), dono);
              Object.keys(p).forEach((k) => delete p[k]);
              Object.assign(p, clone(ex), { concluir: false });
              juntadas++;
              continue;
            }
            if (!podeEditarPend(p)) {
              // pendência de outro técnico: ações, solução, observação e texto livre, sobre a versão atual do banco
              const cur = await DB.get("pendencias", p.id);
              if (!cur || (cur.desconsiderada && !p.concluir) || (concFora(cur) && !p.concluir)) {
                fora.add(p.id);
                continue;
              }
              const dono = { base: clone(cur) };
              const antes = baseP(cur);
              CAMPOS_OUTRO.forEach((k) => mudouNaVisita(p, k) && p[k] !== undefined && (cur[k] = p[k]));
              const dif = difPend(antes, cur);
              if (p.concluir && (cur.aberta || cur.desconsiderada)) {
                cur.aberta = false;
                if (cur.desconsiderada) cur.desconsiderada = false; // concluída de verdade nesta visita
                cur.concluidaEm = data;
                cur.concluidaPorId = S.user.uid;
                cur.concluidaPorNome = S.me.nome;
                pushHist(cur, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: "Concluída", por: S.me.nome, alt: dif });
              } else if (dif.length) pushHist(cur, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: "Atualizada", por: S.me.nome, alt: dif });
              gravar("pendencias", cur.id, cur, dono);
              continue;
            }
            const cur0 = p.nova ? null : await DB.get("pendencias", p.id);
            // apagada no banco, dispositivo que virou VAZIO ou já concluída por outra pessoa enquanto a visita estava aberta: não volta por causa da visita
            if (!p.nova && (!cur0 || ((cur0.desconsiderada || concFora(cur0)) && !p.concluir))) {
              fora.add(p.id);
              continue;
            }
            const dono = cur0 ? { base: clone(cur0) } : null;
            if (cur0) {
              // começa da versão do banco e traz só o que foi alterado nesta visita
              const base = { ...cur0, concluir: p.concluir };
              CAMPOS_VISITA.forEach((k) => mudouNaVisita(p, k) && (base[k] = p[k]));
              Object.keys(p).forEach((k) => delete p[k]);
              Object.assign(p, base);
            }
            const dif0 = cur0 ? difPend(cur0, p) : [];
            p.clienteId = c.id;
            p.equipeId = c.equipeId;
            p.aberta = !p.concluir;
            if (p.concluir) {
              if (p.desconsiderada) p.desconsiderada = false; // concluída de verdade nesta visita
              p.concluidaEm = data;
              p.concluidaPorId = S.user.uid;
              p.concluidaPorNome = S.me.nome;
            } else {
              delete p.concluidaEm;
              delete p.concluidaPorId;
              delete p.concluidaPorNome;
            }
            pushHist(p, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: p.concluir ? "Concluída" : p.nova ? "Aberta" : "Atualizada", por: S.me.nome, alt: dif0 });
            const nova = p.nova;
            gravar("pendencias", p.id, semTransitorios(p), dono);
            if (nova) delete p.nova; // já está no banco: se a visita for encerrada de novo, atualiza em vez de criar outra vez
          }
          for (const it of v.itens) {
            // corretivas não resolvidas viram pendência; as resolvidas ficam registradas como concluídas no mesmo dia
            let old = it.pendId ? await DB.get("pendencias", it.pendId) : null;
            if (!old && it.dispId) {
              // ainda sem pendência gravada (ou a gravada não existe mais): se o dispositivo já tem uma aberta, o atendimento entra nela
              const ex = await jaAberta({ ...it, id: it.pendId || "" });
              const recebe = ex && REGRAS.pendAuto(ex) && podeEditarPend(ex); // aberta pelo inventário, em branco: passa a ser a deste atendimento
              if (ex && (!it.resolvido || REGRAS.pendAuto(ex))) {
                old = ex;
                delete it.gravado; // é outra pendência: nada desta visita foi escrito nela ainda
                it.pendId = ex.id;
                it.junto = !recebe;
                juntadas++;
              }
            }
            const donoIt = old ? { base: clone(old) } : null;
            if (old && !it.resolvido && (old.desconsiderada || concFora(old))) {
              foraIt++; // dispositivo virou VAZIO ou outra pessoa concluiu: a visita não reabre
              continue;
            }
            if (it.resolvido && !old && !(it.titulo || it.problema || it.diag || it.texto || it.solucao)) continue;
            if (!it.pendId) it.pendId = uid();
            const antes = old ? baseP(old) : null;
            const p = old || { id: it.pendId, clienteId: c.id, equipeId: c.equipeId, criadaPorId: S.user.uid, criadaPorNome: S.me.nome, criada: data, origemVisita: v.id, historico: [] };
            const junta = !!old && (it.junto || !podeEditarPend(old));
            poeAtendimento(p, it, junta, !!old);
            if (it.resolvido) {
              Object.assign(p, { aberta: false, concluidaEm: data, concluidaPorId: S.user.uid, concluidaPorNome: S.me.nome });
              if (!junta) p.status = it.status || "Concluída";
              if (!old) pushHist(p, { data, hora: horaHM(), ts: Date.now() - 1, visitaId: v.id + ":a", status: "Aberta", por: S.me.nome });
              pushHist(p, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: "Concluída", por: S.me.nome, alt: old ? difPend(antes, p) : [] });
            } else {
              p.aberta = true;
              ["concluidaEm", "concluidaPorId", "concluidaPorNome"].forEach((k) => delete p[k]);
              pushHist(p, { data, hora: horaHM(), ts: Date.now(), visitaId: v.id, status: it.status || (old ? "Atualizada" : "Aberta"), por: S.me.nome + (junta ? " (atendimento da visita juntado: mesmo dispositivo)" : ""), ...(old ? { alt: difPend(antes, p) } : {}) });
              if (it.dispId) criadasAqui.push(p);
            }
            gravar("pendencias", p.id, p, donoIt);
          }
          if (fora.size) v.pend = v.pend.filter((p) => !fora.has(p.id));
          v.pend = v.pend.filter((p, i, l) => l.findIndex((x) => x.id === p.id) === i);
          v.snap = makeSnap(v, c);
          v.status = "encerrada";
          v.encerradaEm = Date.now();
          v.clienteNome = c.unidade;
          gravar("visitas", v.id, v);
          const cf = await DB.get("clientes", c.id);
          if (cf && (!cf.ultimaVisita || cf.ultimaVisita <= data)) {
            const donoC = { base: clone(cf) };
            cf.ultimaVisita = data;
            if (v.tipo === "preventiva") cf.ultimaVisitaDados = { sis: clone(v.sis || {}), ini: v.ini || "", fim: v.fim || "", hora: v.hora || "" };
            gravar("clientes", c.id, cf, donoC);
          }
          await gerarDocx(v.snap);
          const nFora = fora.size + foraIt;
          toast("Relatório gerado" + (juntadas ? ` · ${juntadas} atendimento(s) entraram na pendência que o dispositivo já tinha` : "") + (nFora ? ` · ${nFora} pendência(s) ficaram de fora: já tinham sido concluídas, excluídas ou desconsideradas (dispositivo VAZIO)` : ""));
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
                  previstos: eqs.filter((e) => !(v.ver[e.id] || {}).off).map((e) => (grupoNoRelatorio(c, e, v.ver[e.id] || {}) || { nome: nmEq(e) }).nome),
                  feitos: eqs
                    .filter((e) => !(v.ver[e.id] || {}).off)
                    .map((e) => {
                      const t = tp(e.tipo),
                        st = v.ver[e.id] || {},
                        g = grupoNoRelatorio(c, e, st);
                      return {
                        nome: g ? g.nome : nmEq(e),
                        disp: g ? g.disp : [],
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
          // sem a coleção de logins e senhas: arquivo de backup é texto aberto
          const [clientes, visitas, pendencias, inventario, inventarioMeta] = await Promise.all([
            DB.list("clientes", filtro()),
            DB.list("visitas", filtro()),
            DB.list("pendencias", filtro()),
            DB.list("inventario", filtro()),
            DB.list("inventarioMeta", filtro()),
          ]);
          const blob = new Blob(
            [
              JSON.stringify(
                { gerado: new Date().toISOString(), equipes: S.eq, catalogo: S.cat, config: S.cfg, clientes, visitas, pendencias, inventario, inventarioMeta },
                null,
                1,
              ),
            ],
            { type: "application/json" },
          );
          baixar(blob, `backup_diario_${hoje()}.json`);
          if (DB.audit) DB.audit("baixou backup", "backup", "", `${clientes.length} clientes, ${visitas.length} visitas, ${pendencias.length} pendências, ${inventario.length} inventários`);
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
          flushAll();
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
        puxaVer() {
          S.puxaAb = !S.puxaAb;
          render();
        },
        puxaInv() {
          const c = S.cli;
          const P = planoPuxa(c);
          c.eqs = c.eqs || [];
          if (P.remove.length && !confirm(`Substituir pelo inventário? ${P.remove.length} equipamento(s) criado(s) à mão ou fora do inventário serão apagados deste cliente.`)) return;
          P.muda.forEach(([e, x]) => {
            Object.assign(e, { nome: x.nome, ...(x.invId ? { invId: x.invId } : {}), ...(x.invTipo ? { invTipo: x.invTipo } : {}) });
            if (!e.local && x.local) e.local = x.local;
          });
          const rm = new Set(P.remove);
          c.eqs = c.eqs.filter((e) => !rm.has(e));
          P.novos.forEach((x) => c.eqs.push({ id: uid(), perfil: 0, ...x }));
          S.puxaAb = false;
          afterChange("cli.x");
          if (DB.audit) DB.audit("puxou equipamentos do inventário", "clientes", c.id, `${c.unidade} · ${P.novos.length} novo(s), ${P.muda.length} atualizado(s), ${P.remove.length} apagado(s)${P.remove.length ? ": " + P.remove.map((e) => e.nome || "(sem nome)").slice(0, 20).join(", ") : ""}`);
          toast(`${P.novos.length} equipamento(s) incluído(s)${P.muda.length ? `, ${P.muda.length} atualizado(s)` : ""}${P.remove.length ? `, ${P.remove.length} apagado(s)` : ""}`);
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
        selAbre(el) {
          S.selAb = S.selAb === el.dataset.e ? "" : el.dataset.e;
          render();
        },
        selTodos(el) {
          const v = S.visit,
            c = S.vcli;
          if (!v || !c || !podeEditarVisita(v)) return;
          const e = c.eqs.find((x) => x.id === el.dataset.e);
          if (!e) return;
          const q = ((S.selQ || {})[e.id] || "").trim().toLowerCase();
          const alvo = dispsDoGrupo(c, e).filter((d) => !q || [d.tag, d.pav, d.ip, d.status].join(" ").toLowerCase().includes(q)).map((d) => d.id);
          const st = (v.ver[e.id] = { ...(v.ver[e.id] || {}) });
          const s = new Set(st.sel || []);
          alvo.forEach((id) => (el.dataset.m === "1" ? s.add(id) : s.delete(id)));
          st.sel = [...s];
          afterChange("visit.ver");
          render();
        },
        eqAtv(el) {
          S.eqAtvAb = S.eqAtvAb || {};
          S.eqAtvAb[el.dataset.e] = !S.eqAtvAb[el.dataset.e];
          render();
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
          gravaPc(p);
          render();
        },
        pcClose(el) {
          const p = S.pc[+el.dataset.i];
          perguntaOnline(p);
          flushAll();
          commitPend(p);
          p.aberta = false;
          p.concluidaEm = hoje();
          p.concluidaPorId = S.user.uid;
          p.concluidaPorNome = S.me.nome;
          p.historico = [...(p.historico || []), { data: hoje(), hora: horaHM(), ts: Date.now(), status: "Concluída", por: S.me.nome }];
          gravaPc(p);
          toast("Pendência concluída. Ela está na aba Concluídas.");
          render();
        },
        pcReopen(el) {
          const p = S.pc[+el.dataset.i];
          if (!podeEditarPend(p)) return;
          const ex = REGRAS.pendJaAberta([...(S.pendAbertas || []), ...(S.pc || [])], p, invDoCliente(S.cli).find((x) => x.id === p.dispId));
          if (ex) return void alert(`${p.dispTag || p.dispId} já tem uma pendência aberta ("${ex.titulo || "sem título"}").\n\nUse essa pendência em vez de reabrir a antiga.`);
          p.aberta = true;
          delete p.concluidaEm;
          delete p.concluidaPorId;
          delete p.concluidaPorNome;
          p.historico = [...(p.historico || []), { data: hoje(), hora: horaHM(), ts: Date.now(), status: "Reaberta", por: S.me.nome }];
          gravaPc(p);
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
          (S.catDel = S.catDel || new Set()).add(t.id); // não deixa o tipo voltar ao juntar com o servidor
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
          // Inventário é uma página à parte (inventario.html), como o simulado: abre na mesma aba, com a mesma sessão
          if (b.dataset.v === "inventario") return void (location.href = "inventario.html");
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
   10b. VISTORIA DE SEGURANÇA DO SCA (Relatório de Vistoria de Segurança Cibernética e Infraestrutura)
   scaVistorias: uma por vistoria (status "andamento" ou "concluida"); a última concluída é a base da próxima
                 (fabricante/sistema, endereço, foto do prédio e as respostas que não mudaram).
   scaArquivos:  fotos (base64, uma por documento).
   O Word sai do modelo modelos/vistoria_sca_base.docx (documento da Controller), preenchido aqui.
   ================================================================== */
      const VS_SN = ["Sim", "Não"];
      const VQ = [
        { sec: "2. Descrição do sistema" },
        { k: "sistema", n: "2.1", t: "Fabricante/Tipo de Sistema", m: "Fabricante/Tipo de Sistema", ph: "Ex.: Invenzi / W-Access, Tyco / C-Cure, Honeywell / EBI" },
        { k: "qtdSrv", n: "2.2", t: "Quantidade de servidores", m: "Quantidade de Servidores", ph: "Ex.: 1 servidor; 2 servidores (aplicação e backup); 2 servidores em hot standby" },
        { k: "espec", n: "2.3", t: "Especificação do servidor", m: "Especificação do Servidor", ph: "Fabricante e modelo (também se for desktop). Dell, Lenovo ou HP: incluir o Service Tag", rows: 3 },
        { k: "so", n: "2.4", t: "Versão do sistema operacional do servidor", m: "Versão do Sistema Operacional", ph: "Ex.: Windows Server 2019 Standard" },
        { k: "fotosSrv", n: "2.5", t: "Fotos do servidor e condições do seu ambiente", m: "Fotos do servidor", foto: true, soFoto: true },
        { sec: "3. Estrutura" },
        { k: "rede", n: "3.1", t: "O servidor e demais itens do sistema estão na rede corporativa do cliente ou em uma rede apartada e exclusiva para o sistema?", m: "O Servidor e demais itens do sistema estão na rede", op: ["Rede apartada e exclusiva para o sistema", "Rede corporativa do cliente"] },
        { k: "gestao", n: "3.2", t: "A gestão da rede é de responsabilidade da Controller ou de uma empresa de TI contratada pelo cliente?", m: "A gestão da rede", op: ["Controller", "Empresa de TI contratada pelo cliente"] },
        { k: "compart", n: "3.3", t: "O servidor compartilha a rede com outros sistemas (CFTV, Automação etc.)? Se sim, está em uma VLAN exclusiva?", m: "O Servidor compartilha a rede", op: ["Não", "Sim, em VLAN exclusiva", "Sim, sem VLAN exclusiva"] },
        { k: "switch", n: "3.4", t: "O servidor está conectado a um switch simples ou gerenciável?", m: "O Servidor está conectado à um switch", op: ["Switch gerenciável", "Switch simples (não gerenciável)"] },
        { k: "internet", n: "3.5", t: "O servidor está conectado à internet?", m: "O Servidor está conectado à internet", op: VS_SN },
        { k: "antivirus", n: "3.6", t: "O servidor possui antivírus? Se sim, especificações técnicas e evidências (fotos, prints, validade das licenças)", m: "O Servidor possui antivírus", op: VS_SN, foto: true, ph: "Qual antivírus, versão e validade da licença" },
        { k: "firewall", n: "3.7", t: "O servidor possui firewall? Se sim, especificações técnicas e evidências (fotos, prints, validade das licenças)", m: "O Servidor possui Firewall", op: VS_SN, foto: true, ph: "Qual firewall, versão e validade da licença" },
        { k: "usb", n: "3.8", t: "O servidor e demais máquinas que operam na mesma rede possuem bloqueio de portas USB?", m: "O servidor e demais máquinas que operam na mesma rede", op: VS_SN },
        { k: "remoto", n: "3.9", t: "Existe alguma ferramenta de acesso remoto instalada? Se sim, permanece em execução o tempo todo?", m: "Existem alguma ferramenta de acesso remoto", op: ["Não", "Sim, em execução o tempo todo", "Sim, aberta só quando necessário"], ph: "Qual ferramenta (ex.: AnyDesk, TeamViewer)" },
        { sec: "4. Rotinas de manutenção" },
        { k: "suporte", n: "4.1", t: "Caso o servidor seja de marca, está com suporte do fabricante ativo?", m: "Caso o servidor seja de marca", op: ["Sim", "Não", "Não se aplica (servidor sem marca)"], ph: "Ex.: ProSupport da Dell, válido até 12/2027" },
        { k: "anos", n: "4.2", t: "Servidor está em operação há quantos anos?", m: "Servidor está em operação há quantos anos", ano: true },
        { k: "backup", n: "4.3", t: "Existe rotina de backup do banco de dados?", m: "Existe rotina de backup do banco de dados", op: VS_SN },
        { k: "bkPer", n: "4.4.1", t: "Com qual periodicidade?", m: "Com qual periodicidade", op: ["Diária", "Semanal", "Quinzenal", "Mensal"], bk: true },
        { k: "bkModo", n: "4.4.2", t: "O backup é feito manualmente ou automaticamente?", m: "O backup é feito manualmente ou automaticamente", op: ["Automaticamente", "Manualmente"], bk: true },
        { k: "bkOnde", n: "4.4.3", t: "Onde o backup é armazenado?", m: "Onde o backup é armazenado", op: ["No próprio servidor", "Em HD externo", "Em NAS", "Na nuvem"], bk: true, ph: "Ex.: partição BACKUP (F:) do próprio servidor" },
        { k: "bkResp", n: "4.4.4", t: "O armazenamento do backup é de responsabilidade do cliente ou da Controller?", m: "O armazenamento do backup é de responsabilidade", op: ["Cliente", "Controller"], bk: true },
        { k: "reserva", n: "4.4.5", t: "Existe um servidor reserva? Se sim, físico ou virtual?", m: "Existe um servidor reserva", op: ["Não", "Sim, físico", "Sim, virtual"] },
        { k: "nobreak", n: "4.4.6", t: "O servidor e demais itens do sistema estão em rede estabilizada (nobreak)?", m: "O servidor e demais itens do sistema estão em rede estabilizada", op: VS_SN },
      ];
      const VQK = VQ.filter((q) => q.k);
      const VS_NA_BK = "Não se aplica (não há rotina de backup).";
      // texto que vai para o Word
      function vsTexto(v, q) {
        const r = (v.r && v.r[q.k]) || {};
        if (q.bk && ((v.r || {}).backup || {}).op === "Não") return VS_NA_BK;
        if (q.ano) {
          const ano = +r.ano,
            ref = +(v.data || hoje()).slice(0, 4);
          let b = "";
          if (ano > 1980 && ano <= ref) {
            const n = ref - ano;
            b = n < 1 ? `Menos de 1 ano (em operação desde ${ano})` : `${n} ano${n > 1 ? "s" : ""} (em operação desde ${ano})`;
          }
          const tx = (r.tx || "").trim();
          return [b, b && tx ? tx.charAt(0).toUpperCase() + tx.slice(1) : tx].filter(Boolean).join(". ");
        }
        const tx = (r.tx || "").trim();
        return [r.op || "", r.op && tx ? tx.charAt(0).toUpperCase() + tx.slice(1) : tx].filter(Boolean).join(". ");
      }
      const vsFotos = (v, k) => ((v.fotos || {})[k] || []).filter((f) => f && f.id);
      const vsPodeExcluir = (v) => pode("cliente.editar") || (v.status !== "concluida" && v.autorId === (S.user || {}).uid);
      const vsTel = () => {
        try {
          return localStorage.getItem("vs-tel:" + ((S.user || {}).uid || "")) || "";
        } catch (e) {
          return "";
        }
      };

      /* ---- dados do servidor que já estão no inventário (bloco SERVIDOR da planilha do SCA) ---- */
      function vsDoInventario(doc) {
        const L = REGRAS.ativos(doc && doc.itens);
        const ehSrv = (i) => /\b(SERVIDOR|SERVER|COMPUTADOR)\b/.test(semAc(`${i.tipo} ${i.tag}`).toUpperCase()) || /servidor/i.test(((S.cat.tipos || []).find((t) => t.id === i.tipoCat) || {}).nome || "");
        const srv = L.filter(ehSrv);
        if (!srv.length) return null;
        const s = srv[0],
          det = (s.detalhes || [])
            .map((x) => (Array.isArray(x) ? x : (x && x.a) || [])) // no banco, pares [campo, valor] ficam guardados como {a: [campo, valor]}
            .map(([k, v]) => [String(k || "").trim(), String(v ?? "").trim()])
            .filter(([k, v]) => k && v && v !== "-");
        const ach = (re) => det.find(([k]) => re.test(semAc(k).toUpperCase()));
        const sim = (v) => /^(SIM|S|ATIVO|ATIVADO|HABILITADO|INSTALADO|OK|ON)\b/.test(semAc(v).toUpperCase());
        const nao = (v) => /^(NAO|N|DESATIVADO|DESABILITADO|INATIVO|OFF)\b/.test(semAc(v).toUpperCase());
        const nome = s.tag || s.id,
          o = { fonte: nome, pre: {}, dica: {} };
        o.pre.qtdSrv = { tx: srv.length + (srv.length > 1 ? " servidores" : " servidor") };
        o.dica.qtdSrv = `${srv.length} servidor(es) no inventário: ${srv.map((x) => x.tag || x.id).join(", ")}`;
        const st = ach(/^SERVICE ?TAG$/),
          cpu = ach(/^PROCESSADOR/),
          mem = ach(/^MEMORIA/),
          hd = ach(/^ARMAZENAMENTO/);
        const fab = [s.fabricante, s.modelo].filter((x) => x && x !== "-").join(" ");
        const esp = [fab && "Servidor " + fab, st && "Service Tag " + st[1], cpu && "processador " + cpu[1], mem && "memória " + mem[1], hd && "armazenamento " + hd[1]].filter(Boolean).join("; ");
        if (esp) (o.pre.espec = { tx: esp }), (o.dica.espec = esp);
        const so = ach(/^SISTEMA OPERACIONAL$|^SO$|^S\.O\.?$/);
        if (so) (o.pre.so = { tx: so[1] }), (o.dica.so = `${so[0]}: ${so[1]}`);
        const net = det.find(([k, v]) => /INTERNET/.test(semAc(k + " " + v).toUpperCase()));
        if (net) {
          const n = /SEM INTERNET|NAO/.test(semAc(net[1]).toUpperCase()) && !/,\s*INTERNET/.test(semAc(net[1]).toUpperCase());
          o.pre.internet = { op: n ? "Não" : "Sim" };
          o.dica.internet = `${net[0]}: ${net[1]}`;
        }
        const av = det.filter(([k]) => /ANTIVIRUS|ANTI-VIRUS|DEFENDER|KASPERSKY|ESET|AVAST|NORTON|MCAFEE|SOPHOS|BITDEFENDER|TREND/.test(semAc(k).toUpperCase()));
        if (av.length) {
          const pos = av.filter(([, v]) => !nao(v));
          o.pre.antivirus = pos.length ? { op: "Sim", tx: pos.map(([k, v]) => (sim(v) ? k : `${k} ${v}`)).join(", ") } : { op: "Não" };
          o.dica.antivirus = av.map(([k, v]) => `${k}: ${v}`).join("; ");
        }
        const fw = det.filter(([k]) => /FIREWALL/.test(semAc(k).toUpperCase()));
        if (fw.length) {
          const pos = fw.filter(([, v]) => !nao(v));
          o.pre.firewall = pos.length ? { op: "Sim", tx: pos.map(([k, v]) => (sim(v) ? k : `${k} ${v}`)).join(", ") } : { op: "Não" };
          o.dica.firewall = fw.map(([k, v]) => `${k}: ${v}`).join("; ");
        }
        const rm = det.filter(([k]) => /ANYDESK|TEAMVIEWER|ACESSO REMOTO|REMOTE|SUPREMO|RUSTDESK|VNC/.test(semAc(k).toUpperCase()));
        if (rm.length) {
          const ferr = rm.filter(([k, v]) => !/ACESSO REMOTO/.test(semAc(k).toUpperCase()) && !nao(v)).map(([k]) => k.replace(/\s*\(.*$/, ""));
          o.pre.remoto = ferr.length ? { tx: ferr.join(", ") } : rm.every(([, v]) => nao(v)) ? { op: "Não" } : {};
          o.dica.remoto = rm.map(([k, v]) => `${k}: ${v}`).join("; ");
        }
        return o;
      }
      async function vsInv(c) {
        S.vsInvC = S.vsInvC || {};
        if (c.id in S.vsInvC) return S.vsInvC[c.id];
        let o = null;
        try {
          o = vsDoInventario(await DB.get("inventario", c.id + "__SCA"));
        } catch (e) {
          console.warn("vistoria: inventário", e.code || e.message);
        }
        S.vsInvC[c.id] = o;
        return o;
      }

      /* ---- carga ---- */
      async function vsCarrega(c) {
        if (S.vsCarregando === c.id) return;
        S.vsCarregando = c.id;
        try {
          const [l] = await Promise.all([DB.list("scaVistorias", fCli(c)), vsInv(c)]);
          if (!S.cli || S.cli.id !== c.id) return;
          l.sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.criadaEm || 0) - (a.criadaEm || 0));
          S.vsL = { cli: c.id, l };
          const and = l.find((x) => x.status !== "concluida");
          S.vs = and || null;
        } catch (e) {
          console.error(e);
          S.vsL = { cli: c.id, l: [], erro: e.code || e.message };
        } finally {
          S.vsCarregando = "";
        }
        if (S.view === "cliente" && S.tab === "vistoria") render();
      }

      /* ---- fotos ---- */
      S.vsImg = {};
      function vsReduz(file) {
        return new Promise((ok, no) => {
          const url = URL.createObjectURL(file),
            im = new Image();
          im.onload = async () => {
            try {
              const k = Math.min(1, 1400 / Math.max(im.width, im.height)),
                w = Math.max(1, Math.round(im.width * k)),
                h = Math.max(1, Math.round(im.height * k));
              const cv = document.createElement("canvas");
              cv.width = w;
              cv.height = h;
              const g = cv.getContext("2d");
              g.fillStyle = "#fff";
              g.fillRect(0, 0, w, h);
              g.drawImage(im, 0, 0, w, h);
              URL.revokeObjectURL(url);
              let bytes = null;
              for (const q of [0.75, 0.65, 0.55, 0.45, 0.35]) {
                const b = await new Promise((r) => cv.toBlob(r, "image/jpeg", q));
                bytes = new Uint8Array(await b.arrayBuffer());
                if (bytes.length <= 420000) break; // cabe com folga no limite de 1 MB por documento do banco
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
      async function vsBytes(id) {
        const d = await DB.get(VSARQ, id);
        if (!d || !d.b64) throw new Error("foto não encontrada");
        return simDeB64(d.b64);
      }
      function vsCarregaImgs() {
        document.querySelectorAll("img[data-vsimg]").forEach((el) => {
          const id = el.dataset.vsimg;
          if (S.vsImg[id]) return void (el.src = S.vsImg[id]);
          if (el.dataset.carregando) return;
          el.dataset.carregando = "1";
          vsBytes(id)
            .then((b) => {
              S.vsImg[id] = URL.createObjectURL(new Blob([b], { type: "image/jpeg" }));
              document.querySelectorAll(`img[data-vsimg="${CSS.escape(id)}"]`).forEach((x) => (x.src = S.vsImg[id]));
            })
            .catch(() => (el.alt = "foto não encontrada"));
        });
      }
      async function vsFotoAdd(k, arquivos) {
        const v = S.vs;
        if (!v || v.status === "concluida" || !arquivos.length) return;
        let falhas = 0;
        toast("Enviando foto(s)…");
        for (const f of arquivos) {
          try {
            const r = await vsReduz(f),
              id = "v_" + v.id + "_" + uid();
            await DB.set(VSARQ, id, { id, vistoriaId: v.id, clienteId: v.clienteId, equipeId: v.equipeId || "", b64: simB64(r.bytes), criadoEm: Date.now() });
            S.vsImg[id] = URL.createObjectURL(new Blob([r.bytes], { type: "image/jpeg" }));
            if (S.vs !== v) return;
            const x = { id, w: r.w, h: r.h };
            if (k === "__predio") {
              const ant = v.predio;
              v.predio = x;
              if (ant && ant.id) DB.del(VSARQ, ant.id).catch(console.warn);
            } else {
              v.fotos = v.fotos || {};
              (v.fotos[k] = v.fotos[k] || []).push(x);
            }
          } catch (e) {
            console.error(e);
            falhas++;
          }
        }
        afterChange("vs.fotos");
        render();
        if (falhas) toast(`Não consegui enviar ${falhas} foto(s).`);
        else toast("Foto(s) salva(s)");
      }

      /* ---- telas ---- */
      const vsIn = (p, l, ph, o = {}) =>
        o.rows
          ? `<div><label>${l}</label><textarea data-p="${esc(p)}" rows="${o.rows}" placeholder="${esc(ph || "")}">${esc(val(p) || "")}</textarea></div>`
          : `<div><label>${l}</label><input type="${o.type || "text"}" data-p="${esc(p)}"${o.r ? " data-r" : ""} value="${esc(val(p) ?? "")}" placeholder="${esc(ph || "")}"${o.type === "number" ? ' inputmode="numeric"' : ""}></div>`;
      function vsGaleria(v, k, ed) {
        const l = k === "__predio" ? (v.predio && v.predio.id ? [v.predio] : []) : vsFotos(v, k);
        return `<div class="vsgal">${l
          .map((f) => `<div class="vsft"><img data-vsimg="${esc(f.id)}" src="${esc(S.vsImg[f.id] || "")}" alt="">${ed ? `<button class="b o s" data-a="vsFotoDel" data-k="${esc(k)}" data-id="${esc(f.id)}">remover</button>` : ""}</div>`)
          .join("")}</div>${ed ? `<label class="b o s" style="display:inline-block;margin-top:6px">${k === "__predio" ? (l.length ? "Trocar a foto" : "+ Foto do prédio") : "+ Fotos"}<input type="file" accept="image/*" ${k === "__predio" ? "" : "multiple "}hidden data-vsfoto="${esc(k)}"></label>` : ""}`;
      }
      function vVsPergunta(v, q, inv) {
        const b = `vs.r.${q.k}`;
        const dica = inv && inv.dica[q.k] ? `<div class="dica">Inventário (${esc(inv.fonte)}): ${esc(inv.dica[q.k])}</div>` : "";
        let h = `<div class="vsq"><b>${esc(q.n)} ${esc(q.t)}</b>${dica}`;
        if (q.ano) h += `<div class="row">${vsIn(b + ".ano", "Ano em que entrou em operação", "Ex.: 2019", { type: "number" })}${vsIn(b + ".tx", "Observação (opcional)", "")}</div>`;
        else if (q.op)
          h += `<div class="row">${fSel(b + ".op", "Resposta", [["", "— escolher —"], ...q.op.map((x) => [x, x])], { r: q.k === "backup" })}${vsIn(b + ".tx", "Complemento (opcional)", q.ph)}</div>`;
        else if (!q.soFoto) h += vsIn(b + ".tx", "Resposta", q.ph, { rows: q.rows });
        if (q.foto) h += vsGaleria(v, q.k, true);
        const tx = q.soFoto ? "" : vsTexto(v, q);
        if (tx && (q.op || q.ano)) h += `<div class="sm" style="margin-top:4px">No relatório: <i>${esc(tx)}</i></div>`;
        return h + "</div>";
      }
      function vVsForm(c) {
        const v = S.vs,
          inv = (S.vsInvC || {})[c.id];
        const semBk = ((v.r || {}).backup || {}).op !== "Sim";
        let h = card(
          `Vistoria de segurança do SCA — em andamento`,
          `<p class="sm">Aberta por <b>${esc(v.autorNome || "")}</b> em ${bd(v.data)}${v.atualizadoPor ? ` · última alteração: ${esc(v.atualizadoPor)}` : ""}. Tudo é salvo sozinho; qualquer pessoa da equipe pode continuar.${v.baseId ? " As respostas vieram da vistoria anterior: confira o que mudou." : ""}</p>
  <div class="row">${vsIn("vs.data", "Data da vistoria", "", { type: "date" })}</div>
  ${vsIn("vs.endereco", "Endereço do empreendimento (página 2 do relatório)", "Rua, número, bairro, cidade/UF")}
  <label>Foto do prédio (página 2 do relatório)</label>${vsGaleria(v, "__predio", true)}`,
        );
        let corpo = "",
          tit = "";
        const fecha = () => {
          if (tit) h += card(esc(tit), corpo);
          corpo = "";
        };
        for (const q of VQ) {
          if (q.sec) {
            fecha();
            tit = q.sec;
            continue;
          }
          if (q.bk && semBk) {
            if (q.k === "bkPer") corpo += `<div class="vsq sm">4.4 Rotina de backup: ${((v.r || {}).backup || {}).op === "Não" ? "não se aplica (não há rotina de backup)" : "responda a 4.3 para preencher"}.</div>`;
            continue;
          }
          corpo += vVsPergunta(v, q, inv);
        }
        fecha();
        h += card("5. Demais informações relevantes", `${vsIn("vs.r.demais.tx", "Informações, observações (opcional)", "Qualquer informação relevante sobre o tema", { rows: 4 })}${vsGaleria(v, "demais", true)}`);
        h += card(
          "6. Técnico responsável pela vistoria",
          `<div class="row">${vsIn("vs.tec.nome", "Nome completo", "")}${vsIn("vs.tec.email", "E-mail", "")}</div><div class="row">${vsIn("vs.tec.tel", "Telefone", "(11) 9 0000-0000")}</div>`,
        );
        h += `<div class="card"><button class="b" data-a="vsConclui">Concluir vistoria e gerar o Word</button><button class="b o" data-a="vsWord" data-id="${esc(v.id)}">Ver prévia do Word</button>${vsPodeExcluir(v) ? `<button class="b o" data-a="vsExclui" data-id="${esc(v.id)}">Excluir esta vistoria</button>` : ""}</div>`;
        return h;
      }
      function vCliVistoria() {
        const c = S.cli;
        if (!S.vsL || S.vsL.cli !== c.id) {
          vsCarrega(c);
          return '<p class="center">Carregando…</p>';
        }
        setTimeout(vsCarregaImgs, 0);
        const L = S.vsL.l,
          conc = L.filter((x) => x.status === "concluida");
        let h = "";
        if (S.vsL.erro) h += `<div class="note">Não consegui ler as vistorias (${esc(S.vsL.erro)}). Se for "permission-denied", as regras do banco ainda não têm as vistorias do SCA.</div>`;
        if (S.vs && S.vs.clienteId === c.id && S.vs.status !== "concluida") h += vVsForm(c);
        else
          h += card(
            "Vistoria de segurança do SCA",
            `<p class="sm">Relatório de Vistoria de Segurança Cibernética e Infraestrutura do sistema de controle de acesso. ${conc.length ? "A nova vistoria começa com as respostas da última; você só confere e atualiza." : "O que já estiver no inventário (servidor do SCA) entra preenchido."}</p><button class="b" data-a="vsNova">Nova vistoria</button>`,
          );
        h += card(
          "Vistorias concluídas",
          conc.length
            ? conc
                .map(
                  (x) => `<div class="li" style="cursor:default"><div class="t"><b>${bd(x.data)}</b><span class="chip ok">concluída</span></div><div class="sm">${esc((x.tec && x.tec.nome) || x.autorNome || "")}${x.concluidaPor && x.concluidaPor !== ((x.tec && x.tec.nome) || x.autorNome) ? " · concluída por " + esc(x.concluidaPor) : ""}</div>
  <button class="b o s" data-a="vsWord" data-id="${esc(x.id)}">Baixar Word</button>${!L.some((y) => y.status !== "concluida") ? `<button class="b o s" data-a="vsReabre" data-id="${esc(x.id)}">Reabrir para corrigir</button>` : ""}${vsPodeExcluir(x) ? `<button class="b o s" data-a="vsExclui" data-id="${esc(x.id)}">Excluir</button>` : ""}</div>`,
                )
                .join("")
            : '<p class="sm">Nenhuma vistoria concluída ainda.</p>',
        );
        return h;
      }

      /* ---- Word ---- */
      async function vsGeraWord(v, c) {
        await lib("jszip");
        const resp = await fetch("modelos/vistoria_sca_base.docx?v=1");
        if (!resp.ok) throw new Error("modelo do relatório não encontrado");
        const zip = await JSZip.loadAsync(await resp.arrayBuffer());
        const WNS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
          RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
          ANS = "http://schemas.openxmlformats.org/drawingml/2006/main",
          WPNS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
          XMLNS = "http://www.w3.org/XML/1998/namespace";
        const P = new DOMParser(),
          X = new XMLSerializer();
        const le = async (n) => P.parseFromString(await zip.file(n).async("string"), "application/xml");
        const els = (n, t, ns = WNS) => Array.from(n.getElementsByTagNameNS(ns, t));
        const txtP = (p) => els(p, "t").map((t) => t.textContent).join("");
        const estilo = (p) => {
          const pPr = Array.from(p.childNodes).find((x) => x.localName === "pPr");
          const s = pPr && Array.from(pPr.childNodes).find((x) => x.localName === "pStyle");
          return s ? s.getAttributeNS(WNS, "val") : "";
        };
        const norm = (s) => semAc(s).toLowerCase().replace(/\s+/g, " ").trim();
        const temDes = (p) => els(p, "drawing").length || els(p, "pict").length;
        // troca o texto de um parágrafo simples mantendo a formatação da primeira parte
        const poeTexto = (p, texto) => {
          const ts = els(p, "t");
          if (!ts.length) return;
          ts[0].textContent = texto;
          ts[0].setAttributeNS(XMLNS, "xml:space", "preserve");
          ts.slice(1).forEach((t) => (t.textContent = ""));
        };
        const troca = (d, de, para) =>
          els(d, "p")
            .filter((p) => !els(p, "p").length && txtP(p).includes(de))
            .forEach((p) => {
              poeTexto(p, txtP(p).split(de).join(para));
              els(p, "rStyle").forEach((s) => s.parentNode.removeChild(s)); // tira o estilo cinza de "texto de exemplo"
            });

        const doc = await le("word/document.xml");
        const body = els(doc, "body")[0];
        const filhos = () => Array.from(body.childNodes).filter((n) => n.nodeType === 1);

        // ---- imagens ----
        const rels = await le("word/_rels/document.xml.rels");
        const ct = await le("[Content_Types].xml");
        if (!Array.from(ct.documentElement.childNodes).some((n) => n.localName === "Default" && (n.getAttribute("Extension") || "").toLowerCase() === "jpeg")) {
          const d = ct.createElementNS(ct.documentElement.namespaceURI, "Default");
          d.setAttribute("Extension", "jpeg");
          d.setAttribute("ContentType", "image/jpeg");
          ct.documentElement.insertBefore(d, ct.documentElement.firstChild);
        }
        let nImg = 0;
        const poeImg = async (f) => {
          const bytes = await vsBytes(f.id);
          nImg++;
          const rid = "rIdVs" + nImg,
            nome = `vs_${nImg}.jpeg`;
          zip.file("word/media/" + nome, bytes);
          const r = rels.createElementNS(rels.documentElement.namespaceURI, "Relationship");
          r.setAttribute("Id", rid);
          r.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image");
          r.setAttribute("Target", "media/" + nome);
          rels.documentElement.appendChild(r);
          return rid;
        };
        const desenho = (rid, id, cx, cy) =>
          `<w:drawing xmlns:w="${WNS}" xmlns:wp="${WPNS}" xmlns:a="${ANS}" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:r="${RNS}"><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${esc(id)}" name="Foto ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${esc(id)}" name="Foto ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
        const mkEl = (n) => doc.createElementNS(WNS, "w:" + n);
        const parFotos = async (lista) => {
          const out = [];
          const grande = lista.length === 1;
          const maxW = grande ? 4300000 : 2700000,
            maxH = grande ? 3600000 : 2500000;
          for (let i = 0; i < lista.length; i += 2) {
            const p = mkEl("p"),
              pPr = mkEl("pPr"),
              jc = mkEl("jc"),
              sp = mkEl("spacing");
            jc.setAttributeNS(WNS, "w:val", "center");
            sp.setAttributeNS(WNS, "w:before", "60");
            sp.setAttributeNS(WNS, "w:after", "60");
            pPr.appendChild(sp);
            pPr.appendChild(jc);
            p.appendChild(pPr);
            for (const f of lista.slice(i, i + 2)) {
              let rid;
              try {
                rid = await poeImg(f);
              } catch (e) {
                console.warn("foto", f.id, e.message);
                continue;
              }
              const k = Math.min(maxW / (f.w || 1), maxH / (f.h || 1));
              const r = mkEl("r");
              r.appendChild(doc.importNode(P.parseFromString(desenho(rid, 7000 + nImg, Math.round((f.w || 1) * k), Math.round((f.h || 1) * k)), "application/xml").documentElement, true));
              if (p.getElementsByTagNameNS(WNS, "drawing").length) {
                const r2 = mkEl("r"),
                  t = mkEl("t");
                t.setAttributeNS(XMLNS, "xml:space", "preserve");
                t.textContent = "   ";
                r2.appendChild(t);
                p.appendChild(r2);
              }
              p.appendChild(r);
            }
            if (p.getElementsByTagNameNS(WNS, "drawing").length) out.push(p);
          }
          return out;
        };

        // ---- parágrafo de resposta no estilo do modelo ("Resposta." cinza) ----
        let modeloResp = null;
        const novoP = (modelo, texto) => {
          const p = mkEl("p");
          const pPr = Array.from(modelo.childNodes).find((x) => x.localName === "pPr");
          if (pPr) p.appendChild(pPr.cloneNode(true));
          const r0 = els(modelo, "r").find((r) => els(r, "t").length);
          const r = mkEl("r");
          const rPr = r0 && Array.from(r0.childNodes).find((x) => x.localName === "rPr");
          if (rPr) r.appendChild(rPr.cloneNode(true));
          const t = mkEl("t");
          t.setAttributeNS(XMLNS, "xml:space", "preserve");
          t.textContent = texto;
          r.appendChild(t);
          p.appendChild(r);
          return p;
        };
        const ehCab = (p) => p.localName === "p" && ["PargrafodaLista", "Ttulo1"].includes(estilo(p));
        // tira o texto de exemplo que vem depois do título (até o próximo título) e põe a resposta no lugar
        const responde = async (h, linhas, fotos) => {
          const rem = [];
          let n = h.nextSibling;
          while (n) {
            if (n.nodeType === 1 && (n.localName === "sectPr" || ehCab(n))) break;
            if (n.nodeType === 1 && n.localName === "p" && (txtP(n).trim() || temDes(n))) rem.push(n);
            n = n.nextSibling;
          }
          const modelo = rem.find((p) => txtP(p).trim()) || modeloResp;
          if (!modeloResp && modelo) modeloResp = modelo;
          const ref = rem.length ? rem[0] : h.nextSibling;
          const novos = linhas.map((l) => novoP(modelo, l));
          if (fotos && fotos.length) novos.push(...(await parFotos(fotos)));
          novos.forEach((x) => body.insertBefore(x, ref));
          rem.forEach((x) => x.parentNode && x.parentNode.removeChild(x));
        };
        const linhasDe = (t) =>
          String(t || "")
            .split(/\n+/)
            .map((x) => x.trim())
            .filter(Boolean);
        const cabs = filhos().filter((p) => p.localName === "p" && estilo(p) === "PargrafodaLista");
        // o 1º "Resposta." do modelo serve de molde para todas as respostas
        for (const p of filhos()) if (p.localName === "p" && /^Resposta/.test(txtP(p).trim())) {
          modeloResp = p;
          break;
        }
        for (const q of VQK) {
          const h = cabs.find((p) => norm(txtP(p)).startsWith(norm(q.m)));
          if (!h) {
            console.warn("vistoria: pergunta não achada no modelo", q.n);
            continue;
          }
          const fotos = q.foto ? vsFotos(v, q.k) : [];
          let linhas = q.soFoto ? [] : linhasDe(vsTexto(v, q));
          if (!linhas.length && !(q.soFoto && fotos.length)) linhas = [q.soFoto ? "Sem fotos." : "Não informado."];
          await responde(h, linhas, fotos);
        }
        const tit = (re) => filhos().find((p) => p.localName === "p" && estilo(p) === "Ttulo1" && re.test(norm(txtP(p))));
        const hDem = tit(/^demais informacoes/);
        if (hDem) {
          const l = linhasDe(((v.r || {}).demais || {}).tx);
          const fotos = vsFotos(v, "demais");
          await responde(hDem, l.length || fotos.length ? l : ["Nada a acrescentar."], fotos);
        }
        // técnico
        const hTec = tit(/^identificacao do tecnico/);
        let ultTec = null;
        if (hTec) {
          const t = v.tec || {};
          let n = hTec.nextSibling;
          while (n) {
            if (n.nodeType === 1 && n.localName === "p") {
              const s = norm(txtP(n));
              if (s === "nome completo") poeTexto(n, "Nome completo: " + (t.nome || ""));
              else if (s === "e-mail") poeTexto(n, "E-mail: " + (t.email || ""));
              else if (s === "telefone") {
                poeTexto(n, "Telefone: " + (t.tel || ""));
                ultTec = n;
                break;
              }
            }
            n = n.nextSibling;
          }
        }
        // contracapa: começa sempre numa página nova (no modelo ela era empurrada por dezenas de linhas vazias)
        const desenhos = filhos().filter((p) => p.localName === "p" && temDes(p));
        const contra = desenhos[desenhos.length - 1];
        if (contra && ultTec && contra !== ultTec) {
          let n = ultTec.nextSibling;
          while (n && n !== contra) {
            const nx = n.nextSibling;
            if (n.nodeType === 1 && n.localName === "p" && !txtP(n).trim() && !temDes(n) && !els(n, "sectPr").length) n.parentNode.removeChild(n);
            n = nx;
          }
          let pPr = Array.from(contra.childNodes).find((x) => x.localName === "pPr");
          if (!pPr) contra.insertBefore((pPr = mkEl("pPr")), contra.firstChild);
          pPr.insertBefore(mkEl("pageBreakBefore"), pPr.firstChild);
        }
        // capa e página 2: nome do cliente, endereço e foto do prédio
        troca(doc, "[NOME DO CLIENTE]", c.unidade.trim());
        const pEnd = filhos().find((p) => p.localName === "p" && txtP(p).trim() === "Endereço");
        if (pEnd) {
          poeTexto(pEnd, (v.endereco || "").trim());
          let n = pEnd.previousSibling,
            pImg = null;
          while (n && !pImg) {
            if (n.nodeType === 1 && n.localName === "p" && els(n, "inline", WPNS).length) pImg = n;
            n = n.previousSibling;
          }
          if (pImg) {
            if (v.predio && v.predio.id) {
              try {
                const rid = await poeImg(v.predio);
                const ext = els(pImg, "extent", WPNS)[0],
                  cx0 = +ext.getAttribute("cx"),
                  cy0 = +ext.getAttribute("cy");
                const k = Math.min(cx0 / v.predio.w, cy0 / v.predio.h),
                  cx = Math.round(v.predio.w * k),
                  cy = Math.round(v.predio.h * k);
                ext.setAttribute("cx", cx);
                ext.setAttribute("cy", cy);
                els(pImg, "ext", ANS).forEach((e) => (e.setAttribute("cx", cx), e.setAttribute("cy", cy)));
                els(pImg, "blip", ANS).forEach((b) => b.setAttributeNS(RNS, "r:embed", rid));
              } catch (e) {
                console.warn("foto do prédio", e.message);
              }
            } else els(pImg, "r").filter((r) => els(r, "drawing").length).forEach((r) => r.parentNode.removeChild(r)); // sem foto: não fica a foto de exemplo
          }
        }
        // cabeçalho: contrato (MP) e data
        for (const n of Object.keys(zip.files).filter((f) => /^word\/header\d*\.xml$/.test(f))) {
          const hd = await le(n);
          troca(hd, "Clique ou toque aqui para inserir o texto.", c.mp ? (/^MP/i.test(String(c.mp).trim()) ? String(c.mp).trim() : "MP " + String(c.mp).trim()) : "");
          els(hd, "showingPlcHdr").forEach((s) => s.parentNode.removeChild(s));
          troca(hd, "DD/MM/AAAA", bd(v.data));
          zip.file(n, X.serializeToString(hd));
        }
        zip.file("word/document.xml", X.serializeToString(doc));
        zip.file("word/_rels/document.xml.rels", X.serializeToString(rels));
        zip.file("[Content_Types].xml", X.serializeToString(ct));
        const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
        const nome = `Vistoria_Seguranca_SCA_${semAc(c.unidade.trim()).replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")}_${bd(v.data).replace(/\//g, "-")}.docx`;
        return { blob, nome };
      }
      async function vsBaixaWord(v) {
        const c = S.clientes.find((x) => x.id === v.clienteId) || S.cli;
        toast("Gerando o Word…");
        try {
          flushAll();
          const { blob, nome } = await vsGeraWord(v, c);
          baixar(blob, nome);
        } catch (e) {
          console.error(e);
          toast("Não consegui gerar o Word: " + (e.code || e.message));
        }
      }

      /* ---- ações ---- */
      Object.assign(A, {
        async vsNova() {
          const c = S.cli;
          if (!c) return;
          if (S.vsL && S.vsL.l.some((x) => x.status !== "concluida")) return toast("Já existe uma vistoria em andamento.");
          const base = ((S.vsL && S.vsL.l) || []).filter((x) => x.status === "concluida").sort((a, b) => (b.concluidaEm || 0) - (a.concluidaEm || 0))[0];
          const inv = await vsInv(c);
          const id = uid();
          const r = clone((base && base.r) || {});
          delete r.demais; // demais informações e fotos são de cada vistoria
          if (inv)
            for (const [k, x] of Object.entries(inv.pre)) {
              const a = r[k] || {};
              if (!a.op && !(a.tx || "").trim()) r[k] = { ...a, ...x };
            }
          const bt = (base && base.tec) || {};
          const v = {
            id,
            clienteId: c.id,
            equipeId: c.equipeId || "",
            clienteNome: c.unidade,
            status: "andamento",
            data: hoje(),
            autorId: S.user.uid,
            autorNome: S.me.nome || S.user.email || "",
            criadaEm: Date.now(),
            baseId: base ? base.id : "",
            endereco: (base && base.endereco) || "",
            predio: null,
            r,
            fotos: {},
            tec: { nome: S.me.nome || "", email: (S.user.email && S.user.email !== "modo local" ? S.user.email : "") || S.me.email || "", tel: vsTel() || (bt.nome === S.me.nome ? bt.tel || "" : "") },
          };
          // a foto do prédio passa para a vistoria nova (cópia própria: apagar uma vistoria não some com a foto da outra)
          if (base && base.predio && base.predio.id)
            try {
              const d = await DB.get(VSARQ, base.predio.id);
              if (d && d.b64) {
                const nid = "v_" + id + "_" + uid();
                await DB.set(VSARQ, nid, { ...d, id: nid, vistoriaId: id });
                v.predio = { ...base.predio, id: nid };
              }
            } catch (e) {
              console.warn("foto do prédio", e.code || e.message);
            }
          try {
            await DB.set("scaVistorias", id, v);
          } catch (e) {
            return toast("Não consegui criar a vistoria: " + (e.code === "permission-denied" ? "sem permissão (as regras do banco já têm as vistorias do SCA?)" : e.code || e.message));
          }
          if (DB.audit) DB.audit("abriu vistoria do SCA", "scaVistorias", id, c.unidade);
          S.vsL.l.unshift(v);
          S.vs = v;
          render();
          toast(base ? "Vistoria aberta com as respostas da última. Confira e atualize." : "Vistoria aberta.");
        },
        vsFotoDel(el) {
          const v = S.vs;
          if (!v || v.status === "concluida" || !confirm("Remover esta foto?")) return;
          const id = el.dataset.id,
            k = el.dataset.k;
          if (k === "__predio") v.predio = null;
          else v.fotos[k] = vsFotos(v, k).filter((f) => f.id !== id);
          DB.del(VSARQ, id).catch(console.warn);
          afterChange("vs.fotos");
          render();
        },
        vsWord(el) {
          const v = ((S.vsL && S.vsL.l) || []).find((x) => x.id === el.dataset.id);
          if (v) vsBaixaWord(v);
        },
        async vsConclui() {
          const v = S.vs;
          if (!v) return;
          flushAll();
          const falta = VQK.filter((q) => !(q.bk && ((v.r || {}).backup || {}).op === "Não") && (q.soFoto ? !vsFotos(v, q.k).length : !vsTexto(v, q))).map((q) => q.n);
          if (!(v.endereco || "").trim()) falta.unshift("endereço");
          if (!(v.tec || {}).nome) falta.push("nome do técnico");
          if (falta.length && !confirm(`Ainda sem resposta: ${falta.join(", ")}.\nNo relatório essas perguntas saem como "Não informado". Concluir assim mesmo?`)) return;
          v.status = "concluida";
          v.concluidaEm = Date.now();
          v.concluidaPor = S.me.nome || "";
          try {
            await DB.set("scaVistorias", v.id, v);
          } catch (e) {
            v.status = "andamento";
            return toast("Não consegui concluir: " + (e.code || e.message));
          }
          try {
            if ((v.tec || {}).tel) localStorage.setItem("vs-tel:" + S.user.uid, v.tec.tel);
          } catch (e) {}
          if (DB.audit) DB.audit("concluiu vistoria do SCA", "scaVistorias", v.id, `${v.clienteNome || ""} · ${bd(v.data)}`);
          S.vs = null;
          render();
          vsBaixaWord(v);
        },
        async vsReabre(el) {
          const v = ((S.vsL && S.vsL.l) || []).find((x) => x.id === el.dataset.id);
          if (!v || S.vsL.l.some((x) => x.status !== "concluida")) return;
          if (!confirm(`Reabrir a vistoria de ${bd(v.data)} para corrigir? Depois é só concluir de novo.`)) return;
          v.status = "andamento";
          try {
            await DB.set("scaVistorias", v.id, v);
          } catch (e) {
            v.status = "concluida";
            return toast("Não consegui reabrir: " + (e.code || e.message));
          }
          if (DB.audit) DB.audit("reabriu vistoria do SCA", "scaVistorias", v.id, `${v.clienteNome || ""} · ${bd(v.data)}`);
          S.vs = v;
          render();
        },
        async vsExclui(el) {
          const v = ((S.vsL && S.vsL.l) || []).find((x) => x.id === el.dataset.id);
          if (!v || !vsPodeExcluir(v)) return;
          if (!confirm(`Excluir a vistoria de ${bd(v.data)}${v.status === "concluida" ? " (concluída)" : ""}? As fotos dela também serão apagadas e não dá para desfazer.`)) return;
          try {
            await DB.del("scaVistorias", v.id);
          } catch (e) {
            return toast("Não consegui excluir: " + (e.code === "permission-denied" ? "sem permissão" : e.code || e.message));
          }
          const ids = [...Object.values(v.fotos || {}).flat(), v.predio].filter((f) => f && f.id).map((f) => f.id);
          for (const id of ids) DB.del(VSARQ, id).catch(console.warn);
          S.vsL.l = S.vsL.l.filter((x) => x.id !== v.id);
          if (S.vs && S.vs.id === v.id) S.vs = null;
          render();
          toast("Vistoria excluída");
        },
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
              if ((e.disp || []).length) fin.push(P([B("Dispositivos: "), R(e.disp.join(", "))], { indent: { left: 800 } }));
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
            return s ? +h * 60 + +m : NaN;
          },
          t0 = mi(sn.fim) - mi(sn.ini),
          virou = t0 < 0, // terminou depois da meia-noite: término no dia seguinte
          tt = virou ? t0 + 1440 : t0,
          dataFim = virou ? new Date(Date.parse(sn.data + "T12:00:00Z") + 864e5).toISOString().slice(0, 10) : sn.data;
        const tot = isNaN(tt) ? "" : pad(Math.floor(tt / 60)) + ":" + pad(tt % 60),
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
              Lb("Data: " + bd(dataFim), fc[3]),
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
        const nome = (cab.unidade || "Cliente")
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .replace(/[^\w]+/g, "_")
          .replace(/^_|_$/g, "");
        baixar(await d.Packer.toBlob(doc), `${nome}_Visita_Tecnica${prev ? "" : "_Corretiva"}_${bd(sn.data).replace(/\//g, "_")}.docx`);
      }

      // botão Atualizar (atualiza.js): só recarrega depois de enviar tudo
      ATUALIZA.antes = async () => {
        flushAll();
        await Promise.race([Promise.all([...gravPend]), sleep(8000)]);
        if (gravPend.size || (DB.tudoEnviado && !(await DB.tudoEnviado(8000)))) return "Ainda não enviei tudo (está guardado neste aparelho). Espere o topo mostrar “Salvo” e toque de novo.";
        ATUALIZA.guarda("diario", "", { view: S.view, visita: S.view === "visita" && S.visit ? S.visit.id : "", cli: S.view === "cliente" && S.cli ? S.cli.id : "", tab: S.tab });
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
