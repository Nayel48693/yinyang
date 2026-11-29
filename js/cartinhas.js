import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { db } from "./firebase.js";
import { apelidoParaOutroDe, nomeDe, outroUid } from "./casal.js";
import { mostrarToast } from "./toast.js";

const coleccaoCartinhas = collection(db, "cartinhas");
const formulario = document.querySelector("#form-cartinha");
const campoTexto = document.querySelector("#cartinha-texto");
const campoPapel = document.querySelector("#cartinha-papel");
const campoEnvelope = document.querySelector("#cartinha-envelope");
const envelopeCompositor = document.querySelector("#carta-envelope");
const papelAnimacao = document.querySelector("#carta-papel-animacao");
const abaEnvelope = document.querySelector(".envelope-aba");
const seloEnvio = document.querySelector("#selo-envio");
const brilhoEnvio = document.querySelector(".brilho-envio");
const estadoEscrita = document.querySelector("#mensagem-escrever");
const estadoGlobal = document.querySelector("#mensagem-cartinhas");
const separadores = Array.from(document.querySelectorAll(".cartinhas-tab"));
const paineis = Array.from(document.querySelectorAll(".cartinhas-painel"));
const listaRecebidas = document.querySelector("#lista-recebidas");
const listaEnviadas = document.querySelector("#lista-enviadas");
const dialogoLeitura = document.querySelector("#leitura-cartinha");
const papelLeitura = document.querySelector("#papel-leitura");
const formatoData = new Intl.DateTimeFormat("pt-PT", { dateStyle: "long" });
const formatoHora = new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", minute: "2-digit" });
const coresPapel = new Set(["creme", "rosa", "kraft", "branco"]);
const coresEnvelope = new Set(["vermelho", "creme", "rosa", "kraft"]);
let utilizadorActual = null;
let nomeActual = "";
let apelidoGuardado = "";
let cartinhasActuales = [];
let carregamentoInicialConcluido = false;
let animacoesEnvio = [];
let estadoSessao = "a-iniciar";

function mostrarMensagem(texto, erro = false) {
  estadoEscrita.textContent = texto;
  estadoEscrita.classList.toggle("mensagem-erro", erro);
  estadoGlobal.textContent = texto;
  estadoGlobal.classList.toggle("mensagem-erro", erro);
}

function formatarDataLocal(data = new Date()) {
  const dia = formatoData.format(data);
  return `${dia}, ${formatoHora.format(data)}`;
}

function dataDoRegisto(valor) {
  if (valor && typeof valor.toDate === "function") return valor.toDate();
  if (typeof valor === "string") {
    const data = new Date(valor);
    if (!Number.isNaN(data.getTime())) return data;
  }
  return null;
}

function escaparTexto(valor) {
  return String(valor ?? "");
}

function registarErro(contexto, erro) {
  console.error(contexto, {
    codigo: erro?.code || "erro-local",
    mensagem: erro?.message || "Sem detalhes fornecidos."
  }, erro);
}

function mensagemErro(erro) {
  const codigo = typeof erro?.code === "string" ? erro.code : "";
  const mensagemOriginal = erro?.message || "Sem detalhes fornecidos.";
  if (codigo === "permission-denied" || codigo.endsWith("/permission-denied")) {
    return `As regras do Firestore não permitem esta acção; verifica os UIDs autorizados. (Firebase ${codigo}: ${mensagemOriginal})`;
  }
  return codigo
    ? `Não foi possível guardar a cartinha. (Firebase ${codigo}: ${mensagemOriginal})`
    : `Não foi possível completar esta acção. (${mensagemOriginal})`;
}

function mensagemSessaoIndisponivel() {
  return estadoSessao === "a-iniciar"
    ? "A sessão ainda está a ser confirmada. Aguarda um momento e tenta novamente."
    : "Não foi possível confirmar a sessão. Inicia sessão novamente antes de enviar cartinhas.";
}

function obterCartinha(id) {
  return cartinhasActuales.find((cartinha) => cartinha.id === id);
}

