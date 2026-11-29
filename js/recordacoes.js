import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { db } from "./firebase.js";
import { uploadImagem, urlImagemCloudinary } from "./cloudinary.js";
import { contarTempoDesde, dataParaCampo, lerDataLocal, proximaOcorrencia, textoTempoAnosMesesDias } from "./recordacoes-datas.js";
import { guardarRecordacao as guardarRecordacaoFirestore } from "./recordacoes-escrita.js";
import { mostrarToast } from "./toast.js";

const coleccaoRecordacoes = collection(db, "recordacoes");
const coleccaoPresentes = collection(db, "presentes");
const listaRecordacoes = document.querySelector("#lista-recordacoes");
const formulario = document.querySelector("#form-recordacao");
const botaoIniciais = document.querySelector("#criar-iniciais");
const botaoMostrarFormulario = document.querySelector("#mostrar-formulario");
const campoFiltro = document.querySelector("#filtro-recordacoes");
const mensagemPagina = document.querySelector("#mensagem-recordacoes");
const mensagemFormulario = document.querySelector("#mensagem-formulario");
const progressoImagem = document.querySelector("#progresso-imagem");
const formatoData = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric" });
const estilosPermitidos = new Set(["campo-flores", "primeiro-date", "pedido", "encontro", "noite", "simples"]);
const repeticoesPermitidas = new Set(["nenhuma", "mensal", "anual"]);
const usosInicioPermitidos = new Set(["", "namoro", "conhecemos"]);
const recordacoesIniciais = [
  { id: "27-de-maio", titulo: "Um dia especial", data: "2026-05-27", estilo: "campo-flores", descricao: "" },
  { id: "primeiro-date", titulo: "O nosso primeiro date", data: "2026-07-20", estilo: "primeiro-date", descricao: "" },
  { id: "pedido-de-namoro", titulo: "O pedido de namoro", data: "2026-09-11", estilo: "pedido", descricao: "" },
  { id: "um-dia-so-nosso", titulo: "Um dia só nosso", data: "2026-11-13", estilo: "noite", descricao: "" },
  {
    id: "encontro-inesperado",
    titulo: "O encontro inesperado",
    data: "2026-11-24",
    estilo: "encontro",
    descricao: "O dia em que ela foi numa visita de estudo perto do meu trabalho e nos encontrámos sem planear."
  }
];
let utilizadorActual = null;
let recordacoesActuales = [];
let presentesParaPesquisa = [];
let estadoSessao = "a-iniciar";

function normalizarTexto(texto) {
  return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-PT");
}

function criarElemento(tag, classe, texto) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function mostrarMensagem(texto, erro = false, alvo = mensagemPagina) {
  alvo.textContent = texto;
  alvo.classList.toggle("mensagem-erro", erro);
}

function mensagemErroGravacao(erro) {
  const codigo = typeof erro?.code === "string" ? erro.code : "";
  const mensagemOriginal = erro?.message || "Sem detalhes fornecidos.";
  const permissaoNegada = codigo === "permission-denied" || codigo.endsWith("/permission-denied");
  const explicacao = permissaoNegada
    ? "As regras do Firestore não permitem guardar; verifica os UIDs autorizados e publica as regras actualizadas."
    : "Não foi possível guardar a recordação.";
  return codigo
    ? `${explicacao} (Firebase ${codigo}: ${mensagemOriginal})`
    : `${explicacao} (${mensagemOriginal})`;
}

function registarErroGravacao(contexto, erro) {
  console.error(contexto, {
    codigo: erro?.code || "erro-local",
    mensagem: erro?.message || "Sem detalhes fornecidos."
  }, erro);
}

function mostrarErroTecnico(contexto, erro, texto) {
  registarErroGravacao(contexto, erro);
  const codigo = typeof erro?.code === "string" ? erro.code : "";
  const detalhe = codigo
    ? `Firebase ${codigo}: ${erro.message || "Sem detalhes fornecidos."}`
    : erro?.message || "Erro sem detalhes fornecidos.";
  mostrarMensagem(`${texto} ${detalhe}`, true);
}

function dataHojeInput() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, "0");
  const dia = String(hoje.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function urlCloudinarySegura(valor) {
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" ? url.href : "";
  } catch {
    return "";
  }
}

