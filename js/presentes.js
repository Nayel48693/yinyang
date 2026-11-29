import { iniciarPaginaProtegida } from "./app-shell.js";
import { uploadImagem, urlImagemCloudinary } from "./cloudinary.js";
import { apelidoParaOutroDe, nomeDe, outroUid, UID_ELE, UID_ELA } from "./casal.js";
import { mostrarToast } from "./toast.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";

const coleccaoPresentes = collection(db, "presentes");
const formulario = document.querySelector("#formulario-presente");
const botaoAbrirFormulario = document.querySelector("#abrir-formulario-presente");
const botaoGuardar = document.querySelector("#guardar-presente");
const botaoCancelar = document.querySelector("#cancelar-presente");
const campoId = document.querySelector("#presente-id");
const campoTitulo = document.querySelector("#presente-titulo");
const campoDescricao = document.querySelector("#presente-descricao");
const campoData = document.querySelector("#presente-data");
const campoDeUid = document.querySelector("#presente-de-uid");
const entradaFicheiros = document.querySelector("#presente-ficheiros");
const fotosFormulario = document.querySelector("#presente-fotos-formulario");
const mensagemPagina = document.querySelector("#presentes-mensagem");
const mensagemFormulario = document.querySelector("#presente-mensagem-formulario");
const carregamento = document.querySelector("#presentes-loading");
const lista = document.querySelector("#presentes-lista");
const lightbox = document.querySelector("#presente-lightbox");
const lightboxImagem = document.querySelector("#presente-lightbox-imagem");
const formatoDataHora = new Intl.DateTimeFormat("pt-PT", { dateStyle: "long" });
const formatosPermitidos = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxFotos = 6;

let utilizadorActual = null;
let uidOutro = null;
let nomeOutro = "o meu amor";
let presentes = [];
let fotosExistentes = [];
let fotosPendentes = [];
let proximaChaveFoto = 0;
let filtroActual = "todos";
let ordemActual = "recentes";
let fotosLightbox = [];
let indiceLightbox = 0;
let estadoSessao = "a-iniciar";
let idPresenteADestacar = "";