function trocarSeparador(separador) {
  const destino = separador.dataset.tab;
  for (const botao of separadores) {
    const activo = botao === separador;
    botao.classList.toggle("is-active", activo);
    botao.setAttribute("aria-selected", String(activo));
    botao.tabIndex = activo ? 0 : -1;
  }
  for (const painel of paineis) painel.hidden = painel.dataset.painel !== destino;
  if (destino === "recebidas") marcarRecebidasComoVistas();
}

function seleccionarTabPorTeclado(evento, indice) {
  let proximo = indice;
  if (evento.key === "ArrowRight") proximo = (indice + 1) % separadores.length;
  else if (evento.key === "ArrowLeft") proximo = (indice - 1 + separadores.length) % separadores.length;
  else return;
  evento.preventDefault();
  separadores[proximo].focus();
  trocarSeparador(separadores[proximo]);
}

function actualizarCompositor() {
  envelopeCompositor.dataset.papel = campoPapel.value;
  envelopeCompositor.dataset.envelope = campoEnvelope.value;
  document.querySelector("#contador-caracteres").textContent = String(campoTexto.value.length);
  document.querySelector(".cartinha-contador").classList.toggle("quase-cheio", campoTexto.value.length >= 1800);
  envelopeCompositor.classList.toggle(
    "is-writing",
    campoTexto.value.length > 0 || document.activeElement === campoTexto
  );
  ajustarAlturaPapel();
}

function ajustarAlturaPapel() {
  const alturaViewport = window.visualViewport?.height || window.innerHeight;
  const alturaMaxima = Math.max(180, alturaViewport * 0.6);
  campoTexto.style.height = "auto";
  const alturaPapel = Math.min(alturaMaxima, Math.max(180, campoTexto.scrollHeight));
  campoTexto.style.height = `${alturaPapel}px`;
  campoTexto.style.overflowY = campoTexto.scrollHeight > alturaMaxima ? "auto" : "hidden";
  envelopeCompositor.style.setProperty("--altura-papel", `${alturaPapel}px`);
}

function manterEditorVisivel(centrarPapel = false) {
  const telemovel = window.visualViewport && window.matchMedia("(max-width: 719px)").matches;
  if (!centrarPapel && !telemovel) return;
  requestAnimationFrame(() => {
    if (centrarPapel && document.activeElement === campoTexto) {
      papelAnimacao.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
      });
    }
    if (telemovel) {
      document.querySelector("#enviar-cartinha").scrollIntoView({ block: "nearest", behavior: "auto" });
    }
  });
}

function animacaoPermitida() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    && typeof Element.prototype.animate === "function";
}

function executarAnimacao(elemento, quadros, duracao, atraso = 0, opcoes = {}) {
  const animacao = elemento.animate(quadros, {
    duration: duracao,
    delay: atraso,
    fill: "forwards",
    easing: "ease-in-out",
    ...opcoes
  });
  animacoesEnvio.push(animacao);
  return animacao.finished;
}

async function animarEnvio() {
  envelopeCompositor.classList.add("is-sending");
  seloEnvio.hidden = true;
  brilhoEnvio.hidden = false;
  if (!animacaoPermitida()) {
    envelopeCompositor.classList.add("is-motionless");
    seloEnvio.hidden = false;
    return;
  }

  try {
    const transformacaoActual = getComputedStyle(papelAnimacao).transform;
    await executarAnimacao(papelAnimacao, [
      { transform: transformacaoActual, clipPath: "inset(0 0 0 0)" },
      { transform: "translateY(0) scaleY(.66)", clipPath: "inset(0 0 34% 0)" }
    ], 280);
    await executarAnimacao(papelAnimacao, [
      { transform: "translateY(0) scaleY(.66)" },
      { transform: "translateY(0) scaleY(.33)" }
    ], 280);
    await executarAnimacao(papelAnimacao, [
      { transform: "translateY(0) scaleY(.33)" },
      { transform: "translateY(45%) scaleY(.12)" }
    ], 280);
    await executarAnimacao(abaEnvelope, [
      { transform: getComputedStyle(abaEnvelope).transform },
      { transform: "rotateX(0deg)" }
    ], 320);
    seloEnvio.hidden = false;
    await executarAnimacao(seloEnvio, [
      { opacity: 0, transform: "translate(-50%, -50%) scale(.2) rotate(-30deg)" },
      { opacity: 1, transform: "translate(-50%, -50%) scale(1.15) rotate(8deg)" },
      { opacity: 1, transform: "translate(-50%, -50%) scale(1) rotate(0)" }
    ], 200);
    await executarAnimacao(brilhoEnvio, [
      { opacity: 0, transform: "translate(-50%, 0) scale(.5)" },
      { opacity: 1, transform: "translate(-50%, -10px) scale(1.15)" },
      { opacity: 0, transform: "translate(-50%, -25px) scale(1.3)" }
    ], 230);
    await executarAnimacao(envelopeCompositor, [
      { opacity: 1, transform: "translate(0, 0) rotate(0) scale(1)" },
      { opacity: 1, transform: "translate(0, -8px) rotate(-3deg) scale(1.04)", offset: .2 },
      { opacity: 0, transform: "translate(110vw, -35vh) rotate(24deg) scale(.72)" }
    ], 880);
  } catch (erro) {
    if (erro?.name !== "AbortError") {
      console.warn("A animação da cartinha não pôde ser concluída.", erro);
    }
  }
}

