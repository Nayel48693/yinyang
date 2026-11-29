import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { auth } from "./firebase.js";

export function observarSessao(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function iniciarSessao(email, palavraPasse) {
  return signInWithEmailAndPassword(auth, email, palavraPasse);
}

export async function terminarSessao() {
  return signOut(auth);
}

export function paginaAtual() {
  return window.location.pathname.split("/").pop() || "index.html";
}

export function exigirSessao() {
  return new Promise((resolve) => {
    observarSessao((utilizador) => {
      if (!utilizador) {
        const destino = `${paginaAtual()}${window.location.search}`;
        window.location.replace(`./login.html?continuar=${encodeURIComponent(destino)}`);
        resolve(null);
        return;
      }
      resolve(utilizador);
    });
  });
}

export function mensagemErroAuth(error) {
  const mensagens = {
    "auth/invalid-email": "O endereço de e-mail não é válido.",
    "auth/invalid-credential": "O e-mail ou a palavra-passe estão incorrectos.",
    "auth/user-disabled": "Esta conta está desactivada.",
    "auth/too-many-requests": "Demasiadas tentativas. Tenta novamente mais tarde.",
    "auth/network-request-failed": "Não foi possível ligar. Verifica a tua ligação à internet."
  };
  return mensagens[error?.code] || "Não foi possível iniciar sessão. Tenta novamente.";
}