function criarElemento(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function normalizarTexto(texto) {
  return String(texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-PT");
}

function mostrarMensagem(texto, erro = false, alvo = mensagemPagina) {
  alvo.textContent = texto;
  alvo.classList.toggle("is-error", erro);
}

function apresentarErro(contexto, erro, texto, alvo = mensagemPagina) {
  const codigo = typeof erro?.code === "string" ? erro.code : "";
  const detalhe = erro?.message || "Sem detalhes fornecidos.";
  console.error(contexto, { codigo: codigo || "erro-local", mensagem: detalhe }, erro);
  mostrarMensagem(`${texto} ${codigo ? `Firebase ${codigo}: ` : ""}${detalhe}`, true, alvo);
}

function dataHojeInput() {
  const hoje = new Date();
  return [
    hoje.getFullYear(),
    String(hoje.getMonth() + 1).padStart(2, "0"),
    String(hoje.getDate()).padStart(2, "0")
  ].join("-");
}

function lerDataValida(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const [ano, mes, dia] = valor.split("-").map(Number);
  if (ano < 1) return null;
  const data = new Date(0);
  data.setHours(0, 0, 0, 0);
  data.setFullYear(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia
    ? data
    : null;
}

function diasEntreDatas(dataA, dataB) {
  const a = new Date(0);
  a.setUTCFullYear(dataA.getFullYear(), dataA.getMonth(), dataA.getDate());
  const b = new Date(0);
  b.setUTCFullYear(dataB.getFullYear(), dataB.getMonth(), dataB.getDate());
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

function textoHaQuantoTempo(dataValor) {
  const data = lerDataValida(dataValor);
  if (!data) return "";
  const dias = diasEntreDatas(new Date(), data);
  if (dias === 0) return "hoje";
  if (dias > 0) return `há ${dias.toLocaleString("pt-PT")} ${dias === 1 ? "dia" : "dias"}`;
  const falta = Math.abs(dias);
  return `daqui a ${falta.toLocaleString("pt-PT")} ${falta === 1 ? "dia" : "dias"}`;
}

function urlCloudinarySegura(valor) {
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" ? url.href : "";
  } catch {
    return "";
  }
}

function normalizarFotos(fotos) {
  if (!Array.isArray(fotos)) return [];
  return fotos.filter((foto) => foto && typeof foto === "object" && urlCloudinarySegura(foto.url))
    .map((foto) => ({
      url: urlCloudinarySegura(foto.url),
      publicId: typeof foto.publicId === "string" ? foto.publicId : "",
      width: Number.isFinite(foto.width) ? foto.width : 0,
      height: Number.isFinite(foto.height) ? foto.height : 0
    }));
}

function textoPessoa(uid) {
  if (uid === utilizadorActual?.uid) return "Eu";
  if (uid === uidOutro) return nomeOutro;
  return "Pessoa";
}

function animarContador(elemento, total) {
  const anterior = Number(elemento.dataset.valor) || 0;
  elemento.dataset.valor = String(total);
  const prefereSemMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefereSemMovimento || anterior === total) {
    elemento.textContent = String(total);
    return;
  }

  const inicio = performance.now();
  const duracao = 420;
  const actualizar = (agora) => {
    const progresso = Math.min(1, (agora - inicio) / duracao);
    const suavizado = 1 - (1 - progresso) ** 3;
    elemento.textContent = String(Math.round(anterior + (total - anterior) * suavizado));
    if (progresso < 1) requestAnimationFrame(actualizar);
  };
  requestAnimationFrame(actualizar);
}

function actualizarResumos() {
  const recebidos = presentes.filter((presente) => presente.paraUid === utilizadorActual?.uid).length;
  const recebidosOutro = presentes.filter((presente) => presente.paraUid === uidOutro).length;
  animarContador(document.querySelector("#resumo-recebidos"), recebidos);
  animarContador(document.querySelector("#resumo-recebidos-outro"), recebidosOutro);
  animarContador(document.querySelector("#resumo-total"), presentes.length);
  document.querySelector("#rotulo-recebidos-outro").textContent = `Presentes que ${nomeOutro} recebeu`;
}

function renderizarFotosFormulario() {
  fotosFormulario.replaceChildren();
  const total = fotosExistentes.length + fotosPendentes.length;
  if (total === 0) {
    fotosFormulario.append(criarElemento("p", "presente-sem-fotos", "Ainda não adicionaste fotografias."));
    return;
  }

  for (const [indice, foto] of fotosExistentes.entries()) {
    const item = criarElemento("article", "presente-foto-edicao");
    const imagemBotao = document.createElement("button");
    imagemBotao.type = "button";
    imagemBotao.className = "presente-miniatura";
    imagemBotao.dataset.action = "open-form-photo";
    imagemBotao.dataset.photoIndex = String(indice);
    imagemBotao.setAttribute("aria-label", `Ampliar fotografia ${indice + 1}`);
    const imagem = document.createElement("img");
    imagem.src = urlImagemCloudinary(foto.url, "w_240,h_180,c_fill,q_auto,f_auto");
    imagem.alt = `Fotografia ${indice + 1} do presente`;
    imagem.loading = "lazy";
    imagemBotao.append(imagem);
    const remover = criarElemento("button", "presente-foto-remover", "×");
    remover.type = "button";
    remover.dataset.action = "remove-existing-photo";
    remover.dataset.photoIndex = String(indice);
    remover.setAttribute("aria-label", `Remover fotografia ${indice + 1}`);
    item.append(imagemBotao, remover, criarElemento("span", "presente-foto-estado", "Já guardada"));
    fotosFormulario.append(item);
  }

  for (const foto of fotosPendentes) {
    const item = criarElemento("article", "presente-foto-edicao");
    item.dataset.pendingKey = String(foto.chave);
    const miniatura = document.createElement("div");
    miniatura.className = "presente-miniatura presente-miniatura-pendente";
    const imagem = document.createElement("img");
    imagem.src = foto.previewUrl;
    imagem.alt = `Pré-visualização: ${foto.file.name}`;
    miniatura.append(imagem);
    const remover = criarElemento("button", "presente-foto-remover", "×");
    remover.type = "button";
    remover.dataset.action = "remove-pending-photo";
    remover.dataset.pendingKey = String(foto.chave);
    remover.setAttribute("aria-label", `Remover ${foto.file.name}`);
    const estado = criarElemento("span", "presente-foto-estado", foto.uploaded ? "Enviada" : foto.status);
    estado.dataset.photoStatus = "";
    estado.title = foto.error || foto.file.name;
    const progresso = document.createElement("progress");
    progresso.max = 100;
    progresso.value = foto.progress;
    progresso.setAttribute("aria-label", `Progresso de ${foto.file.name}`);
    const nome = criarElemento("span", "presente-foto-nome", foto.file.name);
    item.append(miniatura, remover, nome, estado, progresso);
    if (foto.error) {
      const tentar = criarElemento("button", "presente-tentar-upload", "Tentar novamente");
      tentar.type = "button";
      tentar.dataset.action = "retry-upload";
      tentar.dataset.pendingKey = String(foto.chave);
      item.append(tentar, criarElemento("span", "presente-foto-erro", foto.error));
    }
    fotosFormulario.append(item);
  }
}

function limparFotosPendentes() {
  for (const foto of fotosPendentes) URL.revokeObjectURL(foto.previewUrl);
  fotosPendentes = [];
}

function reporFormulario() {
  campoId.value = "";
  campoTitulo.value = "";
  campoDescricao.value = "";
  campoData.value = dataHojeInput();
  if (utilizadorActual) campoDeUid.value = utilizadorActual.uid;
  fotosExistentes = [];
  limparFotosPendentes();
  entradaFicheiros.value = "";
  renderizarFotosFormulario();
  mostrarMensagem("", false, mensagemFormulario);
  document.querySelector("#titulo-formulario-presente").textContent = "Registar um presente";
}

function abrirFormulario(presente = null) {
  reporFormulario();
  if (presente) {
    campoId.value = presente.id;
    campoTitulo.value = typeof presente.titulo === "string" ? presente.titulo : "";
    campoDescricao.value = typeof presente.descricao === "string" ? presente.descricao : "";
    campoData.value = lerDataValida(presente.data) ? presente.data : dataHojeInput();
    campoDeUid.value = presente.deUid === uidOutro ? uidOutro : utilizadorActual?.uid || "";
    fotosExistentes = normalizarFotos(presente.fotos);
    document.querySelector("#titulo-formulario-presente").textContent = "Editar presente";
  }
  renderizarFotosFormulario();
  formulario.hidden = false;
  botaoAbrirFormulario.setAttribute("aria-expanded", "true");
  requestAnimationFrame(() => {
    formulario.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start"
    });
    campoTitulo.focus({ preventScroll: true });
  });
}

