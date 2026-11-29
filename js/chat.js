import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { db } from "./firebase.js";
import { nomeDe, outroUid, perfilPadrao } from "./casal.js";
import { definirAEscrever, observarPresencaOutro, textoEstadoActualizado, textoUltimaVez } from "./presenca.js";
import { mostrarToast } from "./toast.js";

const COLECCOES = { conversa: "chatNormal", emojis: "chatEmoji" };
const STORAGE_KEY = "yinyang-chat-tab";
const emojiValido = /^[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f\s]+$/u;
const segmentador = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("pt-PT", { granularity: "grapheme" })
  : null;
const formatoHora = new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", minute: "2-digit" });
const formatoData = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric" });

const elementos = {
  tabs: {
    conversa: document.querySelector("#tab-conversa"),
    emojis: document.querySelector("#tab-emojis")
  },
  paineis: {
    conversa: document.querySelector("#painel-conversa"),
    emojis: document.querySelector("#painel-emojis")
  },
  listas: {
    conversa: document.querySelector("#mensagens-normal"),
    emojis: document.querySelector("#mensagens-emojis")
  },
  vazios: {
    conversa: document.querySelector("#vazio-normal"),
    emojis: document.querySelector("#vazio-emojis")
  },
  carregamento: {
    conversa: document.querySelector("#carregar-normal"),
    emojis: document.querySelector("#carregar-emojis")
  },
  erros: {
    conversa: document.querySelector("#erro-normal"),
    emojis: document.querySelector("#erro-emojis")
  },
  badges: {
    conversa: document.querySelector("#badge-conversa"),
    emojis: document.querySelector("#badge-emojis")
  },
  maisAntigas: {
    conversa: document.querySelector("#ver-mais-normal"),
    emojis: document.querySelector("#ver-mais-emojis")
  }
};

const conversas = {
  conversa: { recentes: [], antigas: [], carregada: false, prontaServidor: false, temMais: true, aCarregar: false, novas: new Set(), aRenderizar: false, aMarcarLidas: false },
  emojis: { recentes: [], antigas: [], carregada: false, prontaServidor: false, temMais: true, aCarregar: false, novas: new Set(), aRenderizar: false, aMarcarLidas: false }
};
const datasLocaisMensagens = new Map();
let utilizadorActual = null;
let uidOutro = null;
let nomeProprio = "Eu";
let nomeOutro = "O meu amor";
let corPropria = "#8f4d65";
let corOutra = "#9474a4";
let presencaOutro = null;
let tabActiva = lerTabInicial();
let ultimoAvisoEscrita = 0;
let temporizadorEscrita = null;

function lerTabInicial() {
  if (window.location.hash === "#emojis") return "emojis";
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "emojis" ? "emojis" : "conversa";
  } catch {
    return "conversa";
  }
}

function mostrarErro(alvo, texto, erro) {
  const codigo = typeof erro?.code === "string" ? erro.code : "erro-local";
  const detalhe = erro?.message || "Sem detalhes fornecidos.";
  console.error(texto, { codigo, mensagem: detalhe }, erro);
  alvo.textContent = `${texto} (Firebase ${codigo}: ${detalhe})`;
  alvo.hidden = false;
}

function mostrarMensagemGlobal(texto, erro = false) {
  const estado = document.querySelector("#chat-mensagem-global");
  estado.textContent = texto;
  estado.classList.toggle("mensagem-erro", erro);
}

function textoDoDia(data) {
  const hoje = new Date();
  const inicioHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  const inicioData = new Date(data.getFullYear(), data.getMonth(), data.getDate());
  if (inicioData.getTime() === inicioHoje.getTime()) return "Hoje";
  if (inicioData.getTime() === ontem.getTime()) return "Ontem";
  return formatoData.format(data);
}

function obterDataMensagem(snapshot) {
  const valor = snapshot.data().criadoEm;
  if (valor && typeof valor.toDate === "function") return valor.toDate();
  if (valor instanceof Date) return valor;
  if (!datasLocaisMensagens.has(snapshot.id)) datasLocaisMensagens.set(snapshot.id, new Date());
  return datasLocaisMensagens.get(snapshot.id);
}

function diaChave(data) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

function pertoDoFim(lista) {
  return lista.scrollHeight - lista.scrollTop - lista.clientHeight < 120;
}

