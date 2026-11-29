import { exigirSessao } from "./auth.js";
import { montarNavbar } from "./navbar.js";

export async function iniciarPaginaProtegida() {
  const utilizador = await exigirSessao();
  if (!utilizador) return null;
  await montarNavbar(utilizador);
  return utilizador;
}
