import {
  addDoc,
  collection,
  deleteField,
  doc,
  FieldPath,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { db } from "./firebase.js";
import {
  nomeParaMostrar,
  observarNomeParaMostrar,
  outroUid,
  perfilPadrao
} from "./casal.js";
import {
  definirAEscrever,
  observarPresencaOutro,
  textoEstadoActualizado,
  textoUltimaVez
} from "./presenca.js";
import { mostrarToast } from "./toast.js";
import { uploadImagem } from "./cloudinary.js";

const COLECCOES = { conversa: "chatNormal", emojis: "chatEmoji" };
const STORAGE_KEY = "yinyang-chat-tab";
const emojiValido = /^[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f\s]+$/u;
const segmentador = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("pt-PT", { granularity: "grapheme" })
  : null;
const formatoHora = new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", minute: "2-digit" });
const formatoData = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric" });
const emojisReacao = ["❤️", "😂", "😮", "😢", "🙏", "👍", "🥰", "🫂", "✨", "💛", "🥺", "😔"];
const combinacoesEmojis = [
  ["🥺👉👈", "Com vergonha"],
  ["😔🤝", "Fazer as pazes"],
  ["🫂💛", "Abraço carinhoso"],
  ["🥰😘", "Beijinhos"]
];
const gruposEmojis = [
  ["Feliz", ["😊", "🥳", "😄", "✨"]],
  ["Triste", ["😢", "😭", "😔"]],
  ["Zangado", ["😠", "😤", "💢"]],
  ["Saudades", ["🥺", "🥹", "💌"]],
  ["Amor", ["💛", "🥰", "😘", "🫶"]],
  ["Cansado", ["😴", "🥱", "🛌"]],
  ["Desculpa", ["🙏", "🥺", "🫂"]],
  ["Preciso de colo", ["🫂", "🥺", "🤍"]]
];
const fundoDegrade = {
  rosa: { cor: "#f8e9ee", imagem: "linear-gradient(135deg, #f8d9e5, #fff4d8)", tamanho: "cover" },
  campo: { cor: "#eaf0e5", imagem: "linear-gradient(135deg, #e1efdc, #fff7e2)", tamanho: "cover" },
  noite: { cor: "#293650", imagem: "linear-gradient(135deg, #232c48, #857bb0)", tamanho: "cover" }
};
const fundoPadrao = {
  tema: {
    cor: "var(--cor-superficie)",
    imagem: "radial-gradient(color-mix(in srgb, var(--cor-realce) 12%, transparent) 1px, transparent 1px)",
    tamanho: "30px 30px"
  },
  campo: {
    cor: "#f4f3e8",
    imagem: "radial-gradient(circle at 18px 22px, color-mix(in srgb, var(--cor-bochecha) 30%, transparent) 0 3px, transparent 4px), radial-gradient(circle at 18px 20px, color-mix(in srgb, var(--cor-realce) 18%, transparent) 0 1px, transparent 2px)",
    tamanho: "62px 58px"
  },
  "yin-yang": {
    cor: "var(--cor-superficie)",
    imagem: "radial-gradient(circle at 50% 25%, var(--cor-superficie) 0 3%, transparent 3.7%), radial-gradient(circle at 50% 75%, var(--cor-realce) 0 3%, transparent 3.7%), radial-gradient(circle at 50% 25%, var(--cor-realce) 0 49%, transparent 50%), radial-gradient(circle at 50% 75%, var(--cor-superficie) 0 49%, transparent 50%)",
    tamanho: "50px 50px"
  },
  estrelas: {
    cor: "#263149",
    imagem: "radial-gradient(1.5px 1.5px at 18% 22%, #f5e5ad 50%, transparent 65%), radial-gradient(1px 1px at 72% 48%, #fff 50%, transparent 65%), radial-gradient(1.2px 1.2px at 86% 16%, #f5e5ad 50%, transparent 65%)",
    tamanho: "140px 110px"
  },
  neve: {
    cor: "#e9f2f5",
    imagem: "radial-gradient(circle at 14px 18px, rgb(255 255 255 / 90%) 0 1.5px, transparent 2px), radial-gradient(circle at 44px 50px, rgb(255 255 255 / 75%) 0 1px, transparent 1.5px)",
    tamanho: "72px 70px"
  },
  chuva: {
    cor: "#e6eef1",
    imagem: "repeating-linear-gradient(110deg, transparent 0 26px, rgb(86 132 153 / 12%) 27px 28px, transparent 29px 54px)",
    tamanho: "auto"
  }
};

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
  antigas: {
    conversa: document.querySelector("#carregar-antigas-normal"),
    emojis: document.querySelector("#carregar-antigas-emojis")
  },
  erros: {
    conversa: document.querySelector("#erro-normal"),
    emojis: document.querySelector("#erro-emojis")
  },
  badges: {
    conversa: document.querySelector("#badge-conversa"),
    emojis: document.querySelector("#badge-emojis")
  },
  descer: {
    conversa: document.querySelector("#descer-normal"),
    emojis: document.querySelector("#descer-emojis")
  },
  novas: {
    conversa: document.querySelector("#novas-normal"),
    emojis: document.querySelector("#novas-emojis")
  }
};

const conversas = {
  conversa: criarEstadoConversa(),
  emojis: criarEstadoConversa()
};

let utilizadorActual = null;
let uidOutro = null;
let nomeOutro = "O meu amor";
let estadoEmojiProprio = "";
let estadoEmojiOutro = "";
let corPropria = "var(--cor-realce)";
let corOutro = "var(--cor-realce)";
let presencaOutro = null;
let tabActiva = lerTabInicial();
let fundoActual = { tipo: "padrao", valor: "tema", esbater: 35 };
let ultimoAvisoEscrita = 0;
let temporizadorEscrita = null;
let temporizadorToque = null;
let estadoEditado = null;
let respostaActual = null;
let envioPendente = null;
let temporizadorLigacao = null;
let inicializacaoEmCurso = false;
let perfisPropriosCarregados = false;
let perfilOutroCarregado = false;
let diagnosticoInicial = performance.now();
let inicioPerfis = null;
let inicioMensagens = null;
const diagnosticoActivo = new URLSearchParams(window.location.search).get("debug") === "1";
const diagnostico = {
  tempos: { session: "pendente", navbar: "pendente", profiles: "pendente", messages: "pendente" },
  erros: []
};

function actualizarPainelDiagnostico() {
  if (!diagnosticoActivo) return;
  const visual = window.visualViewport;
  const suporta = (propriedade, valor) => window.CSS?.supports(propriedade, valor) ? "sim" : "não";
  const linhas = [
    `Navegador: ${navigator.userAgent}`,
    `Janela: ${window.innerWidth} × ${window.innerHeight}`,
    `visualViewport: ${visual ? `${Math.round(visual.width)} × ${Math.round(visual.height)} (offset ${Math.round(visual.offsetTop)}, ${Math.round(visual.offsetLeft)})` : "indisponível"}`,
    `Suporte: color-mix ${suporta("color", "color-mix(in srgb, red, transparent)")}; dvh ${suporta("height", "100dvh")}; IndexedDB ${typeof indexedDB !== "undefined" ? "sim" : "não"}`,
    `Arranque (desde o início do chat): sessão ${diagnostico.tempos.session}; navbar ${diagnostico.tempos.navbar}; perfis ${diagnostico.tempos.profiles}; mensagens ${diagnostico.tempos.messages}`,
    `Erros: ${diagnostico.erros.length ? diagnostico.erros.join(" | ") : "nenhum"}`
  ];
  document.querySelector("#chat-debug-dados").textContent = linhas.join("\n");
}

function registarErroDiagnostico(texto) {
  if (!diagnosticoActivo) return;
  diagnostico.erros.push(String(texto).slice(0, 360));
  if (diagnostico.erros.length > 8) diagnostico.erros.shift();
  actualizarPainelDiagnostico();
}

function marcarArranque(etapa, duracao = null) {
  const tempoDecorrido = Math.round(performance.now() - diagnosticoInicial);
  diagnostico.tempos[etapa] = duracao === null
    ? `${tempoDecorrido} ms`
    : `${tempoDecorrido} ms (passo ${Math.round(duracao)} ms)`;
  actualizarPainelDiagnostico();
}

