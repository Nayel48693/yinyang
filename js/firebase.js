import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig } from "../firebase-config.js";

const configPlaceholder = Object.values(firebaseConfig).some((value) =>
  String(value).startsWith("COLOQUE_") || String(value).includes("o-seu-projeto")
);

if (configPlaceholder) {
  throw new Error("Configure o ficheiro firebase-config.js na raiz do projecto antes de iniciar a aplicação.");
}

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
