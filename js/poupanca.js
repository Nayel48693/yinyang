import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { iniciarPaginaProtegida } from "./app-shell.js";
import { db } from "./firebase.js";
import { mostrarToast } from "./toast.js";
import { nomeDe, perfilPadrao, UID_ELA, UID_ELE } from "./casal.js";

const coleccaoPoupancas = collection(db, "poupancas");
const documentoPoupanca = doc(db, "configuracoes", "poupanca");
const formatoMoeda = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
const formatoMes = new Intl.DateTimeFormat("pt-PT", { month: "long", year: "numeric" });
const elementosResumo = [
  document.querySelector("#resumo-acumulado"),
  document.querySelector("#resumo-mes"),
  document.querySelector("#resumo-ele"),
  document.querySelector("#resumo-ela")
];
const mensagem = document.querySelector("#poupanca-mensagem");
const conteudo = document.querySelector("#poupanca-conteudo");
const carregamento = document.querySelector("#poupanca-loading");
const formulario = document.querySelector("#form-poupanca");
const campoId = document.querySelector("#poupanca-id");
const campoUid = document.querySelector("#poupanca-uid");
const campoMes = document.querySelector("#poupanca-mes");
const campoValor = document.querySelector("#poupanca-valor");
const campoNota = document.querySelector("#poupanca-nota");
const botaoGuardar = document.querySelector("#guardar-poupanca");
const cancelarEdicao = document.querySelector("#cancelar-edicao-poupanca");
const linhasPoupanca = document.querySelector("#linhas-poupanca");
const estadoVazio = document.querySelector("#estado-vazio-poupanca");
const detalheMes = document.querySelector("#detalhe-mes-poupanca");
const listaRegistosMes = document.querySelector("#lista-registos-mes");
const formularioMeta = document.querySelector("#form-meta-poupanca");
const campoMeta = document.querySelector("#meta-valor");
const campoDescricaoMeta = document.querySelector("#meta-descricao");
const progressoMeta = document.querySelector("#progresso-meta-wrap");
const svgBarras = document.querySelector("#grafico-barras-poupanca");
const svgCircular = document.querySelector("#grafico-circular-poupanca");
const formatoMesValido = /^\d{4}-(0[1-9]|1[0-2])$/;
const formatoValorValido = /^\d+(?:[.,]\d{1,2})?$/;
let utilizadorActual = null;
let nomesPerfil = { [UID_ELE]: "Ele", [UID_ELA]: "Ela" };
let registosPoupanca = [];
let configuracao = { metaCentimos: 0, descricao: "" };
let dadosCarregados = false;
let configuracaoCarregada = false;
let verificacaoEmCurso = false;
let verificacaoPendente = false;
let mesSeleccionado = "";
let animacoesResumo = new Map();

function mostrarMensagem(texto, erro = false) {
  mensagem.textContent = texto;
  mensagem.classList.toggle("mensagem-erro", erro);
}

function detalheErro(erro) {
  const codigo = typeof erro?.code === "string" ? erro.code : "";
  const texto = erro?.message || "Erro sem detalhes.";
  return { codigo, texto };
}

function mostrarErro(contexto, erro) {
  const { codigo, texto } = detalheErro(erro);
  console.error(contexto, { codigo: codigo || "erro-local", mensagem: texto }, erro);
  mostrarMensagem(`${contexto} ${codigo ? `(Firebase ${codigo}) ` : ""}${texto}`, true);
}

function mesActual() {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
}

function formatarMes(mes) {
  const [ano, numeroMes] = mes.split("-").map(Number);
  return formatoMes.format(new Date(ano, numeroMes - 1, 1));
}

function formatarEuros(centimos) {
  return formatoMoeda.format(centimos / 100);
}

function valorEmCentimos(valor) {
  const normalizado = String(valor || "").trim().replace(",", ".");
  if (!formatoValorValido.test(normalizado)) return null;
  const euros = Number(normalizado);
  if (!Number.isFinite(euros) || euros <= 0) return null;
  const centimos = Math.round(euros * 100);
  return Number.isSafeInteger(centimos) && centimos > 0 ? centimos : null;
}

