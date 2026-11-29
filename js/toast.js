export function mostrarToast(texto, { duracao = 5000 } = {}) {
  const toast = document.createElement("div");
  toast.className = "toast-message";
  toast.setAttribute("role", "status");

  const simbolo = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  simbolo.setAttribute("class", "yin-yang-logo");
  simbolo.setAttribute("viewBox", "0 0 100 100");
  simbolo.setAttribute("aria-hidden", "true");
  simbolo.innerHTML = `
    <circle cx="50" cy="50" r="48" fill="var(--cor-realce)"/>
    <path d="M50 2a24 24 0 0 1 0 48 24 24 0 0 0 0 48 48 48 0 0 1 0-96Z" fill="var(--cor-superficie)"/>
    <circle cx="50" cy="26" r="6" fill="var(--cor-realce)"/>
    <circle cx="50" cy="74" r="6" fill="var(--cor-superficie)"/>`;

  const mensagem = document.createElement("span");
  mensagem.textContent = texto;
  toast.append(simbolo, mensagem);
  document.body.append(toast);
  window.setTimeout(() => toast.remove(), duracao);
}