function reporCompositor() {
  for (const animacao of animacoesEnvio) animacao.cancel();
  animacoesEnvio = [];
  envelopeCompositor.getAnimations().forEach((animacao) => animacao.cancel());
  papelAnimacao.getAnimations().forEach((animacao) => animacao.cancel());
  abaEnvelope.getAnimations().forEach((animacao) => animacao.cancel());
  seloEnvio.getAnimations().forEach((animacao) => animacao.cancel());
  brilhoEnvio.getAnimations().forEach((animacao) => animacao.cancel());
  envelopeCompositor.classList.remove("is-sending");
  envelopeCompositor.classList.remove("is-motionless");
  seloEnvio.hidden = false;
  brilhoEnvio.hidden = true;
}

async function guardarCartinha(evento) {
  evento.preventDefault();
  if (!utilizadorActual) {
    mostrarMensagem(mensagemSessaoIndisponivel(), true);
    return;
  }
  const texto = campoTexto.value.trim();
  const campoDestinatario = document.querySelector("#cartinha-para");
  const destinatarioNome = campoDestinatario.value.trim();
  const id = String(document.querySelector("#cartinha-id").value || "");
  const papel = campoPapel.value;
  const envelope = campoEnvelope.value;
  if (!texto || texto.length > 2000 || !coresPapel.has(papel) || !coresEnvelope.has(envelope)) {
    mostrarMensagem("Escreve a tua cartinha e confirma o papel e o envelope escolhidos.", true);
    campoTexto.focus();
    return;
  }
  if (!destinatarioNome || destinatarioNome.length > 40) {
    mostrarMensagem("Escreve um apelido para o destinatário, com até 40 caracteres.", true);
    campoDestinatario.focus();
    return;
  }

  const botao = document.querySelector("#enviar-cartinha");
  const rotulo = document.querySelector("#rotulo-enviar");
  botao.disabled = true;
  botao.classList.add("is-loading");
  formulario.setAttribute("aria-busy", "true");
  mostrarMensagem(id ? "A guardar as alterações…" : "A enviar a tua cartinha…");
  try {
    if (document.querySelector("#guardar-apelido").checked) {
      await setDoc(doc(db, "users", utilizadorActual.uid), { apelidoParaOutro: destinatarioNome }, { merge: true });
      apelidoGuardado = destinatarioNome;
    }
    if (id) {
      const referencia = doc(db, "cartinhas", id);
      await runTransaction(db, async (transaccao) => {
        const actual = await transaccao.get(referencia);
        if (!actual.exists()) throw new Error("Esta cartinha já não existe.");
        const dadosActuales = actual.data();
        if (dadosActuales.remetenteUid !== utilizadorActual.uid) throw new Error("Só quem escreveu pode editar esta cartinha.");
        if (dadosActuales.aberta === true) throw new Error("Esta cartinha já foi aberta e agora só pode ser lida.");
        transaccao.update(referencia, { texto, papel, envelope, destinatarioNome });
      });
      mostrarMensagem("A tua cartinha foi actualizada ☯");
    } else {
      const novaCartinha = {
        remetenteUid: utilizadorActual.uid,
        remetenteNome: nomeActual,
        destinatarioUid: outroUid(utilizadorActual.uid),
        destinatarioNome,
        texto,
        papel,
        envelope,
        criadoEm: serverTimestamp(),
        dataLocal: formatarDataLocal(),
        aberta: false,
        abertaEm: null
      };
      animacoesEnvio = [];
      const resultadoAnimacao = animarEnvio();
      await Promise.all([addDoc(coleccaoCartinhas, novaCartinha), resultadoAnimacao]);
      mostrarMensagem("Cartinha enviada ☯");
      mostrarToast("A tua cartinha voou para o nosso cantinho ☯");
    }
    reporCompositor();
    campoTexto.value = "";
    document.querySelector("#cartinha-id").value = "";
    rotulo.textContent = "Enviar cartinha";
    actualizarCompositor();
    formulario.reset();
    campoPapel.value = "creme";
    campoEnvelope.value = "creme";
    campoDestinatario.value = apelidoGuardado;
    actualizarCompositor();
    trocarSeparador(separadores.find((separador) => separador.dataset.tab === "enviadas"));
  } catch (erro) {
    for (const animacao of animacoesEnvio) animacao.cancel();
    reporCompositor();
    registarErro(id ? "Falha ao editar a cartinha." : "Falha ao enviar a cartinha.", erro);
    mostrarMensagem(mensagemErro(erro), true);
  } finally {
    botao.disabled = false;
    botao.classList.remove("is-loading");
    formulario.removeAttribute("aria-busy");
  }
}

