/* Botão "Atualizar" (computador, celular e app instalado) e aviso de versão nova, nas três páginas.
   Só recarrega quando a página confirma que está tudo salvo (ATUALIZA.antes devolve "" ou o motivo para esperar) e quando há internet:
   sem internet a página não voltaria a abrir. Depois de recarregar, volta para a mesma tela. */
(() => {
  const CH = "atualiza:volta";
  const aviso = (t) => (typeof toast === "function" ? toast(t) : alert(t));
  const marca = (html) => (html.match(/[\w./-]+\.(?:js|css)\?v=\w+/g) || []).sort().join("|");
  let atual = "",
    fazendo = false;
  const busca = async () => {
    const c = new AbortController(),
      t = setTimeout(() => c.abort(), 10000);
    try {
      const r = await fetch(location.pathname + "?atual=" + Date.now(), { cache: "no-store", signal: c.signal });
      return r.ok ? marca(await r.text()) : "";
    } catch (e) {
      return "";
    } finally {
      clearTimeout(t);
    }
  };
  window.ATUALIZA = {
    antes: async () => "",
    guarda(pagina, id, dados) {
      try {
        sessionStorage.setItem(CH, JSON.stringify({ pagina, id, dados, ts: Date.now() }));
      } catch (e) {}
    },
    // onde a pessoa estava antes de atualizar (vale uma vez, por 2 minutos)
    volta(pagina, id) {
      try {
        const v = JSON.parse(sessionStorage.getItem(CH) || "null");
        if (!v || v.pagina !== pagina || (id !== undefined && v.id !== id) || Date.now() - v.ts > 120000) return null;
        sessionStorage.removeItem(CH);
        return v.dados;
      } catch (e) {
        return null;
      }
    },
    async agora() {
      if (fazendo) return;
      fazendo = true;
      const bt = document.querySelectorAll("[data-atualiza]");
      bt.forEach((b) => ((b.disabled = true), (b.textContent = "Atualizando…")));
      try {
        const motivo = await window.ATUALIZA.antes();
        if (motivo === null) return; // a pessoa desistiu
        if (motivo) return aviso(motivo);
        if (!(await busca())) return aviso("Sem internet agora. Não recarreguei para você não perder a tela; tente de novo quando tiver sinal.");
        location.reload();
      } catch (e) {
        console.error(e);
        aviso("Não consegui atualizar agora. Tente de novo.");
      } finally {
        fazendo = false;
        document.querySelectorAll("[data-atualiza]").forEach((b) => ((b.disabled = false), (b.textContent = "Atualizar")));
      }
    },
  };
  document.addEventListener("click", (e) => e.target.closest && e.target.closest("[data-atualiza]") && window.ATUALIZA.agora());
  // versão nova publicada: o botão fica destacado e aparece o aviso (olha ao voltar para o app e a cada 5 minutos)
  let ult = 0;
  const confere = async () => {
    if (document.visibilityState !== "visible" || !navigator.onLine || Date.now() - ult < 60000) return;
    ult = Date.now();
    const nova = await busca();
    if (!nova || !atual || nova === atual || document.getElementById("avisoversao")) return;
    document.body.classList.add("temversao");
    const d = document.createElement("div");
    d.id = "avisoversao";
    d.innerHTML = '<span>Há uma versão nova do sistema.</span><button class="b s" data-atualiza>Atualizar</button><button class="b o s" data-fecha>Depois</button>';
    d.querySelector("[data-fecha]").addEventListener("click", () => d.remove());
    document.body.appendChild(d);
  };
  document.addEventListener("DOMContentLoaded", () => (atual = marca(document.documentElement.outerHTML)));
  window.addEventListener("load", () => setTimeout(confere, 8000));
  document.addEventListener("visibilitychange", confere);
  setInterval(confere, 300000);
})();