function configurarDiagnostico() {
  if (!diagnosticoActivo) return;
  document.querySelector("#chat-debug").hidden = false;
  actualizarPainelDiagnostico();
  window.addEventListener("chat:startup-step", (evento) => {
    const etapa = evento.detail?.step;
    if (Object.prototype.hasOwnProperty.call(diagnostico.tempos, etapa)) {
      marcarArranque(etapa, evento.detail.duration);
    }
  });
  window.addEventListener("error", (evento) => {
    registarErroDiagnostico(`window.onerror: ${evento.message || "erro sem mensagem"} (${evento.filename || "ficheiro desconhecido"}:${evento.lineno || 0})`);
  });
  window.addEventListener("unhandledrejection", (evento) => {
    const erro = evento.reason;
    registarErroDiagnostico(`unhandledrejection: ${erro?.message || String(erro || "promessa rejeitada sem detalhes")}`);
  });
  window.addEventListener("chat:diagnostic-error", (evento) => {
    registarErroDiagnostico(evento.detail?.message || "Erro capturado durante o arranque.");
  });
  window.addEventListener("resize", actualizarPainelDiagnostico);
  window.visualViewport?.addEventListener("resize", actualizarPainelDiagnostico);
}

function criarEstadoConversa() {
  return {
    recentes: [],
    antigas: [],
    mensagens: new Map(),
    datasLocais: new Map(),
    lidasLocalmente: new Set(),
    pronta: false,
    prontaServidor: false,
    temMais: true,
    aCarregarAntigas: false,
    aMarcarLidas: false,
    novasPorDescer: 0
  };
}

function lerTabInicial() {
  if (window.location.hash === "#emojis") return "emojis";
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "emojis" ? "emojis" : "conversa";
  } catch {
    return "conversa";
  }
}

function textoErro(erro) {
  const codigo = typeof erro?.code === "string" ? erro.code : "erro-local";
  const detalhe = erro?.message || "Sem detalhes fornecidos.";
  return `Firebase ${codigo}: ${detalhe}`;
}

function mostrarErro(alvo, texto, erro) {
  console.error(texto, { codigo: erro?.code || "erro-local", mensagem: erro?.message || "Sem detalhes fornecidos." }, erro);
  registarErroDiagnostico(`${texto} (${erro?.code || "erro-local"}: ${erro?.message || "Sem detalhes fornecidos."})`);
  alvo.textContent = `${texto} (${textoErro(erro)})`;
  alvo.classList.add("mensagem-erro");
  alvo.hidden = false;
}

function mostrarMensagemGlobal(texto, erro = false) {
  const estado = document.querySelector("#chat-mensagem-global");
  estado.textContent = texto;
  estado.classList.toggle("mensagem-erro", erro);
}

function dataDoTimestamp(valor, fallback) {
  if (valor && typeof valor.toDate === "function") return valor.toDate();
  if (valor instanceof Date) return valor;
  return fallback;
}

function obterDataMensagem(chave, snapshot) {
  const estado = conversas[chave];
  const valor = snapshot.data().criadoEm;
  if (valor && typeof valor.toDate === "function") return valor.toDate();
  if (valor instanceof Date) return valor;
  if (!estado.datasLocais.has(snapshot.id)) estado.datasLocais.set(snapshot.id, new Date());
  return estado.datasLocais.get(snapshot.id);
}

function diaChave(data) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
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

function aproximadoAoFundo(lista) {
  return lista.scrollHeight - lista.scrollTop - lista.clientHeight < 110;
}

function obterDados(chave, id) {
  return conversas[chave].mensagens.get(id)?.data() || null;
}

function anteriorMensagem(elemento) {
  let anterior = elemento.previousElementSibling;
  while (anterior && !anterior.classList.contains("chat-message")) anterior = anterior.previousElementSibling;
  return anterior;
}

function proximaMensagem(elemento) {
  let proxima = elemento.nextElementSibling;
  while (proxima && !proxima.classList.contains("chat-message")) proxima = proxima.nextElementSibling;
  return proxima;
}

function criarSeparador(data) {
  const separador = document.createElement("li");
  separador.className = "chat-day-separator";
  separador.dataset.day = diaChave(data);
  separador.setAttribute("aria-hidden", "true");
  const etiqueta = document.createElement("span");
  etiqueta.textContent = textoDoDia(data);
  separador.append(etiqueta);
  return separador;
}

function criarBotaoAccao(texto, accao) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "chat-action-option";
  botao.dataset.messageAction = accao;
  botao.textContent = texto;
  return botao;
}

function criarMenuMensagem(chave, dados) {
  const ferramentas = document.createElement("div");
  ferramentas.className = "chat-message-tools";

  const menuBotao = document.createElement("button");
  menuBotao.type = "button";
  menuBotao.className = "chat-message-menu-button";
  menuBotao.dataset.messageMenu = "";
  menuBotao.setAttribute("aria-label", "Ações da mensagem");
  menuBotao.textContent = "⌄";

  const menu = document.createElement("div");
  menu.className = "chat-message-actions";
  menu.hidden = true;
  const reacoes = document.createElement("div");
  reacoes.className = "chat-action-reactions";
  reacoes.setAttribute("aria-label", "Reagir à mensagem");
  for (const emoji of emojisReacao) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.dataset.reagir = emoji;
    botao.setAttribute("aria-label", `Reagir com ${emoji}`);
    botao.textContent = emoji;
    reacoes.append(botao);
  }
  menu.append(reacoes);
  if (chave === "conversa") {
    menu.append(criarBotaoAccao("Responder", "responder"));
    menu.append(criarBotaoAccao("Copiar", "copiar"));
    if (dados.remetenteUid === utilizadorActual?.uid && dados.apagada !== true) {
      menu.append(criarBotaoAccao("Editar", "editar"));
      menu.append(criarBotaoAccao("Apagar", "apagar"));
    }
  }
  ferramentas.append(menuBotao, menu);
  return ferramentas;
}

async function obterNomeAutor(uid) {
  if (!utilizadorActual) return "O meu amor";
  return nomeParaMostrar(uid, utilizadorActual.uid);
}

function renderizarReaccoes(contentor, dados) {
  contentor.replaceChildren();
  const reacoes = dados.reacoes && typeof dados.reacoes === "object" ? dados.reacoes : {};
  const contagens = new Map();
  for (const [uid, emoji] of Object.entries(reacoes)) {
    if (typeof emoji !== "string" || !emojisReacao.includes(emoji)) continue;
    const actual = contagens.get(emoji) || { total: 0, minha: false };
    actual.total += 1;
    if (uid === utilizadorActual?.uid) actual.minha = true;
    contagens.set(emoji, actual);
  }
  for (const [emoji, dadosReaccao] of contagens) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = `chat-reaction${dadosReaccao.minha ? " is-mine" : ""}`;
    botao.dataset.reagir = emoji;
    botao.setAttribute("aria-label", `${emoji}, ${dadosReaccao.total} ${dadosReaccao.total === 1 ? "reação" : "reações"}`);
    botao.textContent = `${emoji} ${dadosReaccao.total}`;
    contentor.append(botao);
  }
  contentor.hidden = contagens.size === 0;
}

function criarCitacao(resposta) {
  const citacao = document.createElement("button");
  citacao.type = "button";
  citacao.className = "chat-reply-quote";
  citacao.dataset.quoteId = resposta.id || "";
  const autor = document.createElement("strong");
  autor.textContent = "…";
  void obterNomeAutor(resposta.autorUid).then((nome) => { autor.textContent = nome; });
  const texto = document.createElement("span");
  texto.textContent = resposta.texto || "Mensagem";
  citacao.append(autor, texto);
  return citacao;
}