function valorParaCampo(centimos) {
  return `${Math.floor(centimos / 100)},${String(centimos % 100).padStart(2, "0")}`;
}

function registosValidos() {
  return registosPoupanca.filter((registo) =>
    (registo.uid === UID_ELE || registo.uid === UID_ELA)
    && formatoMesValido.test(registo.mes || "")
    && Number.isSafeInteger(registo.valorCentimos)
    && registo.valorCentimos > 0
  );
}

function agregarPoupanca() {
  const porMes = new Map();
  const totais = { [UID_ELE]: 0, [UID_ELA]: 0 };
  for (const registo of registosValidos()) {
    totais[registo.uid] += registo.valorCentimos;
    if (!porMes.has(registo.mes)) {
      porMes.set(registo.mes, { [UID_ELE]: 0, [UID_ELA]: 0, total: 0 });
    }
    const mes = porMes.get(registo.mes);
    mes[registo.uid] += registo.valorCentimos;
    mes.total += registo.valorCentimos;
  }
  const total = totais[UID_ELE] + totais[UID_ELA];
  const registosMesActual = porMes.get(mesActual());
  return {
    total,
    totais,
    porMes,
    totalMesActual: registosMesActual?.total || 0
  };
}

function animarResumo(elemento, destino) {
  const anterior = Number(elemento.dataset.valorCentimos || 0);
  elemento.dataset.valorCentimos = String(destino);
  const anteriorAnimacao = animacoesResumo.get(elemento);
  if (anteriorAnimacao) cancelAnimationFrame(anteriorAnimacao);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    elemento.textContent = formatarEuros(destino);
    animacoesResumo.delete(elemento);
    return;
  }
  const inicio = performance.now();
  const duracao = 560;
  function actualizar(agora) {
    const progresso = Math.min(1, (agora - inicio) / duracao);
    const suavizado = 1 - (1 - progresso) ** 3;
    const valor = Math.round(anterior + (destino - anterior) * suavizado);
    elemento.textContent = formatarEuros(valor);
    if (progresso < 1) {
      animacoesResumo.set(elemento, requestAnimationFrame(actualizar));
    } else {
      animacoesResumo.delete(elemento);
    }
  }
  animacoesResumo.set(elemento, requestAnimationFrame(actualizar));
}

function criarElementoSvg(nome, atributos = {}) {
  const elemento = document.createElementNS("http://www.w3.org/2000/svg", nome);
  for (const [chave, valor] of Object.entries(atributos)) elemento.setAttribute(chave, String(valor));
  return elemento;
}

function desenharBarras(porMes) {
  const meses = [];
  const agora = new Date();
  for (let deslocamento = 11; deslocamento >= 0; deslocamento -= 1) {
    const data = new Date(agora.getFullYear(), agora.getMonth() - deslocamento, 1);
    const mes = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
    meses.push({
      chave: mes,
      etiqueta: new Intl.DateTimeFormat("pt-PT", { month: "short" }).format(data).replace(".", ""),
      valores: porMes.get(mes) || { [UID_ELE]: 0, [UID_ELA]: 0, total: 0 }
    });
  }
  const largura = 780;
  const altura = 230;
  const topo = 14;
  const base = 184;
  const maximo = Math.max(1, ...meses.map(({ valores }) => valores.total));
  const escala = (base - topo) / maximo;
  svgBarras.replaceChildren();
  svgBarras.setAttribute("viewBox", `0 0 ${largura} ${altura}`);
  const eixo = criarElementoSvg("line", { x1: 20, y1: base, x2: largura - 12, y2: base, class: "grafico-eixo" });
  svgBarras.append(eixo);
  meses.forEach(({ etiqueta, valores }, indice) => {
    const x = 33 + indice * 62;
    const alturaEle = valores[UID_ELE] * escala;
    const alturaEla = valores[UID_ELA] * escala;
    const barraEle = criarElementoSvg("rect", {
      x, y: base - alturaEle, width: 30, height: alturaEle,
      rx: 5, class: "barra-poupanca barra-ele",
      "aria-label": `${nomesPerfil[UID_ELE]}: ${formatarEuros(valores[UID_ELE])}`
    });
    const barraEla = criarElementoSvg("rect", {
      x, y: base - alturaEle - alturaEla, width: 30, height: alturaEla,
      rx: 5, class: "barra-poupanca barra-ela",
      "aria-label": `${nomesPerfil[UID_ELA]}: ${formatarEuros(valores[UID_ELA])}`
    });
    const texto = criarElementoSvg("text", { x: x + 15, y: base + 22, class: "grafico-etiqueta", "text-anchor": "middle" });
    texto.textContent = etiqueta;
    svgBarras.append(barraEla, barraEle, texto);
  });
}

