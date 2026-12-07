// main.js — initialisation commune à toutes les pages :
// plan du musée (menu mobile), fondu entre les salles, pied de page,
// apparition au défilement, billet d'entrée du Hall et ancres de la page 404.

import { loadData, isPending, isSafeUrl } from "./data.js";

// Doit correspondre au point de bascule de la navigation dans layout.css
const DESKTOP_QUERY = "(min-width: 1024px)";
// Valeur de secours si --duree-fondu (base.css) est illisible
const DEFAULT_FADE_DURATION = 400;
// Libellés des plateformes (pied de page, registre du Bureau)
const PLATFORM_NAMES = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  email: "Courrier électronique",
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const scrollLocks = new Set();
let revealObserver = null;

/* --- Blocage du défilement ------------------------------------------------ */

/**
 * Bloque ou débloque le défilement de la page. Plusieurs composants peuvent
 * le demander (plan, visionneuse) : la page reste bloquée tant qu'au moins
 * l'un d'eux le réclame.
 * @param {string} reason identifiant du demandeur
 * @param {boolean} locked
 */
export function setScrollLock(reason, locked) {
  if (locked) {
    scrollLocks.add(reason);
  } else {
    scrollLocks.delete(reason);
  }

  const blocked = scrollLocks.size > 0;
  document.documentElement.classList.toggle("page--defilement-bloque", blocked);
  document.body.classList.toggle("page--defilement-bloque", blocked);
}

/* --- Plan du musée (menu plein écran sur mobile) -------------------------- */

/**
 * Éléments à rendre inertes quand le plan plein écran est ouvert : tout ce
 * qui est hors de l'en-tête (lien d'évitement, <main>, <footer>, dialogues)
 * et, dans l'en-tête, les voisins du plan (marque, bouton « Plan du musée »).
 */
function elementsOutsideNav(nav) {
  const outsideHeader = [...document.body.children].filter((element) => !element.contains(nav));
  const besideNav = [...nav.parentElement.children].filter((element) => element !== nav);
  return [...outsideHeader, ...besideNav];
}

function setInert(elements, inert) {
  elements.forEach((element) => {
    element.inert = inert;
  });
}

function initMuseumMap() {
  const toggle = document.querySelector("[data-plan-bouton]");
  const nav = document.querySelector("[data-plan-nav]");
  const close = document.querySelector("[data-plan-fermer]");

  if (!toggle || !nav) {
    return;
  }

  const isOpen = () => nav.classList.contains("plan-nav--ouvert");

  const open = () => {
    nav.classList.add("plan-nav--ouvert");
    toggle.setAttribute("aria-expanded", "true");
    setScrollLock("plan", true);
    // Le focus entre dans le plan avant que le bouton ne devienne inerte
    nav.querySelector("a")?.focus();
    setInert(elementsOutsideNav(nav), true);
  };

  const shut = ({ restoreFocus = true } = {}) => {
    if (!isOpen()) {
      return;
    }

    setInert(elementsOutsideNav(nav), false);
    nav.classList.remove("plan-nav--ouvert");
    toggle.setAttribute("aria-expanded", "false");
    setScrollLock("plan", false);

    if (restoreFocus) {
      toggle.focus();
    }
  };

  toggle.addEventListener("click", open);
  close?.addEventListener("click", () => shut());

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      shut();
    }
  });

  // Passage en desktop : on referme le plan plein écran sans voler le focus
  window.matchMedia(DESKTOP_QUERY).addEventListener("change", () => {
    shut({ restoreFocus: false });
  });
}

/* --- Salle courante ------------------------------------------------------- */

function normalizePath(pathname) {
  return pathname.replace(/\/index\.html$/, "/");
}

/** Pose aria-current="page" sur le lien du plan qui mène à la page affichée. */
function markCurrentPage() {
  const links = [...document.querySelectorAll(".plan-nav__lien")];
  const here = normalizePath(window.location.pathname);
  const current = links.find((link) => normalizePath(new URL(link.href).pathname) === here);

  // Aucun lien reconnu (hébergement exotique) : on garde le HTML statique
  if (!current) {
    return;
  }

  links.forEach((link) => {
    if (link === current) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
}

/* --- Ancres internes sous <base> (page 404) -------------------------------- */

/**
 * Sous une balise <base> (404.html), « #contenu » serait résolu depuis la
 * racine du site et mènerait au Hall. On rattache ces ancres à la page
 * affichée. Sans <base>, rien n'est modifié.
 */
function anchorFragmentLinksToPage() {
  if (!document.querySelector("base[href]")) {
    return;
  }

  const here = window.location.href.split("#")[0];
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.href = `${here}${link.getAttribute("href")}`;
  });
}

/* --- Fondu au noir entre les salles --------------------------------------- */

/** Lit --duree-fondu (base.css), en ms ou en s, pour rester synchronisé avec le CSS. */
function readFadeDuration() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--duree-fondu").trim();
  const value = Number.parseFloat(raw);

  if (Number.isNaN(value)) {
    return DEFAULT_FADE_DURATION;
  }

  return raw.endsWith("ms") ? value : value * 1000;
}

function isInternalNavigation(link, event) {
  if (event.defaultPrevented || event.button !== 0) {
    return false;
  }

  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false;
  }

  if (link.target === "_blank" || link.hasAttribute("download")) {
    return false;
  }

  const url = new URL(link.href, window.location.href);
  const samePage = url.pathname === window.location.pathname && url.hash !== "";

  return url.origin === window.location.origin && !samePage;
}

function initPageTransitions() {
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");

    if (!link || reducedMotion.matches || !isInternalNavigation(link, event)) {
      return;
    }

    event.preventDefault();
    document.body.classList.add("page--sortie");
    window.setTimeout(() => {
      window.location.href = link.href;
    }, readFadeDuration());
  });

  // Retour arrière (cache du navigateur) : on rallume la page
  window.addEventListener("pageshow", () => {
    document.body.classList.remove("page--sortie");
  });
}