function criarEnvelopeRecebido(cartinha) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "envelope-recebido";
  botao.dataset.cartinhaId = cartinha.id;
  botao.dataset.aberta = String(cartinha.aberta === true);
  botao.classList.toggle("is-nova", cartinha.aberta !== true);
  botao.classList.toggle("is-aberta", cartinha.aberta === true);
  const remetente = cartinha.remetenteNome || "O meu amor";
  botao.setAttribute("aria-label", `${cartinha.aberta ? "Ler novamente" : "Abrir"} cartinha de ${remetente}`);

  const envelope = document.createElement("span");
  envelope.className = "mini-envelope";
  envelope.dataset.envelope = coresEnvelope.has(cartinha.envelope) ? cartinha.envelope : "creme";
  envelope.dataset.papel = coresPapel.has(cartinha.papel) ? cartinha.papel : "creme";
  const corpo = document.createElement("span");
  corpo.className = "mini-envelope-corpo";
  const papel = document.createElement("span");
  papel.className = "mini-envelope-papel";
  const bolso = document.createElement("span");
  bolso.className = "mini-envelope-bolso";
  const aba = document.createElement("span");
  aba.className = "mini-envelope-flap";
  const selo = document.createElement("span");
  selo.className = "mini-envelope-selo";
  selo.setAttribute("aria-hidden", "true");
  selo.textContent = "☯";
  envelope.append(corpo, papel, bolso, aba, selo);
  botao.append(envelope);

  const dados = document.createElement("span");
  dados.className = "envelope-recebido-dados";
  dados.textContent = `De ${remetente} · ${cartinha.dataLocal || ""}`;
  botao.append(dados);
  return botao;
}

function criarLinhaEnviada(cartinha) {
  const artigo = document.createElement("article");
  artigo.className = "cartinha-enviada";
  const texto = document.createElement("p");
  texto.className = "cartinha-enviada-texto";
  texto.textContent = cartinha.texto || "";
  const metadados = document.createElement("div");
  metadados.className = "cartinha-enviada-meta";
  const destinatario = document.createElement("span");
  destinatario.textContent = `Para ${cartinha.destinatarioNome || "o meu amor"}`;
  const data = document.createElement("time");
  data.textContent = cartinha.dataLocal || "Data não registada";
  const estado = document.createElement("span");
  const abertaEm = dataDoRegisto(cartinha.abertaEm);
  estado.textContent = cartinha.aberta
    ? `Aberta em ${abertaEm ? formatarDataLocal(abertaEm) : "data não indicada"}`
    : "Ainda por abrir";
  metadados.append(destinatario, data, estado);
  artigo.append(texto, metadados);

  if (cartinha.aberta !== true) {
    const acoes = document.createElement("div");
    acoes.className = "cartinha-enviada-acoes";
    const editar = document.createElement("button");
    editar.type = "button";
    editar.className = "botao-romantico botao-secundario";
    editar.textContent = "Editar";
    editar.addEventListener("click", () => prepararEdicao(cartinha));
    const apagar = document.createElement("button");
    apagar.type = "button";
    apagar.className = "botao-romantico botao-apagar";
    apagar.textContent = "Apagar";
    apagar.addEventListener("click", () => apagarEnviada(cartinha, apagar));
    acoes.append(editar, apagar);
    artigo.append(acoes);
  }
  return artigo;
}

