export const CLOUD_NAME = "SEU_CLOUD_NAME";
export const UPLOAD_PRESET = "SEU_UPLOAD_PRESET";

const TAMANHO_MAXIMO = 1920;
const QUALIDADE = 0.8;

function validarConfiguracao() {
  if (
    !CLOUD_NAME || CLOUD_NAME === "SEU_CLOUD_NAME"
    || !UPLOAD_PRESET || UPLOAD_PRESET === "SEU_UPLOAD_PRESET"
  ) {
    throw new Error("Configure CLOUD_NAME e UPLOAD_PRESET em js/cloudinary.js.");
  }
}

function carregarImagem(file) {
  return createImageBitmap(file);
}

async function comprimirImagem(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Escolhe uma imagem JPEG, PNG ou WebP.");
  }

  const imagem = await carregarImagem(file);
  const escala = Math.min(1, TAMANHO_MAXIMO / Math.max(imagem.width, imagem.height));
  const largura = Math.max(1, Math.round(imagem.width * escala));
  const altura = Math.max(1, Math.round(imagem.height * escala));
  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;

  const contexto = canvas.getContext("2d");
  if (!contexto) {
    imagem.close();
    throw new Error("Não foi possível preparar esta imagem no navegador.");
  }

  try {
    contexto.drawImage(imagem, 0, 0, largura, altura);
  } finally {
    imagem.close();
  }

  let blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", QUALIDADE));
  let formato = "webp";
  if (!blob) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALIDADE));
    formato = "jpg";
  }
  if (!blob) throw new Error("Não foi possível comprimir esta imagem.");

  const nomeBase = file.name.replace(/\.[^.]+$/, "") || "imagem";
  return new File([blob], `${nomeBase}.${formato}`, { type: blob.type });
}

export async function uploadImagem(file, onProgress = () => {}) {
  validarConfiguracao();
  const imagemComprimida = await comprimirImagem(file);
  const dados = new FormData();
  dados.append("file", imagemComprimida);
  dados.append("upload_preset", UPLOAD_PRESET);

  return new Promise((resolve, reject) => {
    const pedido = new XMLHttpRequest();
    pedido.open("POST", `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`);
    pedido.upload.addEventListener("progress", (evento) => {
      if (evento.lengthComputable) onProgress(Math.round((evento.loaded / evento.total) * 100));
    });
    pedido.addEventListener("load", () => {
      let resposta;
      try {
        resposta = JSON.parse(pedido.responseText);
      } catch {
        reject(new Error("O Cloudinary devolveu uma resposta inválida."));
        return;
      }

      if (pedido.status < 200 || pedido.status >= 300) {
        reject(new Error(resposta.error?.message || "O envio para o Cloudinary falhou."));
        return;
      }

      if (!resposta.secure_url || !resposta.public_id) {
        reject(new Error("A resposta do Cloudinary não contém os dados da imagem."));
        return;
      }

      resolve({
        url: resposta.secure_url,
        publicId: resposta.public_id,
        width: resposta.width,
        height: resposta.height
      });
    });
    pedido.addEventListener("error", () => reject(new Error("Falha de rede ao enviar a imagem.")));
    pedido.addEventListener("abort", () => reject(new Error("O envio da imagem foi cancelado.")));
    pedido.send(dados);
  });
}

export function urlImagemCloudinary(url, transformacao = "q_auto,f_auto") {
  return url.replace("/upload/", `/upload/${transformacao}/`);
}
