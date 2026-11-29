import { iniciarPaginaProtegida } from "./app-shell.js";
import { uploadImagem, urlImagemCloudinary } from "./cloudinary.js";
import { mostrarToast } from "./toast.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";

const entradaFicheiros = document.querySelector("#gallery-files");
const contadorFicheiros = document.querySelector("#gallery-file-count");
const listaEnvios = document.querySelector("#gallery-upload-list");
const grelha = document.querySelector("#gallery-grid");
const totalFotos = document.querySelector("#gallery-total");
const mensagem = document.querySelector("#gallery-message");
const lightbox = document.querySelector("#gallery-lightbox");
const lightboxImagem = document.querySelector("#gallery-lightbox-image");
const coleccaoFotos = collection(db, "fotos");
const documentoMarcos = doc(db, "configuracoes", "galeria");
let utilizadorActual = null;
let estadoSessao = "a-iniciar";

function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[caracter]);
}

function dataLocalISO() {
  const agora = new Date();
  const diferencaFuso = agora.getTimezoneOffset() * 60000;
  return new Date(agora.getTime() - diferencaFuso).toISOString().slice(0, 10);
}

function dataInput(valor) {
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}/.test(valor)) return valor.slice(0, 10);
  if (valor && typeof valor.toDate === "function") return dataInput(valor.toDate().toISOString());
  return "";
}

function mostrarMensagem(texto, erro = false) {
  mensagem.textContent = texto;
  mensagem.classList.toggle("is-error", erro);
}

function mostrarErroTecnico(contexto, erro, texto) {
  const codigo = typeof erro?.code === "string" ? erro.code : "";
  const mensagemOriginal = erro?.message || "Sem detalhes fornecidos.";
  console.error(contexto, {
    codigo: codigo || "erro-local",
    mensagem: mensagemOriginal
  }, erro);
  const detalhe = codigo ? `Firebase ${codigo}: ${mensagemOriginal}` : mensagemOriginal;
  mostrarMensagem(`${texto} ${detalhe}`, true);
}

function mensagemSessaoIndisponivel() {
  return estadoSessao === "a-iniciar"
    ? "A sessão ainda está a ser confirmada. Aguarda um momento e tenta novamente."
    : "Não foi possível confirmar a sessão. Inicia sessão novamente antes de alterar a galeria.";
}

function actualizarBarra(item, progresso, estado) {
  item.querySelector("progress").value = progresso;
  item.querySelector(".gallery-upload-status").textContent = estado;
}

function criarLinhaEnvio(file) {
  const item = document.createElement("div");
  item.className = "gallery-upload-item";
  item.innerHTML = `
    <span class="gallery-upload-name">${escaparHtml(file.name)}</span>
    <span class="gallery-upload-status">A preparar imagem…</span>
    <progress max="100" value="0" aria-label="Progresso de ${escaparHtml(file.name)}"></progress>`;
  listaEnvios.prepend(item);
  return item;
}

async function enviarFotografias(files) {
  for (const file of files) {
    const item = criarLinhaEnvio(file);
    try {
      const imagem = await uploadImagem(file, (progresso) => {
        actualizarBarra(item, progresso, `A enviar… ${progresso}%`);
      });

      actualizarBarra(item, 100, "A guardar no álbum…");
      await addDoc(coleccaoFotos, {
        url: imagem.url,
        publicId: imagem.publicId,
        titulo: "",
        data: dataLocalISO(),
        autorUid: utilizadorActual.uid,
        criadoEm: serverTimestamp()
      });
      actualizarBarra(item, 100, "Adicionada à galeria");
    } catch (error) {
      actualizarBarra(item, 0, "Falhou");
      mostrarErroTecnico(`Não foi possível adicionar ${file.name} à galeria.`, error, `${file.name}:`);
    }
  }
}

function renderizarFotografias(snapshot) {
  const fotografias = snapshot.docs
    .map((fotografia) => ({ id: fotografia.id, ...fotografia.data() }))
    .sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")));

  totalFotos.textContent = `${fotografias.length} ${fotografias.length === 1 ? "fotografia" : "fotografias"}`;
  if (fotografias.length === 0) {
    grelha.innerHTML = '<p class="gallery-empty">Ainda não guardámos fotografias. Escolhe algumas acima para começar o álbum.</p>';
    return;
  }

  grelha.innerHTML = fotografias.map((foto) => {
    const titulo = foto.titulo || "";
    const alternativa = titulo || "Fotografia do nosso álbum";
    const miniatura = urlImagemCloudinary(foto.url, "w_400,h_400,c_fill,q_auto,f_auto");
    const originalOptimizada = urlImagemCloudinary(foto.url, "q_auto,f_auto");
    return `
      <article class="gallery-card" data-photo-card="${escaparHtml(foto.id)}">
        <button class="gallery-photo-open" type="button" data-action="open" data-full-src="${escaparHtml(originalOptimizada)}" aria-label="Ver fotografia: ${escaparHtml(alternativa)}">
          <img src="${escaparHtml(miniatura)}" alt="${escaparHtml(alternativa)}" loading="lazy">
        </button>
        <form class="gallery-card-body" data-photo-form="${escaparHtml(foto.id)}">
          <div class="gallery-card-fields">
            <label class="sr-only" for="title-${escaparHtml(foto.id)}">Título da fotografia</label>
            <input id="title-${escaparHtml(foto.id)}" name="titulo" type="text" maxlength="120" placeholder="Adicionar um título…" value="${escaparHtml(titulo)}">
            <label class="sr-only" for="date-${escaparHtml(foto.id)}">Data da fotografia</label>
            <input id="date-${escaparHtml(foto.id)}" name="data" type="date" value="${escaparHtml(dataInput(foto.data))}" required>
          </div>
          <div class="gallery-card-actions">
            <button type="submit">Guardar</button>
            <button class="gallery-delete" type="button" data-action="delete" data-photo-id="${escaparHtml(foto.id)}">Apagar</button>
          </div>
        </form>
      </article>`;
  }).join("");
}