function renderizarListas() {
  const recebidas = cartinhasActuales
    .filter((cartinha) => cartinha.destinatarioUid === utilizadorActual.uid)
    .sort((a, b) => (dataDoRegisto(b.criadoEm)?.getTime() || 0) - (dataDoRegisto(a.criadoEm)?.getTime() || 0));
  const enviadas = cartinhasActuales
    .filter((cartinha) => cartinha.remetenteUid === utilizadorActual.uid)
    .sort((a, b) => (dataDoRegisto(b.criadoEm)?.getTime() || 0) - (dataDoRegisto(a.criadoEm)?.getTime() || 0));

  listaRecebidas.replaceChildren();
  listaEnviadas.replaceChildren();
  const naoLidas = recebidas.filter((cartinha) => cartinha.aberta !== true).length;
  const badge = document.querySelector("#contagem-recebidas");
  badge.textContent = naoLidas > 99 ? "99+" : String(naoLidas);
  badge.hidden = naoLidas === 0;
  separadores.find((separador) => separador.dataset.tab === "recebidas")
    .setAttribute("aria-label", `Recebidas${naoLidas ? `, ${naoLidas} por abrir` : ""}`);

  if (recebidas.length) {
    for (const cartinha of recebidas) listaRecebidas.append(criarEnvelopeRecebido(cartinha));
  } else {
    listaRecebidas.append(criarEstadoVazio("Ainda não chegou nenhuma cartinha. O envelope está à espera do nosso amor."));
  }
  if (enviadas.length) {
    for (const cartinha of enviadas) listaEnviadas.append(criarLinhaEnviada(cartinha));
  } else {
    listaEnviadas.append(criarEstadoVazio("As cartinhas que escreveres vão ficar guardadas aqui."));
  }
}

function criarEstadoVazio(texto) {
  const estado = document.createElement("p");
  estado.className = "estado-vazio-cartinhas";
  estado.textContent = texto;
  return estado;
}

function marcarRecebidasComoVistas() {
  if (!utilizadorActual) return;
  const naoLidas = cartinhasActuales.filter((cartinha) =>
    cartinha.destinatarioUid === utilizadorActual.uid && cartinha.aberta !== true
  );
  if (!naoLidas.length) return;
  mostrarMensagem(`${naoLidas.length} cartinha${naoLidas.length === 1 ? "" : "s"} à tua espera ☯`);
}

async function animarAberturaEnvelope(cartao) {
  if (!animacaoPermitida()) return;
  const selo = cartao.querySelector(".mini-envelope-selo");
  const aba = cartao.querySelector(".mini-envelope-flap");
  const papel = cartao.querySelector(".mini-envelope-papel");
  await selo.animate([
    { transform: "translate(-50%, -50%) rotate(0)", clipPath: "inset(0 0 0 0)" },
    { transform: "translate(-50%, -50%) rotate(12deg) scale(.86)", clipPath: "polygon(0 0, 48% 0, 50% 40%, 53% 0, 100% 0, 100% 100%, 0 100%)" }
  ], { duration: 280, fill: "forwards" }).finished;
  await aba.animate([{ transform: "rotateX(0)" }, { transform: "rotateX(180deg)" }], {
    duration: 420, fill: "forwards", easing: "ease-in-out"
  }).finished;
  await papel.animate([{ transform: "translateY(0) scale(.85)" }, { transform: "translateY(-42%) scale(1.08)" }], {
    duration: 420, fill: "forwards", easing: "ease-out"
  }).finished;
}