/* --- Comptes (data/liens.json) -------------------------------------------- */

let linksRequest = null;

/**
 * Charge data/liens.json une seule fois par page : le pied de page et le
 * Bureau du conservateur partagent la même requête.
 * @returns {Promise<object[]>}
 */
export function loadLinks() {
  linksRequest ??= loadData("liens").then((links) => {
    if (!Array.isArray(links)) {
      throw new Error("liens.json : un tableau de comptes est attendu");
    }

    return links;
  });

  return linksRequest;
}

/**
 * Indique si un compte de liens.json peut être affiché : pseudo renseigné,
 * URL fournie et sûre (https: ou mailto:).
 * @param {object} link
 * @returns {boolean}
 */
export function isUsableLink(link) {
  return Boolean(link) && !isPending(link.pseudo) && !isPending(link.url) && isSafeUrl(link.url);
}

/**
 * Libellé lisible d'une plateforme (« instagram » devient « Instagram »).
 * @param {string} platform
 * @returns {string}
 */
export function platformLabel(platform) {
  return PLATFORM_NAMES[platform] ?? platform;
}

/**
 * Crée le lien vers un compte. Les comptes externes s'ouvrent dans un nouvel
 * onglet (rel="noopener") ; l'adresse e-mail reste un simple mailto:.
 * @param {object} link entrée de liens.json, déjà validée par isUsableLink
 * @param {string} text texte visible du lien
 * @returns {HTMLAnchorElement}
 */
export function createAccountAnchor(link, text) {
  const anchor = document.createElement("a");
  anchor.href = link.url.trim();
  anchor.textContent = text;

  if (link.plateforme !== "email") {
    anchor.target = "_blank";
    anchor.rel = "noopener";
  }

  return anchor;
}

/* --- Pied de page --------------------------------------------------------- */

function buildFooterItem(link) {
  const item = document.createElement("li");
  const isMail = link.plateforme === "email";
  const text = isMail ? link.pseudo : `${link.pseudo} · ${platformLabel(link.plateforme)}`;

  item.dataset.lienGenere = "";
  item.append(createAccountAnchor(link, text));
  return item;
}

async function renderFooterLinks() {
  const list = document.querySelector("[data-liens-pied]");

  if (!list) {
    return;
  }

  try {
    const links = await loadLinks();
    const items = links.filter((link) => link.principal && isUsableLink(link)).map(buildFooterItem);

    // Le lien « Bureau du conservateur » écrit dans le HTML est conservé ;
    // les comptes générés lors d'un appel précédent sont remplacés.
    list.querySelectorAll("[data-lien-genere]").forEach((item) => item.remove());
    list.append(...items);
  } catch (error) {
    // Le lien de secours vers le Bureau du conservateur reste affiché
    console.warn(error);
  }
}

function renderYear() {
  document.querySelectorAll("[data-annee]").forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });
}

/* --- Apparition au défilement --------------------------------------------- */

function getRevealObserver() {
  revealObserver ??= new IntersectionObserver(
    (entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting || !entry.target.isConnected) {
          entry.target.classList.add("apparition--visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "0px 0px -10% 0px" }
  );

  return revealObserver;
}

/**
 * Fait apparaître les éléments au défilement. Un seul IntersectionObserver
 * est partagé par toute la page.
 * @param {Iterable<Element>} elements
 */
export function revealOnScroll(elements) {
  const list = [...elements];

  if (reducedMotion.matches || !("IntersectionObserver" in window)) {
    list.forEach((element) => element.classList.add("apparition--visible"));
    return;
  }

  const observer = getRevealObserver();
  list.forEach((element) => {
    element.classList.add("apparition");
    observer.observe(element);
  });
}

/**
 * Cesse d'observer des éléments retirés de la page (ex. galerie refiltrée).
 * @param {Iterable<Element>} elements
 */
export function stopRevealing(elements) {
  if (!revealObserver) {
    return;
  }

  [...elements].forEach((element) => revealObserver.unobserve(element));
}

/* --- Billet d'entrée (Hall) ----------------------------------------------- */

function generateSerial() {
  const values = new Uint32Array(1);
  window.crypto.getRandomValues(values);
  return String(values[0] % 1000000).padStart(6, "0");
}

function fillTicket(ticket, serial) {
  ticket.querySelectorAll("[data-billet-numero]").forEach((node) => {
    node.textContent = serial;
  });

  const today = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date());
  ticket.querySelectorAll("[data-billet-date]").forEach((node) => {
    node.textContent = today;
  });
}

function initTicket() {
  const ticket = document.querySelector("[data-billet]");
  const button = document.querySelector("[data-billet-composter]");
  const message = document.querySelector("[data-billet-message]");

  if (!ticket || !button) {
    return;
  }

  const serial = `FR-${generateSerial()}`;
  fillTicket(ticket, serial);

  button.addEventListener("click", () => {
    // aria-disabled plutôt que disabled : le bouton garde le focus clavier
    if (button.getAttribute("aria-disabled") === "true") {
      return;
    }

    ticket.classList.add("billet--composte");
    button.setAttribute("aria-disabled", "true");
    button.textContent = "Billet composté";

    if (message) {
      message.textContent = `Billet ${serial} validé. Le talon est conservé aux archives. Bonne visite.`;
    }
  });
}

/* --- Initialisation ------------------------------------------------------- */

anchorFragmentLinksToPage();
initMuseumMap();
markCurrentPage();
initPageTransitions();
renderYear();
renderFooterLinks();
initTicket();
revealOnScroll(document.querySelectorAll("[data-apparition]"));
