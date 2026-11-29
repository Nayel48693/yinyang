import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  where
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { db } from "./firebase.js";
import { terminarSessao } from "./auth.js";
import { definirPreferenciaTema, iniciarTemas, obterPreferenciaTema } from "./tema.js";
import { perfilPadrao } from "./casal.js";

const PAGINAS = [
  ["Início", "index.html"],
  ["Recordações", "recordacoes.html"],
  ["Presentes", "presentes.html"],
  ["Cartinhas", "cartinhas.html"],
  ["Galeria", "galeria.html"],
  ["Poupança", "poupanca.html"],
  ["Definições", "definicoes.html"]
];

const SVG_YIN_YANG = `
  <svg class="yin-yang-logo" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="48" fill="currentColor"/>
    <path d="M50 2a24 24 0 0 1 0 48 24 24 0 0 0 0 48 48 48 0 0 1 0-96Z" fill="var(--logo-cutout, #fffdf8)"/>
    <circle cx="50" cy="26" r="6" fill="currentColor"/>
    <circle cx="50" cy="74" r="6" fill="var(--logo-cutout, #fffdf8)"/>
  </svg>`;

const OPCOES_TEMA = [
  ["campo", "Campo e flores"], ["sol", "Dia de sol"], ["chuva", "Dia de chuva"],
  ["nublado", "Dia nublado"], ["noite", "Noite sem estrelas"],
  ["noite-estrelas", "Noite com estrelas"], ["natal", "Natal"],
  ["halloween", "Halloween"], ["pascoa", "Páscoa"], ["ano-novo", "Ano Novo"],
  ["aniversario", "Aniversário"]
];