function fecharFormulario() {
  if (formulario.classList.contains("is-saving")) return;
  formulario.hidden = true;
  botaoAbrirFormulario.setAttribute("aria-expanded", "false");
  reporFormulario();
}

function actualizarEstadoUpload(foto) {
  const item = Array.from(fotosFormulario.querySelectorAll("[data-pending-key]"))
    .find((elemento) => elemento.dataset.pendingKey === String(foto.chave));
  if (!item) return;
  const estado = item.querySelector("[data-photo-status]");
  const progresso = item.querySelector("progress");
  if (estado) {
    estado.textContent = foto.uploaded ? "Enviada" : foto.error ? "Falhou" : foto.status;
    estado.title = foto.error || foto.file.name;
  }
  if (progresso) progresso.value = foto.progress;
  let botaoTentar = item.querySelector('[data-action="retry-upload"]');
  if (foto.error && !botaoTentar) {
    botaoTentar = criarElemento("button", "presente-tentar-upload", "Tentar novamente");
    botaoTentar.type = "button";
    botaoTentar.dataset.action = "retry-upload";
    botaoTentar.dataset.pendingKey = String(foto.chave);
    item.append(botaoTentar);
  } else if (!foto.error && botaoTentar) {
    botaoTentar.remove();
  }
  if (botaoTentar) botaoTentar.disabled = Boolean(foto.uploading);
  let erro = item.querySelector(".presente-foto-erro");
  if (foto.error && !erro) {
    erro = criarElemento("span", "presente-foto-erro", foto.error);
    item.append(erro);
  } else if (erro) {
    erro.remove();
  }
}

