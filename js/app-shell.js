import { exigirSessao } from "./auth.js";
import { montarNavbar } from "./navbar.js";
import { observarPreferenciasEfeitos } from "./efeitos.js";
import { iniciarPresenca } from "./presenca.js";

export async function iniciarPaginaProtegida() {
  const utilizador = await exigirSessao();
  if (!utilizador) return null;
  observarPreferenciasEfeitos(utilizador);
  await montarNavbar(utilizador);
  iniciarPresenca(utilizador.uid, (erro) => {
    const estado = document.querySelector("#navbar-presence-status");
    if (!estado) return;
    estado.textContent = `Não foi possível atualizar a presença (${erro?.code || "erro"}): ${erro?.message || "sem detalhes."}`;
  });
  return utilizador;
}
