import { iniciarPaginaProtegida } from "./app-shell.js";
import { doc, setDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { apelidoParaOutroDe, nomeDe } from "./casal.js";
import { db } from "./firebase.js";
import {
  guardarPreferenciasEfeitos,
  obterPreferenciasEfeitos
} from "./efeitos.js";

async function iniciarDefinicoes() {
  const utilizador = await iniciarPaginaProtegida();
  if (!utilizador) return;

  const formularioNomes = document.querySelector("#form-nomes-apelidos");
  const campoNome = document.querySelector("#perfil-nome");
  const campoApelido = document.querySelector("#perfil-apelido");
  const mensagemNomes = document.querySelector("#mensagem-nomes-apelidos");
  formularioNomes.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const nome = campoNome.value.trim();
    const apelido = campoApelido.value.trim();
    if (!nome || !apelido) {
      mensagemNomes.textContent = "Preenche o teu nome e o apelido do teu amor.";
      mensagemNomes.classList.add("mensagem-erro");
      return;
    }

    const botao = formularioNomes.querySelector("button[type='submit']");
    botao.disabled = true;
    mensagemNomes.textContent = "";
    mensagemNomes.classList.remove("mensagem-erro");
    try {
      await setDoc(doc(db, "users", utilizador.uid), {
        nome,
        apelidoParaOutro: apelido
      }, { merge: true });
      mensagemNomes.textContent = "Os nomes e apelidos foram guardados.";
    } catch (erro) {
      const codigo = typeof erro?.code === "string" ? erro.code : "";
      const detalhe = erro?.message || "Erro sem detalhes.";
      console.error("Não foi possível guardar os nomes e apelidos.", { codigo, mensagem: detalhe }, erro);
      mensagemNomes.textContent = `Não foi possível guardar (${codigo || "erro"}): ${detalhe}`;
      mensagemNomes.classList.add("mensagem-erro");
    } finally {
      botao.disabled = false;
    }
  });
  [campoNome.value, campoApelido.value] = await Promise.all([
    nomeDe(utilizador.uid),
    apelidoParaOutroDe(utilizador.uid)
  ]);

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
