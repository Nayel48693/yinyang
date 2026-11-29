import {
  deleteDoc,
  doc,
  onSnapshot,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { db } from "./firebase.js";
import { iniciarEfeitos } from "./efeitos.js";
import { uploadImagem, urlImagemCloudinary } from "./cloudinary.js";
import { contarTempoDesde, lerDataLocal } from "./recordacoes-datas.js";

const conteudo = document.querySelector("#recordacao-detalhe");
const mensagem = document.querySelector("#mensagem-detalhe");
const formulario = document.querySelector("#form-editar-recordacao");
const formatoData = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric" });
const etiquetasTempo = [
  ["anos", "anos"], ["meses", "meses"], ["dias", "dias"],
  ["horas", "horas"], ["minutos", "minutos"], ["segundos", "segundos"]
];
const estilosPermitidos = new Set(["campo-flores", "primeiro-date", "pedido", "encontro", "noite", "simples"]);
let recordacaoActual = null;
let utilizadorActual = null;

function mostrarMensagem(texto, erro = false, alvo = mensagem) {
  alvo.textContent = texto;
  alvo.classList.toggle("mensagem-erro", erro);
}

function imagemCloudinarySegura(valor) {
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" ? url.href : "";
  } catch {
    return "";
  }
}

function renderizarContagem() {
  if (!recordacaoActual) return;
  const inicio = lerDataLocal(recordacaoActual.data);
  if (!inicio) {
    document.querySelector("#contagem-recordacao").textContent = "A data desta memória precisa de ser confirmada.";
    return;
  }

  const contagem = contarTempoDesde(inicio);
  const chamada = document.querySelector("#contagem-recordacao");
  const decomposicao = document.querySelector("#decomposicao-recordacao");
  decomposicao.replaceChildren();

  if (contagem.futuro) {
    chamada.textContent = `Faltam ${contagem.diasAte} ${contagem.diasAte === 1 ? "dia" : "dias"} para este dia especial.`;
    return;
  }

  chamada.textContent = `${contagem.diasTotais.toLocaleString("pt-PT")} ${contagem.diasTotais === 1 ? "dia" : "dias"} desde este momento`;
  for (const [chave, rotulo] of etiquetasTempo) {
    const unidade = document.createElement("div");
    unidade.className = "unidade-tempo-recordacao";
    const valor = document.createElement("strong");
    valor.textContent = String(contagem[chave]);
    const texto = document.createElement("span");
    texto.textContent = rotulo;
    unidade.append(valor, texto);
    decomposicao.append(unidade);
  }
}

function actualizarFormulario(recordacao) {
  document.querySelector("#editar-titulo").value = recordacao.titulo || "";
  document.querySelector("#editar-data").value = recordacao.data || "";
  document.querySelector("#editar-estilo").value = estilosPermitidos.has(recordacao.estilo) ? recordacao.estilo : "campo-flores";
  document.querySelector("#editar-descricao").value = recordacao.descricao || "";
  document.querySelector("#editar-imagem").value = "";
  document.querySelector("#progresso-editar-imagem").hidden = true;
  document.querySelector("#progresso-editar-imagem").value = 0;
}

function renderizarRecordacao(recordacao) {
  recordacaoActual = recordacao;
  conteudo.hidden = false;
  conteudo.dataset.estiloRecordacao = estilosPermitidos.has(recordacao.estilo) ? recordacao.estilo : "campo-flores";
  iniciarEfeitos(document.documentElement.dataset.tema || "campo", conteudo.dataset.estiloRecordacao);

  const titulo = recordacao.titulo || "Uma recordação nossa";
  document.querySelector("#detalhe-titulo").textContent = titulo;
  document.title = `${titulo} — Yin Yang`;
  document.querySelector("#detalhe-descricao").textContent = recordacao.descricao || "Um instante guardado no nosso cantinho.";
  const data = lerDataLocal(recordacao.data);
  const elementoData = document.querySelector("#detalhe-data");
  elementoData.textContent = data ? formatoData.format(data) : "Data por confirmar";
  elementoData.dateTime = data ? recordacao.data : "";

  const imagem = document.querySelector("#detalhe-imagem");
  const imagemUrl = imagemCloudinarySegura(recordacao.imagemUrl);
  if (imagemUrl) {
    imagem.src = urlImagemCloudinary(imagemUrl, "w_1200,q_auto,f_auto");
    imagem.alt = titulo;
    imagem.hidden = false;
  } else {
    imagem.hidden = true;
    imagem.removeAttribute("src");
    imagem.alt = "";
  }
  actualizarFormulario(recordacao);
  renderizarContagem();
}

