import { onSnapshot, collection } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { iniciarBonecos } from "./bonecos.js";
import { urlImagemCloudinary } from "./cloudinary.js";
import { db } from "./firebase.js";

const moeda = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
const formatoData = new Intl.DateTimeFormat("pt-PT", { day: "numeric", month: "long", year: "numeric" });
const coleccoes = ["recordacoes", "fotos", "cartinhas", "presentes", "poupancas"];
const resumos = {
  recordacoes: document.querySelector("#resumo-recordacoes"),
  fotos: document.querySelector("#resumo-fotos"),
  cartinhas: document.querySelector("#resumo-cartinhas"),
  presentes: document.querySelector("#resumo-presentes"),
  poupanca: document.querySelector("#resumo-poupanca")
};
const contador = {
  anos: document.querySelector("#tempo-anos"),
  meses: document.querySelector("#tempo-meses"),
  dias: document.querySelector("#tempo-dias"),
  horas: document.querySelector("#tempo-horas"),
  minutos: document.querySelector("#tempo-minutos"),
  segundos: document.querySelector("#tempo-segundos")
};

function dataLocal(ano, mes, dia) {
  return new Date(ano, mes, dia);
}

function lerDataLocal(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const data = dataLocal(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia
    ? data
    : null;
}

function somarAnos(data, anos) {
  const dia = data.getDate();
  const resultado = new Date(data.getFullYear() + anos, data.getMonth(), 1, data.getHours());
  const ultimoDia = new Date(resultado.getFullYear(), resultado.getMonth() + 1, 0).getDate();
  resultado.setDate(Math.min(dia, ultimoDia));
  return resultado;
}

function somarMeses(data, meses) {
  const totalMeses = data.getFullYear() * 12 + data.getMonth() + meses;
  const ano = Math.floor(totalMeses / 12);
  const mes = totalMeses % 12;
  const ultimoDia = new Date(ano, mes + 1, 0).getDate();
  return new Date(ano, mes, Math.min(data.getDate(), ultimoDia), data.getHours());
}

function diferencaDiasCalendario(inicio, fim) {
  const inicioUTC = Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
  const fimUTC = Date.UTC(fim.getFullYear(), fim.getMonth(), fim.getDate());
  return Math.floor((fimUTC - inicioUTC) / 86400000);
}

function decomporTempo(inicio, agora) {
  let cursor = new Date(inicio);
  let anos = 0;
  let proximo = somarAnos(cursor, 1);
  while (proximo <= agora) {
    cursor = proximo;
    anos += 1;
    proximo = somarAnos(cursor, 1);
  }

  let meses = 0;
  proximo = somarMeses(cursor, 1);
  while (proximo <= agora) {
    cursor = proximo;
    meses += 1;
    proximo = somarMeses(cursor, 1);
  }

  const dias = Math.max(0, diferencaDiasCalendario(cursor, agora));
  return { anos, meses, dias, horas: agora.getHours(), minutos: agora.getMinutes(), segundos: agora.getSeconds() };
}

function actualizarContador(inicio) {
  const agora = new Date();
  const inicioValido = inicio instanceof Date && inicio <= agora ? inicio : dataLocal(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const valores = decomporTempo(inicioValido, agora);
  for (const [chave, elemento] of Object.entries(contador)) {
    elemento.textContent = String(valores[chave]);
  }

  document.querySelector("#contador-data").textContent = `Desde ${formatoData.format(inicio)}`;
}

function diaMesProximo(dia, agora) {
  let data = dataLocal(agora.getFullYear(), agora.getMonth(), dia);
  if (data <= agora) data = dataLocal(agora.getFullYear(), agora.getMonth() + 1, dia);
  return data;
}

function aniversarioProximo(dataOriginal, agora) {
  const mes = dataOriginal.getMonth();
  const dia = dataOriginal.getDate();
  let ano = agora.getFullYear();
  let proxima = dataLocal(ano, mes, dia);
  if (proxima.getMonth() !== mes) proxima = dataLocal(ano, mes + 1, 0);
  if (proxima <= agora) {
    ano += 1;
    proxima = dataLocal(ano, mes, dia);
    if (proxima.getMonth() !== mes) proxima = dataLocal(ano, mes + 1, 0);
  }
  return proxima;
}

function renderizarProximaData(recordacoes) {
  const agora = new Date();
  const eventos = [{ titulo: "Próximo mesversário", descricao: "Mais um dia 11 para celebrar o nosso caminho.", data: diaMesProximo(11, agora) }];

  for (const recordacao of recordacoes) {
    const data = lerDataLocal(recordacao.data);
    if (!data) continue;
    eventos.push({
      titulo: `Aniversário: ${recordacao.titulo || "recordação"}`,
      descricao: "Está quase a fazer mais um ano desde este dia.",
      data: aniversarioProximo(data, agora)
    });
  }

  eventos.sort((a, b) => a.data - b.data);
  const proximo = eventos[0];
  document.querySelector("#proxima-data-titulo").textContent = proximo.titulo;
  document.querySelector("#proxima-data-descricao").textContent = proximo.descricao;
  const elementoData = document.querySelector("#proxima-data-valor");
  elementoData.dateTime = proximo.data.toISOString();
  elementoData.textContent = formatoData.format(proximo.data);
}

function ordenarPorCriacao(entradas) {
  return [...entradas].sort((a, b) => {
    const dataA = a.criadoEm?.toDate ? a.criadoEm.toDate().getTime() : 0;
    const dataB = b.criadoEm?.toDate ? b.criadoEm.toDate().getTime() : 0;
    return dataB - dataA;
  });
}

function urlSeguraCloudinary(valor) {
  try {
    const url = new URL(valor);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" ? url.href : "";
  } catch {
    return "";
  }
}

function mostrarUltimaFoto(fotos) {
  const fotografia = ordenarPorCriacao(fotos)[0];
  const imagem = document.querySelector("#ultima-foto-imagem");
  const placeholder = document.querySelector("#ultima-foto-placeholder");
  const titulo = document.querySelector("#ultima-foto-titulo");
  if (!fotografia || !urlSeguraCloudinary(fotografia.url)) {
    imagem.hidden = true;
    placeholder.hidden = false;
    titulo.textContent = "";
    return;
  }

  imagem.src = urlImagemCloudinary(fotografia.url, "w_600,h_400,c_fill,q_auto,f_auto");
  imagem.alt = fotografia.titulo || "Última fotografia adicionada à galeria";
  imagem.hidden = false;
  placeholder.hidden = true;
  titulo.textContent = fotografia.titulo || fotografia.data || "Ver todas as fotografias";
}

function iniciarResumo(utilizador) {
  const dados = { recordacoes: [], fotos: [], cartinhas: [], presentes: [], poupancas: [] };
  let recordacaoInicial = null;
  let dataPedidoContador = dataLocal(2026, 8, 11);

  function reportarErro(nome, erro) {
    console.error(`Não foi possível actualizar o resumo de ${nome}.`, erro);
    const estado = document.querySelector("#home-status");
    estado.textContent = "Alguns resumos não estão disponíveis. Verifica a ligação e as regras do Firestore.";
    estado.hidden = false;
  }

  function actualizar() {
    resumos.recordacoes.textContent = `${dados.recordacoes.length} ${dados.recordacoes.length === 1 ? "recordação" : "recordações"}`;
    resumos.fotos.textContent = `${dados.fotos.length} ${dados.fotos.length === 1 ? "fotografia" : "fotografias"}`;
    const cartinhasPorLer = dados.cartinhas.filter((carta) => carta.destinatarioUid === utilizador.uid && carta.aberta !== true).length;
    resumos.cartinhas.textContent = `${cartinhasPorLer} por ler`;
    resumos.presentes.textContent = `${dados.presentes.length} ${dados.presentes.length === 1 ? "presente" : "presentes"}`;
    const poupadoCentimos = dados.poupancas.reduce((total, registo) => total + (Number.isInteger(registo.valorCentimos) ? registo.valorCentimos : 0), 0);
    resumos.poupanca.textContent = `${moeda.format(poupadoCentimos / 100)} poupados`;

    const recordacaoPedido = dados.recordacoes.find((recordacao) => recordacao.id === "pedido-de-namoro");
    const dataPedido = lerDataLocal(recordacaoPedido?.data) || dataLocal(2026, 8, 11);
    dataPedidoContador = dataPedido;
    if (recordacaoInicial !== dataPedido.getTime()) {
      recordacaoInicial = dataPedido.getTime();
      actualizarContador(dataPedido);
    }
    renderizarProximaData(dados.recordacoes);
    mostrarUltimaFoto(dados.fotos);
  }

  for (const nomeColeccao of coleccoes) {
    onSnapshot(collection(db, nomeColeccao), (snapshot) => {
      dados[nomeColeccao] = snapshot.docs.map((documento) => ({ id: documento.id, ...documento.data() }));
      actualizar();
    }, (erro) => {
      reportarErro(nomeColeccao, erro);
    });
  }

  window.setInterval(() => actualizarContador(dataPedidoContador), 1000);
}

async function iniciarInicio() {
  const utilizador = await iniciarPaginaProtegida();
  if (!utilizador) return;

  try {
    await iniciarBonecos();
  } catch (erro) {
    console.error("Não foi possível carregar a ilustração da página inicial.", erro);
    document.querySelector("#home-status").textContent = "Não foi possível carregar os bonecos. Actualiza a página para tentar novamente.";
    document.querySelector("#home-status").hidden = false;
  }

  iniciarResumo(utilizador);
}

iniciarInicio();
