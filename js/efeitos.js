import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";

const CHAVE_LOCAL = "yin-yang-efeitos";
const REFERENCIA_EFEITOS = doc(db, "configuracoes", "efeitos");
const MAXIMO_PARTICULAS = 120;
const LIMITES_INTENSIDADE = { baixa: 28, media: 64, alta: MAXIMO_PARTICULAS };
const INTENSIDADE_PADRAO = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4)
  || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2)
  ? "baixa"
  : "media";
const TEMAS_VALIDOS = new Set([
  "campo", "sol", "chuva", "nublado", "noite", "noite-estrelas",
  "natal", "halloween", "pascoa", "ano-novo", "aniversario", "neon"
]);
if ((navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4)
  || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2)) {
  document.documentElement.dataset.dispositivoFraco = "sim";
}

let preferencias = { ativado: true, intensidade: INTENSIDADE_PADRAO };
let temaActual = "campo";
let presetActual = "";
let utilizadorActual = null;
let camada = null;
let canvas = null;
let contexto = null;
let particulas = [];
let identificadorAnimacao = null;
let largura = 0;
let altura = 0;
let escala = 1;
let pararDeOuvir = null;
let eventosPreparados = false;
let preferenciaMovimento = null;
let efeitosIniciados = false;

function carregarPreferenciasLocais() {
  try {
    const guardadas = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || "{}");
    preferencias = {
      ativado: guardadas.ativado !== false,
      intensidade: Object.hasOwn(LIMITES_INTENSIDADE, guardadas.intensidade) ? guardadas.intensidade : INTENSIDADE_PADRAO
    };
  } catch (erro) {
    console.warn("Não foi possível ler as preferências de animações guardadas.", erro);
  }
}

function guardarPreferenciasLocais() {
  localStorage.setItem(CHAVE_LOCAL, JSON.stringify(preferencias));
}

function obterPreferenciasEfeitos() {
  return { ...preferencias };
}

function limitarParticulas(valor) {
  return Math.min(MAXIMO_PARTICULAS, LIMITES_INTENSIDADE[valor] || LIMITES_INTENSIDADE.media);
}

function reduzirMovimentoActivo() {
  return preferenciaMovimento?.matches === true;
}

function garantirCamada() {
  if (camada) return;

  const estilo = document.createElement("link");
  estilo.rel = "stylesheet";
  estilo.href = new URL("../css/efeitos.css", import.meta.url).href;
  document.head.append(estilo);

  camada = document.createElement("div");
  camada.className = "efeitos-camada";
  camada.setAttribute("aria-hidden", "true");
  canvas = document.createElement("canvas");
  canvas.className = "efeitos-canvas";
  camada.append(canvas);
  document.body.prepend(camada);
  contexto = canvas.getContext("2d", { alpha: true });
  if (!contexto) {
    camada.remove();
    camada = null;
    throw new Error("O navegador não conseguiu iniciar o canvas dos efeitos.");
  }

  preferenciaMovimento = window.matchMedia("(prefers-reduced-motion: reduce)");
  preferenciaMovimento.addEventListener?.("change", actualizarAnimacao);
  window.addEventListener("resize", redimensionarCanvas, { passive: true });
  document.addEventListener("visibilitychange", actualizarAnimacao);
  prepararEfeitosGerais();
  redimensionarCanvas();
}

function prepararEfeitosGerais() {
  if (eventosPreparados) return;
  eventosPreparados = true;

  document.addEventListener("pointerdown", (evento) => {
    if (!preferencias.ativado || reduzirMovimentoActivo()) return;
    const botao = evento.target.closest("button:not(:disabled), .botao-romantico:not([aria-disabled='true']), .quick-card");
    if (!botao) return;
    const rectangulo = botao.getBoundingClientRect();
    const ripple = document.createElement("span");
    ripple.className = "efeito-ripple";
    botao.classList.add("efeito-ripple-contenedor");
    ripple.style.left = `${evento.clientX - rectangulo.left}px`;
    ripple.style.top = `${evento.clientY - rectangulo.top}px`;
    botao.append(ripple);
    ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
  });
}

function redimensionarCanvas() {
  if (!canvas || !contexto) return;
  largura = window.innerWidth;
  altura = window.innerHeight;
  escala = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  canvas.width = Math.round(largura * escala);
  canvas.height = Math.round(altura * escala);
  canvas.style.width = `${largura}px`;
  canvas.style.height = `${altura}px`;
  contexto.setTransform(escala, 0, 0, escala, 0, 0);
  criarParticulas();
  actualizarAnimacao();
}

function tipoParticula() {
  if (["campo-flores", "primeiro-date", "pedido", "encontro"].includes(presetActual)) return "petala";
  if (presetActual === "noite") return "estrela";
  if (temaActual === "campo") return "petala";
  if (temaActual === "chuva") return "chuva";
  if (temaActual === "noite" || temaActual === "noite-estrelas") return "estrela";
  if (temaActual === "ano-novo") return "fogo-artificio";
  if (temaActual === "aniversario") return "confetti";
  if (temaActual === "pascoa") return "ovo";
  if (temaActual === "sol") return "polen";
  if (temaActual === "halloween") return "fantasma";
  if (temaActual === "nublado") return "nuvem";
  if (temaActual === "natal") return "neve";
  return "petala";
}