function mostrarFormulario(registo = null) {
  formulario.hidden = false;
  botaoMostrarFormulario.setAttribute("aria-expanded", "true");
  document.querySelector("#titulo-formulario").textContent = registo ? "Editar recordação" : "Nova recordação";
  document.querySelector("#recordacao-id").value = registo?.id || "";
  document.querySelector("#recordacao-titulo").value = registo?.titulo || "";
  document.querySelector("#recordacao-data").value = registo ? (registo.data || "") : dataHojeInput();
  document.querySelector("#recordacao-repeticao").value = repeticoesPermitidas.has(registo?.repeticao) ? registo.repeticao : "anual";
  document.querySelector("#recordacao-uso-inicio").value = usosInicioPermitidos.has(registo?.usoInicio) ? registo.usoInicio : "";
  document.querySelector("#recordacao-mostrar-numero").checked = registo?.mostrarNumero === true;
  document.querySelector("#recordacao-estilo").value = estilosPermitidos.has(registo?.estilo) ? registo.estilo : "campo-flores";
  document.querySelector("#recordacao-descricao").value = registo?.descricao || "";
  document.querySelector("#recordacao-imagem").value = "";
  mensagemFormulario.textContent = "";
  requestAnimationFrame(() => {
    formulario.scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelector("#recordacao-titulo").focus({ preventScroll: true });
  });
}

function esconderFormulario() {
  formulario.reset();
  formulario.hidden = true;
  botaoMostrarFormulario.setAttribute("aria-expanded", "false");
  progressoImagem.hidden = true;
  progressoImagem.value = 0;
}

function criarCartao(recordacao) {
  const artigo = criarElemento("article", "cartao-recordacao");
  artigo.dataset.recordacaoId = recordacao.id;
  artigo.dataset.estiloRecordacao = estilosPermitidos.has(recordacao.estilo) ? recordacao.estilo : "campo-flores";

  const cabecalho = criarElemento("div", "cartao-recordacao-cabecalho");
  cabecalho.append(criarElemento("span", "yin-bullet", "☯"));
  const titulo = criarElemento("h3", "cartao-recordacao-titulo", recordacao.titulo || "Uma recordação nossa");
  cabecalho.append(titulo);
  artigo.append(cabecalho);

  const data = lerDataLocal(recordacao.data);
  const dataElemento = criarElemento("time", "cartao-recordacao-data", data ? formatoData.format(data) : "Data por confirmar");
  if (data) dataElemento.dateTime = recordacao.data;
  artigo.append(dataElemento);

  const dias = criarElemento("p", "cartao-recordacao-dias");
  const tempoOriginal = criarElemento("p", "cartao-recordacao-tempo-original");
  tempoOriginal.hidden = true;
  const proxima = criarElemento("div", "cartao-recordacao-proxima");
  proxima.hidden = true;
  const etiquetaProxima = criarElemento("span", "cartao-recordacao-etiqueta-proxima");
  const contagemProxima = criarElemento("p", "cartao-recordacao-dias cartao-recordacao-dias-proxima");
  const dataProxima = document.createElement("time");
  dataProxima.className = "cartao-recordacao-data-proxima";
  proxima.append(etiquetaProxima, contagemProxima, dataProxima);
  artigo.append(dias, tempoOriginal, proxima);
  actualizarContagemCartao(artigo, recordacao);

  if (recordacao.descricao) {
    artigo.append(criarElemento("p", "cartao-recordacao-descricao", recordacao.descricao));
  }

  const imagemUrl = urlCloudinarySegura(recordacao.imagemUrl);
  if (imagemUrl) {
    const imagem = document.createElement("img");
    imagem.className = "cartao-recordacao-imagem";
    imagem.src = urlImagemCloudinary(imagemUrl, "w_600,h_360,c_fill,q_auto,f_auto");
    imagem.alt = recordacao.titulo ? `Fotografia: ${recordacao.titulo}` : "Fotografia da recordação";
    imagem.loading = "lazy";
    artigo.append(imagem);
  }

  const acoes = criarElemento("div", "cartao-recordacao-acoes");
  const abrir = document.createElement("a");
  abrir.className = "botao-romantico botao-principal";
  abrir.href = `./recordacao.html?id=${encodeURIComponent(recordacao.id)}`;
  abrir.append(document.createTextNode("Ver memória "));
  const simbolo = criarElemento("span", "yin-bullet", "☯");
  simbolo.setAttribute("aria-hidden", "true");
  abrir.append(simbolo);
  acoes.append(abrir);

  const editar = criarElemento("button", "botao-romantico botao-secundario", "Editar");
  editar.type = "button";
  editar.addEventListener("click", () => mostrarFormulario(recordacao));
  acoes.append(editar);

  const apagar = criarElemento("button", "botao-romantico botao-apagar", "Apagar");
  apagar.type = "button";
  apagar.addEventListener("click", () => apagarRecordacao(recordacao, apagar));
  acoes.append(apagar);
  artigo.append(acoes);
  return artigo;
}

