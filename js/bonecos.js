import { POSES_BONECOS, PONTOS_ACESSORIOS } from "./bonecos-config.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function criarElementoSvg(nome, atributos) {
  const elemento = document.createElementNS(SVG_NS, nome);
  for (const [atributo, valor] of Object.entries(atributos)) elemento.setAttribute(atributo, valor);
  return elemento;
}

function desenharAcessorio(svg, tipo, posicao, elemento) {
  const [x, y] = posicao;
  const grupo = criarElementoSvg("g", {
    transform: `translate(${x} ${y})`,
    "aria-hidden": "true",
    class: `acessorio-boneco acessorio-${tipo}`
  });
  const acrescentar = (nome, atributos) => grupo.append(criarElementoSvg(nome, atributos));

  if (tipo === "natal") {
    acrescentar("path", { d: "M-26 -13 Q-15 -28 18 -25 L14 -39 Q22 -43 26 -34 L31 -16 Q17 -8 -26 -13Z", fill: "var(--cor-realce)" });
    acrescentar("path", { d: "M-27 -14 Q0 -5 31 -16 L34 -8 Q4 1 -29 -6Z", fill: "var(--cor-superficie)" });
    acrescentar("circle", { cx: "24", cy: "-37", r: "5", fill: "var(--cor-superficie)" });
    acrescentar("path", { d: "M-18 34 Q0 41 18 33 L22 42 Q15 50 11 66 L0 64 4 46 Q-10 48 -22 42Z", fill: "var(--cor-realce-secundario)" });
  } else if (tipo === "halloween") {
    acrescentar("path", { d: "M-31 -13 0 -43 28 -12Z", fill: "var(--cor-realce)" });
    acrescentar("path", { d: "M-33 -13 Q0 -20 31 -12 L30 -7 Q0 -1 -33 -7Z", fill: "var(--cor-texto)" });
    acrescentar("path", { d: "M-7 -39 0 -46 7 -39Z", fill: "var(--cor-realce-secundario)" });
  } else if (tipo === "pascoa") {
    acrescentar("ellipse", { cx: "-12", cy: "-31", rx: "7", ry: "20", fill: "var(--cor-bochecha)", transform: "rotate(-12 -12 -31)" });
    acrescentar("ellipse", { cx: "12", cy: "-31", rx: "7", ry: "20", fill: "var(--cor-realce-secundario)", transform: "rotate(12 12 -31)" });
    acrescentar("ellipse", { cx: "-12", cy: "-31", rx: "3", ry: "12", fill: "var(--cor-superficie)" });
    acrescentar("ellipse", { cx: "12", cy: "-31", rx: "3", ry: "12", fill: "var(--cor-superficie)" });
  } else if (tipo === "campo") {
    acrescentar("path", { d: "M-28 -13 Q-17 -23 -8 -15 Q0 -25 9 -15 Q18 -23 28 -13", fill: "none", stroke: "var(--cor-realce-secundario)", "stroke-width": "4", "stroke-linecap": "round" });
    for (const [petalaX, petalaY] of [[-18, -18], [0, -21], [18, -18]]) {
      acrescentar("circle", { cx: String(petalaX), cy: String(petalaY), r: "4", fill: "var(--cor-bochecha)" });
      acrescentar("circle", { cx: String(petalaX), cy: String(petalaY), r: "1.5", fill: "var(--cor-dourado)" });
    }
  } else if (tipo === "sol") {
    acrescentar("path", { d: "M-25 -5 Q-17 -13 -7 -6 L-9 2 Q-19 6 -25 -1Z M7 -6 Q17 -13 25 -5 L25 -1 Q17 6 9 2Z", fill: "var(--cor-realce-secundario)", stroke: "var(--cor-texto)", "stroke-width": "2" });
    acrescentar("path", { d: "M-7 -3 Q0 -7 7 -3", fill: "none", stroke: "var(--cor-texto)", "stroke-width": "2" });
  } else if (tipo === "chuva") {
    acrescentar("path", { d: "M-32 -22 Q-28 -43 0 -44 Q28 -43 32 -22Z", fill: "var(--cor-realce-secundario)", stroke: "var(--cor-realce)", "stroke-width": "2" });
    acrescentar("path", { d: "M0 -22 Q3 -5 -5 4", fill: "none", stroke: "var(--cor-texto)", "stroke-width": "3", "stroke-linecap": "round" });
  } else if (tipo === "nublado") {
    const [neckX, neckY] = elemento.pescoco;
    grupo.setAttribute("transform", `translate(${neckX} ${neckY})`);
    acrescentar("path", { d: "M-19 -5 Q0 2 19 -5 L17 7 Q0 13 -17 7Z", fill: "var(--cor-realce-secundario)", stroke: "var(--cor-borda)", "stroke-width": "2" });
    acrescentar("path", { d: "M8 5 14 21 5 21 0 7Z", fill: "var(--cor-realce-secundario)", stroke: "var(--cor-borda)", "stroke-width": "1.5" });
  } else if (tipo === "ano-novo" || tipo === "aniversario") {
    acrescentar("path", { d: "M-22 -13 0 -40 22 -13Z", fill: "var(--cor-dourado)", stroke: "var(--cor-realce)", "stroke-width": "2" });
    acrescentar("path", { d: "M-25 -13 Q0 -7 25 -13 L24 -7 Q0 -1 -24 -7Z", fill: "var(--cor-bochecha)" });
    acrescentar("circle", { cx: "0", cy: "-40", r: "4", fill: "var(--cor-realce-secundario)" });
  }
  svg.append(grupo);
}