function criarMensagem(chave, snapshot) {
  const dados = snapshot.data();
  const estado = conversas[chave];
  const data = obterDataMensagem(chave, snapshot);
  const minha = dados.remetenteUid === utilizadorActual?.uid;
  const li = document.createElement("li");
  li.className = `chat-message${minha ? " is-mine" : ""}${dados.apagada === true ? " is-deleted" : ""}`;
  li.dataset.id = snapshot.id;
  li.dataset.author = dados.remetenteUid || "";
  li.dataset.day = diaChave(data);
  li.dataset.sort = String(data.getTime());

  const balao = document.createElement("article");
  balao.className = "chat-message-content";
  const cor = minha ? corSegura(utilizadorActual.uid) : corSegura(uidOutro);
  balao.style.setProperty("--cor-realce-mensagem", cor);
  const nome = document.createElement("span");
  nome.className = "chat-message-author";
  nome.textContent = "…";
  void obterNomeAutor(dados.remetenteUid).then((valor) => { nome.textContent = valor; });
  balao.append(nome);

  if (dados.respostaA && typeof dados.respostaA === "object") {
    balao.append(criarCitacao(dados.respostaA));
  }

  const texto = document.createElement("p");
  texto.className = `chat-message-text${chave === "emojis" ? " is-emoji" : ""}${dados.apagada === true ? " is-deleted" : ""}`;
  texto.textContent = dados.apagada === true
    ? "Mensagem apagada"
    : String(chave === "emojis" ? dados.emojis || "" : dados.texto || "");
  balao.append(texto);

  const meta = document.createElement("div");
  meta.className = "chat-message-meta";
  const editada = document.createElement("span");
  editada.className = "chat-message-edited";
  editada.textContent = "editada";
  editada.hidden = dados.editada !== true;
  meta.append(editada);
  const quando = document.createElement("time");
  quando.dateTime = data.toISOString();
  quando.textContent = formatoHora.format(data);
  meta.append(quando);
  if (minha) {
    const foiLida = dados.lida === true || estado.lidasLocalmente.has(snapshot.id);
    const recibo = document.createElement("span");
    recibo.className = `chat-message-receipt${foiLida ? " is-read" : ""}`;
    recibo.textContent = foiLida ? "✓✓" : "✓";
    recibo.setAttribute("aria-label", foiLida ? "Lida" : "Enviada");
    meta.append(recibo);
  }
  balao.append(meta);

  const reaccoes = document.createElement("div");
  reaccoes.className = "chat-reactions";
  renderizarReaccoes(reaccoes, dados);
  balao.append(reaccoes);
  balao.append(criarMenuMensagem(chave, dados));
  li.append(balao);
  return li;
}

function actualizarNomeNoNo(elemento) {
  if (!elemento) return;
  const autor = elemento.querySelector(".chat-message-author");
  if (autor) void obterNomeAutor(elemento.dataset.author).then((nome) => { autor.textContent = nome; });
  const citacao = elemento.querySelector(".chat-reply-quote");
  const dados = obterDados(elemento.closest(".chat-panel").id === "painel-emojis" ? "emojis" : "conversa", elemento.dataset.id);
  if (citacao && dados?.respostaA) {
    const nomeCitacao = citacao.querySelector("strong");
    void obterNomeAutor(dados.respostaA.autorUid).then((nome) => { nomeCitacao.textContent = nome; });
  }
}

function actualizarAgrupamento(elemento) {
  const anterior = anteriorMensagem(elemento);
  const mesmoGrupo = Boolean(anterior
    && anterior.dataset.author === elemento.dataset.author
    && anterior.dataset.day === elemento.dataset.day);
  elemento.classList.toggle("is-grouped", mesmoGrupo);
  const etiqueta = elemento.querySelector(".chat-message-author");
  if (etiqueta) etiqueta.hidden = mesmoGrupo;
  actualizarNomeNoNo(elemento);
}

function inserirMensagemOrdenada(chave, snapshot) {
  const lista = elementos.listas[chave];
  const existente = lista.querySelector(`.chat-message[data-id="${CSS.escape(snapshot.id)}"]`);
  if (existente) {
    return actualizarMensagem(chave, snapshot);
  }

  const nova = criarMensagem(chave, snapshot);
  const instante = Number(nova.dataset.sort);
  const mensagens = [...lista.querySelectorAll(".chat-message")];
  const seguinte = mensagens.find((no) => Number(no.dataset.sort) > instante) || null;
  let alvo = seguinte;
  if (seguinte?.previousElementSibling?.classList.contains("chat-day-separator")) {
    const separadorSeguinte = seguinte.previousElementSibling;
    alvo = separadorSeguinte.dataset.day === nova.dataset.day ? seguinte : separadorSeguinte;
  }
  const diaExistente = lista.querySelector(`.chat-day-separator[data-day="${nova.dataset.day}"]`);
  if (!diaExistente) lista.insertBefore(criarSeparador(obterDataMensagem(chave, snapshot)), alvo);
  lista.insertBefore(nova, alvo);
  actualizarAgrupamento(nova);
  const proxima = proximaMensagem(nova);
  if (proxima) actualizarAgrupamento(proxima);
  return nova;
}

function actualizarMensagem(chave, snapshot) {
  const selectorId = CSS.escape(snapshot.id);
  const existente = elementos.listas[chave].querySelector(`.chat-message[data-id="${selectorId}"]`);
  if (!existente) return inserirMensagemOrdenada(chave, snapshot);
  const nova = criarMensagem(chave, snapshot);
  existente.replaceWith(nova);
  actualizarAgrupamento(nova);
  const anterior = anteriorMensagem(nova);
  const seguinte = proximaMensagem(nova);
  if (anterior) actualizarAgrupamento(nova);
  if (seguinte) actualizarAgrupamento(seguinte);
  return nova;
}

function mostrarVazio(chave) {
  const temMensagens = elementos.listas[chave].querySelector(".chat-message") !== null;
  elementos.listas[chave].hidden = !temMensagens;
  elementos.vazios[chave].hidden = temMensagens;
}

function mostrarNovas(chave) {
  const total = conversas[chave].novasPorDescer;
  elementos.novas[chave].textContent = total > 99 ? "99+" : String(total);
  elementos.novas[chave].hidden = total === 0;
  elementos.descer[chave].hidden = total === 0 && aproximadoAoFundo(elementos.listas[chave]);
}

function descerAoFim(chave, { comportamento = "smooth", limpar = true } = {}) {
  const lista = elementos.listas[chave];
  lista.scrollTo({
    top: lista.scrollHeight,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : comportamento
  });
  if (limpar) {
    conversas[chave].novasPorDescer = 0;
    mostrarNovas(chave);
  }
}

function renderizarInicial(chave) {
  const lista = elementos.listas[chave];
  const estado = conversas[chave];
  lista.replaceChildren();
  const mensagens = [...estado.mensagens.values()]
    .sort((a, b) => obterDataMensagem(chave, a) - obterDataMensagem(chave, b));
  for (const mensagem of mensagens) inserirMensagemOrdenada(chave, mensagem);
  estado.pronta = true;
  elementos.carregamento[chave].hidden = true;
  mostrarVazio(chave);
  if (tabActiva === chave) descerAoFim(chave, { comportamento: "auto" });
}

function actualizarBadge(chave, total) {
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
    for (const mensagem of snapshot.docs) {
      estado.lidasLocalmente.add(mensagem.id);
      const recibo = elementos.listas[chave].querySelector(
        `.chat-message[data-id="${CSS.escape(mensagem.id)}"] .chat-message-receipt`
      );
      if (recibo) {
        recibo.textContent = "✓✓";
        recibo.classList.add("is-read");
        recibo.setAttribute("aria-label", "Lida");
      }
    }
  } catch (erro) {
    mostrarErro(elementos.erros[chave], "Não foi possível marcar as mensagens como lidas.", erro);
  } finally {
    estado.aMarcarLidas = false;
  }
}

function activarAba(chave, { gravar = true, actualizarHash = true, descer = true } = {}) {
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
  if (descer && conversas[chave].pronta) descerAoFim(chave);
  if (utilizadorActual && document.visibilityState === "visible") void marcarLidas(chave);
}

function mostrarToastMensagem(dados, chave) {
  const autorUid = dados.remetenteUid;
  const conteudo = dados.apagada === true
    ? "Mensagem apagada"
    : String(chave === "emojis" ? dados.emojis || "" : dados.texto || "").replace(/\s+/g, " ").trim();
  const amostra = conteudo.length > 58 ? `${conteudo.slice(0, 55)}…` : conteudo;
  void obterNomeAutor(autorUid).then((nome) => mostrarToast(`${nome}: ${amostra || "Nova mensagem"}`));
}