function actualizarContagemCartao(artigo, recordacao) {
  const dataOriginal = lerDataLocal(recordacao.data);
  const repeticao = repeticoesPermitidas.has(recordacao.repeticao) ? recordacao.repeticao : "anual";
  const dias = artigo.querySelector(".cartao-recordacao-dias:not(.cartao-recordacao-dias-proxima)");
  const tempoOriginal = artigo.querySelector(".cartao-recordacao-tempo-original");
  const proxima = artigo.querySelector(".cartao-recordacao-proxima");
  const contagemOriginal = dataOriginal ? contarTempoDesde(dataOriginal) : null;
  const passou = contagemOriginal && !contagemOriginal.futuro;

  dias.hidden = !passou;
  tempoOriginal.hidden = !passou;
  if (passou) {
    dias.textContent = `Já passaram ${contagemOriginal.diasTotais.toLocaleString("pt-PT")} ${contagemOriginal.diasTotais === 1 ? "dia" : "dias"}`;
    tempoOriginal.textContent = textoTempoAnosMesesDias(contagemOriginal);
  }

  const ocorrencia = dataOriginal ? proximaOcorrencia(recordacao) : null;
  if (!ocorrencia) {
    proxima.hidden = true;
    return;
  }

  const etiqueta = artigo.querySelector(".cartao-recordacao-etiqueta-proxima");
  const contagem = artigo.querySelector(".cartao-recordacao-dias-proxima");
  const data = artigo.querySelector(".cartao-recordacao-data-proxima");
  etiqueta.textContent = repeticao === "nenhuma"
    ? "Data desta recordação"
    : repeticao === "mensal" ? "Próximo mesversário" : "Próximo aniversário";
  const countdown = ocorrencia.diasFaltam === 0
    ? "É hoje! ☯"
    : `Faltam ${ocorrencia.diasFaltam} ${ocorrencia.diasFaltam === 1 ? "dia" : "dias"}`;
  const unidade = repeticao === "mensal"
    ? (ocorrencia.numero === 1 ? "mês" : "meses")
    : (ocorrencia.numero === 1 ? "ano" : "anos");
  const marco = recordacao.mostrarNumero === true && ocorrencia.numero > 0
    ? ` · faz ${ocorrencia.numero} ${unidade}`
    : "";
  contagem.textContent = `${countdown}${marco}`;
  data.dateTime = dataParaCampo(ocorrencia.data);
  data.textContent = formatoData.format(ocorrencia.data);
  proxima.hidden = false;
}

function renderizarRecordacoes() {
  const consulta = normalizarTexto(campoFiltro.value.trim());
  const filtradas = recordacoesActuales.filter((recordacao) =>
    normalizarTexto(`${recordacao.titulo} ${recordacao.descricao}`).includes(consulta)
  );
  const presentesFiltrados = consulta
    ? presentesParaPesquisa.filter((presente) =>
      normalizarTexto(`${presente.titulo || ""} ${presente.descricao || ""}`).includes(consulta))
    : [];
  listaRecordacoes.replaceChildren();

  if (filtradas.length === 0 && presentesFiltrados.length === 0) {
    const textoVazio = consulta
      ? "Não encontrámos recordações ou presentes com essa pesquisa, meu amor."
      : "Ainda não guardámos momentos. Este cantinho está à espera da nossa primeira memória.";
    listaRecordacoes.append(criarElemento("p", "estado-vazio-recordacoes", textoVazio));
    return;
  }

  for (const recordacao of filtradas) listaRecordacoes.append(criarCartao(recordacao));
  for (const presente of presentesFiltrados) {
    const artigo = criarElemento("article", "cartao-recordacao cartao-presente-pesquisa");
    const cabecalho = criarElemento("div", "cartao-recordacao-cabecalho");
    cabecalho.append(criarElemento("span", "yin-bullet", "☯"));
    cabecalho.append(criarElemento("h3", "cartao-recordacao-titulo", presente.titulo || "Um presente nosso"));
    artigo.append(cabecalho, criarElemento("p", "cartao-recordacao-descricao", "Presente"));
    if (presente.descricao) artigo.append(criarElemento("p", "cartao-recordacao-descricao", presente.descricao));
    const abrir = document.createElement("a");
    abrir.className = "botao-romantico botao-principal";
    abrir.href = `./presentes.html?presente=${encodeURIComponent(presente.id)}`;
    abrir.textContent = "Ver presente ☯";
    const acoes = criarElemento("div", "cartao-recordacao-acoes");
    acoes.append(abrir);
    artigo.append(acoes);
    listaRecordacoes.append(artigo);
  }
}