async function carregarFotoPendente(foto) {
  if (foto.uploaded) return true;
  if (foto.uploading) return false;
  foto.uploading = true;
  foto.error = "";
  foto.status = "A preparar…";
  foto.progress = 0;
  actualizarEstadoUpload(foto);
  try {
    foto.uploadedData = await uploadImagem(foto.file, (progresso) => {
      foto.status = `A enviar… ${progresso}%`;
      foto.progress = progresso;
      actualizarEstadoUpload(foto);
    });
    foto.uploaded = true;
    foto.status = "Enviada";
    foto.progress = 100;
    actualizarEstadoUpload(foto);
    return true;
  } catch (erro) {
    const detalhe = erro?.message || "Sem detalhes fornecidos.";
    foto.error = `${erro?.code ? `Firebase ${erro.code}: ` : ""}${detalhe}`;
    foto.status = "Falhou";
    foto.progress = 0;
    actualizarEstadoUpload(foto);
    apresentarErro(`Não foi possível enviar ${foto.file.name}.`, erro, `${foto.file.name}:`, mensagemFormulario);
    return false;
  } finally {
    foto.uploading = false;
    actualizarEstadoUpload(foto);
  }
}

function adicionarFicheiros(files) {
  let recusados = 0;
  for (const file of files) {
    if (!formatosPermitidos.has(file.type) || fotosExistentes.length + fotosPendentes.length >= maxFotos) {
      recusados += 1;
      continue;
    }
    fotosPendentes.push({
      chave: ++proximaChaveFoto,
      file,
      previewUrl: URL.createObjectURL(file),
      status: "Por enviar",
      progress: 0,
      error: "",
      uploaded: false,
      uploadedData: null
    });
  }
  renderizarFotosFormulario();
  if (recusados) {
    const razao = fotosExistentes.length + fotosPendentes.length >= maxFotos
      ? `Só podes guardar até ${maxFotos} fotografias por presente.`
      : "Escolhe imagens JPEG, PNG ou WebP.";
    mostrarMensagem(razao, true, mensagemFormulario);
  } else {
    mostrarMensagem("", false, mensagemFormulario);
  }
}

function dadosFotosParaGuardar() {
  return [
    ...fotosExistentes,
    ...fotosPendentes.filter((foto) => foto.uploaded && foto.uploadedData).map((foto) => foto.uploadedData)
  ].slice(0, maxFotos);
}

function renderizarPresente(presente) {
  const artigo = criarElemento("article", "presente-cartao");
  artigo.dataset.presenteId = presente.id;
  const titulo = criarElemento("h2", "presente-titulo", presente.titulo || "Um presente nosso");
  const direccao = criarElemento("p", "presente-direccao", `De ${textoPessoa(presente.deUid)} → ${textoPessoa(presente.paraUid)}`);
  const data = lerDataValida(presente.data);
  const dataElemento = document.createElement("time");
  dataElemento.className = "presente-data";
  if (data) {
    dataElemento.dateTime = presente.data;
    dataElemento.textContent = formatoDataHora.format(data);
  } else {
    dataElemento.textContent = "Data por confirmar";
  }
  const tempo = criarElemento("span", "presente-ha-quanto-tempo", textoHaQuantoTempo(presente.data));
  const meta = criarElemento("div", "presente-meta");
  meta.append(direccao, dataElemento, tempo);
  artigo.append(titulo, meta);

  if (typeof presente.descricao === "string" && presente.descricao.trim()) {
    artigo.append(criarElemento("p", "presente-descricao", presente.descricao.trim()));
  }

  const fotos = normalizarFotos(presente.fotos);
  if (fotos.length) {
    const grelha = criarElemento("div", "presente-grelha-fotos");
    grelha.setAttribute("aria-label", `${fotos.length} ${fotos.length === 1 ? "fotografia" : "fotografias"} do presente`);
    fotos.forEach((foto, indice) => {
      const abrir = document.createElement("button");
      abrir.type = "button";
      abrir.className = "presente-foto-abrir";
      abrir.dataset.action = "open-photo";
      abrir.dataset.photoIndex = String(indice);
      abrir.setAttribute("aria-label", `Ampliar fotografia ${indice + 1} de ${presente.titulo || "um presente"}`);
      const imagem = document.createElement("img");
      imagem.src = urlImagemCloudinary(foto.url, "w_360,h_280,c_fill,q_auto,f_auto");
      imagem.alt = `${presente.titulo || "Presente"} — fotografia ${indice + 1}`;
      imagem.loading = "lazy";
      abrir.append(imagem);
      grelha.append(abrir);
    });
    artigo.append(grelha);
  }

  if (presente.registadoPorUid === utilizadorActual?.uid) {
    const acoes = criarElemento("div", "presente-acoes-cartao");
    const editar = criarElemento("button", "presente-botao presente-botao-secundario", "Editar");
    editar.type = "button";
    editar.dataset.action = "edit";
    const apagar = criarElemento("button", "presente-botao presente-botao-apagar", "Apagar");
    apagar.type = "button";
    apagar.dataset.action = "delete";
    acoes.append(editar, apagar);
    artigo.append(acoes);
  }
  return artigo;
}

