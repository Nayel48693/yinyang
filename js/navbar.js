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
import { perfilPadrao, outroUid, UID_ELE } from "./casal.js";
import { observarPresencaOutro, textoUltimaVez } from "./presenca.js";

const PAGINAS = [
  ["Início", "index.html"],
  ["Recordações", "recordacoes.html"],
  ["Presentes", "presentes.html"],
  ["Cartinhas", "cartinhas.html"],
  ["Galeria", "galeria.html"],
  ["Poupança", "poupanca.html"],
  ["Definições", "definicoes.html"],
  ["Conversa", "chat.html"]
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
            <svg class="chat-icone" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5.5 3h13A2.5 2.5 0 0 1 21 5.5v8.7a2.5 2.5 0 0 1-2.5 2.5h-7.3l-4.1 3.4a.7.7 0 0 1-1.15-.54v-2.86H5.5A2.5 2.5 0 0 1 3 14.2V5.5A2.5 2.5 0 0 1 5.5 3z"/>
              <g stroke-width="1.15"><circle cx="12" cy="9.85" r="3.7"/><path d="M12 6.15a1.85 1.85 0 0 1 0 3.7a1.85 1.85 0 0 0 0 3.7"/></g>
              <circle cx="12" cy="8" r=".6" fill="currentColor" stroke="none"/><circle cx="12" cy="11.7" r=".6" fill="currentColor" stroke="none"/>
            </svg>
            <span id="navbar-presence-dot" class="presence-dot" aria-hidden="true" hidden></span>
            <span id="navbar-presence-status" class="sr-only" role="status" aria-live="polite"></span>
            <span class="unread-count" aria-live="polite" hidden>0</span>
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
    footerRoot.innerHTML = `
      <footer class="site-footer">
        <a class="footer-brand" href="./index.html" aria-label="Yin Yang — início">${SVG_YIN_YANG}<span>Yin Yang</span></a>
        <p class="footer-copy">Feito com carinho, só para nós</p>
        <nav class="footer-links" aria-label="Ligações rápidas">
          ${PAGINAS.map(([etiqueta, destino]) => `<a href="./${destino}">${etiqueta}</a>`).join("")}
        </nav>
        <small class="footer-year">© ${new Date().getFullYear()}</small>
      </footer>`;
  }

  configurarMenu(navRoot);
  configurarPesquisa(navRoot);
  configurarContadorNaoLidas(navRoot, utilizador);
  configurarContadorCartinhas(navRoot, utilizador);
  configurarPresenca(navRoot, utilizador);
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

function configurarPresenca(navRoot, utilizador) {
  const uidOutro = outroUid(utilizador.uid);
  if (!uidOutro) return;
  const dot = navRoot.querySelector("#navbar-presence-dot");
  const estado = navRoot.querySelector("#navbar-presence-status");
  const chatLink = navRoot.querySelector(".chat-link");
  const pronome = utilizador.uid === UID_ELE ? "Ela" : "Ele";

  observarPresencaOutro(uidOutro, (presenca) => {
    if (presenca.oculta) {
      dot.hidden = true;
      estado.textContent = "Presença oculta";
      chatLink.title = "Presença oculta";
      return;
    }
    dot.hidden = false;
    dot.classList.toggle("is-online", presenca.online);
    dot.classList.toggle("is-offline", !presenca.online);
    const mensagem = presenca.online ? `${pronome} está online` : `${pronome} está offline`;
    estado.textContent = mensagem;
    chatLink.title = presenca.online ? `${pronome} está online 💛` : textoUltimaVez(presenca.ultimaVez);
  }, (erro) => {
    const detalhe = `Não foi possível carregar a presença (${erro?.code || "erro"}): ${erro?.message || "sem detalhes."}`;
    estado.textContent = detalhe;
    chatLink.title = detalhe;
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
    navRoot.querySelector(".chat-link").classList.toggle("has-unread", total > 0);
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
