import { doc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";

export const UID_ELE = "2Y0RmM2bcofafBOa4WuZsDEKnnI2";
export const UID_ELA = "e7PtK9dgKIhYwkrFClAdTRxnypY2";
const apelidosPorUid = new Map();
const nomesFallbackPorUid = new Map();

function nomeFallbackPara(uid) {
  if (!nomesFallbackPorUid.has(uid)) nomesFallbackPorUid.set(uid, nomeDe(uid));
  return nomesFallbackPorUid.get(uid);
}

export function outroUid(uid) {
  if (uid === UID_ELE) return UID_ELA;
  if (uid === UID_ELA) return UID_ELE;
  return null;
}

export async function nomeDe(uid) {
  const nomeAlternativo = uid === UID_ELE ? "Ele" : uid === UID_ELA ? "Ela" : "Pessoa";
  if (uid !== UID_ELE && uid !== UID_ELA) return nomeAlternativo;

  try {
    const perfil = await getDoc(doc(db, "users", uid));
    return perfil.exists() && typeof perfil.data().nome === "string" && perfil.data().nome.trim()
      ? perfil.data().nome.trim()
      : nomeAlternativo;
  } catch (error) {
    console.error(`Não foi possível carregar o nome associado a ${uid}.`, error);
    return nomeAlternativo;
  }
}

export async function apelidoParaOutroDe(uid) {
  const destinoUid = outroUid(uid);
  if (!destinoUid) return nomeDe(null);

  try {
    const perfil = await getDoc(doc(db, "users", uid));
    const apelido = perfil.exists() && typeof perfil.data().apelidoParaOutro === "string"
      ? perfil.data().apelidoParaOutro.trim()
      : "";
    return apelido || nomeDe(destinoUid);
  } catch (error) {
    console.error(`Não foi possível carregar o apelido associado a ${uid}.`, error);
    return nomeDe(destinoUid);
  }
}

export async function nomeParaMostrar(autorUid, meuUid) {
  if (autorUid === meuUid) return "Eu";
  const destinoUid = outroUid(meuUid);
  if (!destinoUid) return nomeDe(null);

  let apelido = apelidosPorUid.get(meuUid);
  if (apelido === undefined) {
    try {
      const perfil = await getDoc(doc(db, "users", meuUid));
      apelido = perfil.exists() && typeof perfil.data().apelidoParaOutro === "string"
        ? perfil.data().apelidoParaOutro.trim()
        : "";
      apelidosPorUid.set(meuUid, apelido);
    } catch (error) {
      console.error("Não foi possível carregar o apelido para apresentar no chat.", {
        codigo: error?.code || "erro-local",
        mensagem: error?.message || "Sem detalhes fornecidos."
      }, error);
    }
  }
  return apelido || nomeFallbackPara(destinoUid);
}

export function observarNomeParaMostrar(meuUid, onChange, onError) {
  return onSnapshot(doc(db, "users", meuUid), (snapshot) => {
    const perfil = snapshot.exists() ? snapshot.data() : {};
    apelidosPorUid.set(
      meuUid,
      typeof perfil.apelidoParaOutro === "string" ? perfil.apelidoParaOutro.trim() : ""
    );
    onChange?.(apelidosPorUid.get(meuUid));
  }, onError);
}

export function perfilPadrao(uid) {
  if (uid === UID_ELE) return { nome: "Ele", cor: "#64845c", papel: "ele" };
  if (uid === UID_ELA) return { nome: "Ela", cor: "#9474a4", papel: "ela" };
  throw new Error("A conta autenticada não pertence ao casal configurado.");
}