function renderizarLista() {
  const termo = normalizarTexto(new URLSearchParams(window.location.search).get("q") || "");
  const filtrados = presentes.filter((presente) => {
    const passaFiltro = filtroActual === "todos"
      || (filtroActual === "dados" && presente.deUid === utilizadorActual?.uid)
      || (filtroActual === "recebidos" && presente.paraUid === utilizadorActual?.uid);
    const passaPesquisa = !termo || normalizarTexto(`${presente.titulo || ""} ${presente.descricao || ""}`).includes(termo);
    return passaFiltro && passaPesquisa;
  }).sort((a, b) => {
    const comparacao = String(a.data || "").localeCompare(String(b.data || ""));
    return ordemActual === "recentes" ? -comparacao : comparacao;
  });

  lista.replaceChildren();
  if (!filtrados.length) {
    const mensagem = termo
      ? "Não encontrámos presentes com essa pesquisa."
      : presentes.length
        ? "Não há presentes neste filtro. Experimenta ver todos."
        : "Ainda não registámos nenhum presente 💛";
    lista.append(criarElemento("p", "presentes-vazio", mensagem));
    return;
  }
  for (const presente of filtrados) lista.append(renderizarPresente(presente));

  if (idPresenteADestacar) {
    const destino = Array.from(lista.querySelectorAll("[data-presente-id]"))
      .find((elemento) => elemento.dataset.presenteId === idPresenteADestacar);
    if (destino) {
      idPresenteADestacar = "";
      requestAnimationFrame(() => destino.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center"
      }));
    }
  }
}

async function guardarPresente(evento) {
  evento.preventDefault();
  if (!utilizadorActual) {
    mostrarMensagem(estadoSessao === "a-iniciar"
      ? "A sessão ainda está a ser confirmada. Aguarda um momento e tenta novamente."
      : "Não foi possível confirmar a sessão. Inicia sessão novamente antes de guardar.", true, mensagemFormulario);
    return;
  }

  const id = campoId.value;
  const presenteExistente = id ? presentes.find((presente) => presente.id === id) : null;
  if (id && (!presenteExistente || presenteExistente.registadoPorUid !== utilizadorActual.uid)) {
    mostrarMensagem("Só quem registou este presente o pode alterar.", true, mensagemFormulario);
    return;
  }
  const titulo = campoTitulo.value.trim();
  const descricao = campoDescricao.value.trim();
  const data = campoData.value;
  const deUid = campoDeUid.value;
  if (!titulo || !lerDataValida(data)) {
    mostrarMensagem("Escreve um título e escolhe uma data válida para o presente.", true, mensagemFormulario);
    return;
  }
  if (![UID_ELE, UID_ELA].includes(deUid) || !outroUid(deUid)) {
    mostrarMensagem("Escolhe quem deu o presente.", true, mensagemFormulario);
    return;
  }
  if (fotosExistentes.length + fotosPendentes.length > maxFotos) {
    mostrarMensagem(`Remove algumas fotografias. O máximo é ${maxFotos} por presente.`, true, mensagemFormulario);
    return;
  }

  formulario.classList.add("is-saving");
  botaoGuardar.disabled = true;
  botaoCancelar.disabled = true;
  entradaFicheiros.disabled = true;
  botaoGuardar.textContent = "A guardar…";
  mostrarMensagem("A preparar o presente…", false, mensagemFormulario);
  try {
    let falhouUpload = false;
    for (const foto of fotosPendentes) {
      if (!foto.uploaded && !(await carregarFotoPendente(foto))) falhouUpload = true;
    }
    if (falhouUpload) {
      mostrarMensagem("Uma ou mais fotografias falharam. Tenta novamente nas imagens assinaladas; o restante formulário ficou guardado.", true, mensagemFormulario);
      return;
    }

    const fotos = dadosFotosParaGuardar();
    const dados = {
      titulo,
      descricao,
      data,
      deUid,
      paraUid: outroUid(deUid),
      fotos,
      registadoPorUid: utilizadorActual.uid
    };
    if (id) {
      // O preset unsigned não permite apagar ficheiros no Cloudinary; aqui só se actualizam as referências guardadas no Firestore.
      await updateDoc(doc(db, "presentes", id), dados);
      mostrarToast("As alterações ao presente ficaram guardadas ☯");
    } else {
      await addDoc(coleccaoPresentes, { ...dados, criadoEm: serverTimestamp() });
      mostrarToast("O presente ficou guardado no nosso cantinho ☯");
    }
    fecharFormularioAposGuardar();
  } catch (erro) {
    apresentarErro(id ? "Não foi possível actualizar o presente." : "Não foi possível registar o presente.", erro,
      "Não foi possível guardar o presente.", mensagemFormulario);
  } finally {
    formulario.classList.remove("is-saving");
    botaoGuardar.disabled = false;
    botaoCancelar.disabled = false;
    entradaFicheiros.disabled = false;
    botaoGuardar.textContent = "Guardar presente";
  }
}