function criarParticulas() {
  const total = limitarParticulas(preferencias.intensidade);
  const tipo = tipoParticula();
  particulas = Array.from({ length: total }, () => ({
    x: Math.random() * largura,
    y: Math.random() * altura,
    tamanho: 1.5 + Math.random() * 4.5,
    velocidadeX: (Math.random() - .5) * (tipo === "chuva" ? 22 : 14),
    velocidadeY: tipo === "chuva" ? 260 + Math.random() * 360 : tipo === "fogo-artificio" ? (Math.random() - .7) * 80 : 16 + Math.random() * 48,
    angulo: Math.random() * Math.PI * 2,
    rotacao: (Math.random() - .5) * 2.5,
    fase: Math.random() * Math.PI * 2,
    tipo
  }));
}

function coresEfeito() {
  const estilos = getComputedStyle(document.documentElement);
  return [
    estilos.getPropertyValue("--cor-superficie").trim(),
    estilos.getPropertyValue("--cor-realce").trim(),
    estilos.getPropertyValue("--cor-bochecha").trim(),
    estilos.getPropertyValue("--cor-dourado").trim(),
    estilos.getPropertyValue("--cor-realce-secundario").trim() || estilos.getPropertyValue("--cor-borda").trim()
  ];
}

function desenharParticula(particula, indice, tempo, cores) {
  const ctx = contexto;
  ctx.save();
  ctx.translate(particula.x, particula.y);
  ctx.rotate(particula.angulo);
  const cor = cores[indice % cores.length];
  ctx.fillStyle = cor;
  ctx.strokeStyle = cor;
  ctx.globalAlpha = .35 + (Math.sin(tempo * .0014 + particula.fase) + 1) * .28;

  if (particula.tipo === "chuva") {
    ctx.globalAlpha = .35;
    ctx.lineWidth = Math.max(1, particula.tamanho / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-particula.tamanho * .8, particula.tamanho * 4);
    ctx.stroke();
  } else if (particula.tipo === "neve") {
    ctx.beginPath();
    ctx.arc(0, 0, particula.tamanho, 0, Math.PI * 2);
    ctx.fill();
  } else if (particula.tipo === "estrela") {
    ctx.beginPath();
    ctx.moveTo(0, -particula.tamanho);
    ctx.lineTo(particula.tamanho * .35, -particula.tamanho * .35);
    ctx.lineTo(particula.tamanho, 0);
    ctx.lineTo(particula.tamanho * .35, particula.tamanho * .35);
    ctx.lineTo(0, particula.tamanho);
    ctx.lineTo(-particula.tamanho * .35, particula.tamanho * .35);
    ctx.lineTo(-particula.tamanho, 0);
    ctx.lineTo(-particula.tamanho * .35, -particula.tamanho * .35);
    ctx.closePath();
    ctx.fill();
  } else if (particula.tipo === "confetti") {
    ctx.fillRect(-particula.tamanho / 2, -particula.tamanho, particula.tamanho, particula.tamanho * 2.3);
  } else if (particula.tipo === "fantasma") {
    ctx.beginPath();
    ctx.arc(0, 0, particula.tamanho, Math.PI, 0);
    ctx.lineTo(particula.tamanho, particula.tamanho);
    ctx.lineTo(particula.tamanho * .35, particula.tamanho * .55);
    ctx.lineTo(0, particula.tamanho);
    ctx.lineTo(-particula.tamanho * .35, particula.tamanho * .55);
    ctx.lineTo(-particula.tamanho, particula.tamanho);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--cor-texto");
    ctx.fillRect(-particula.tamanho * .4, -particula.tamanho * .25, particula.tamanho * .16, particula.tamanho * .2);
    ctx.fillRect(particula.tamanho * .24, -particula.tamanho * .25, particula.tamanho * .16, particula.tamanho * .2);
  } else if (particula.tipo === "fogo-artificio") {
    ctx.globalAlpha = .8;
    ctx.shadowColor = cor;
    ctx.shadowBlur = particula.tamanho * 3;
    ctx.beginPath();
    ctx.arc(0, 0, particula.tamanho, 0, Math.PI * 2);
    ctx.fill();
  } else if (particula.tipo === "ovo") {
    ctx.beginPath();
    ctx.ellipse(0, 0, particula.tamanho * .75, particula.tamanho * 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = cores[(indice + 1) % cores.length];
    ctx.lineWidth = Math.max(1, particula.tamanho / 3);
    ctx.beginPath();
    ctx.moveTo(-particula.tamanho * .5, 0);
    ctx.lineTo(particula.tamanho * .5, 0);
    ctx.stroke();
  } else if (particula.tipo === "nuvem") {
    ctx.globalAlpha = .2;
    ctx.beginPath();
    ctx.arc(0, 0, particula.tamanho * 1.8, 0, Math.PI * 2);
    ctx.arc(particula.tamanho * 1.5, 0, particula.tamanho * 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (particula.tipo === "polen") {
    ctx.beginPath();
    ctx.arc(0, 0, particula.tamanho * .65, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 0, particula.tamanho * .6, particula.tamanho * 1.35, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function desenharQuadro(tempo) {
  identificadorAnimacao = null;
  if (!contexto || document.hidden || !preferencias.ativado || reduzirMovimentoActivo()) return;

  contexto.clearRect(0, 0, largura, altura);
  const cores = coresEfeito();
  const escalaTempo = Math.min(.05, Math.max(.001, (tempo - (desenharQuadro.ultimoTempo || tempo)) / 1000));
  desenharQuadro.ultimoTempo = tempo;

  particulas.forEach((particula, indice) => {
    particula.x += (particula.velocidadeX + Math.sin(tempo * .0007 + particula.fase) * 7) * escalaTempo;
    particula.y += particula.velocidadeY * escalaTempo;
    particula.angulo += particula.rotacao * escalaTempo;
    if (particula.y > altura + 14) {
      particula.y = -10;
      particula.x = Math.random() * largura;
    }
    if (particula.x < -18) particula.x = largura + 12;
    if (particula.x > largura + 18) particula.x = -12;
    desenharParticula(particula, indice, tempo, cores);
  });

  identificadorAnimacao = window.requestAnimationFrame(desenharQuadro);
}

function actualizarAnimacao() {
  if (!camada) return;
  const reduzido = reduzirMovimentoActivo();
  camada.dataset.tema = presetActual || temaActual;
  camada.dataset.intensidade = preferencias.intensidade;
  document.documentElement.dataset.efeitosIntensidade = preferencias.intensidade;
  document.documentElement.dataset.efeitosAtivos = preferencias.ativado && !reduzido ? "sim" : "nao";
  camada.classList.toggle("efeitos-desactivados", !preferencias.ativado || reduzido);

  if (!preferencias.ativado || reduzido || document.hidden) {
    if (identificadorAnimacao !== null) window.cancelAnimationFrame(identificadorAnimacao);
    identificadorAnimacao = null;
    contexto?.clearRect(0, 0, largura, altura);
    return;
  }
  if (identificadorAnimacao === null) {
    desenharQuadro.ultimoTempo = 0;
    identificadorAnimacao = window.requestAnimationFrame(desenharQuadro);
  }
}

function iniciarEfeitos(tema, preset = "") {
  if (document.body.classList.contains("chat-route")) {
    document.documentElement.dataset.efeitosAtivos = "nao";
    return;
  }
  carregarPreferenciasLocais();
  const novoTema = TEMAS_VALIDOS.has(tema) ? tema : "campo";
  const novoPreset = preset || "";
  if (efeitosIniciados && temaActual === novoTema && presetActual === novoPreset) return;
  temaActual = novoTema;
  presetActual = novoPreset;
  garantirCamada();
  camada.dataset.tema = presetActual || temaActual;
  criarParticulas();
  actualizarAnimacao();
  efeitosIniciados = true;
}

function observarPreferenciasEfeitos(utilizador) {
  utilizadorActual = utilizador;
  if (pararDeOuvir) pararDeOuvir();
  pararDeOuvir = onSnapshot(REFERENCIA_EFEITOS, (snapshot) => {
    if (!snapshot.exists()) return;
    const remoto = snapshot.data();
    preferencias = {
      ativado: remoto.ativado !== false,
      intensidade: Object.hasOwn(LIMITES_INTENSIDADE, remoto.intensidade) ? remoto.intensidade : INTENSIDADE_PADRAO
    };
    guardarPreferenciasLocais();
    criarParticulas();
    actualizarAnimacao();
    document.dispatchEvent(new CustomEvent("efeitos:alterados", { detail: obterPreferenciasEfeitos() }));
  }, (erro) => {
    console.error("Não foi possível sincronizar as preferências de animação.", {
      codigo: erro.code,
      mensagem: erro.message
    }, erro);
    document.dispatchEvent(new CustomEvent("efeitos:erro", { detail: erro }));
  });
}

async function guardarPreferenciasEfeitos(novasPreferencias) {
  const intensidade = Object.hasOwn(LIMITES_INTENSIDADE, novasPreferencias.intensidade)
    ? novasPreferencias.intensidade
    : preferencias.intensidade;
  preferencias = { ativado: novasPreferencias.ativado !== false, intensidade };
  guardarPreferenciasLocais();
  criarParticulas();
  actualizarAnimacao();
  document.dispatchEvent(new CustomEvent("efeitos:alterados", { detail: obterPreferenciasEfeitos() }));

  if (utilizadorActual) {
    await setDoc(REFERENCIA_EFEITOS, {
      ...preferencias,
      actualizadoPor: utilizadorActual.uid,
      actualizadoEm: serverTimestamp()
    }, { merge: true });
  }
}

export {
  guardarPreferenciasEfeitos,
  iniciarEfeitos,
  observarPreferenciasEfeitos,
  obterPreferenciasEfeitos
};