function caminhoSector(cx, cy, raio, inicio, fim) {
  const ponto = (angulo) => ({
    x: cx + raio * Math.cos(angulo * Math.PI / 180),
    y: cy + raio * Math.sin(angulo * Math.PI / 180)
  });
  const primeiro = ponto(inicio);
  const ultimo = ponto(fim);
  const grande = fim - inicio > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${primeiro.x} ${primeiro.y} A ${raio} ${raio} 0 ${grande} 1 ${ultimo.x} ${ultimo.y} Z`;
}

function desenharCircular(totais, total) {
  const cx = 90;
  const cy = 90;
  const raio = 72;
  svgCircular.replaceChildren();
  svgCircular.setAttribute("viewBox", "0 0 180 180");
  if (total === 0) {
    svgCircular.append(criarElementoSvg("circle", { cx, cy, r: raio, class: "grafico-vazio" }));
  } else {
    const parteEle = totais[UID_ELE] / total;
    if (parteEle === 0) {
      svgCircular.append(criarElementoSvg("circle", { cx, cy, r: raio, class: "sector-ela" }));
    } else if (parteEle === 1) {
      svgCircular.append(criarElementoSvg("circle", { cx, cy, r: raio, class: "sector-ele" }));
    } else {
      const limite = -90 + parteEle * 360;
      svgCircular.append(
        criarElementoSvg("path", { d: caminhoSector(cx, cy, raio, -90, limite), class: "sector-ele" }),
        criarElementoSvg("path", { d: caminhoSector(cx, cy, raio, limite, 270), class: "sector-ela" })
      );
    }
  }
  svgCircular.append(
    criarElementoSvg("circle", { cx, cy, r: 24, class: "grafico-centro" })
  );
  const simbolo = criarElementoSvg("text", { x: cx, y: cy + 8, class: "grafico-yin", "text-anchor": "middle" });
  simbolo.textContent = "☯";
  svgCircular.append(simbolo);
}

function desenharTabela(porMes) {
  linhasPoupanca.replaceChildren();
  const mesesAscendentes = Array.from(porMes.keys()).sort();
  let acumulado = 0;
  const acumulados = new Map();
  for (const mes of mesesAscendentes) {
    acumulado += porMes.get(mes).total;
    acumulados.set(mes, acumulado);
  }
  estadoVazio.hidden = mesesAscendentes.length > 0;
  for (const mes of mesesAscendentes.reverse()) {
    const dados = porMes.get(mes);
    const linha = document.createElement("tr");
    const celulaMes = document.createElement("th");
    celulaMes.scope = "row";
    const botaoMes = document.createElement("button");
    botaoMes.type = "button";
    botaoMes.className = "mes-poupanca-link";
    botaoMes.dataset.mes = mes;
    botaoMes.textContent = formatarMes(mes);
    celulaMes.append(botaoMes);
    linha.append(celulaMes);
    for (const uid of [UID_ELE, UID_ELA]) {
      const celula = document.createElement("td");
      celula.textContent = formatarEuros(dados[uid]);
      linha.append(celula);
    }
    const total = document.createElement("td");
    total.className = "total-mes-poupanca";
    total.textContent = formatarEuros(dados.total);
    const acumuladoCelula = document.createElement("td");
    acumuladoCelula.textContent = formatarEuros(acumulados.get(mes));
    linha.append(total, acumuladoCelula);
    linhasPoupanca.append(linha);
  }
}

function dataRegistoEmMilissegundos(registo) {
  if (registo.criadoEm && typeof registo.criadoEm.toMillis === "function") return registo.criadoEm.toMillis();
  if (typeof registo.criadoEm === "string") {
    const valor = new Date(registo.criadoEm).getTime();
    return Number.isNaN(valor) ? 0 : valor;
  }
  return 0;
}

function desenharRegistosMes() {
  if (!mesSeleccionado) return;
  const registos = registosValidos()
    .filter((registo) => registo.mes === mesSeleccionado)
    .sort((a, b) => dataRegistoEmMilissegundos(b) - dataRegistoEmMilissegundos(a));
  detalheMes.hidden = false;
  document.querySelector("#titulo-detalhe-mes").textContent = `Registos de ${formatarMes(mesSeleccionado)}`;
  listaRegistosMes.replaceChildren();
  if (!registos.length) {
    const vazio = document.createElement("p");
    vazio.className = "estado-vazio-registos";
    vazio.textContent = "Este mês já não tem registos.";
    listaRegistosMes.append(vazio);
    return;
  }
  for (const registo of registos) {
    const cartao = document.createElement("article");
    cartao.className = "registo-poupanca";
    const dados = document.createElement("div");
    const pessoa = document.createElement("strong");
    pessoa.textContent = nomesPerfil[registo.uid];
    const nota = document.createElement("p");
    nota.textContent = registo.nota || "Sem nota";
    const valor = document.createElement("strong");
    valor.className = "registo-poupanca-valor";
    valor.textContent = formatarEuros(registo.valorCentimos);
    dados.append(pessoa, nota);
    const acoes = document.createElement("div");
    acoes.className = "registo-poupanca-acoes";
    const editar = document.createElement("button");
    editar.type = "button";
    editar.className = "botao-romantico botao-secundario";
    editar.dataset.acao = "editar";
    editar.dataset.registoId = registo.id;
    editar.textContent = "Editar";
    const apagar = document.createElement("button");
    apagar.type = "button";
    apagar.className = "botao-romantico botao-apagar";
    apagar.dataset.acao = "apagar";
    apagar.dataset.registoId = registo.id;
    apagar.textContent = "Apagar";
    acoes.append(editar, apagar);
    cartao.append(dados, valor, acoes);
    listaRegistosMes.append(cartao);
  }
}

function desenharMeta(total) {
  const metaCentimos = Number.isSafeInteger(configuracao.metaCentimos) && configuracao.metaCentimos > 0
    ? configuracao.metaCentimos
    : 0;
  progressoMeta.hidden = metaCentimos === 0;
  if (!metaCentimos) return;
  const percentagem = Math.min(100, (total / metaCentimos) * 100);
  const preenchida = document.querySelector("#progresso-meta-preenchido");
  const yin = document.querySelector("#progresso-meta-yin");
  preenchida.style.width = `${percentagem}%`;
  yin.style.left = `${percentagem}%`;
  document.querySelector("#progresso-meta").setAttribute("aria-valuenow", String(Math.round(percentagem)));
  document.querySelector("#progresso-meta-descricao").textContent = configuracao.descricao || "A nossa meta";
  document.querySelector("#progresso-meta-percentagem").textContent = `${Math.floor(percentagem)}%`;
  const falta = Math.max(0, metaCentimos - total);
  document.querySelector("#progresso-meta-falta").textContent = falta > 0
    ? `Faltam ${formatarEuros(falta)}.`
    : "Meta atingida! Que alegria partilhar este sonho.";
}

function renderizar() {
  const dados = agregarPoupanca();
  const totalActualEle = dados.totais[UID_ELE];
  const totalActualEla = dados.totais[UID_ELA];
  animarResumo(elementosResumo[0], dados.total);
  animarResumo(elementosResumo[1], dados.totalMesActual);
  animarResumo(elementosResumo[2], totalActualEle);
  animarResumo(elementosResumo[3], totalActualEla);
  document.querySelector("#rotulo-ele").textContent = nomesPerfil[UID_ELE];
  document.querySelector("#rotulo-ela").textContent = nomesPerfil[UID_ELA];
  document.querySelector("#cabecalho-ele").textContent = nomesPerfil[UID_ELE];
  document.querySelector("#cabecalho-ela").textContent = nomesPerfil[UID_ELA];
  for (const id of ["#legenda-ele", "#legenda-ele-circular"]) document.querySelector(id).textContent = nomesPerfil[UID_ELE];
  for (const id of ["#legenda-ela", "#legenda-ela-circular"]) document.querySelector(id).textContent = nomesPerfil[UID_ELA];
  desenharTabela(dados.porMes);
  desenharBarras(dados.porMes);
  desenharCircular(dados.totais, dados.total);
  desenharMeta(dados.total);
  if (mesSeleccionado) desenharRegistosMes();
}

function animarMoeda() {
  const mealheiro = document.querySelector("#animacao-mealheiro");
  mealheiro.classList.remove("is-caindo");
  void mealheiro.offsetWidth;
  mealheiro.classList.add("is-caindo");
  window.setTimeout(() => mealheiro.classList.remove("is-caindo"), 900);
}

function reporFormulario() {
  formulario.reset();
  campoId.value = "";
  campoUid.value = utilizadorActual?.uid || UID_ELE;
  campoMes.value = mesActual();
  document.querySelector("#rotulo-guardar-poupanca").textContent = "Guardar poupança";
  cancelarEdicao.hidden = true;
}

async function guardarRegisto(evento) {
  evento.preventDefault();
  if (!utilizadorActual) {
    mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão novamente antes de guardar.", true);
    return;
  }
  const uid = campoUid.value;
  const mes = campoMes.value;
  const valorCentimos = valorEmCentimos(campoValor.value);
  const nota = campoNota.value.trim();
  if (uid !== UID_ELE && uid !== UID_ELA) {
    mostrarMensagem("Escolhe quem poupou.", true);
    campoUid.focus();
    return;
  }
  if (!formatoMesValido.test(mes)) {
    mostrarMensagem("Escolhe um mês válido.", true);
    campoMes.focus();
    return;
  }
  if (valorCentimos === null) {
    mostrarMensagem("Indica um valor superior a zero, com no máximo duas casas decimais.", true);
    campoValor.focus();
    return;
  }

  const id = campoId.value;
  botaoGuardar.disabled = true;
  botaoGuardar.classList.add("is-loading");
  formulario.setAttribute("aria-busy", "true");
  mostrarMensagem(id ? "A guardar as alterações…" : "A guardar a poupança…");
  try {
    const dados = { uid, mes, valorCentimos, registadoPorUid: utilizadorActual.uid };
    if (id) {
      await updateDoc(doc(db, "poupancas", id), {
        uid,
        mes,
        valorCentimos,
        nota: nota || deleteField()
      });
    } else {
      if (nota) dados.nota = nota;
      dados.criadoEm = serverTimestamp();
      await addDoc(coleccaoPoupancas, dados);
    }
    mostrarMensagem(id ? "O registo foi actualizado." : "Poupança guardada. Cada passo conta ☯");
    animarMoeda();
    reporFormulario();
  } catch (erro) {
    mostrarErro("Não foi possível guardar a poupança.", erro);
  } finally {
    botaoGuardar.disabled = false;
    botaoGuardar.classList.remove("is-loading");
    formulario.removeAttribute("aria-busy");
  }
}

async function apagarRegisto(registo) {
  if (!window.confirm(`Apagar o registo de ${formatarEuros(registo.valorCentimos)} de ${nomesPerfil[registo.uid]}?`)) return;
  try {
    await deleteDoc(doc(db, "poupancas", registo.id));
    mostrarMensagem("O registo foi apagado.");
  } catch (erro) {
    mostrarErro("Não foi possível apagar o registo.", erro);
  }
}

function editarRegisto(registo) {
  campoId.value = registo.id;
  campoUid.value = registo.uid;
  campoMes.value = registo.mes;
  campoValor.value = valorParaCampo(registo.valorCentimos);
  campoNota.value = registo.nota || "";
  document.querySelector("#rotulo-guardar-poupanca").textContent = "Guardar alterações";
  cancelarEdicao.hidden = false;
  document.querySelector("#titulo-registar-poupanca").scrollIntoView({
    block: "start",
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
  });
  campoValor.focus({ preventScroll: true });
}

async function guardarMeta(evento) {
  evento.preventDefault();
  if (!utilizadorActual) {
    mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão novamente antes de guardar a meta.", true);
    return;
  }
  const valorOriginal = campoMeta.value.trim();
  const metaCentimos = valorOriginal ? valorEmCentimos(valorOriginal) : 0;
  if (valorOriginal && metaCentimos === null) {
    mostrarMensagem("Indica uma meta superior a zero, com no máximo duas casas decimais, ou deixa o campo vazio.", true);
    campoMeta.focus();
    return;
  }
  const botao = formularioMeta.querySelector("button[type='submit']");
  botao.disabled = true;
  try {
    await setDoc(documentoPoupanca, {
      metaCentimos: metaCentimos || 0,
      descricao: campoDescricaoMeta.value.trim()
    }, { merge: true });
    mostrarMensagem(metaCentimos ? "A meta foi guardada. Vamos chegar lá juntos ☯" : "A meta foi removida.");
  } catch (erro) {
    mostrarErro("Não foi possível guardar a meta.", erro);
  } finally {
    botao.disabled = false;
  }
}

async function verificarCelebracoes() {
  if (!dadosCarregados || !configuracaoCarregada) return;
  if (verificacaoEmCurso) {
    verificacaoPendente = true;
    return;
  }
  verificacaoEmCurso = true;
  const total = agregarPoupanca().total;
  try {
    const celebracoes = await runTransaction(db, async (transaccao) => {
      const snapshot = await transaccao.get(documentoPoupanca);
      const actual = snapshot.exists() ? snapshot.data() : {};
      const actualMarco = Number.isSafeInteger(actual.ultimoMarcoCentimos) ? actual.ultimoMarcoCentimos : 0;
      const proximoMarco = Math.floor(total / 10000) * 10000;
      const patch = {};
      let marcoAlcancado = 0;
      let metaAlcancada = 0;
      if (proximoMarco > actualMarco) {
        marcoAlcancado = proximoMarco;
        patch.ultimoMarcoCentimos = proximoMarco;
      }
      const meta = Number.isSafeInteger(actual.metaCentimos) ? actual.metaCentimos : 0;
      const ultimaMeta = Number.isSafeInteger(actual.ultimaMetaNotificadaCentimos)
        ? actual.ultimaMetaNotificadaCentimos
        : 0;
      if (meta > 0 && total >= meta && ultimaMeta !== meta) {
        metaAlcancada = meta;
        patch.ultimaMetaNotificadaCentimos = meta;
      }
      if (Object.keys(patch).length) transaccao.set(documentoPoupanca, patch, { merge: true });
      return { marcoAlcancado, metaAlcancada };
    });
    const mensagensCelebracao = [];
    if (celebracoes.marcoAlcancado) mensagensCelebracao.push(`Já ultrapassámos ${formatarEuros(celebracoes.marcoAlcancado)} de poupança!`);
    if (celebracoes.metaAlcancada) mensagensCelebracao.push(`Atingimos a meta de ${formatarEuros(celebracoes.metaAlcancada)}!`);
    if (mensagensCelebracao.length) mostrarToast(`${mensagensCelebracao.join(" ")} ☯`);
  } catch (erro) {
    mostrarErro("Não foi possível registar a celebração da poupança.", erro);
  } finally {
    verificacaoEmCurso = false;
    if (verificacaoPendente) {
      verificacaoPendente = false;
      verificarCelebracoes();
    }
  }
}

function prepararConteudo() {
  if (!dadosCarregados || !configuracaoCarregada) return;
  carregamento.hidden = true;
  conteudo.hidden = false;
  renderizar();
  void verificarCelebracoes();
}

function definirCorPerfil(uid, cor) {
  const fallback = perfilPadrao(uid).cor;
  const corValida = typeof cor === "string" && CSS.supports("color", cor) ? cor : fallback;
  document.querySelector(".poupanca-pagina").style.setProperty(
    uid === UID_ELE ? "--poupanca-ele-cor" : "--poupanca-ela-cor",
    corValida
  );
}

async function carregarPerfis() {
  const [nomeEle, nomeEla, perfilEle, perfilEla] = await Promise.all([
    nomeDe(UID_ELE),
    nomeDe(UID_ELA),
    getDoc(doc(db, "users", UID_ELE)),
    getDoc(doc(db, "users", UID_ELA))
  ]);
  nomesPerfil = { [UID_ELE]: nomeEle, [UID_ELA]: nomeEla };
  definirCorPerfil(UID_ELE, perfilEle.exists() ? perfilEle.data().cor : "");
  definirCorPerfil(UID_ELA, perfilEla.exists() ? perfilEla.data().cor : "");
  campoUid.replaceChildren();
  for (const uid of [UID_ELE, UID_ELA]) {
    const opcao = document.createElement("option");
    opcao.value = uid;
    opcao.textContent = nomesPerfil[uid];
    campoUid.append(opcao);
  }
  campoUid.value = utilizadorActual.uid;
}

function sincronizarMeta(dados) {
  const metaAnterior = configuracao.metaCentimos;
  const descricaoAnterior = configuracao.descricao;
  configuracao = {
    ...dados,
    metaCentimos: Number.isSafeInteger(dados.metaCentimos) ? dados.metaCentimos : 0,
    descricao: typeof dados.descricao === "string" ? dados.descricao : ""
  };
  if (metaAnterior !== configuracao.metaCentimos || descricaoAnterior !== configuracao.descricao) {
    campoMeta.value = configuracao.metaCentimos > 0 ? valorParaCampo(configuracao.metaCentimos) : "";
    campoDescricaoMeta.value = configuracao.descricao;
  }
}

function registarEventos() {
  formulario.addEventListener("submit", guardarRegisto);
  formularioMeta.addEventListener("submit", guardarMeta);
  cancelarEdicao.addEventListener("click", reporFormulario);
  linhasPoupanca.addEventListener("click", (evento) => {
    const botaoMes = evento.target.closest("[data-mes]");
    if (botaoMes) {
      mesSeleccionado = botaoMes.dataset.mes;
      desenharRegistosMes();
      detalheMes.scrollIntoView({
        block: "nearest",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
      });
      return;
    }
  });
  listaRegistosMes.addEventListener("click", (evento) => {
    const botao = evento.target.closest("[data-acao][data-registo-id]");
    if (!botao) return;
    const registo = registosValidos().find((item) => item.id === botao.dataset.registoId);
    if (!registo) return;
    if (botao.dataset.acao === "editar") editarRegisto(registo);
    if (botao.dataset.acao === "apagar") apagarRegisto(registo);
  });
}

async function iniciarPoupanca() {
  try {
    utilizadorActual = await iniciarPaginaProtegida();
    if (!utilizadorActual) {
      carregamento.hidden = true;
      mostrarMensagem("Não foi possível confirmar a sessão. Inicia sessão para consultar a poupança.", true);
      return;
    }
    await carregarPerfis();
    campoMes.value = mesActual();
    onSnapshot(coleccaoPoupancas, (snapshot) => {
      registosPoupanca = snapshot.docs.map((documento) => ({ id: documento.id, ...documento.data() }));
      dadosCarregados = true;
      prepararConteudo();
    }, (erro) => {
      dadosCarregados = true;
      mostrarErro("Não foi possível carregar os registos de poupança.", erro);
      prepararConteudo();
    });
    onSnapshot(documentoPoupanca, (snapshot) => {
      sincronizarMeta(snapshot.exists() ? snapshot.data() : {});
      configuracaoCarregada = true;
      prepararConteudo();
    }, (erro) => {
      configuracaoCarregada = true;
      mostrarErro("Não foi possível carregar a meta da poupança.", erro);
      prepararConteudo();
    });
  } catch (erro) {
    carregamento.hidden = true;
    mostrarErro("Não foi possível iniciar a página da poupança.", erro);
  }
}

registarEventos();
reporFormulario();
iniciarPoupanca();