async function verificarMarcoFotografias(total) {
  if (total === 0 || total % 10 !== 0) return;

  const mostrar = await runTransaction(db, async (transaccion) => {
    const marcoActual = await transaccion.get(documentoMarcos);
    const ultimoMarco = marcoActual.exists() ? Number(marcoActual.data().ultimoMarcoFotos) || 0 : 0;
    if (ultimoMarco >= total) return false;
    transaccion.set(documentoMarcos, {
      ultimoMarcoFotos: total,
      actualizadoEm: serverTimestamp()
    }, { merge: true });
    return true;
  });

  if (mostrar) mostrarToast(`Já temos ${total} fotos!`);
}

async function guardarMetadados(evento) {
  evento.preventDefault();
  if (!utilizadorActual) {
    mostrarMensagem(mensagemSessaoIndisponivel(), true);
    return;
  }
  const formulario = evento.target.closest("[data-photo-form]");
  if (!formulario) return;

  const fotoId = formulario.dataset.photoForm;
  const dados = new FormData(formulario);
  try {
    await updateDoc(doc(db, "fotos", fotoId), {
      titulo: String(dados.get("titulo") || "").trim(),
      data: String(dados.get("data"))
    });
    mostrarMensagem("Os dados da fotografia foram guardados.");
  } catch (error) {
    mostrarErroTecnico(
      "Não foi possível actualizar os dados da fotografia.",
      error,
      "Não foi possível guardar as alterações."
    );
  }
}

async function apagarFotografia(botao) {
  if (!utilizadorActual) {
    mostrarMensagem(mensagemSessaoIndisponivel(), true);
    return;
  }
  const fotoId = botao.dataset.photoId;
  if (!window.confirm("Queres apagar esta fotografia da galeria?")) return;

  try {
    // O upload unsigned não permite apagar o ficheiro no Cloudinary; removemos apenas o documento Firestore.
    await deleteDoc(doc(db, "fotos", fotoId));
    mostrarMensagem("A fotografia foi removida da galeria.");
  } catch (error) {
    mostrarErroTecnico(
      "Não foi possível remover a fotografia da galeria.",
      error,
      "Não foi possível apagar a fotografia."
    );
  }
}

function registarEventosGaleria() {
  entradaFicheiros.addEventListener("change", async () => {
    const files = Array.from(entradaFicheiros.files || []);
    mostrarMensagem("");
    contadorFicheiros.textContent = files.length
      ? `${files.length} ${files.length === 1 ? "fotografia seleccionada" : "fotografias seleccionadas"}`
      : "Ainda não escolheste fotografias.";
    if (!files.length) return;
    if (!utilizadorActual) {
      mostrarMensagem(mensagemSessaoIndisponivel(), true);
      entradaFicheiros.value = "";
      return;
    }
    await enviarFotografias(files);
    entradaFicheiros.value = "";
  });

  grelha.addEventListener("submit", guardarMetadados);
  grelha.addEventListener("click", async (evento) => {
    const botao = evento.target.closest("button[data-action]");
    if (!botao) return;

    if (botao.dataset.action === "delete") {
      await apagarFotografia(botao);
    } else if (botao.dataset.action === "open") {
      lightboxImagem.src = botao.dataset.fullSrc;
      lightboxImagem.alt = botao.getAttribute("aria-label") || "Fotografia ampliada";
      lightbox.showModal();
    }
  });

  document.querySelector("#gallery-lightbox-close").addEventListener("click", () => lightbox.close());
  lightbox.addEventListener("click", (evento) => {
    if (evento.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener("close", () => {
    lightboxImagem.removeAttribute("src");
    lightboxImagem.alt = "";
  });
}

async function iniciarGaleria() {
  try {
    utilizadorActual = await iniciarPaginaProtegida();
    if (!utilizadorActual) {
      estadoSessao = "falhou";
      mostrarMensagem(mensagemSessaoIndisponivel(), true);
      return;
    }
    estadoSessao = "pronta";

    try {
      onSnapshot(coleccaoFotos, (snapshot) => {
        renderizarFotografias(snapshot);
        verificarMarcoFotografias(snapshot.size).catch((error) => {
          mostrarErroTecnico(
            "Não foi possível guardar o marco de fotografias.",
            error,
            "Não foi possível verificar o marco das dez fotografias."
          );
        });
      }, (error) => {
        mostrarErroTecnico(
          "Não foi possível carregar a galeria.",
          error,
          "Não foi possível carregar as fotografias."
        );
      });
    } catch (error) {
      mostrarErroTecnico(
        "Não foi possível iniciar a leitura da galeria.",
        error,
        "Não foi possível ligar a galeria ao Firestore."
      );
    }
  } catch (error) {
    estadoSessao = "falhou";
    mostrarErroTecnico(
      "Falha ao iniciar a página protegida da galeria.",
      error,
      "Não foi possível validar a sessão ou preparar a navegação."
    );
  }
}

registarEventosGaleria();
iniciarGaleria();
