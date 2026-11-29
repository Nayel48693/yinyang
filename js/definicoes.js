import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { apelidoParaOutroDe, nomeDe } from "./casal.js";
import { db } from "./firebase.js";
import {
  guardarPreferenciasEfeitos,
  obterPreferenciasEfeitos
} from "./efeitos.js";

const formularioNomes = document.querySelector("#form-nomes-apelidos");
const campoNome = document.querySelector("#perfil-nome");
const campoApelido = document.querySelector("#perfil-apelido");
const mensagemNomes = document.querySelector("#mensagem-nomes-apelidos");
const controloPresenca = document.querySelector("#mostrar-presenca");
const mensagemPresenca = document.querySelector("#mensagem-presenca");
const controloActivado = document.querySelector("#efeitos-activados");
const controloIntensidade = document.querySelector("#efeitos-intensidade");
const mensagemEfeitos = document.querySelector("#mensagem-efeitos");
let uidActual = null;

function mostrarErro(alvo, texto, erro) {
  const codigo = typeof erro?.code === "string" ? erro.code : "erro-local";
  const detalhe = erro?.message || "Sem detalhes fornecidos.";
  console.error(texto, { codigo, mensagem: detalhe }, erro);
  alvo.textContent = `${texto} (Firebase ${codigo}: ${detalhe})`;
  alvo.classList.add("mensagem-erro");
}

formularioNomes.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const nome = campoNome.value.trim();
  const apelido = campoApelido.value.trim();
  if (!uidActual) {
    mensagemNomes.textContent = "A sessão ainda está a ser confirmada. Aguarda um momento.";
    mensagemNomes.classList.add("mensagem-erro");
    return;
  }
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
    await setDoc(doc(db, "users", uidActual), { nome, apelidoParaOutro: apelido }, { merge: true });
    mensagemNomes.textContent = "Os nomes e apelidos foram guardados.";
  } catch (erro) {
    mostrarErro(mensagemNomes, "Não foi possível guardar os nomes e apelidos.", erro);
  } finally {
    botao.disabled = false;
  }
});

controloPresenca.addEventListener("change", async () => {
  if (!uidActual) {
    mensagemPresenca.textContent = "A sessão ainda está a ser confirmada. Aguarda um momento.";
    mensagemPresenca.classList.add("mensagem-erro");
    controloPresenca.checked = !controloPresenca.checked;
    return;
  }

  controloPresenca.disabled = true;
  mensagemPresenca.textContent = "";
  mensagemPresenca.classList.remove("mensagem-erro");
  try {
    await setDoc(doc(db, "users", uidActual), {
      mostrarPresenca: controloPresenca.checked
    }, { merge: true });
    mensagemPresenca.textContent = controloPresenca.checked
      ? "O teu estado online fica visível para o teu amor."
      : "A tua presença ficará oculta para o teu amor.";
  } catch (erro) {
    controloPresenca.checked = !controloPresenca.checked;
    mostrarErro(mensagemPresenca, "Não foi possível guardar a preferência de presença.", erro);
  } finally {
    controloPresenca.disabled = false;
  }
});

function sincronizarControlosEfeitos() {
  const preferencias = obterPreferenciasEfeitos();
  controloActivado.checked = preferencias.ativado;
  controloIntensidade.value = preferencias.intensidade;
  controloIntensidade.disabled = !preferencias.ativado;
}

async function guardarEfeitos() {
  mensagemEfeitos.textContent = "";
  mensagemEfeitos.classList.remove("is-error");
  controloActivado.disabled = true;
  controloIntensidade.disabled = true;
  try {
    await guardarPreferenciasEfeitos({
      ativado: controloActivado.checked,
      intensidade: controloIntensidade.value
    });
    mensagemEfeitos.textContent = "As preferências de animação foram guardadas.";
  } catch (erro) {
    const codigo = erro?.code || "erro-local";
    const detalhe = erro?.message || "Sem detalhes fornecidos.";
    console.error("Não foi possível sincronizar as preferências de animação.", { codigo, mensagem: detalhe }, erro);
    mensagemEfeitos.textContent = `As preferências ficaram guardadas neste dispositivo, mas não foram sincronizadas (Firebase ${codigo}: ${detalhe})`;
    mensagemEfeitos.classList.add("is-error");
  } finally {
    controloActivado.disabled = false;
    sincronizarControlosEfeitos();
  }
}

document.addEventListener("efeitos:alterados", sincronizarControlosEfeitos);
controloActivado.addEventListener("change", guardarEfeitos);
controloIntensidade.addEventListener("change", guardarEfeitos);

async function iniciarDefinicoes() {
  const utilizador = await iniciarPaginaProtegida();
  if (!utilizador) return;
  uidActual = utilizador.uid;

  const perfilSnapshot = await getDoc(doc(db, "users", uidActual));
  const perfil = perfilSnapshot.exists() ? perfilSnapshot.data() : {};
  const [nome, apelido] = await Promise.all([
    nomeDe(uidActual),
    apelidoParaOutroDe(uidActual)
  ]);
  campoNome.value = nome;
  campoApelido.value = apelido;
  controloPresenca.checked = perfil.mostrarPresenca !== false;
  sincronizarControlosEfeitos();
}

iniciarDefinicoes().catch((erro) => {
  const detalhe = `Não foi possível abrir as definições. (Firebase ${erro?.code || "erro-local"}: ${erro?.message || "Sem detalhes fornecidos."})`;
  mensagemPresenca.textContent = detalhe;
  mensagemPresenca.classList.add("mensagem-erro");
  console.error("Não foi possível abrir as definições.", {
    codigo: erro?.code || "erro-local",
    mensagem: erro?.message || "Sem detalhes fornecidos."
  }, erro);
});