async function abrirCartinha(cartinha, cartao) {
  cartao.disabled = true;
  try {
    if (cartinha.aberta !== true) {
      await animarAberturaEnvelope(cartao);
      await updateDoc(doc(db, "cartinhas", cartinha.id), {
        aberta: true,
        abertaEm: serverTimestamp()
      });
    }
    cartao.classList.remove("is-nova");
    cartao.classList.add("is-aberta");
    preencherDialogo(cartinha);
    dialogoLeitura.showModal();
    if (animacaoPermitida()) {
      papelLeitura.animate([
        { opacity: 0, transform: "translateY(28px) scale(.72)" },
        { opacity: 1, transform: "translateY(0) scale(1)" }
      ], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  } catch (erro) {
    cartao.classList.remove("is-aberta");
    cartao.querySelectorAll(".mini-envelope *").forEach((elemento) => {
      elemento.getAnimations().forEach((animacao) => animacao.cancel());
    });
    registarErro("Falha ao abrir uma cartinha recebida.", erro);
    mostrarMensagem(mensagemErro(erro), true);
  } finally {
    cartao.disabled = false;
  }
}

function preencherDialogo(cartinha) {
  document.querySelector("#leitura-remetente").textContent = `De ${cartinha.remetenteNome || "o meu amor"}`;
  document.querySelector("#leitura-data").textContent = cartinha.dataLocal || "";
  document.querySelector("#leitura-texto").textContent = escaparTexto(cartinha.texto);
  papelLeitura.dataset.papel = coresPapel.has(cartinha.papel) ? cartinha.papel : "creme";
}

async function fecharDialogo() {
  if (animacaoPermitida()) {
    try {
      await papelLeitura.animate([
        { opacity: 1, transform: "scale(1) translateY(0)" },
        { opacity: 0, transform: "scale(.72) translateY(24px)" }
      ], { duration: 300, fill: "forwards", easing: "ease-in" }).finished;
    } catch (erro) {
      if (erro?.name !== "AbortError") console.warn("Não foi possível animar o fecho da cartinha.", erro);
    }
  }
  dialogoLeitura.close();
  papelLeitura.getAnimations().forEach((animacao) => animacao.cancel());
}

function prepararEdicao(cartinha) {
  document.querySelector("#cartinha-id").value = cartinha.id;
  campoTexto.value = cartinha.texto || "";
  campoPapel.value = coresPapel.has(cartinha.papel) ? cartinha.papel : "creme";
  campoEnvelope.value = coresEnvelope.has(cartinha.envelope) ? cartinha.envelope : "creme";
  document.querySelector("#rotulo-enviar").textContent = "Guardar alterações";
  document.querySelector("#cartinha-para").value = cartinha.destinatarioNome || apelidoGuardado;
  actualizarCompositor();
  mostrarMensagem("A cartinha ainda não foi aberta; podes editar as palavras.");
  trocarSeparador(separadores.find((separador) => separador.dataset.tab === "escrever"));
  campoTexto.focus();
}

async function apagarEnviada(cartinha, botao) {
  if (!utilizadorActual) {
    mostrarMensagem(mensagemSessaoIndisponivel(), true);
    return;
  }
  if (!window.confirm("Apagar esta cartinha enviada?")) return;
  botao.disabled = true;
  botao.classList.add("is-loading");
  try {
    await runTransaction(db, async (transaccao) => {
      const referencia = doc(db, "cartinhas", cartinha.id);
      const actual = await transaccao.get(referencia);
      if (!actual.exists()) return;
      if (actual.data().remetenteUid !== utilizadorActual.uid) throw new Error("Só quem escreveu pode apagar esta cartinha.");
      if (actual.data().aberta === true) throw new Error("Esta cartinha já foi aberta e não pode ser apagada.");
      transaccao.delete(referencia);
    });
  } catch (erro) {
    registarErro("Falha ao apagar uma cartinha enviada.", erro);
    mostrarMensagem(mensagemErro(erro), true);
  } finally {
    botao.disabled = false;
    botao.classList.remove("is-loading");
  }
}

function registarEventosCartinhas() {
  separadores.forEach((separador, indice) => {
    separador.addEventListener("click", () => trocarSeparador(separador));
    separador.addEventListener("keydown", (evento) => seleccionarTabPorTeclado(evento, indice));
  });
  campoTexto.addEventListener("input", actualizarCompositor);
  campoTexto.addEventListener("focus", () => {
    actualizarCompositor();
    manterEditorVisivel(true);
  });
  campoTexto.addEventListener("blur", actualizarCompositor);
  campoPapel.addEventListener("change", actualizarCompositor);
  campoEnvelope.addEventListener("change", actualizarCompositor);
  actualizarCompositor();
  window.visualViewport?.addEventListener("resize", () => {
    actualizarCompositor();
    if (document.activeElement === campoTexto) manterEditorVisivel();
  });
  formulario.addEventListener("submit", guardarCartinha);
  document.querySelector("#fechar-leitura").addEventListener("click", fecharDialogo);
  document.querySelector("#leitura-texto").textContent = "";
  dialogoLeitura.addEventListener("click", (evento) => {
    if (evento.target === dialogoLeitura) fecharDialogo();
  });
  listaRecebidas.addEventListener("click", (evento) => {
    const cartao = evento.target.closest("[data-cartinha-id]");
    if (!cartao) return;
    const cartinha = obterCartinha(cartao.dataset.cartinhaId);
    if (cartinha) abrirCartinha(cartinha, cartao);
  });
}

async function iniciarPagina() {
  try {
    utilizadorActual = await iniciarPaginaProtegida();
    if (!utilizadorActual) {
      estadoSessao = "falhou";
      mostrarMensagem(mensagemSessaoIndisponivel(), true);
      return;
    }
    estadoSessao = "pronta";
    const uidOutro = outroUid(utilizadorActual.uid);
    if (!uidOutro) {
      mostrarMensagem("Esta conta não corresponde a um dos dois membros do nosso cantinho.", true);
      return;
    }

    [nomeActual, apelidoGuardado] = await Promise.all([
      nomeDe(utilizadorActual.uid),
      apelidoParaOutroDe(utilizadorActual.uid)
    ]);
    document.querySelector("#cartinha-para").value = apelidoGuardado;

    try {
      onSnapshot(coleccaoCartinhas, (snapshot) => {
        if (carregamentoInicialConcluido) {
          for (const alteracao of snapshot.docChanges()) {
            const novaCartinha = alteracao.doc.data();
            if (
              alteracao.type === "added"
              && novaCartinha.destinatarioUid === utilizadorActual.uid
              && novaCartinha.remetenteUid !== utilizadorActual.uid
            ) {
              mostrarToast(`Chegou uma cartinha de ${novaCartinha.remetenteNome || "o teu amor"} ☯`);
            }
          }
        } else {
          carregamentoInicialConcluido = true;
        }
        cartinhasActuales = snapshot.docs.map((documento) => ({ id: documento.id, ...documento.data() }));
        renderizarListas();
        if (!dialogoLeitura.open && document.querySelector("#cartinha-id").value) {
          const emEdicao = obterCartinha(document.querySelector("#cartinha-id").value);
          if (!emEdicao || emEdicao.aberta === true) {
            formulario.reset();
            document.querySelector("#cartinha-id").value = "";
            document.querySelector("#rotulo-enviar").textContent = "Enviar cartinha";
            document.querySelector("#cartinha-para").value = apelidoGuardado;
            actualizarCompositor();
            mostrarMensagem("Esta cartinha foi aberta; as alterações já não estão disponíveis.", true);
          }
        }
      }, (erro) => {
        registarErro("Falha ao carregar as cartinhas.", erro);
        mostrarMensagem(mensagemErro(erro), true);
      });
    } catch (erro) {
      registarErro("Não foi possível iniciar a leitura das cartinhas.", erro);
      mostrarMensagem(mensagemErro(erro), true);
    }
  } catch (erro) {
    estadoSessao = "falhou";
    registarErro("Falha ao iniciar a página das cartinhas.", erro);
    mostrarMensagem(mensagemErro(erro), true);
  }
}

registarEventosCartinhas();
iniciarPagina();
