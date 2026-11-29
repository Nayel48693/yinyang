import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";

export const UID_ELE = "2Y0RmM2bcofafBOa4WuZsDEKnnI2";
export const UID_ELA = "e7PtK9dgKIhYwkrFClAdTRxnypY2";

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

export function perfilPadrao(uid) {
  if (uid === UID_ELE) return { nome: "Ele", cor: "#64845c", papel: "ele" };
  if (uid === UID_ELA) return { nome: "Ela", cor: "#9474a4", papel: "ela" };
  throw new Error("A conta autenticada não pertence ao casal configurado.");
}