function escaparHtml(valor) {
  return String(valor).replace(/[&<>"']/g, (caracter) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[caracter]);
}

export async function montarNavbar(utilizador) {
  iniciarTemas(utilizador);
  const navRoot = document.querySelector("#app-navbar");
  const footerRoot = document.querySelector("#app-footer");
  if (!navRoot) return;

  const actual = window.location.pathname.split("/").pop() || "index.html";
  const perfilRef = doc(db, "users", utilizador.uid);
  const valoresBase = perfilPadrao(utilizador.uid);
  const perfilSnapshot = await getDoc(perfilRef);
  const perfilActual = perfilSnapshot.exists() ? perfilSnapshot.data() : {};
  const perfil = {
    nome: perfilActual.nome || utilizador.displayName || valoresBase.nome,
    cor: perfilActual.cor || valoresBase.cor,
    papel: perfilActual.papel || valoresBase.papel
  };
  await setDoc(perfilRef, perfil, { merge: true });
  const nome = perfil.nome;

  navRoot.innerHTML = `
    <header class="site-header">
      <a class="brand" href="./index.html" aria-label="Yin Yang — início">${SVG_YIN_YANG}<span>Yin Yang</span></a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-navigation" aria-label="Abrir menu">
        <span></span><span></span><span></span>
      </button>
      <div class="navigation-wrap" id="site-navigation">
        <nav class="main-nav" aria-label="Navegação principal">
          ${PAGINAS.map(([etiqueta, destino]) => {
            const badge = destino === "cartinhas.html"
              ? '<span id="cartinhas-nao-lidas-navbar" class="letters-unread-count" aria-live="polite" hidden>0</span>'
              : "";
            return `<a href="./${destino}"${actual === destino ? ' aria-current="page"' : ""}>${etiqueta}${badge}</a>`;
          }).join("")}
        </nav>
        <div class="nav-tools">
          <form class="nav-search" role="search" aria-label="Pesquisar no nosso espaço">
            <label class="sr-only" for="site-search">Pesquisar recordações, fotos e cartinhas</label>
            <input id="site-search" type="search" placeholder="Pesquisar..." autocomplete="off">
            <button type="submit" aria-label="Pesquisar">⌕</button>
          </form>
          <a class="chat-link" href="./chat.html" aria-label="Abrir conversa">
            <span class="chat-symbol" aria-hidden="true">☏</span><span class="unread-count" aria-live="polite" hidden>0</span>
          </a>
          <label class="theme-picker-label" for="theme-picker">Tema</label>
          <select id="theme-picker" class="theme-picker" aria-label="Escolher tema">
            ${OPCOES_TEMA.map(([valor, texto]) => `<option value="${valor}">${texto}</option>`).join("")}
          </select>
          <label class="auto-theme"><input id="auto-theme" type="checkbox"> Automático</label>
          <span class="user-greeting">${escaparHtml(nome)}</span>
          <button class="logout-button" type="button">Sair</button>
        </div>
      </div>
    </header>`;

  if (footerRoot) {
    footerRoot.innerHTML = `<footer class="site-footer"><span>${SVG_YIN_YANG}</span><p>Feito com carinho, só para nós.</p></footer>`;
  }

  configurarMenu(navRoot);
  configurarPesquisa(navRoot);
  configurarContadorNaoLidas(navRoot, utilizador);
  configurarContadorCartinhas(navRoot, utilizador);
  configurarTemas(navRoot);

  navRoot.querySelector(".logout-button").addEventListener("click", async () => {
    try {
      await terminarSessao();
      window.location.replace("./login.html");
    } catch (error) {
      console.error("Não foi possível terminar a sessão.", error);
      window.alert("Não foi possível terminar a sessão. Tenta novamente.");
    }
  });
}

function configurarContadorCartinhas(navRoot, utilizador) {
  const badge = navRoot.querySelector("#cartinhas-nao-lidas-navbar");
  if (!badge) return;

  onSnapshot(collection(db, "cartinhas"), (snapshot) => {
    const total = snapshot.docs.filter((cartinha) => {
      const dados = cartinha.data();
      return dados.destinatarioUid === utilizador.uid && dados.aberta !== true;
    }).length;
    badge.textContent = total > 99 ? "99+" : String(total);
    badge.hidden = total === 0;
  }, (erro) => {
    console.error("Não foi possível contar as cartinhas por abrir na navegação.", {
      codigo: erro.code,
      mensagem: erro.message
    }, erro);
  });
}

function configurarMenu(navRoot) {
  const botao = navRoot.querySelector(".menu-toggle");
  const contentor = navRoot.querySelector(".navigation-wrap");
  botao.addEventListener("click", () => {
    const aberto = botao.getAttribute("aria-expanded") !== "true";
    botao.setAttribute("aria-expanded", String(aberto));
    botao.setAttribute("aria-label", aberto ? "Fechar menu" : "Abrir menu");
    contentor.classList.toggle("is-open", aberto);
  });
}

function configurarPesquisa(navRoot) {
  navRoot.querySelector(".nav-search").addEventListener("submit", (evento) => {
    evento.preventDefault();
    const termo = navRoot.querySelector("#site-search").value.trim();
    if (termo) window.location.href = `./recordacoes.html?q=${encodeURIComponent(termo)}`;
  });
}

function configurarContadorNaoLidas(navRoot, utilizador) {
  let porColeccao = { chatNormal: 0, chatEmoji: 0 };
  const badge = navRoot.querySelector(".unread-count");
  const actualizar = () => {
    const total = porColeccao.chatNormal + porColeccao.chatEmoji;
    badge.textContent = total > 99 ? "99+" : String(total);
    badge.hidden = total === 0;
  };

  for (const nomeColeccao of ["chatNormal", "chatEmoji"]) {
    const consulta = query(collection(db, nomeColeccao), where("destinatarioUid", "==", utilizador.uid));
    onSnapshot(consulta, (snapshot) => {
      porColeccao[nomeColeccao] = snapshot.docs.filter((mensagem) => mensagem.data().lida !== true).length;
      actualizar();
    }, (error) => console.error(`Não foi possível contar mensagens em ${nomeColeccao}.`, error));
  }
}

function configurarTemas(navRoot) {
  const select = navRoot.querySelector("#theme-picker");
  const automatico = navRoot.querySelector("#auto-theme");
  const sincronizarControlos = () => {
    const preferencia = obterPreferenciaTema();
    select.value = preferencia.tema;
    automatico.checked = preferencia.modoAutomatico;
    select.disabled = preferencia.modoAutomatico;
  };

  sincronizarControlos();
  document.addEventListener("tema:alterado", sincronizarControlos);
  select.addEventListener("change", async () => {
    try {
      await definirPreferenciaTema({ tema: select.value, modoAutomatico: automatico.checked });
    } catch (error) {
      console.error("Não foi possível guardar o tema partilhado.", error);
      window.alert("O tema foi aplicado neste dispositivo, mas não foi possível sincronizá-lo.");
    }
  });
  automatico.addEventListener("change", async () => {
    try {
      await definirPreferenciaTema({ tema: select.value, modoAutomatico: automatico.checked });
      sincronizarControlos();
    } catch (error) {
      console.error("Não foi possível guardar a preferência de tema.", error);
      window.alert("A preferência foi aplicada neste dispositivo, mas não foi possível sincronizá-la.");
    }
  });
}