function fecharFormularioAposGuardar() {
  formulario.classList.remove("is-saving");
  formulario.hidden = true;
  botaoAbrirFormulario.setAttribute("aria-expanded", "false");
  reporFormulario();
}

async function apagarPresente(presente) {
  if (!utilizadorActual || presente.registadoPorUid !== utilizadorActual.uid) {
    mostrarMensagem("Só quem registou este presente o pode apagar.", true);
    return;
  }
  if (!window.confirm(`Apagar «${presente.titulo || "este presente"}»? Esta acção não pode ser desfeita.`)) return;
  try {
    // O upload unsigned não permite apagar o ficheiro no Cloudinary; removemos apenas o documento que contém as referências Firestore.
    await deleteDoc(doc(db, "presentes", presente.id));
    mostrarToast("O presente foi retirado do nosso registo.");
    mostrarMensagem("");
  } catch (erro) {
    apresentarErro("Não foi possível apagar o presente.", erro, "Não foi possível apagar o presente.");
  }
}

function abrirLightbox(fotos, indice, titulo = "Fotografia do presente") {
  fotosLightbox = fotos;
  indiceLightbox = indice;
  actualizarLightbox(titulo);
  lightbox.showModal();
}

function actualizarLightbox(titulo = "Fotografia do presente") {
  const foto = fotosLightbox[indiceLightbox];
  if (!foto) return;
  lightboxImagem.src = foto.local
    ? foto.url
    : urlImagemCloudinary(foto.url, "q_auto,f_auto");
  lightboxImagem.alt = `${titulo} — fotografia ${indiceLightbox + 1}`;
  document.querySelector("#presente-lightbox-contador").textContent = `${indiceLightbox + 1} / ${fotosLightbox.length}`;
  document.querySelector("#presente-anterior-foto").hidden = fotosLightbox.length < 2;
  document.querySelector("#presente-proxima-foto").hidden = fotosLightbox.length < 2;
}

function moverLightbox(direccao) {
  if (fotosLightbox.length < 2) return;
  indiceLightbox = (indiceLightbox + direccao + fotosLightbox.length) % fotosLightbox.length;
  actualizarLightbox();
}

