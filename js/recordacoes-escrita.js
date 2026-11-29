import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";

const coleccaoRecordacoes = collection(db, "recordacoes");

export async function guardarRecordacao(id, campos, uid) {
  const referencia = id ? doc(db, "recordacoes", id) : doc(coleccaoRecordacoes);
  const lote = writeBatch(db);

  if (campos.usoInicio) {
    const anteriores = await getDocs(query(coleccaoRecordacoes, where("usoInicio", "==", campos.usoInicio)));
    anteriores.docs
      .filter((documento) => documento.id !== id)
      .forEach((documento) => lote.update(documento.ref, { usoInicio: "" }));
  }

  if (id) {
    lote.update(referencia, campos);
  } else {
    lote.set(referencia, {
      ...campos,
      criadoPor: uid,
      criadoEm: serverTimestamp()
    });
  }
  await lote.commit();
}