async function criarRecordacoesIniciais() {
  if (!utilizadorActual) {
    mostrarMensagem(
      estadoSessao === "a-iniciar"
        ? "A sessão ainda está a ser confirmada. Aguarda um momento e tenta novamente."
        : "Não foi possível confirmar a sessão. Inicia sessão novamente antes de criar as recordações.",
      true
    );
    return;
  }
  botaoIniciais.disabled = true;
  botaoIniciais.classList.add("is-loading");
  mostrarMensagem("A preparar as nossas memórias…");
  try {
    await runTransaction(db, async (transaccao) => {
      const documentos = await Promise.all(recordacoesIniciais.map((recordacao) =>
        transaccao.get(doc(db, "recordacoes", recordacao.id))
      ));
      recordacoesIniciais.forEach((recordacao, indice) => {
        if (documentos[indice].exists()) return;
        transaccao.set(doc(db, "recordacoes", recordacao.id), {
          titulo: recordacao.titulo,
          data: recordacao.data,
          descricao: recordacao.descricao,
          estilo: recordacao.estilo,
          imagemUrl: "",
          criadoPor: utilizadorActual.uid,
          criadoEm: serverTimestamp()
        });
      });
    });
    mostrarMensagem("As nossas recordações já estão guardadas.");
    mostrarToast("As nossas primeiras memórias estão no seu lugar ☯");
  } catch (erro) {
    registarErroGravacao("Falha ao criar as recordações iniciais.", erro);
    mostrarMensagem(mensagemErroGravacao(erro), true);
  } finally {
    botaoIniciais.disabled = false;
    botaoIniciais.classList.remove("is-loading");
  }
}

async function guardarRecordacao(evento) {
  evento.preventDefault();
  if (!utilizadorActual) {
    const texto = estadoSessao === "a-iniciar"
      ? "A sessão ainda está a ser confirmada. Aguarda um momento e tenta novamente."
      : "Não foi possível confirmar a sessão. Inicia sessão novamente antes de guardar.";
    mostrarMensagem(texto, true, mensagemFormulario);
    mostrarMensagem(texto, true);
    return;
  }
  const botao = formulario.querySelector("button[type='submit']");
  const dados = new FormData(formulario);
  const id = String(dados.get("id") || "");
  const titulo = String(dados.get("titulo") || "").trim();
  const data = String(dados.get("data") || "");
  const descricao = String(dados.get("descricao") || "").trim();
  const estilo = String(dados.get("estilo") || "");
  const repeticao = String(dados.get("repeticao") || "");
  const usoInicio = String(dados.get("usoInicio") || "");
  const mostrarNumero = dados.get("mostrarNumero") === "on";
  const ficheiro = dados.get("imagem");

  if (!titulo || !lerDataLocal(data) || !estilosPermitidos.has(estilo)
    || !repeticoesPermitidas.has(repeticao) || !usosInicioPermitidos.has(usoInicio)) {
    mostrarMensagem("Preenche um título, uma data válida e confirma as opções da recordação.", true, mensagemFormulario);
    return;
  }

  botao.disabled = true;
  botao.classList.add("is-loading");
  formulario.classList.add("is-loading");
  mostrarMensagem("A guardar esta memória…", false, mensagemFormulario);
  try {
    const actual = recordacoesActuales.find((recordacao) => recordacao.id === id);
    let imagemUrl = actual?.imagemUrl || "";
    if (ficheiro instanceof File && ficheiro.size > 0) {
      progressoImagem.hidden = false;
      const imagem = await uploadImagem(ficheiro, (percentagem) => {
        progressoImagem.value = percentagem;
        mostrarMensagem(`A enviar a fotografia… ${percentagem}%`, false, mensagemFormulario);
      });
      imagemUrl = imagem.url;
    }

    const campos = { titulo, data, descricao, estilo, imagemUrl, repeticao, usoInicio, mostrarNumero };
    await guardarRecordacaoFirestore(id, campos, utilizadorActual.uid);
    mostrarMensagem("A nossa memória ficou guardada.");
    esconderFormulario();
    mostrarToast("Uma memória mais para o nosso cantinho ☯");
  } catch (erro) {
    registarErroGravacao(id ? "Falha ao actualizar a recordação." : "Falha ao criar uma nova recordação.", erro);
    mostrarMensagem(mensagemErroGravacao(erro), true, mensagemFormulario);
  } finally {
    botao.disabled = false;
    botao.classList.remove("is-loading");
    formulario.classList.remove("is-loading");
  }
}