function ligarEventos() {
  botaoAbrirFormulario.addEventListener("click", () => {
    if (formulario.hidden) abrirFormulario();
    else fecharFormulario();
  });
  botaoCancelar.addEventListener("click", fecharFormulario);
  formulario.addEventListener("submit", guardarPresente);
  entradaFicheiros.addEventListener("change", () => {
    adicionarFicheiros(Array.from(entradaFicheiros.files || []));
    entradaFicheiros.value = "";
  });

  document.querySelectorAll(".presente-filtro").forEach((botao) => {
    botao.addEventListener("click", () => {
      filtroActual = botao.dataset.filtro;
      document.querySelectorAll(".presente-filtro").forEach((outro) => {
        const activo = outro === botao;
        outro.classList.toggle("is-active", activo);
        outro.setAttribute("aria-pressed", String(activo));
      });
      renderizarLista();
    });
  });
  document.querySelector("#ordenacao-presentes").addEventListener("change", (evento) => {
    ordemActual = evento.target.value;
    renderizarLista();
  });

  fotosFormulario.addEventListener("click", (evento) => {
    const botao = evento.target.closest("button[data-action]");
    if (!botao) return;
    const indice = Number(botao.dataset.photoIndex);
    if (botao.dataset.action === "remove-existing-photo") {
      fotosExistentes.splice(indice, 1);
      renderizarFotosFormulario();
    } else if (botao.dataset.action === "open-form-photo") {
      abrirLightbox(fotosExistentes.map((foto) => ({ url: foto.url })), indice, "Fotografia do presente");
    } else if (botao.dataset.action === "remove-pending-photo") {
      const pendente = fotosPendentes.find((foto) => String(foto.chave) === botao.dataset.pendingKey);
      if (pendente) URL.revokeObjectURL(pendente.previewUrl);
      fotosPendentes = fotosPendentes.filter((foto) => String(foto.chave) !== botao.dataset.pendingKey);
      renderizarFotosFormulario();
    } else if (botao.dataset.action === "retry-upload") {
      const pendente = fotosPendentes.find((foto) => String(foto.chave) === botao.dataset.pendingKey);
      if (pendente) void carregarFotoPendente(pendente);
    }
  });

  lista.addEventListener("click", (evento) => {
    const botao = evento.target.closest("button[data-action]");
    if (!botao) return;
    const cartao = botao.closest("[data-presente-id]");
    const presente = presentes.find((item) => item.id === cartao?.dataset.presenteId);
    if (!presente) return;
    if (botao.dataset.action === "edit") {
      if (presente.registadoPorUid === utilizadorActual?.uid) abrirFormulario(presente);
    } else if (botao.dataset.action === "delete") {
      void apagarPresente(presente);
    } else if (botao.dataset.action === "open-photo") {
      const fotos = normalizarFotos(presente.fotos).map((foto) => ({ url: foto.url }));
      abrirLightbox(fotos, Number(botao.dataset.photoIndex), presente.titulo || "Fotografia do presente");
    }
  });

  document.querySelector("#fechar-presente-lightbox").addEventListener("click", () => lightbox.close());
  document.querySelector("#presente-anterior-foto").addEventListener("click", () => moverLightbox(-1));
  document.querySelector("#presente-proxima-foto").addEventListener("click", () => moverLightbox(1));
  lightbox.addEventListener("click", (evento) => {
    if (evento.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener("keydown", (evento) => {
    if (evento.key === "ArrowLeft") moverLightbox(-1);
    if (evento.key === "ArrowRight") moverLightbox(1);
  });
  lightbox.addEventListener("close", () => {
    lightboxImagem.removeAttribute("src");
    lightboxImagem.alt = "";
    fotosLightbox = [];
  });
}

async function iniciarPagina() {
  try {
    utilizadorActual = await iniciarPaginaProtegida();
    if (!utilizadorActual) {
      estadoSessao = "falhou";
      carregamento.hidden = true;
      mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão para ver e registar presentes.", true);
      return;
    }
    estadoSessao = "pronta";
    uidOutro = outroUid(utilizadorActual.uid);
    if (!uidOutro) {
      carregamento.hidden = true;
      mostrarMensagem("A conta autenticada não pertence ao casal configurado.", true);
      return;
    }

    try {
      nomeOutro = await apelidoParaOutroDe(utilizadorActual.uid);
      if (!nomeOutro) nomeOutro = await nomeDe(uidOutro);
    } catch (erro) {
      apresentarErro("Não foi possível carregar o apelido do outro.", erro, "Não foi possível carregar o nome do outro.");
      nomeOutro = await nomeDe(uidOutro);
    }
    campoDeUid.replaceChildren();
    const opcaoEu = new Option("Eu", utilizadorActual.uid);
    const opcaoOutro = new Option(nomeOutro, uidOutro);
    campoDeUid.append(opcaoEu, opcaoOutro);
    actualizarResumos();

    onSnapshot(coleccaoPresentes, (snapshot) => {
      presentes = snapshot.docs.map((documento) => ({ id: documento.id, ...documento.data() }));
      carregamento.hidden = true;
      actualizarResumos();
      renderizarLista();
      mostrarMensagem("");
    }, (erro) => {
      carregamento.hidden = true;
      apresentarErro("Não foi possível carregar os presentes.", erro, "Não foi possível carregar os presentes.");
    });
  } catch (erro) {
    estadoSessao = "falhou";
    carregamento.hidden = true;
    apresentarErro("Falha ao iniciar a página de Presentes.", erro, "Não foi possível validar a sessão ou carregar a página.");
  }
}

idPresenteADestacar = new URLSearchParams(window.location.search).get("presente") || "";
ligarEventos();
iniciarPagina();
