import { iniciarSessao, mensagemErroAuth, observarSessao } from "./auth.js";

const formulario = document.querySelector("#login-form");
const mensagem = document.querySelector("#login-message");
const botao = formulario.querySelector("button[type='submit']");
const destinoParam = new URLSearchParams(window.location.search).get("continuar");
const destinoPermitido = destinoParam && /^[\w-]+\.html(?:\?.*)?$/.test(destinoParam)
  ? destinoParam
  : "index.html";

observarSessao((utilizador) => {
  if (utilizador) window.location.replace(`./${destinoPermitido}`);
});

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  mensagem.textContent = "";
  botao.disabled = true;
  botao.classList.add("is-loading");

  const dados = new FormData(formulario);
  try {
    await iniciarSessao(String(dados.get("email")).trim(), String(dados.get("password")));
    window.location.replace(`./${destinoPermitido}`);
  } catch (error) {
    console.error("Falha ao iniciar sessão.", error);
    mensagem.textContent = mensagemErroAuth(error);
    botao.disabled = false;
    botao.classList.remove("is-loading");
  }
});