function receberMensagens(chave) {
  const estado = conversas[chave];
  const consulta = query(collection(db, COLECCOES[chave]), orderBy("criadoEm", "desc"), limit(100));
  if (inicioMensagens === null) inicioMensagens = performance.now();
  onSnapshot(consulta, (snapshot) => {
    if (diagnostico.tempos.messages === "pendente") marcarArranque("messages", performance.now() - inicioMensagens);
    const primeiraLeitura = !estado.pronta;
    const podeNotificar = estado.prontaServidor;
    const novasRecebidas = [];
    let houveAdicao = false;
    const lista = elementos.listas[chave];
    const estavaPerto = aproximadoAoFundo(lista);

    for (const alteracao of snapshot.docChanges()) {
      if (alteracao.type === "removed") continue;
      estado.mensagens.set(alteracao.doc.id, alteracao.doc);
      if (primeiraLeitura) continue;

      if (alteracao.type === "added") {
        const dados = alteracao.doc.data();
        houveAdicao = true;
        const autorExterno = dados.remetenteUid !== utilizadorActual.uid
          && dados.destinatarioUid === utilizadorActual.uid;
        if (podeNotificar && autorExterno) novasRecebidas.push({ snapshot: alteracao.doc, dados });
        const item = inserirMensagemOrdenada(chave, alteracao.doc);
        if (podeNotificar && autorExterno) item.classList.add("is-new");
        if (podeNotificar && autorExterno && (!estavaPerto || tabActiva !== chave || document.visibilityState !== "visible")) {
          estado.novasPorDescer += 1;
        }
      } else if (alteracao.type === "modified") {
        actualizarMensagem(chave, alteracao.doc);
      }
    }

    estado.recentes = snapshot.docs;
    if (snapshot.docs.length < 100) estado.temMais = false;
    if (!primeiraLeitura) mostrarVazio(chave);
    else renderizarInicial(chave);
    if (!snapshot.metadata.fromCache) estado.prontaServidor = true;

    if (estado.pronta) {
      mostrarNovas(chave);
      if (houveAdicao && estavaPerto && tabActiva === chave && document.visibilityState === "visible") {
        descerAoFim(chave);
      }
      if (novasRecebidas.length) {
        for (const mensagem of novasRecebidas) {
          const abaVisivel = tabActiva === chave && document.visibilityState === "visible";
          if (abaVisivel) void marcarLidas(chave);
          else mostrarToastMensagem(mensagem.dados, chave);
        }
      } else if (tabActiva === chave && document.visibilityState === "visible") {
        void marcarLidas(chave);
      }
    }
  }, (erro) => {
    if (diagnostico.tempos.messages === "pendente") marcarArranque("messages", performance.now() - inicioMensagens);
    mostrarErro(elementos.erros[chave], "Não foi possível carregar as mensagens.", erro);
    elementos.carregamento[chave].hidden = true;
  });
}

function observarNaoLidas(chave) {
  onSnapshot(consultaNaoLidas(chave), (snapshot) => {
    actualizarBadge(chave, snapshot.size);
  }, (erro) => mostrarErro(elementos.erros[chave], "Não foi possível contar as mensagens por ler.", erro));
}

async function carregarAntigas(chave) {
  const estado = conversas[chave];
  if (estado.aCarregarAntigas || !estado.temMais) return;
  const cursor = estado.antigas.length
    ? estado.antigas[0]
    : estado.recentes[estado.recentes.length - 1];
  if (!cursor) {
    estado.temMais = false;
    return;
  }

  estado.aCarregarAntigas = true;
  elementos.antigas[chave].hidden = false;
  const lista = elementos.listas[chave];
  const alturaAntes = lista.scrollHeight;
  const topoAntes = lista.scrollTop;
  try {
    const pagina = query(
      collection(db, COLECCOES[chave]),
      orderBy("criadoEm", "desc"),
      startAfter(cursor),
      limit(100)
    );
    const snapshot = await getDocs(pagina);
    const paginaOrdenada = [...snapshot.docs].reverse();
    for (const mensagem of paginaOrdenada) {
      estado.antigas.push(mensagem);
      estado.mensagens.set(mensagem.id, mensagem);
      inserirMensagemOrdenada(chave, mensagem);
    }
    estado.temMais = snapshot.docs.length === 100;
    mostrarVazio(chave);
    lista.scrollTop = topoAntes + (lista.scrollHeight - alturaAntes);
  } catch (erro) {
    mostrarErro(elementos.erros[chave], "Não foi possível carregar mensagens mais antigas.", erro);
  } finally {
    estado.aCarregarAntigas = false;
    elementos.antigas[chave].hidden = true;
  }
}

function countEmojis(valor) {
  const segmentos = segmentador
    ? [...segmentador.segment(valor)].map((item) => item.segment)
    : Array.from(valor);
  return segmentos.filter((item) => item.trim()).length;
}

function validarEmojis(valor) {
  const limpo = valor.trim();
  if (!limpo) return { valido: false, quantidade: 0, mensagem: "Escolhe pelo menos um emoji 💛" };
  if (!emojiValido.test(limpo)) return { valido: false, quantidade: 0, mensagem: "Aqui só enviamos emojis, meu amor 💛" };
  const quantidade = countEmojis(limpo);
  if (quantidade > 12) return { valido: false, quantidade, mensagem: "Escolhe no máximo 12 emojis." };
  return { valido: true, quantidade, mensagem: `${quantidade}/12 emojis` };
}

function criarPaletaEmojis() {
  const paleta = document.querySelector("#paleta-emojis-conversa");
  const contentor = document.createElement("div");
  contentor.className = "seletor-emojis";

  const combinacoes = document.createElement("div");
  combinacoes.className = "emoji-combinacoes";
  const tituloCombinacoes = document.createElement("h3");
  tituloCombinacoes.textContent = "Combinações";
  const botoesCombinacoes = document.createElement("div");
  botoesCombinacoes.className = "emoji-botoes";
  for (const [emoji, etiqueta] of combinacoesEmojis) {
    botoesCombinacoes.append(criarBotaoEmoji(emoji, etiqueta));
  }
  combinacoes.append(tituloCombinacoes, botoesCombinacoes);
  contentor.append(combinacoes);

  for (const [titulo, lista] of gruposEmojis) {
    const grupo = document.createElement("div");
    grupo.className = "emoji-grupo";
    const h3 = document.createElement("h3");
    h3.textContent = titulo;
    const botoes = document.createElement("div");
    botoes.className = "emoji-botoes";
    for (const emoji of lista) botoes.append(criarBotaoEmoji(emoji, `${titulo}: ${emoji}`));
    grupo.append(h3, botoes);
    contentor.append(grupo);
  }
  paleta.append(contentor);
}

function criarBotaoEmoji(emoji, etiqueta) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.dataset.emoji = emoji;
  botao.setAttribute("aria-label", etiqueta);
  botao.textContent = emoji;
  return botao;
}