async function apagarRecordacao(recordacao, botao) {
  if (!utilizadorActual) {
    mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão novamente antes de apagar.", true);
    return;
  }
  if (!window.confirm(`Apagar a recordação «${recordacao.titulo}»? Esta acção não pode ser desfeita.`)) return;
  botao.disabled = true;
  botao.classList.add("is-loading");
  try {
    await deleteDoc(doc(db, "recordacoes", recordacao.id));
    mostrarMensagem("A recordação foi removida.");
  } catch (erro) {
    registarErroGravacao("Falha ao apagar a recordação.", erro);
    mostrarMensagem(mensagemErroGravacao(erro), true);
  } finally {
    botao.disabled = false;
    botao.classList.remove("is-loading");
  }
}

async function iniciarPagina() {
  try {
    utilizadorActual = await iniciarPaginaProtegida();
    if (!utilizadorActual) {
      estadoSessao = "falhou";
      mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão para carregar e guardar as nossas recordações.", true);
      return;
    }
    estadoSessao = "pronta";

    try {
      onSnapshot(coleccaoRecordacoes, (snapshot) => {
        recordacoesActuales = snapshot.docs
          .map((documento) => ({ id: documento.id, ...documento.data() }))
          .sort((a, b) => String(a.data || "").localeCompare(String(b.data || "")));
        botaoIniciais.hidden = !snapshot.empty;
        renderizarRecordacoes();
        mensagemPagina.textContent = "";
      }, (erro) => {
        mostrarErroTecnico(
          "Não foi possível carregar as recordações.",
          erro,
          "O Firestore não conseguiu carregar as nossas memórias."
        );
      });
    } catch (erro) {
      mostrarErroTecnico(
        "Não foi possível iniciar a leitura das recordações.",
        erro,
        "O Firestore não conseguiu iniciar a leitura."
      );
    }

    onSnapshot(coleccaoPresentes, (snapshot) => {
      presentesParaPesquisa = snapshot.docs
        .map((documento) => ({ id: documento.id, ...documento.data() }));
      renderizarRecordacoes();
    }, (erro) => {
      mostrarErroTecnico(
        "Não foi possível carregar os presentes para a pesquisa.",
        erro,
        "A pesquisa também não conseguiu carregar os presentes."
      );
    });

    window.setInterval(() => {
      for (const artigo of listaRecordacoes.querySelectorAll("[data-recordacao-id]")) {
        const recordacao = recordacoesActuales.find((item) => item.id === artigo.dataset.recordacaoId);
        if (recordacao) actualizarContagemCartao(artigo, recordacao);
      }
    }, 1000);
  } catch (erro) {
    estadoSessao = "falhou";
    mostrarErroTecnico(
      "Falha ao iniciar a página protegida de recordações.",
      erro,
      "Não foi possível validar a sessão ou preparar a navegação."
    );
  }
}

campoFiltro.value = new URLSearchParams(window.location.search).get("q") || "";
campoFiltro.addEventListener("input", renderizarRecordacoes);
botaoMostrarFormulario.addEventListener("click", () => {
  const idEmEdicao = document.querySelector("#recordacao-id").value;
  if (formulario.hidden || idEmEdicao) {
    mostrarFormulario();
    return;
  }
  esconderFormulario();
});
document.querySelector("#cancelar-formulario").addEventListener("click", esconderFormulario);
formulario.addEventListener("submit", guardarRecordacao);
botaoIniciais.addEventListener("click", criarRecordacoesIniciais);

iniciarPagina();
