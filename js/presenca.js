import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";

const LIMITE_ONLINE_MS = 90_000;
const LIMITE_ESCRITA_MS = 5_000;
let uidPresencaActiva = null;

function dataDoTimestamp(valor) {
  if (valor && typeof valor.toDate === "function") return valor.toDate();
  return valor instanceof Date ? valor : null;
}

function reportarErro(erro, onError, contexto) {
  console.error(contexto, {
    codigo: erro?.code || "erro-local",
    mensagem: erro?.message || "Sem detalhes fornecidos."
  }, erro);
  onError?.(erro);
}

async function escreverPresenca(uid, online, limparEscrita, onError) {
  const dados = {
    online,
    ultimaVez: serverTimestamp()
  };
  if (limparEscrita) dados.aEscrever = null;
  try {
    await setDoc(doc(db, "presenca", uid), dados, { merge: true });
  } catch (erro) {
    reportarErro(erro, onError, "Não foi possível atualizar a presença.");
  }
}

export function iniciarPresenca(uid, onError) {
  if (!uid || uidPresencaActiva === uid) return;
  uidPresencaActiva = uid;

  const sincronizarVisibilidade = () => {
    const visivel = document.visibilityState === "visible";
    void escreverPresenca(uid, visivel, !visivel, onError);
  };

  document.addEventListener("visibilitychange", sincronizarVisibilidade);
  window.addEventListener("pagehide", () => void escreverPresenca(uid, false, true, onError));
  window.addEventListener("beforeunload", () => void escreverPresenca(uid, false, true, onError));
  sincronizarVisibilidade();
  window.setInterval(() => {
    if (document.visibilityState === "visible") void escreverPresenca(uid, true, false, onError);
  }, 45_000);
}

export async function definirAEscrever(uid, activo) {
  try {
    await setDoc(doc(db, "presenca", uid), {
      aEscrever: activo ? serverTimestamp() : null
    }, { merge: true });
  } catch (erro) {
    reportarErro(erro, null, "Não foi possível atualizar o estado de escrita.");
    throw erro;
  }
}

export function observarPresencaOutro(uid, onChange, onError) {
  const estado = {
    mostrarPresenca: true,
    presencia: null
  };

  const notificar = () => {
    if (!estado.mostrarPresenca) {
      onChange({ oculta: true, online: false, ultimaVez: null, aEscrever: null });
      return;
    }

    const ultimaVez = dataDoTimestamp(estado.presencia?.ultimaVez);
    const aEscrever = dataDoTimestamp(estado.presencia?.aEscrever);
    const agora = Date.now();
    const online = estado.presencia?.online === true
      && ultimaVez instanceof Date
      && agora - ultimaVez.getTime() < LIMITE_ONLINE_MS;
    const aEscreverRecente = online
      && aEscrever instanceof Date
      && agora - aEscrever.getTime() < LIMITE_ESCRITA_MS;
    onChange({
      oculta: false,
      online,
      ultimaVez,
      aEscrever: aEscreverRecente ? aEscrever : null
    });
  };

  const unsubscribePerfil = onSnapshot(doc(db, "users", uid), (snapshot) => {
    estado.mostrarPresenca = !snapshot.exists() || snapshot.data().mostrarPresenca !== false;
    notificar();
  }, (erro) => {
    reportarErro(erro, onError, "Não foi possível ler a preferência de presença.");
  });
  const unsubscribePresenca = onSnapshot(doc(db, "presenca", uid), (snapshot) => {
    estado.presencia = snapshot.exists() ? snapshot.data() : null;
    notificar();
  }, (erro) => {
    reportarErro(erro, onError, "Não foi possível ler a presença.");
  });
  const interval = window.setInterval(notificar, 1_000);

  return () => {
    unsubscribePerfil();
    unsubscribePresenca();
    window.clearInterval(interval);
  };
}

export function textoUltimaVez(data, agora = new Date()) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) return "Esteve online há algum tempo";
  const minutos = Math.max(0, Math.floor((agora.getTime() - data.getTime()) / 60_000));
  if (minutos < 60) return `Esteve online há ${minutos < 1 ? "menos de 1" : minutos} min`;

  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  const mesmaData = data.getFullYear() === agora.getFullYear()
    && data.getMonth() === agora.getMonth()
    && data.getDate() === agora.getDate();
  const dataOntem = data.getFullYear() === ontem.getFullYear()
    && data.getMonth() === ontem.getMonth()
    && data.getDate() === ontem.getDate();
  const hora = new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", minute: "2-digit" }).format(data);
  if (dataOntem) return `Esteve online ontem às ${hora}`;
  if (mesmaData) return `Esteve online hoje às ${hora}`;

  const dataFormatada = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long" }).format(data);
  return `Esteve online a ${dataFormatada} às ${hora}`;
}

export function textoEstadoActualizado(data, agora = new Date()) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) return "sem atualização";
  const minutos = Math.max(0, Math.floor((agora.getTime() - data.getTime()) / 60_000));
  if (minutos < 1) return "atualizado agora";
  if (minutos < 60) return `atualizado há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `atualizado há ${horas} h`;
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  const dataOntem = data.getFullYear() === ontem.getFullYear()
    && data.getMonth() === ontem.getMonth()
    && data.getDate() === ontem.getDate();
  if (dataOntem) {
    const hora = new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", minute: "2-digit" }).format(data);
    return `atualizado ontem às ${hora}`;
  }
  return `atualizado há ${Math.floor(horas / 24)} dias`;
}