function ajustarTextarea() {
  const textarea = document.querySelector("#texto-conversa");
  textarea.style.height = "auto";
  const estilo = window.getComputedStyle(textarea);
  const linha = Number.parseFloat(estilo.lineHeight) || 20;
  const maxHeight = Number.parseFloat(estilo.maxHeight) || Math.min(linha * 6 + 22, 150);
  textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`;
  textarea.style.overflowY = textarea.scrollHeight > maxHeight ? "auto" : "hidden";
  document.querySelector("#contador-caracteres").textContent = `${textarea.value.length}/1000`;
}

function actualizarTecladoVisual() {
  const viewport = window.visualViewport;
  const campoActivo = document.activeElement === document.querySelector("#texto-conversa")
    || document.activeElement === document.querySelector("#entrada-emojis");
  if (!viewport || !campoActivo) {
    document.body.classList.remove("chat-keyboard-open");
    document.documentElement.style.removeProperty("--chat-visible-height");
    actualizarPainelDiagnostico();
    return;
  }

  const alturaTeclado = Math.max(0, window.innerHeight - viewport.height - Math.max(0, viewport.offsetTop));
  if (alturaTeclado > 110) {
    document.body.classList.add("chat-keyboard-open");
    document.documentElement.style.setProperty("--chat-visible-height", `${Math.round(viewport.height)}px`);
  } else {
    document.body.classList.remove("chat-keyboard-open");
    document.documentElement.style.removeProperty("--chat-visible-height");
  }
  ajustarTextarea();
  actualizarPainelDiagnostico();
}

function reposicionarCampo() {
  window.requestAnimationFrame(() => {
    const campo = document.activeElement;
    if (campo === document.querySelector("#texto-conversa") || campo === document.querySelector("#entrada-emojis")) {
      const topoVisivel = window.visualViewport?.offsetTop || 0;
      const limiteInferior = topoVisivel + (window.visualViewport?.height || window.innerHeight);
      const rectangulo = campo.getBoundingClientRect();
      if (rectangulo.bottom > limiteInferior || rectangulo.top < topoVisivel) {
        campo.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          block: "center"
        });
      }
    }
  });
}

function actualizarIndicadorEscrita() {
  const aEscrever = presencaOutro?.online
    && presencaOutro.aEscrever instanceof Date
    && Date.now() - presencaOutro.aEscrever.getTime() < 5_000;
  const linha = document.querySelector("#estado-parceiro");
  const avatar = document.querySelector("#avatar-presenca");
  avatar.classList.toggle("is-online", presencaOutro?.online === true);
  avatar.hidden = presencaOutro?.oculta === true;
  linha.classList.toggle("is-online", presencaOutro?.online === true);
  if (presencaOutro?.oculta) linha.textContent = "presença oculta";
  else if (aEscrever) linha.textContent = "a escrever…";
  else if (presencaOutro?.online) linha.textContent = "online";
  else linha.textContent = textoUltimaVez(presencaOutro?.ultimaVez || null);
}

function actualizarPresenca(presenca) {
  presencaOutro = presenca;
  actualizarIndicadorEscrita();
}

function actualizarEstadoOutro(dados) {
  estadoEmojiOutro = typeof dados.estadoEmoji === "string" ? dados.estadoEmoji.trim() : "";
  const elemento = document.querySelector("#estado-emoji-parceiro");
  if (!estadoEmojiOutro) {
    elemento.hidden = true;
    elemento.textContent = "";
    return;
  }
  const data = dataDoTimestamp(dados.estadoEm, null);
  elemento.textContent = `${estadoEmojiOutro} · ${textoEstadoActualizado(data)}`;
  elemento.hidden = false;
}

function actualizarEstadoProprio(dados) {
  estadoEmojiProprio = typeof dados.estadoEmoji === "string" ? dados.estadoEmoji.trim() : "";
  const botao = document.querySelector("#estado-dia-actual");
  botao.textContent = estadoEmojiProprio || "＋";
  document.querySelector("#botao-estado-dia").setAttribute(
    "aria-label",
    estadoEmojiProprio ? `O meu estado de hoje é ${estadoEmojiProprio}; alterar` : "Escolher o meu estado do dia"
  );
}

function corSegura(uid) {
  if (uid === utilizadorActual?.uid) return corPropria;
  if (uid === uidOutro) return corOutro;
  return "var(--cor-realce)";
}

function corDoPerfil(valor, uid) {
  if (typeof valor === "string" && /^#[\da-f]{6}$/i.test(valor)) return valor;
  try {
    return perfilPadrao(uid).cor;
  } catch {
    return "var(--cor-realce)";
  }
}

function actualizarCorMensagens(uid, cor) {
  for (const mensagem of document.querySelectorAll(".chat-message")) {
    if (mensagem.dataset.author === uid) {
      mensagem.querySelector(".chat-message-content")?.style.setProperty("--cor-realce-mensagem", cor);
    }
  }
}

function aplicarFundo(fundo) {
  const shell = document.querySelector(".chat-shell");
  const tipo = fundo?.tipo;
  const valor = fundo?.valor;
  const esbater = Number.isFinite(Number(fundo?.esbater))
    ? Math.max(0, Math.min(85, Number(fundo.esbater)))
    : 35;
  let cor = "var(--cor-superficie)";
  let imagem = fundoPadrao.tema.imagem;
  let tamanho = fundoPadrao.tema.tamanho;

  if (tipo === "cor") {
    if (valor === "tema") cor = "var(--cor-superficie)";
    else if (typeof valor === "string" && /^#[\da-f]{6}$/i.test(valor)) cor = valor;
    imagem = "none";
  } else if (tipo === "degrade" && fundoDegrade[valor]) {
    ({ cor, imagem, tamanho } = fundoDegrade[valor]);
  } else if (tipo === "padrao" && fundoPadrao[valor]) {
    ({ cor, imagem, tamanho } = fundoPadrao[valor]);
  } else if (tipo === "imagem" && typeof valor === "string"
    && /^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\//i.test(valor)) {
    cor = "var(--cor-superficie)";
    imagem = `url("${valor}")`;
    tamanho = "cover";
  } else {
    ({ cor, imagem, tamanho } = fundoPadrao.tema);
  }

  shell.style.setProperty("--chat-wallpaper-colour", cor);
  shell.style.setProperty("--chat-wallpaper-image", imagem);
  shell.style.setProperty("--chat-wallpaper-size", tamanho);
  shell.style.setProperty("--chat-wallpaper-softening", `${esbater}%`);
  fundoActual = { tipo: tipo || "padrao", valor: valor || "tema", esbater };

  document.querySelector("#fundo-esbater").value = String(esbater);
  for (const botao of document.querySelectorAll("[data-fundo-tipo]")) {
    botao.classList.toggle("is-selected", botao.dataset.fundoTipo === fundoActual.tipo && botao.dataset.fundoValor === fundoActual.valor);
  }
}

async function guardarFundo(fundo) {
  aplicarFundo(fundo);
  const mensagem = document.querySelector("#fundo-mensagem");
  mensagem.classList.remove("mensagem-erro");
  mensagem.textContent = "A guardar…";
  try {
    await setDoc(doc(db, "users", utilizadorActual.uid), { chatFundo: fundoActual }, { merge: true });
    mensagem.textContent = "Fundo guardado para ti.";
  } catch (erro) {
    mostrarErro(mensagem, "Não foi possível guardar o fundo da conversa.", erro);
  }
}

function actualizarNomeNoTopo(nome) {
  nomeOutro = nome || "O meu amor";
  document.querySelector("#nome-parceiro").textContent = nomeOutro;
  if (respostaActual) actualizarFaixaModo();
  void Promise.all([...document.querySelectorAll(".chat-message")].map(async (elemento) => {
    const autor = elemento.querySelector(".chat-message-author");
    if (autor && elemento.dataset.author !== utilizadorActual?.uid) {
      autor.textContent = await obterNomeAutor(elemento.dataset.author);
    }
    const citacao = elemento.querySelector(".chat-reply-quote");
    const dados = obterDados(elemento.closest(".chat-panel").id === "painel-emojis" ? "emojis" : "conversa", elemento.dataset.id);
    if (citacao && dados?.respostaA) {
      citacao.querySelector("strong").textContent = await obterNomeAutor(dados.respostaA.autorUid);
    }
  }));
}

function subscreverPerfis() {
  inicioPerfis = performance.now();
  const marcarPerfisProntos = () => {
    if (perfisPropriosCarregados && perfilOutroCarregado && diagnostico.tempos.profiles === "pendente") {
      marcarArranque("profiles", performance.now() - inicioPerfis);
    }
  };
  observarNomeParaMostrar(utilizadorActual.uid, () => {
    void nomeParaMostrar(uidOutro, utilizadorActual.uid).then(actualizarNomeNoTopo);
  }, (erro) => mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível atualizar o teu apelido no chat.", erro));

  onSnapshot(doc(db, "users", utilizadorActual.uid), (snapshot) => {
    perfisPropriosCarregados = true;
    marcarPerfisProntos();
    const dados = snapshot.exists() ? snapshot.data() : {};
    corPropria = corDoPerfil(dados.cor, utilizadorActual.uid);
    actualizarCorMensagens(utilizadorActual.uid, corPropria);
    actualizarEstadoProprio(dados);
    aplicarFundo(dados.chatFundo || { tipo: "padrao", valor: "tema", esbater: 35 });
  }, (erro) => {
    if (diagnostico.tempos.profiles === "pendente") marcarArranque("profiles", performance.now() - inicioPerfis);
    mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível carregar o teu perfil.", erro);
  });

  onSnapshot(doc(db, "users", uidOutro), (snapshot) => {
    perfilOutroCarregado = true;
    marcarPerfisProntos();
    const dados = snapshot.exists() ? snapshot.data() : {};
    corOutro = corDoPerfil(dados.cor, uidOutro);
    actualizarCorMensagens(uidOutro, corOutro);
    actualizarEstadoOutro(dados);
  }, (erro) => {
    if (diagnostico.tempos.profiles === "pendente") marcarArranque("profiles", performance.now() - inicioPerfis);
    mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível carregar o estado do teu amor.", erro);
  });
}

async function escolherEstadoDia(emoji) {
  if (!utilizadorActual) return;
  const mensagem = document.querySelector("#estado-dia-mensagem");
  mensagem.classList.remove("mensagem-erro");
  mensagem.textContent = "A guardar…";
  try {
    await setDoc(doc(db, "users", utilizadorActual.uid), {
      estadoEmoji: emoji,
      estadoEm: emoji ? serverTimestamp() : null
    }, { merge: true });
    mensagem.textContent = emoji ? "Estado atualizado 💛" : "Estado limpo.";
    document.querySelector("#popover-estado-dia").hidden = true;
    document.querySelector("#botao-estado-dia").setAttribute("aria-expanded", "false");
  } catch (erro) {
    mostrarErro(mensagem, "Não foi possível guardar o estado do dia.", erro);
  }
}

function activarAEdicao(elemento, modo) {
  const chave = elemento.closest("#painel-emojis") ? "emojis" : "conversa";
  const mensagem = conversas[chave].mensagens.get(elemento.dataset.id);
  if (!mensagem) return;
  const dados = mensagem.data();
  if (dados.remetenteUid !== utilizadorActual.uid) {
    mostrarErro(elementos.erros.conversa, "Só podes editar ou apagar as tuas mensagens.", new Error("A mensagem pertence ao outro utilizador."));
    return;
  }
  if (modo === "editar" && chave === "conversa") {
    estadoEditado = { id: mensagem.id };
    respostaActual = null;
    document.querySelector("#texto-conversa").value = dados.texto || "";
    document.querySelector("#texto-conversa").focus();
    ajustarTextarea();
    actualizarFaixaModo();
  }
}

function prepararResposta(elemento) {
  const mensagem = conversas.conversa.mensagens.get(elemento.dataset.id);
  if (!mensagem) return;
  const dados = mensagem.data();
  if (dados.apagada === true) return;
  respostaActual = {
    id: mensagem.id,
    autorUid: dados.remetenteUid,
    texto: String(dados.texto || "").slice(0, 180)
  };
  estadoEditado = null;
  actualizarFaixaModo();
  document.querySelector("#texto-conversa").focus();
}

function actualizarFaixaModo() {
  const faixa = document.querySelector("#resposta-edicao");
  const texto = document.querySelector("#resposta-edicao-texto");
  if (estadoEditado) {
    texto.textContent = "A editar mensagem";
    faixa.hidden = false;
    return;
  }
  if (respostaActual) {
    texto.textContent = `A responder a ${respostaActual.autorUid === utilizadorActual.uid ? "Eu" : nomeOutro}: ${respostaActual.texto}`;
    faixa.hidden = false;
    return;
  }
  faixa.hidden = true;
  texto.textContent = "";
}

function limparModoMensagem() {
  estadoEditado = null;
  respostaActual = null;
  actualizarFaixaModo();
}

function mostrarAvisoLigacao() {
  if (!envioPendente) return;
  const normal = envioPendente.tipo === "conversa";
  const estado = document.querySelector(normal ? "#estado-envio-normal" : "#estado-envio-emojis");
  const botao = document.querySelector(normal ? "#enviar-conversa" : "#enviar-emojis");
  const tentar = document.querySelector(normal ? "#tentar-envio-normal" : "#tentar-envio-emojis");
  estado.textContent = "A ligação está a demorar mais do que o esperado.";
  botao.disabled = false;
  tentar.hidden = false;
}

function agendarAvisoLigacao() {
  if (temporizadorLigacao) window.clearTimeout(temporizadorLigacao);
  temporizadorLigacao = window.setTimeout(mostrarAvisoLigacao, 8_000);
}

function guardarEnvioPendente(tipo, conteudo) {
  if (envioPendente) {
    const outroTipo = tipo === "conversa";
    document.querySelector(outroTipo ? "#estado-envio-normal" : "#estado-envio-emojis").textContent =
      "Já há um envio pendente. Tenta novamente antes de enviar outro.";
    return;
  }
  envioPendente = { tipo, conteudo };
  const normal = tipo === "conversa";
  document.querySelector(normal ? "#estado-envio-normal" : "#estado-envio-emojis").textContent = "A ligar…";
  document.querySelector(normal ? "#enviar-conversa" : "#enviar-emojis").disabled = true;
  document.querySelector(normal ? "#tentar-envio-normal" : "#tentar-envio-emojis").hidden = true;
  agendarAvisoLigacao();
}

function executarEnvioPendente() {
  if (!envioPendente) return;
  if (!utilizadorActual || !uidOutro) {
    const normal = envioPendente.tipo === "conversa";
    document.querySelector(normal ? "#estado-envio-normal" : "#estado-envio-emojis").textContent = "A ligar…";
    document.querySelector(normal ? "#tentar-envio-normal" : "#tentar-envio-emojis").hidden = true;
    document.querySelector(normal ? "#enviar-conversa" : "#enviar-emojis").disabled = true;
    agendarAvisoLigacao();
    return;
  }

  const pendente = envioPendente;
  envioPendente = null;
  if (temporizadorLigacao) window.clearTimeout(temporizadorLigacao);
  temporizadorLigacao = null;
  const normal = pendente.tipo === "conversa";
  const campo = document.querySelector(normal ? "#texto-conversa" : "#entrada-emojis");
  campo.value = pendente.conteudo;
  document.querySelector(normal ? "#estado-envio-normal" : "#estado-envio-emojis").textContent = "";
  document.querySelector(normal ? "#tentar-envio-normal" : "#tentar-envio-emojis").hidden = true;
  document.querySelector(normal ? "#enviar-conversa" : "#enviar-emojis").disabled = false;
  document.querySelector(normal ? "#form-conversa" : "#form-emojis").requestSubmit();
}

async function enviarMensagem(evento) {
  evento.preventDefault();
  const campo = document.querySelector("#texto-conversa");
  const texto = campo.value.trim();
  const botao = document.querySelector("#enviar-conversa");
  const estado = document.querySelector("#estado-envio-normal");
  if (!texto) return;
  if (!utilizadorActual || !uidOutro) {
    guardarEnvioPendente("conversa", texto);
    return;
  }
  elementos.erros.conversa.hidden = true;
  botao.disabled = true;
  estado.textContent = "a enviar…";

  try {
    if (estadoEditado) {
      const alvo = conversas.conversa.mensagens.get(estadoEditado.id);
      if (!alvo || alvo.data().remetenteUid !== utilizadorActual.uid || alvo.data().apagada === true) {
        throw new Error("A mensagem já foi apagada ou não te pertence.");
      }
      await updateDoc(doc(db, COLECCOES.conversa, estadoEditado.id), {
        texto,
        editada: true,
        editadaEm: serverTimestamp()
      });
    } else {
      const dados = {
        texto,
        remetenteUid: utilizadorActual.uid,
        destinatarioUid: uidOutro,
        lida: false,
        criadoEm: serverTimestamp()
      };
      if (respostaActual) dados.respostaA = respostaActual;
      await addDoc(collection(db, COLECCOES.conversa), dados);
    }
    campo.value = "";
    ajustarTextarea();
    limparModoMensagem();
    if (temporizadorEscrita) window.clearTimeout(temporizadorEscrita);
    void definirAEscrever(utilizadorActual.uid, false).catch((erro) => {
      mostrarErro(elementos.erros.conversa, "Não foi possível limpar o estado «a escrever».", erro);
    });
  } catch (erro) {
    mostrarErro(elementos.erros.conversa, "Não foi possível enviar ou editar a mensagem.", erro);
  } finally {
    botao.disabled = false;
    estado.textContent = "";
  }
}

async function enviarEmojis(evento) {
  evento.preventDefault();
  const campo = document.querySelector("#entrada-emojis");
  const validacao = validarEmojis(campo.value);
  const aviso = document.querySelector("#validacao-emojis");
  if (!validacao.valido) {
    aviso.textContent = validacao.mensagem;
    return;
  }
  if (!utilizadorActual || !uidOutro) {
    guardarEnvioPendente("emojis", campo.value.trim());
    return;
  }

  const botao = document.querySelector("#enviar-emojis");
  const estado = document.querySelector("#estado-envio-emojis");
  botao.disabled = true;
  estado.textContent = "a enviar…";
  elementos.erros.emojis.hidden = true;
  aviso.textContent = "";
  try {
    await addDoc(collection(db, COLECCOES.emojis), {
      emojis: campo.value.trim(),
      remetenteUid: utilizadorActual.uid,
      destinatarioUid: uidOutro,
      lida: false,
      criadoEm: serverTimestamp()
    });
    campo.value = "";
    aviso.textContent = "";
  } catch (erro) {
    mostrarErro(elementos.erros.emojis, "Não foi possível enviar os emojis.", erro);
  } finally {
    botao.disabled = false;
    estado.textContent = "";
  }
}

async function reagir(elemento, emoji) {
  const li = elemento.closest(".chat-message");
  const chave = li.closest("#painel-emojis") ? "emojis" : "conversa";
  const snapshot = conversas[chave].mensagens.get(li.dataset.id);
  if (!snapshot || !utilizadorActual) return;
  const dados = snapshot.data();
  const reacaoDoUtilizador = dados.reacoes?.[utilizadorActual.uid];
  try {
    const ref = doc(db, COLECCOES[chave], snapshot.id);
    if (reacaoDoUtilizador === emoji) {
      await updateDoc(ref, new FieldPath("reacoes", utilizadorActual.uid), deleteField());
    } else {
      await updateDoc(ref, new FieldPath("reacoes", utilizadorActual.uid), emoji);
    }
    fecharMenusMensagem();
  } catch (erro) {
    mostrarErro(elementos.erros[chave], "Não foi possível guardar a reação.", erro);
  }
}

async function executarAccaoMensagem(elemento, accao) {
  const li = elemento.closest(".chat-message");
  const chave = li.closest("#painel-emojis") ? "emojis" : "conversa";
  const snapshot = conversas[chave].mensagens.get(li.dataset.id);
  if (!snapshot) return;
  const dados = snapshot.data();

  if (accao === "responder") {
    prepararResposta(li);
    fecharMenusMensagem();
    return;
  }
  if (accao === "editar") {
    activarAEdicao(li, "editar");
    fecharMenusMensagem();
    return;
  }
  if (accao === "copiar") {
    try {
      await navigator.clipboard.writeText(String(dados.texto || ""));
      mostrarMensagemGlobal("Mensagem copiada.");
    } catch (erro) {
      mostrarErro(elementos.erros[chave], "Não foi possível copiar a mensagem.", erro);
    }
    fecharMenusMensagem();
    return;
  }
  if (accao === "apagar") {
    if (dados.remetenteUid !== utilizadorActual.uid) {
      mostrarErro(elementos.erros.conversa, "Só podes apagar as tuas mensagens.", new Error("A mensagem pertence ao outro utilizador."));
      return;
    }
    if (!window.confirm("Apagar esta mensagem para ambos?")) return;
    try {
      await updateDoc(doc(db, COLECCOES.conversa, snapshot.id), { texto: "", apagada: true });
      fecharMenusMensagem();
    } catch (erro) {
      mostrarErro(elementos.erros.conversa, "Não foi possível apagar a mensagem.", erro);
    }
  }
}

function abrirMenuMensagem(li) {
  fecharMenusMensagem();
  const ferramentas = li.querySelector(".chat-message-tools");
  const menu = ferramentas.querySelector(".chat-message-actions");
  ferramentas.classList.add("is-open");
  menu.hidden = false;
}

function fecharMenusMensagem() {
  for (const ferramentas of document.querySelectorAll(".chat-message-tools.is-open")) {
    ferramentas.classList.remove("is-open");
    ferramentas.querySelector(".chat-message-actions").hidden = true;
  }
}

function inserirEmojiNoCampo(emoji) {
  if (tabActiva === "emojis") {
    const campo = document.querySelector("#entrada-emojis");
    campo.value += emoji;
    const validacao = validarEmojis(campo.value);
    document.querySelector("#validacao-emojis").textContent = validacao.mensagem;
    campo.focus();
    return;
  }
  const campo = document.querySelector("#texto-conversa");
  const inicio = campo.selectionStart ?? campo.value.length;
  const fim = campo.selectionEnd ?? inicio;
  campo.setRangeText(emoji, inicio, fim, "end");
  campo.focus();
  ajustarTextarea();
}

function actualizarValidacaoEmojis() {
  const validacao = validarEmojis(document.querySelector("#entrada-emojis").value);
  document.querySelector("#validacao-emojis").textContent = validacao.mensagem;
}

function abrirPopover(botao, popover) {
  const abrir = popover.hidden;
  for (const elemento of document.querySelectorAll(".chat-popover")) elemento.hidden = true;
  for (const accion of document.querySelectorAll("[aria-expanded]")) accion.setAttribute("aria-expanded", "false");
  if (abrir) {
    popover.hidden = false;
    botao.setAttribute("aria-expanded", "true");
  }
}

async function guardarEstadoFundo() {
  const esbater = Number(document.querySelector("#fundo-esbater").value);
  await guardarFundo({ ...fundoActual, esbater });
}

async function carregarImagemFundo(evento) {
  const ficheiro = evento.target.files?.[0];
  if (!ficheiro) return;
  const mensagem = document.querySelector("#fundo-mensagem");
  mensagem.classList.remove("mensagem-erro");
  mensagem.textContent = "A preparar imagem…";
  try {
    const resultado = await uploadImagem(ficheiro, (percentagem) => {
      mensagem.textContent = `A enviar imagem… ${percentagem}%`;
    });
    await guardarFundo({ tipo: "imagem", valor: resultado.url, esbater: fundoActual.esbater });
  } catch (erro) {
    mostrarErro(mensagem, "Não foi possível usar esta imagem como fundo.", erro);
  } finally {
    evento.target.value = "";
  }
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
  document.querySelector("#tentar-envio-normal").addEventListener("click", executarEnvioPendente);
  document.querySelector("#tentar-envio-emojis").addEventListener("click", executarEnvioPendente);
  document.querySelector("#texto-conversa").addEventListener("input", () => {
    ajustarTextarea();
    const valor = document.querySelector("#texto-conversa").value.trim();
    if (!valor) {
      if (temporizadorEscrita) window.clearTimeout(temporizadorEscrita);
      if (utilizadorActual) void definirAEscrever(utilizadorActual.uid, false).catch((erro) => {
        mostrarErro(elementos.erros.conversa, "Não foi possível terminar o estado «a escrever».", erro);
      });
      return;
    }
    const agora = Date.now();
    if (agora - ultimoAvisoEscrita >= 2_000 && utilizadorActual) {
      ultimoAvisoEscrita = agora;
      void definirAEscrever(utilizadorActual.uid, true).catch((erro) => {
        mostrarErro(elementos.erros.conversa, "Não foi possível atualizar o estado «a escrever».", erro);
      });
    }
    if (temporizadorEscrita) window.clearTimeout(temporizadorEscrita);
    temporizadorEscrita = window.setTimeout(() => {
      if (utilizadorActual) void definirAEscrever(utilizadorActual.uid, false).catch((erro) => {
        mostrarErro(elementos.erros.conversa, "Não foi possível terminar o estado «a escrever».", erro);
      });
    }, 5_000);
  });
  document.querySelector("#texto-conversa").addEventListener("keydown", (evento) => {
    const ecrãTactil = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
    if (evento.key === "Enter" && !evento.shiftKey && !ecrãTactil) {
      evento.preventDefault();
      document.querySelector("#form-conversa").requestSubmit();
    }
  });
  document.querySelector("#texto-conversa").addEventListener("focus", reposicionarCampo);
  document.querySelector("#entrada-emojis").addEventListener("input", actualizarValidacaoEmojis);
  document.querySelector("#entrada-emojis").addEventListener("focus", reposicionarCampo);
  document.querySelector("#entrada-emojis").addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") evento.preventDefault();
  });

  document.querySelector("#abrir-emojis-conversa").addEventListener("click", (evento) => {
    abrirPopover(evento.currentTarget, document.querySelector("#paleta-emojis-conversa"));
  });
  document.querySelector("#botao-estado-dia").addEventListener("click", (evento) => {
    abrirPopover(evento.currentTarget, document.querySelector("#popover-estado-dia"));
  });
  document.querySelector("#botao-menu-chat").addEventListener("click", (evento) => {
    abrirPopover(evento.currentTarget, document.querySelector("#menu-chat"));
  });
  document.querySelector("#abrir-fundos").addEventListener("click", () => {
    document.querySelector("#menu-chat").hidden = true;
    document.querySelector("#botao-menu-chat").setAttribute("aria-expanded", "false");
    document.querySelector("#painel-fundos").hidden = false;
  });
  document.querySelector("#fechar-fundos").addEventListener("click", () => {
    document.querySelector("#painel-fundos").hidden = true;
  });
  document.querySelector("#popover-estado-dia").addEventListener("click", (evento) => {
    if (!(evento.target instanceof Element)) return;
    const botao = evento.target.closest("[data-estado-emoji]");
    if (botao) void escolherEstadoDia(botao.dataset.estadoEmoji || "");
  });
  document.querySelector("#painel-fundos").addEventListener("click", (evento) => {
    if (!(evento.target instanceof Element)) return;
    const botao = evento.target.closest("[data-fundo-tipo]");
    if (!botao) return;
    void guardarFundo({
      tipo: botao.dataset.fundoTipo,
      valor: botao.dataset.fundoValor,
      esbater: Number(document.querySelector("#fundo-esbater").value)
    });
  });
  document.querySelector("#fundo-esbater").addEventListener("input", (evento) => {
    aplicarFundo({ ...fundoActual, esbater: Number(evento.target.value) });
  });
  document.querySelector("#fundo-esbater").addEventListener("change", guardarEstadoFundo);
  document.querySelector("#fundo-ficheiro").addEventListener("change", carregarImagemFundo);

  document.querySelector("#cancelar-resposta-edicao").addEventListener("click", () => {
    limparModoMensagem();
    const campo = document.querySelector("#texto-conversa");
    campo.value = "";
    ajustarTextarea();
  });

  for (const chave of Object.keys(COLECCOES)) {
    elementos.descer[chave].addEventListener("click", () => descerAoFim(chave));
    elementos.listas[chave].addEventListener("scroll", () => {
      const lista = elementos.listas[chave];
      if (aproximadoAoFundo(lista)) {
        conversas[chave].novasPorDescer = 0;
      }
      mostrarNovas(chave);
      if (lista.scrollTop < 120) void carregarAntigas(chave);
    });
    elementos.listas[chave].addEventListener("click", async (evento) => {
      if (!(evento.target instanceof Element)) return;
      const alvo = evento.target;
      const quote = alvo.closest("[data-quote-id]");
      if (quote) {
        const mensagem = elementos.listas[chave].querySelector(`.chat-message[data-id="${CSS.escape(quote.dataset.quoteId)}"]`);
        mensagem?.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          block: "center"
        });
        return;
      }
      const reagirBotao = alvo.closest("[data-reagir]");
      if (reagirBotao) {
        await reagir(reagirBotao, reagirBotao.dataset.reagir);
        return;
      }
      const menuBotao = alvo.closest("[data-message-menu]");
      if (menuBotao) {
        const li = menuBotao.closest(".chat-message");
        if (li.querySelector(".chat-message-actions").hidden) abrirMenuMensagem(li);
        else fecharMenusMensagem();
        return;
      }
      const accao = alvo.closest("[data-message-action]");
      if (accao) await executarAccaoMensagem(accao, accao.dataset.messageAction);
    });
    elementos.listas[chave].addEventListener("contextmenu", (evento) => {
      if (!(evento.target instanceof Element)) return;
      const li = evento.target.closest(".chat-message");
      if (!li) return;
      evento.preventDefault();
      abrirMenuMensagem(li);
    });
    elementos.listas[chave].addEventListener("pointerdown", (evento) => {
      if (evento.pointerType !== "touch" || !(evento.target instanceof Element)) return;
      const li = evento.target.closest(".chat-message");
      if (!li || evento.target.closest("button")) return;
      temporizadorToque = window.setTimeout(() => abrirMenuMensagem(li), 520);
    });
    for (const nomeEvento of ["pointerup", "pointerleave", "pointercancel", "pointermove"]) {
      elementos.listas[chave].addEventListener(nomeEvento, () => {
        if (temporizadorToque) window.clearTimeout(temporizadorToque);
      });
    }
  }

  document.querySelectorAll("[data-emoji]").forEach((botao) => {
    botao.addEventListener("click", () => inserirEmojiNoCampo(botao.dataset.emoji || ""));
  });
  document.querySelector("#estado-dia-actual").addEventListener("click", (evento) => evento.stopPropagation());
  document.querySelector("#botao-estado-dia").addEventListener("click", (evento) => evento.stopPropagation());
  document.querySelector("#botao-menu-chat").addEventListener("click", (evento) => evento.stopPropagation());
  document.addEventListener("click", (evento) => {
    if (!(evento.target instanceof Element)) return;
    if (!evento.target.closest(".chat-action-anchor, .compose-emoji-anchor")) {
      for (const popover of document.querySelectorAll(".chat-popover")) popover.hidden = true;
      for (const botao of document.querySelectorAll("[aria-expanded]")) botao.setAttribute("aria-expanded", "false");
    }
    if (!evento.target.closest(".chat-message-tools")) fecharMenusMensagem();
  });
  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") {
      for (const popover of document.querySelectorAll(".chat-popover")) popover.hidden = true;
      for (const botao of document.querySelectorAll("[aria-expanded]")) botao.setAttribute("aria-expanded", "false");
      fecharMenusMensagem();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && utilizadorActual) void marcarLidas(tabActiva);
  });
  window.visualViewport?.addEventListener("resize", () => {
    actualizarTecladoVisual();
    if (document.body.classList.contains("chat-keyboard-open")) reposicionarCampo();
  });
  window.visualViewport?.addEventListener("scroll", () => {
    if (document.body.classList.contains("chat-keyboard-open")) {
      actualizarTecladoVisual();
      reposicionarCampo();
    }
  });
  window.addEventListener("resize", actualizarTecladoVisual);
  document.addEventListener("focusin", actualizarTecladoVisual);
  document.addEventListener("focusout", () => window.requestAnimationFrame(actualizarTecladoVisual));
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

    subscreverPerfis();
    observarPresencaOutro(uidOutro, actualizarPresenca, (erro) => {
      mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível carregar a presença.", erro);
    });
    for (const chave of Object.keys(COLECCOES)) {
      receberMensagens(chave);
      observarNaoLidas(chave);
    }
    void nomeParaMostrar(uidOutro, utilizadorActual.uid).then((nome) => actualizarNomeNoTopo(nome));
    executarEnvioPendente();
    actualizarTecladoVisual();
    if (document.visibilityState === "visible") void marcarLidas(tabActiva);
  } catch (erro) {
    mostrarErro(document.querySelector("#chat-mensagem-global"), "Não foi possível abrir o chat.", erro);
  }
}

criarPaletaEmojis();
configurarDiagnostico();
configurarEventos();
activarAba(tabActiva, { gravar: false, actualizarHash: false, descer: false });
actualizarTecladoVisual();
ajustarTextarea();
iniciarChat();