function documentosDaConversa(chave) {
  const porId = new Map();
  for (const snapshot of conversas[chave].antigas) porId.set(snapshot.id, snapshot);
  for (const snapshot of conversas[chave].recentes) porId.set(snapshot.id, snapshot);
  return [...porId.values()].sort((a, b) => obterDataMensagem(a) - obterDataMensagem(b));
}

function renderizarConversa(chave, { irAoFim = false, manterPosicao = false } = {}) {
  const estado = conversas[chave];
  const lista = elementos.listas[chave];
  const estavaPerto = pertoDoFim(lista);
  const scrollAnterior = lista.scrollTop;
  const alturaAnterior = lista.scrollHeight;
  const mensagens = documentosDaConversa(chave);
  lista.replaceChildren();

  let ultimoDia = "";
  for (const snapshot of mensagens) {
    const dados = snapshot.data();
    const data = obterDataMensagem(snapshot);
    const chaveDia = diaChave(data);
    if (chaveDia !== ultimoDia) {
      ultimoDia = chaveDia;
      const separador = document.createElement("li");
      separador.className = "separador-dia";
      separador.setAttribute("aria-hidden", "true");
      const textoDia = document.createElement("span");
      textoDia.textContent = textoDoDia(data);
      separador.append(textoDia);
      lista.append(separador);
    }

    const minha = dados.remetenteUid === utilizadorActual?.uid;
    const linha = document.createElement("li");
    linha.className = `linha-mensagem${minha ? " is-minha" : ""}`;
    if (estado.novas.has(snapshot.id)) {
      linha.classList.add("is-nova");
      estado.novas.delete(snapshot.id);
    }
    const balao = document.createElement("article");
    balao.className = "mensagem-balao";
    balao.style.setProperty("--cor-mensagem", minha ? corPropria : corOutra);
    const remetente = document.createElement("span");
    remetente.className = "mensagem-remetente";
    remetente.textContent = minha ? nomeProprio : nomeOutro;
    const conteudo = document.createElement("p");
    conteudo.className = "mensagem-conteudo";
    const soEmoji = chave === "emojis";
    if (soEmoji) conteudo.classList.add("is-emoji");
    conteudo.textContent = soEmoji ? String(dados.emojis || "") : String(dados.texto || "");
    const meta = document.createElement("div");
    meta.className = "mensagem-meta";
    const hora = document.createElement("time");
    hora.dateTime = data.toISOString();
    hora.textContent = formatoHora.format(data);
    meta.append(hora);
    if (minha) {
      const leitura = document.createElement("span");
      leitura.className = "mensagem-lida";
      leitura.textContent = dados.lida === true ? "✓✓ lido" : "✓ enviado";
      meta.append(leitura);
    }
    balao.append(remetente, conteudo, meta);
    linha.append(balao);
    lista.append(linha);
  }

  lista.hidden = mensagens.length === 0;
  elementos.vazios[chave].hidden = mensagens.length !== 0;
  elementos.carregamento[chave].hidden = estado.carregada;
  elementos.maisAntigas[chave].hidden = !estado.temMais || mensagens.length === 0;
  if (manterPosicao) {
    lista.scrollTop = scrollAnterior + (lista.scrollHeight - alturaAnterior);
  } else if (irAoFim || (!estado.aRenderizar && tabActiva === chave) || (estavaPerto && tabActiva === chave && document.visibilityState === "visible")) {
    lista.scrollTo({
      top: lista.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
  }
  estado.aRenderizar = true;
}

function actualizarBadges(chave, total) {
  const badge = elementos.badges[chave];
  badge.textContent = total > 99 ? "99+" : String(total);
  badge.setAttribute("aria-label", `${total} ${total === 1 ? "mensagem por ler" : "mensagens por ler"}`);
  badge.hidden = total === 0;
}

function consultaNaoLidas(chave) {
  return query(
    collection(db, COLECCOES[chave]),
    where("destinatarioUid", "==", utilizadorActual.uid),
    where("lida", "==", false)
  );
}

async function marcarLidas(chave) {
  const estado = conversas[chave];
  if (!utilizadorActual || estado.aMarcarLidas || tabActiva !== chave || document.visibilityState !== "visible") return;
  estado.aMarcarLidas = true;
  try {
    const snapshot = await getDocs(consultaNaoLidas(chave));
    for (let inicio = 0; inicio < snapshot.docs.length; inicio += 450) {
      const lote = writeBatch(db);
      snapshot.docs.slice(inicio, inicio + 450).forEach((mensagem) => {
        lote.update(doc(db, COLECCOES[chave], mensagem.id), { lida: true });
      });
      await lote.commit();
    }
  } catch (erro) {
    mostrarErro(elementos.erros[chave], "Não foi possível marcar as mensagens como lidas.", erro);
  } finally {
    estado.aMarcarLidas = false;
  }
}

function activarAba(chave, { gravar = true, actualizarHash = true, irAoFim = true } = {}) {
  if (!Object.prototype.hasOwnProperty.call(COLECCOES, chave)) return;
  tabActiva = chave;
  for (const nome of Object.keys(COLECCOES)) {
    const activa = nome === chave;
    elementos.tabs[nome].setAttribute("aria-selected", String(activa));
    elementos.tabs[nome].tabIndex = activa ? 0 : -1;
    elementos.paineis[nome].hidden = !activa;
  }
  if (gravar) {
    try {
      window.localStorage.setItem(STORAGE_KEY, chave);
    } catch (erro) {
      console.warn("Não foi possível guardar a aba preferida do chat.", erro);
    }
  }
  if (actualizarHash) {
    const hash = chave === "emojis" ? "#emojis" : "";
    if (window.location.hash !== hash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
    }
  }
  if (conversas[chave].carregada) renderizarConversa(chave, { irAoFim });
  actualizarIndicadorEscrita();
  if (utilizadorActual && document.visibilityState === "visible") void marcarLidas(chave);
}

function receberMensagens(chave) {
  const estado = conversas[chave];
  const consulta = query(collection(db, COLECCOES[chave]), orderBy("criadoEm", "desc"), limit(100));
  onSnapshot(consulta, (snapshot) => {
    const recebidas = [];
    if (estado.prontaServidor) {
      for (const alteracao of snapshot.docChanges()) {
        if (alteracao.type !== "added") continue;
        const dados = alteracao.doc.data();
        if (dados.destinatarioUid === utilizadorActual.uid && dados.remetenteUid !== utilizadorActual.uid) {
          estado.novas.add(alteracao.doc.id);
          recebidas.push(alteracao.doc);
        }
      }
    }

    estado.recentes = snapshot.docs;
    estado.carregada = true;
    if (!snapshot.metadata.fromCache) estado.prontaServidor = true;
    if (estado.antigas.length === 0) estado.temMais = snapshot.docs.length === 100;
    elementos.erros[chave].hidden = true;
    renderizarConversa(chave);

    if (recebidas.length) {
      const abaVisivel = tabActiva === chave && document.visibilityState === "visible";
      if (abaVisivel) void marcarLidas(chave);
      else mostrarToast("Nova mensagem 💛");
    } else if (tabActiva === chave && document.visibilityState === "visible") {
      void marcarLidas(chave);
    }
  }, (erro) => {
    mostrarErro(elementos.erros[chave], "Não foi possível carregar as mensagens.", erro);
    elementos.carregamento[chave].hidden = true;
  });
}

function observarNaoLidas(chave) {
  onSnapshot(consultaNaoLidas(chave), (snapshot) => {
    actualizarBadges(chave, snapshot.size);
  }, (erro) => mostrarErro(elementos.erros[chave], "Não foi possível contar as mensagens por ler.", erro));
}

async function carregarMaisAntigas(chave) {
  const estado = conversas[chave];
  if (estado.aCarregar || !estado.temMais) return;
  const cursor = estado.antigas.length
    ? estado.antigas[estado.antigas.length - 1]
    : estado.recentes[estado.recentes.length - 1];
  if (!cursor) {
    estado.temMais = false;
    elementos.maisAntigas[chave].hidden = true;
    return;
  }

  estado.aCarregar = true;
  const botao = elementos.maisAntigas[chave];
  botao.disabled = true;
  botao.textContent = "A carregar…";
  try {
    const consulta = query(
      collection(db, COLECCOES[chave]),
      orderBy("criadoEm", "desc"),
      startAfter(cursor),
      limit(100)
    );
    const snapshot = await getDocs(consulta);
    estado.antigas.push(...snapshot.docs);
    estado.temMais = snapshot.docs.length === 100;
    renderizarConversa(chave, { manterPosicao: true });
  } catch (erro) {
    mostrarErro(elementos.erros[chave], "Não foi possível carregar mensagens mais antigas.", erro);
  } finally {
    estado.aCarregar = false;
    botao.disabled = false;
    botao.textContent = "Ver mais antigas";
    botao.hidden = !estado.temMais;
  }
}

function ajustarTextarea() {
  const textarea = document.querySelector("#texto-conversa");
  textarea.style.height = "auto";
  const alturaVisual = window.visualViewport?.height || window.innerHeight;
  const maxHeight = Math.min(alturaVisual * .28, 220);
  textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`;
  textarea.style.overflowY = textarea.scrollHeight > maxHeight ? "auto" : "hidden";
  document.querySelector("#contador-caracteres").textContent = `${textarea.value.length}/1000`;
}

function actualizarAlturaVisual() {
  const altura = window.visualViewport?.height || window.innerHeight;
  document.documentElement.style.setProperty("--chat-visual-height", `${altura}px`);
}

function deslocarComposerParaVista() {
  window.requestAnimationFrame(() => {
    document.querySelector("#form-conversa").scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "end"
    });
  });
}

function indicarEscrita() {
  if (!utilizadorActual || !document.querySelector("#texto-conversa").value.trim()) return;
  const agora = Date.now();
  if (agora - ultimoAvisoEscrita >= 2_000) {
    ultimoAvisoEscrita = agora;
    void definirAEscrever(utilizadorActual.uid, true).catch((erro) => {
      mostrarErro(elementos.erros.conversa, "Não foi possível atualizar o estado «a escrever».", erro);
    });
  }
  window.clearTimeout(temporizadorEscrita);
  temporizadorEscrita = window.setTimeout(() => {
    if (utilizadorActual) void definirAEscrever(utilizadorActual.uid, false).catch((erro) => {
      mostrarErro(elementos.erros.conversa, "Não foi possível terminar o estado «a escrever».", erro);
    });
  }, 5_000);
}

async function terminarEscrita() {
  window.clearTimeout(temporizadorEscrita);
  if (!utilizadorActual) return;
  try {
    await definirAEscrever(utilizadorActual.uid, false);
  } catch (erro) {
    mostrarErro(elementos.erros.conversa, "Não foi possível terminar o estado «a escrever».", erro);
  }
}

function actualizarIndicadorEscrita() {
  const elemento = document.querySelector("#outro-a-escrever");
  const activo = tabActiva === "conversa"
    && presencaOutro?.online
    && presencaOutro.aEscrever instanceof Date
    && Date.now() - presencaOutro.aEscrever.getTime() < 5_000;
  elemento.hidden = !activo;
}

function atualizarPresenca(presenca) {
  presencaOutro = presenca;
  const linha = document.querySelector("#presenca-parceiro");
  linha.classList.toggle("is-online", presenca.online);
  linha.classList.toggle("is-hidden", presenca.oculta);
  if (presenca.oculta) {
    linha.textContent = "Presença oculta";
  } else if (presenca.online) {
    linha.textContent = "Online agora 💛";
  } else {
    linha.textContent = textoUltimaVez(presenca.ultimaVez);
  }
  actualizarIndicadorEscrita();
}

function renderizarEstadoDoDia(alvo, nome, dados, proprio) {
  const emoji = typeof dados.estadoEmoji === "string" ? dados.estadoEmoji.trim() : "";
  if (!emoji) {
    alvo.textContent = `${proprio ? "O teu" : "Estado do teu amor"}: ainda não escolhido`;
    return;
  }
  const data = dados.estadoEm?.toDate ? dados.estadoEm.toDate() : null;
  alvo.textContent = `${proprio ? "O teu" : nome}: ${emoji} · ${textoEstadoActualizado(data)}`;
}

function corSegura(uid, cor) {
  const padrao = perfilPadrao(uid).cor;
  return typeof cor === "string" && /^#[\da-f]{6}$/i.test(cor) ? cor : padrao;
}

function subscreverPerfis() {
  onSnapshot(doc(db, "users", utilizadorActual.uid), (snapshot) => {
    const dados = snapshot.exists() ? snapshot.data() : {};
    if (typeof dados.nome === "string" && dados.nome.trim()) nomeProprio = dados.nome.trim();
    corPropria = corSegura(utilizadorActual.uid, dados.cor);
    renderizarEstadoDoDia(document.querySelector("#estado-proprio"), nomeProprio, dados, true);
  }, (erro) => mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível carregar o teu perfil.", erro));

  onSnapshot(doc(db, "users", uidOutro), (snapshot) => {
    const dados = snapshot.exists() ? snapshot.data() : {};
    if (typeof dados.nome === "string" && dados.nome.trim()) nomeOutro = dados.nome.trim();
    corOutra = corSegura(uidOutro, dados.cor);
    renderizarEstadoDoDia(document.querySelector("#estado-outro"), nomeOutro, dados, false);
    for (const chave of Object.keys(COLECCOES)) {
      if (conversas[chave].carregada) renderizarConversa(chave);
    }
  }, (erro) => mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível carregar o perfil do teu amor.", erro));
}

function contarEmojis(valor) {
  const segmentos = segmentador
    ? [...segmentador.segment(valor)].map((item) => item.segment)
    : Array.from(valor);
  return segmentos.filter((item) => item.trim()).length;
}

function validarEmojis(valor) {
  const limpo = valor.trim();
  if (!limpo) return { valido: false, texto: "Escolhe pelo menos um emoji 💛" };
  if (!emojiValido.test(limpo)) return { valido: false, texto: "Aqui só enviamos emojis, meu amor 💛" };
  const quantidade = contarEmojis(limpo);
  if (quantidade > 12) return { valido: false, texto: "Escolhe no máximo 12 emojis." };
  return { valido: true, texto: `${quantidade}/12 emojis` };
}

async function enviarMensagem(evento) {
  evento.preventDefault();
  const texto = document.querySelector("#texto-conversa").value.trim();
  const botao = document.querySelector("#enviar-conversa");
  if (!texto) return;
  if (!utilizadorActual || !uidOutro) {
    mostrarMensagemGlobal("A sessão ainda não está pronta para enviar mensagens.", true);
    return;
  }

  botao.disabled = true;
  botao.classList.add("is-loading");
  botao.querySelector(".chat-enviar-texto").textContent = "A enviar…";
  elementos.erros.conversa.hidden = true;
  try {
    await addDoc(collection(db, COLECCOES.conversa), {
      texto,
      remetenteUid: utilizadorActual.uid,
      destinatarioUid: uidOutro,
      lida: false,
      criadoEm: serverTimestamp()
    });
    document.querySelector("#texto-conversa").value = "";
    ajustarTextarea();
    await terminarEscrita();
  } catch (erro) {
    mostrarErro(elementos.erros.conversa, "Não foi possível enviar a mensagem.", erro);
  } finally {
    botao.disabled = false;
    botao.classList.remove("is-loading");
    botao.querySelector(".chat-enviar-texto").textContent = "Enviar";
  }
}

async function enviarEmojis(evento) {
  evento.preventDefault();
  const campo = document.querySelector("#entrada-emojis");
  const resultado = validarEmojis(campo.value);
  const mensagem = document.querySelector("#validacao-emojis");
  if (!resultado.valido) {
    mensagem.textContent = resultado.texto;
    return;
  }
  if (!utilizadorActual || !uidOutro) {
    mostrarMensagemGlobal("A sessão ainda não está pronta para enviar emojis.", true);
    return;
  }

  const botao = document.querySelector("#enviar-emojis");
  botao.disabled = true;
  botao.classList.add("is-loading");
  botao.querySelector(".chat-enviar-texto").textContent = "A enviar…";
  elementos.erros.emojis.hidden = true;
  mensagem.textContent = "";
  try {
    await addDoc(collection(db, COLECCOES.emojis), {
      emojis: campo.value.trim(),
      remetenteUid: utilizadorActual.uid,
      destinatarioUid: uidOutro,
      lida: false,
      criadoEm: serverTimestamp()
    });
    campo.value = "";
  } catch (erro) {
    mostrarErro(elementos.erros.emojis, "Não foi possível enviar os emojis.", erro);
  } finally {
    botao.disabled = false;
    botao.classList.remove("is-loading");
    botao.querySelector(".chat-enviar-texto").textContent = "Enviar";
  }
}

async function guardarEstadoDoDia(evento) {
  evento.preventDefault();
  const emoji = document.querySelector("#estado-dia-emoji").value;
  const estado = document.querySelector("#chat-mensagem-global");
  if (!utilizadorActual) {
    mostrarMensagemGlobal("A sessão ainda está a ser confirmada. Aguarda um momento.", true);
    return;
  }
  if (!emoji) {
    mostrarMensagemGlobal("Escolhe um emoji para o teu estado do dia.", true);
    return;
  }
  try {
    await setDoc(doc(db, "users", utilizadorActual.uid), {
      estadoEmoji: emoji,
      estadoEm: serverTimestamp()
    }, { merge: true });
    mostrarMensagemGlobal("O teu estado do dia foi atualizado 💛");
  } catch (erro) {
    mostrarErro(estado, "Não foi possível guardar o estado do dia.", erro);
  }
}

function anexarEmoji(evento) {
  if (!(evento.target instanceof Element)) return;
  const botao = evento.target.closest("button[data-emoji]");
  if (!botao) return;
  const campo = document.querySelector("#entrada-emojis");
  campo.value += botao.dataset.emoji || "";
  document.querySelector("#validacao-emojis").textContent = validarEmojis(campo.value).texto;
  campo.focus();
}

function focoComposer() {
  actualizarAlturaVisual();
  window.requestAnimationFrame(deslocarComposerParaVista);
}

function configurarEventos() {
  elementos.tabs.conversa.addEventListener("click", () => activarAba("conversa"));
  elementos.tabs.emojis.addEventListener("click", () => activarAba("emojis"));
  document.querySelector(".chat-tabs").addEventListener("keydown", (evento) => {
    if (!["ArrowLeft", "ArrowRight"].includes(evento.key)) return;
    evento.preventDefault();
    const proxima = evento.key === "ArrowRight"
      ? (tabActiva === "conversa" ? "emojis" : "conversa")
      : (tabActiva === "emojis" ? "conversa" : "emojis");
    activarAba(proxima);
    elementos.tabs[proxima].focus();
  });
  window.addEventListener("hashchange", () => {
    if (window.location.hash === "#emojis") activarAba("emojis", { gravar: false, actualizarHash: false });
    else if (window.location.hash === "#conversa") activarAba("conversa", { gravar: false, actualizarHash: false });
  });
  document.querySelector("#form-conversa").addEventListener("submit", enviarMensagem);
  document.querySelector("#form-emojis").addEventListener("submit", enviarEmojis);
  document.querySelector("#estado-dia-form").addEventListener("submit", guardarEstadoDoDia);
  document.querySelector("#ver-mais-normal").addEventListener("click", () => void carregarMaisAntigas("conversa"));
  document.querySelector("#ver-mais-emojis").addEventListener("click", () => void carregarMaisAntigas("emojis"));
  document.querySelector(".seletor-emojis").addEventListener("click", anexarEmoji);

  const texto = document.querySelector("#texto-conversa");
  texto.addEventListener("input", () => {
    ajustarTextarea();
    indicarEscrita();
  });
  texto.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" && !evento.shiftKey) {
      evento.preventDefault();
      document.querySelector("#form-conversa").requestSubmit();
    }
  });
  texto.addEventListener("focus", focoComposer);
  document.querySelector("#entrada-emojis").addEventListener("input", () => {
    document.querySelector("#validacao-emojis").textContent = validarEmojis(document.querySelector("#entrada-emojis").value).texto;
  });
  document.querySelector("#entrada-emojis").addEventListener("focus", focoComposer);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && utilizadorActual) void marcarLidas(tabActiva);
  });
  window.visualViewport?.addEventListener("resize", focoComposer);
  window.visualViewport?.addEventListener("scroll", actualizarAlturaVisual);
  window.addEventListener("resize", actualizarAlturaVisual);
}

async function iniciarChat() {
  try {
    utilizadorActual = await iniciarPaginaProtegida();
    if (!utilizadorActual) return;
    uidOutro = outroUid(utilizadorActual.uid);
    if (!uidOutro) {
      mostrarMensagemGlobal("Esta conta não pertence ao casal configurado.", true);
      return;
    }

    const nomes = await Promise.all([nomeDe(utilizadorActual.uid), nomeDe(uidOutro)]);
    nomeProprio = nomes[0];
    nomeOutro = nomes[1];
    corPropria = perfilPadrao(utilizadorActual.uid).cor;
    corOutra = perfilPadrao(uidOutro).cor;

    observarPresencaOutro(uidOutro, atualizarPresenca, (erro) => {
      mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível carregar o estado online.", erro);
    });
    subscreverPerfis();
    for (const chave of Object.keys(COLECCOES)) {
      receberMensagens(chave);
      observarNaoLidas(chave);
    }
  } catch (erro) {
    mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível abrir o chat.", erro);
  }
}

configurarEventos();
activarAba(tabActiva, { gravar: false, actualizarHash: false, irAoFim: false });
actualizarAlturaVisual();
ajustarTextarea();
iniciarChat();
