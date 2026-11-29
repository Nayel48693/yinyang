import { POSES_BONECOS } from "./bonecos-config.js";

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

  async function mudarPose() {
    const disponiveis = poses.filter(([chave]) => chave !== poseAtual);
    const [chave, caminho] = disponiveis[Math.floor(Math.random() * disponiveis.length)];
    const svg = await carregarSvg(caminho);
    svg.setAttribute("class", "bonecos-svg");
    svg.setAttribute("aria-label", `Os bonecos: ${chave.replaceAll("-", " ")}`);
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
