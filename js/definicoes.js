import { iniciarPaginaProtegida } from "./app-shell.js";
import {
  guardarPreferenciasEfeitos,
  obterPreferenciasEfeitos
} from "./efeitos.js";

async function iniciarDefinicoes() {
  const utilizador = await iniciarPaginaProtegida();
  if (!utilizador) return;

  const controloActivado = document.querySelector("#efeitos-activados");
  const controloIntensidade = document.querySelector("#efeitos-intensidade");
  const mensagem = document.querySelector("#mensagem-efeitos");
  if (!controloActivado || !controloIntensidade || !mensagem) return;

  function sincronizarControlos() {
    const preferencias = obterPreferenciasEfeitos();
    controloActivado.checked = preferencias.ativado;
    controloIntensidade.value = preferencias.intensidade;
    controloIntensidade.disabled = !preferencias.ativado;
  }

  async function guardar() {
    mensagem.textContent = "";
    mensagem.classList.remove("is-error");
    controloActivado.disabled = true;
    controloIntensidade.disabled = true;
    try {
      await guardarPreferenciasEfeitos({
        ativado: controloActivado.checked,
        intensidade: controloIntensidade.value
      });
      mensagem.textContent = "As preferências de animação foram guardadas.";
    } catch (erro) {
      console.error("Não foi possível sincronizar as preferências de animação.", {
        codigo: erro.code,
        mensagem: erro.message
      }, erro);
      mensagem.textContent = `As preferências ficaram guardadas neste dispositivo, mas não foram sincronizadas (${erro.code || "erro"}): ${erro.message || "tenta novamente."}`;
      mensagem.classList.add("is-error");
    } finally {
      controloActivado.disabled = false;
      sincronizarControlos();
    }
  }

  sincronizarControlos();
  document.addEventListener("efeitos:alterados", sincronizarControlos);
  controloActivado.addEventListener("change", guardar);
  controloIntensidade.addEventListener("change", guardar);
}

iniciarDefinicoes().catch((erro) => {
  console.error("Não foi possível abrir as definições.", {
    codigo: erro.code,
    mensagem: erro.message
  }, erro);
});