function aplicarAcessorios(svg, pose, tema) {
  svg.querySelectorAll(".acessorio-boneco").forEach((acessorio) => acessorio.remove());
  const tipo = tema === "natal" || tema === "halloween" || tema === "pascoa"
    || tema === "sol" || tema === "chuva" || tema === "nublado"
    || tema === "ano-novo" || tema === "aniversario"
    ? tema
    : "campo";
  const pontos = PONTOS_ACESSORIOS[pose];
  if (!pontos) return;
  for (const pessoa of ["ele", "ela"]) desenharAcessorio(svg, tipo, pontos[pessoa].cabeca, pontos[pessoa]);
}

async function carregarSvg(caminho) {
  const resposta = await fetch(caminho);
  if (!resposta.ok) throw new Error(`Não foi possível carregar a ilustração ${caminho}.`);
  const texto = await resposta.text();
  const documento = new DOMParser().parseFromString(texto, "image/svg+xml");
  const svg = documento.documentElement;
  if (svg.tagName.toLowerCase() !== "svg" || documento.querySelector("parsererror")) {
    throw new Error(`A ilustração ${caminho} não contém um SVG válido.`);
  }
  return document.importNode(svg, true);
}

export async function iniciarBonecos() {
  const botao = document.querySelector("#bonecos-pose");
  const ilustracao = document.querySelector("#bonecos-ilustracao");
  const yinYang = document.querySelector("#hero-yin-yang");
  const simbolo = await carregarSvg("./assets/yin-yang.svg");
  simbolo.setAttribute("class", "hero-yin-yang-svg");
  simbolo.setAttribute("aria-label", "Símbolo Yin Yang");
  simbolo.setAttribute("role", "img");
  yinYang.append(simbolo);

  const poses = Object.entries(POSES_BONECOS);
  let poseAtual = "";
  let temaActual = document.documentElement.dataset.tema || "campo";

  document.addEventListener("tema:alterado", (evento) => {
    temaActual = evento.detail?.temaEfectivo || evento.detail?.tema || document.documentElement.dataset.tema || "campo";
    const svg = ilustracao.querySelector(".bonecos-svg");
    if (svg) aplicarAcessorios(svg, poseAtual, temaActual);
  });

  async function mudarPose() {
    const disponiveis = poses.filter(([chave]) => chave !== poseAtual);
    const [chave, caminho] = disponiveis[Math.floor(Math.random() * disponiveis.length)];
    const svg = await carregarSvg(caminho);
    svg.setAttribute("class", "bonecos-svg");
    svg.setAttribute("aria-label", `Os bonecos: ${chave.replaceAll("-", " ")}`);
    aplicarAcessorios(svg, chave, temaActual);
    ilustracao.replaceChildren(svg);
    poseAtual = chave;
    ilustracao.classList.remove("pose-anime");
    window.requestAnimationFrame(() => ilustracao.classList.add("pose-anime"));
  }

  botao.addEventListener("click", () => {
    mudarPose().catch((error) => {
      console.error("Não foi possível mudar a pose dos bonecos.", error);
    });
  });
  await mudarPose();
}
