import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { iniciarEfeitos } from "./efeitos.js";

const CHAVE_LOCAL = "yin-yang-tema";
const CAMINHO_TEMA = doc(db, "configuracoes", "tema");
const TEMAS_VALIDOS = new Set([
  "campo", "sol", "chuva", "nublado", "noite", "noite-estrelas",
  "natal", "halloween", "pascoa", "ano-novo", "aniversario", "neon"
]);

let pararDeOuvir = null;
let pararDeOuvirDatas = null;
let intervaloAutomatico = null;
let estado = { modoAutomatico: false, tema: "campo" };
let utilizadorActual = null;
let datasImportantes = [];
let ultimoTemaAplicado = "";

export function obterTemaAutomatico(data = new Date(), datas = datasImportantes) {
  const mes = data.getMonth();
  const dia = data.getDate();

  if (mes === 11 && dia >= 1 && dia <= 26) return "natal";
  if ((mes === 11 && dia >= 27) || (mes === 0 && dia <= 7)) return "ano-novo";
  if ((mes === 9 && dia >= 15) || (mes === 10 && dia <= 1)) return "halloween";
  if (ePascoa(mes, dia, data.getFullYear())) return "pascoa";
  if (dia === 11 || datas.some((valor) => correspondeAoDia(valor, data))) return "aniversario";
  return "campo";
}

function correspondeAoDia(valor, data) {
  let dataImportante = valor;
  if (valor && typeof valor.toDate === "function") dataImportante = valor.toDate();
  if (typeof valor === "string") {
    const correspondencia = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (correspondencia) {
      return Number(correspondencia[2]) - 1 === data.getMonth()
        && Number(correspondencia[3]) === data.getDate();
    }
    dataImportante = new Date(valor);
  } else if (valor && typeof valor === "object" && !(valor instanceof Date)) {
    dataImportante = valor.data || valor.dataAniversario || valor.dataImportante;
    if (dataImportante && typeof dataImportante.toDate === "function") dataImportante = dataImportante.toDate();
    if (typeof dataImportante === "string") {
      const correspondencia = dataImportante.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (correspondencia) {
        return Number(correspondencia[2]) - 1 === data.getMonth()
          && Number(correspondencia[3]) === data.getDate();
      }
      dataImportante = new Date(dataImportante);
    }
  }
  return dataImportante instanceof Date
    && !Number.isNaN(dataImportante.getTime())
    && dataImportante.getMonth() === data.getMonth()
    && dataImportante.getDate() === data.getDate();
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
  const actual = Date.UTC(ano, mes, dia);
  const pascoa = Date.UTC(ano, mesPascoa, diaPascoa);
  const diferenca = Math.round((actual - pascoa) / 86400000);
  return diferenca >= -7 && diferenca <= 1;
}

function temaEfectivo() {
  return estado.modoAutomatico ? obterTemaAutomatico() : estado.tema;
}

function aplicarTema() {
  const tema = temaEfectivo();
  document.documentElement.dataset.tema = tema;
  document.documentElement.dataset.modoTema = estado.modoAutomatico ? "automatico" : "manual";
  if (tema !== ultimoTemaAplicado) {
    iniciarEfeitos(tema);
    ultimoTemaAplicado = tema;
  }
  document.dispatchEvent(new CustomEvent("tema:alterado", { detail: obterPreferenciaTema() }));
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
      actualizadoEm: serverTimestamp()
    }, { merge: true });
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
  }, (error) => {
    console.error("Não foi possível sincronizar o tema partilhado.", error);
    document.dispatchEvent(new CustomEvent("tema:erro", { detail: error }));
  });

  if (pararDeOuvirDatas) pararDeOuvirDatas();
  pararDeOuvirDatas = onSnapshot(collection(db, "datasImportantes"), (snapshot) => {
    datasImportantes = snapshot.docs.map((documento) => documento.data());
    if (estado.modoAutomatico) aplicarTema();
  }, (erro) => {
    console.error("Não foi possível carregar as datas importantes para o tema automático.", {
      codigo: erro.code,
      mensagem: erro.message
    }, erro);
  });

  if (intervaloAutomatico !== null) window.clearInterval(intervaloAutomatico);
  intervaloAutomatico = window.setInterval(() => {
    if (estado.modoAutomatico) aplicarTema();
  }, 60 * 60 * 1000);
}
