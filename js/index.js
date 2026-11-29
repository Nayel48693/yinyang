import { onSnapshot, collection } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { urlImagemCloudinary } from "./cloudinary.js";
import { db } from "./firebase.js";
import { dataParaCampo, lerDataLocal, proximaOcorrencia } from "./recordacoes-datas.js";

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
const contadorConhecer = {
  anos: document.querySelector("#conhecer-anos"),
  meses: document.querySelector("#conhecer-meses"),
  dias: document.querySelector("#conhecer-dias"),
  horas: document.querySelector("#conhecer-horas"),
  minutos: document.querySelector("#conhecer-minutos"),
  segundos: document.querySelector("#conhecer-segundos")
};

function dataLocal(ano, mes, dia) {
  return new Date(ano, mes, dia);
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

function actualizarContadorConhecer(inicio) {
  const agora = new Date();
  const inicioValido = inicio instanceof Date && inicio <= agora
    ? inicio
    : dataLocal(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const valores = decomporTempo(inicioValido, agora);
  for (const [chave, elemento] of Object.entries(contadorConhecer)) {
    elemento.textContent = String(valores[chave]);
  }
  document.querySelector("#contador-conhecer-data").textContent = `Desde ${formatoData.format(inicio)}`;
}

function renderizarProximaData(recordacoes) {
  const calendario = document.querySelector("#calendario-proximas-datas");
  const eventos = recordacoes
    .map((recordacao) => ({ recordacao, ocorrencia: proximaOcorrencia(recordacao) }))
    .filter((evento) => evento.ocorrencia)
    .sort((a, b) => a.ocorrencia.data - b.ocorrencia.data)
    .slice(0, 4);

  calendario.replaceChildren();
  if (!eventos.length) {
    const vazio = document.createElement("p");
    vazio.className = "highlight-copy";
    vazio.textContent = "Ainda não há datas especiais no nosso calendário.";
    calendario.append(vazio);
    return;
  }

  eventos.forEach(({ recordacao, ocorrencia }, indice) => {
    const item = document.createElement("article");
    item.className = `evento-calendario${indice === 0 ? " is-featured" : ""}`;
    item.setAttribute("role", "listitem");
    const titulo = document.createElement("h3");
    titulo.textContent = recordacao.titulo || "Uma recordação nossa";
    const data = document.createElement("time");
    data.dateTime = dataParaCampo(ocorrencia.data);
    data.textContent = formatoData.format(ocorrencia.data);
    const contagem = document.createElement("p");
    contagem.textContent = ocorrencia.diasFaltam === 0
      ? "É hoje! ☯"
      : `Faltam ${ocorrencia.diasFaltam} ${ocorrencia.diasFaltam === 1 ? "dia" : "dias"}`;
    item.append(titulo, data, contagem);
    if (recordacao.mostrarNumero === true && ocorrencia.numero > 0) {
      const unidade = recordacao.repeticao === "mensal"
        ? (ocorrencia.numero === 1 ? "mês" : "meses")
        : (ocorrencia.numero === 1 ? "ano" : "anos");
      const celebracao = document.createElement("p");
      celebracao.className = "evento-calendario-marco";
      celebracao.textContent = `faz ${ocorrencia.numero} ${unidade}`;
      item.append(celebracao);
    }
    calendario.append(item);
  });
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
  let dataNamoroContador = null;
  let dataConhecerContador = null;
  let diaCalendarioActual = dataParaCampo(new Date());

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

    const namoro = dados.recordacoes.find((recordacao) => recordacao.usoInicio === "namoro")
      || dados.recordacoes.find((recordacao) => recordacao.id === "pedido-de-namoro");
    const conhecer = dados.recordacoes.find((recordacao) => recordacao.usoInicio === "conhecemos")
      || dados.recordacoes.find((recordacao) => recordacao.id === "27-de-maio");
    const dataNamoro = lerDataLocal(namoro?.data);
    const dataConhecer = lerDataLocal(conhecer?.data);
    const cartaoNamoro = document.querySelector("#contador-card");
    const cartaoConhecer = document.querySelector("#contador-conhecer-card");
    cartaoNamoro.hidden = !dataNamoro;
    cartaoConhecer.hidden = !dataConhecer;
    if (dataNamoro) {
      if (dataNamoroContador !== dataNamoro.getTime()) {
        dataNamoroContador = dataNamoro.getTime();
        actualizarContador(dataNamoro);
      }
    } else {
      dataNamoroContador = null;
    }
    if (dataConhecer) {
      if (dataConhecerContador !== dataConhecer.getTime()) {
        dataConhecerContador = dataConhecer.getTime();
        actualizarContadorConhecer(dataConhecer);
      }
    } else {
      dataConhecerContador = null;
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

  window.setInterval(() => {
    if (dataNamoroContador !== null) actualizarContador(new Date(dataNamoroContador));
    if (dataConhecerContador !== null) actualizarContadorConhecer(new Date(dataConhecerContador));
    const diaActual = dataParaCampo(new Date());
    if (diaActual !== diaCalendarioActual) {
      diaCalendarioActual = diaActual;
      renderizarProximaData(dados.recordacoes);
    }
  }, 1000);
}

async function iniciarInicio() {
  const utilizador = await iniciarPaginaProtegida();
  if (!utilizador) return;

  iniciarResumo(utilizador);
}

iniciarInicio();
