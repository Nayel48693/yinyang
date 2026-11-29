import { exigirSessao } from "./auth.js";
import { montarNavbar } from "./navbar.js";
import { observarPreferenciasEfeitos } from "./efeitos.js";

export async function iniciarPaginaProtegida() {
  const utilizador = await exigirSessao();
  if (!utilizador) return null;
  observarPreferenciasEfeitos(utilizador);
  await montarNavbar(utilizador);
  return utilizador;
}
