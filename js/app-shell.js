import { exigirSessao } from "./auth.js";
import { montarNavbar } from "./navbar.js";
import { observarPreferenciasEfeitos } from "./efeitos.js";
import { iniciarPresenca } from "./presenca.js";

export async function iniciarPaginaProtegida() {
  const inicioSessao = performance.now();
  const utilizador = await exigirSessao();
  if (document.body.classList.contains("chat-route")) {
    window.dispatchEvent(new CustomEvent("chat:startup-step", {
      detail: { step: "session", duration: performance.now() - inicioSessao }
    }));
  }
  if (!utilizador) return null;
  if (!document.body.classList.contains("chat-route")) {
    observarPreferenciasEfeitos(utilizador);
  }
  montarNavbar(utilizador);
  iniciarPresenca(utilizador.uid, (erro) => {
    if (document.body.classList.contains("chat-route")) {
      window.dispatchEvent(new CustomEvent("chat:diagnostic-error", {
        detail: { message: `Presença: ${erro?.code || "erro"}: ${erro?.message || "sem detalhes."}` }
      }));
    }
    const estado = document.querySelector("#navbar-presence-status");
    if (!estado) return;
    estado.textContent = `Não foi possível atualizar a presença (${erro?.code || "erro"}): ${erro?.message || "sem detalhes."}`;
  });
  return utilizador;
}
