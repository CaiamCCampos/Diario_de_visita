/* Proteções que valem para todas as páginas (carregado antes de tudo). */
(() => {
  // o sistema não abre dentro de outro site (evita clique enganado: página falsa com o sistema invisível por cima)
  if (window.top !== window.self) {
    document.documentElement.style.display = "none";
    try {
      window.top.location = window.self.location.href;
    } catch (e) {}
    throw new Error("O sistema não pode ser aberto dentro de outra página.");
  }
  // botão "Tentar de novo" das telas de erro
  document.addEventListener("click", (e) => e.target.closest && e.target.closest("[data-recarrega]") && location.reload());
  // avisa no console se algo for bloqueado pela política de segurança (ajuda a achar o que falta liberar)
  window.BLOQUEIOS = [];
  document.addEventListener("securitypolicyviolation", (e) => window.BLOQUEIOS.push(`${e.violatedDirective} ${e.blockedURI}`));
})();
