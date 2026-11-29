import { doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";

const CHAVE_LOCAL = "yin-yang-tema";
const CAMINHO_TEMA = doc(db, "configuracoes", "tema");
const TEMAS_VALIDOS = new Set([
  "campo", "sol", "chuva", "nublado", "noite", "noite-estrelas",
  "natal", "halloween", "pascoa", "ano-novo", "aniversario"
]);

let pararDeOuvir = null;
let estado = { modoAutomatico: false, tema: "campo" };
let utilizadorActual = null;

export function obterTemaAutomatico(data = new Date()) {
  const mes = data.getMonth();
  const dia = data.getDate();

  if (mes === 11) return "natal";
  if (mes === 9) return "halloween";
  if (mes === 0 && dia <= 7) return "ano-novo";
  if (ePascoa(mes, dia, data.getFullYear())) return "pascoa";
  return "campo";
}

function ePascoa(mes, dia, ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mesPascoa = Math.floor((h + l - 7 * m + 114) / 31) - 1;
  const diaPascoa = ((h + l - 7 * m + 114) % 31) + 1;
  const actual = new Date(ano, mes, dia);
  const pascoa = new Date(ano, mesPascoa, diaPascoa);
  const diferenca = Math.round((actual - pascoa) / 86400000);
  return diferenca >= -3 && diferenca <= 1;
}

function temaEfectivo() {
  return estado.modoAutomatico ? obterTemaAutomatico() : estado.tema;
}

function aplicarTema() {
  const tema = temaEfectivo();
  document.documentElement.dataset.tema = tema;
  document.documentElement.dataset.modoTema = estado.modoAutomatico ? "automatico" : "manual";
}

function guardarLocal() {
  localStorage.setItem(CHAVE_LOCAL, JSON.stringify(estado));
}

function carregarLocal() {
  try {
    const guardado = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || "{}");
    estado = {
      modoAutomatico: guardado.modoAutomatico === true,
      tema: TEMAS_VALIDOS.has(guardado.tema) ? guardado.tema : "campo"
    };
  } catch (error) {
    console.warn("Não foi possível ler o tema guardado neste dispositivo.", error);
    estado = { modoAutomatico: false, tema: "campo" };
  }
  aplicarTema();
}

export function obterPreferenciaTema() {
  return { ...estado, temaEfectivo: temaEfectivo() };
}

export async function definirPreferenciaTema(preferencia) {
  const novoTema = TEMAS_VALIDOS.has(preferencia.tema) ? preferencia.tema : estado.tema;
  estado = {
    modoAutomatico: preferencia.modoAutomatico === true,
    tema: novoTema
  };
  guardarLocal();
  aplicarTema();

  if (utilizadorActual) {
    await setDoc(CAMINHO_TEMA, {
      ...estado,
      actualizadoPor: utilizadorActual.uid,
      actualizadoEm: new Date().toISOString()
    });
  }
}

export function iniciarTemas(utilizador) {
  utilizadorActual = utilizador;
  carregarLocal();
  if (pararDeOuvir) pararDeOuvir();

  pararDeOuvir = onSnapshot(CAMINHO_TEMA, (snapshot) => {
    if (!snapshot.exists()) return;
    const remoto = snapshot.data();
    estado = {
      modoAutomatico: remoto.modoAutomatico === true,
      tema: TEMAS_VALIDOS.has(remoto.tema) ? remoto.tema : "campo"
    };
    guardarLocal();
    aplicarTema();
    document.dispatchEvent(new CustomEvent("tema:alterado", { detail: obterPreferenciaTema() }));
  }, (error) => {
    console.error("Não foi possível sincronizar o tema partilhado.", error);
    document.dispatchEvent(new CustomEvent("tema:erro", { detail: error }));
  });

  window.setInterval(() => {
    if (estado.modoAutomatico) aplicarTema();
  }, 60 * 60 * 1000);
}