async function guardarEdicao(evento) {
  evento.preventDefault();
  if (!utilizadorActual) {
    mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão novamente antes de guardar.", true, document.querySelector("#mensagem-edicao"));
    return;
  }
  if (!recordacaoActual) return;

  const botao = formulario.querySelector("button[type='submit']");
  const dados = new FormData(formulario);
  const titulo = String(dados.get("titulo") || "").trim();
  const data = String(dados.get("data") || "");
  const descricao = String(dados.get("descricao") || "").trim();
  const estilo = String(dados.get("estilo") || "");
  const ficheiro = dados.get("imagem");
  const estado = document.querySelector("#mensagem-edicao");

  if (!titulo || !lerDataLocal(data) || !estilosPermitidos.has(estilo)) {
    mostrarMensagem("Preenche um título, uma data válida e escolhe um estilo.", true, estado);
    return;
  }

  botao.disabled = true;
  botao.classList.add("is-loading");
  formulario.classList.add("is-loading");
  mostrarMensagem("A guardar as alterações…", false, estado);
  try {
    let imagemUrl = recordacaoActual.imagemUrl || "";
    const progresso = document.querySelector("#progresso-editar-imagem");
    if (ficheiro instanceof File && ficheiro.size > 0) {
      progresso.hidden = false;
      const imagem = await uploadImagem(ficheiro, (percentagem) => {
        progresso.value = percentagem;
        mostrarMensagem(`A enviar a fotografia… ${percentagem}%`, false, estado);
      });
      imagemUrl = imagem.url;
    }

    await updateDoc(doc(db, "recordacoes", recordacaoActual.id), {
      titulo,
      data,
      descricao,
      estilo,
      imagemUrl
    });
    mostrarMensagem("A memória foi actualizada.");
    formulario.hidden = true;
  } catch (erro) {
    console.error("Não foi possível guardar a alteração da recordação.", erro);
    mostrarMensagem(erro.message || "Não foi possível guardar as alterações. Tenta novamente.", true, estado);
  } finally {
    botao.disabled = false;
    botao.classList.remove("is-loading");
    formulario.classList.remove("is-loading");
  }
}

async function apagarRecordacao() {
  if (!recordacaoActual) return;
  if (!utilizadorActual) {
    mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão novamente antes de apagar.", true);
    return;
  }
  if (!window.confirm(`Apagar a recordação «${recordacaoActual.titulo}»? Esta acção não pode ser desfeita.`)) return;
  const botao = document.querySelector("#apagar-recordacao");
  botao.disabled = true;
  botao.classList.add("is-loading");
  try {
    await deleteDoc(doc(db, "recordacoes", recordacaoActual.id));
    window.location.replace("./recordacoes.html");
  } catch (erro) {
    console.error("Não foi possível apagar a recordação.", erro);
    mostrarMensagem("Não foi possível apagar esta memória. Tenta novamente.", true);
  } finally {
    botao.disabled = false;
    botao.classList.remove("is-loading");
  }
}

async function iniciarPagina() {
  try {
    utilizadorActual = await iniciarPaginaProtegida();
    if (!utilizadorActual) {
      mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão para abrir esta recordação.", true);
      return;
    }

    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) {
      mostrarMensagem("Não encontrámos esta recordação. Volta à lista das nossas memórias.", true);
      return;
    }

    try {
      onSnapshot(doc(db, "recordacoes", id), (snapshot) => {
        if (!snapshot.exists()) {
          conteudo.hidden = true;
          mostrarMensagem("Esta recordação já não está na nossa lista.", true);
          return;
        }
        renderizarRecordacao({ id: snapshot.id, ...snapshot.data() });
        mensagem.textContent = "";
      }, (erro) => {
        console.error("Não foi possível carregar esta recordação.", {
          codigo: erro.code || "erro-local",
          mensagem: erro.message || "Sem detalhes fornecidos."
        }, erro);
        const detalhe = erro.code
          ? `Firebase ${erro.code}: ${erro.message || "Sem detalhes fornecidos."}`
          : erro.message || "Erro sem detalhes fornecidos.";
        mostrarMensagem(`Não foi possível abrir esta memória. ${detalhe}`, true);
      });
    } catch (erro) {
      console.error("Não foi possível iniciar a leitura desta recordação.", erro);
      mostrarMensagem(`Não foi possível carregar esta memória. ${erro.message || "Erro sem detalhes fornecidos."}`, true);
    }

    window.setInterval(renderizarContagem, 1000);
  } catch (erro) {
    console.error("Falha ao iniciar a página da recordação.", {
      codigo: erro.code || "erro-local",
      mensagem: erro.message || "Sem detalhes fornecidos."
    }, erro);
    const detalhe = erro.code
      ? `Firebase ${erro.code}: ${erro.message || "Sem detalhes fornecidos."}`
      : erro.message || "Erro sem detalhes fornecidos.";
    mostrarMensagem(`Não foi possível validar a sessão ou preparar esta página. ${detalhe}`, true);
  }
}

document.addEventListener("tema:alterado", (evento) => {
  if (!recordacaoActual) return;
  const tema = evento.detail?.temaEfectivo || evento.detail?.tema || "campo";
  iniciarEfeitos(tema, conteudo.dataset.estiloRecordacao || "campo-flores");
});
document.querySelector("#editar-recordacao").addEventListener("click", () => {
  if (!recordacaoActual) {
    mostrarMensagem("A recordação ainda está a carregar. Aguarda um momento.", true);
    return;
  }
  formulario.hidden = !formulario.hidden;
  if (!formulario.hidden) {
    actualizarFormulario(recordacaoActual);
    formulario.scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelector("#editar-titulo").focus({ preventScroll: true });
  }
});
document.querySelector("#cancelar-edicao").addEventListener("click", () => {
  formulario.hidden = true;
  if (recordacaoActual) actualizarFormulario(recordacaoActual);
});
document.querySelector("#apagar-recordacao").addEventListener("click", apagarRecordacao);
formulario.addEventListener("submit", guardarEdicao);

iniciarPagina();
