// main.js — initialisation commune à toutes les pages :
// plan du musée (menu mobile), fondu entre les salles, pied de page,
// apparition au défilement, billet d'entrée du Hall, ancres et avis de
// recherche de la page 404. Active aussi les déclencheurs cachés de la
// Réserve (easter-eggs.js) : toutes les pages chargent main.js, y compris la
// 404 (écrit par document.write), ce qui évite une balise de plus par page.

import { loadData, isPending, isSafeUrl } from "./data.js";
import { initEasterEggs } from "./easter-eggs.js";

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

/* --- Défilement instantané ----------------------------------------------- */

// Position laissée par le dernier jumpTo / jumpBy : tout écart ultérieur
// vient du visiteur (ou du navigateur), jamais du site.
let lastJumpY = null;
// Vrai dès qu'un écart a été constaté avant un saut : une compensation
// (jumpBy) postérieure au défilement du visiteur ne l'efface pas.
let userScrolled = false;

/**
 * Défile sans animation, malgré « scroll-behavior: smooth » (base.css).
 * Les navigateurs récents acceptent behavior: "instant". Un WebKit ancien
 * peut refuser cette valeur par une TypeError (règle WebIDL des énumérations) :
 * on neutralise alors le défilement doux le temps d'un appel positionnel,
 * qui est synchrone.
 * @param {"scrollTo" | "scrollBy"} method
 * @param {ScrollToOptions} options
 * @param {[number, number]} fallbackArgs coordonnées (x, y) du repli
 */
function scrollInstantly(method, options, fallbackArgs) {
  if (lastJumpY !== null && Math.abs(window.scrollY - lastJumpY) > 1) {
    userScrolled = true;
  }

  try {
    window[method]({ ...options, behavior: "instant" });
  } catch {
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window[method](...fallbackArgs);
    root.style.scrollBehavior = previous;
  }

  lastJumpY = window.scrollY;
}

/**
 * Amène la page à une position absolue, sans animation.
 * @param {{ top?: number, left?: number }} options
 */
export function jumpTo(options) {
  scrollInstantly("scrollTo", options, [options.left ?? window.scrollX, options.top ?? window.scrollY]);
}

/**
 * Décale la page d'un nombre de pixels, sans animation.
 * @param {{ top?: number, left?: number }} options
 */
export function jumpBy(options) {
  scrollInstantly("scrollBy", options, [options.left ?? 0, options.top ?? 0]);
}

/* --- Ancres partagées ----------------------------------------------------- */

// Attente maximale des polices web avant de mesurer une ancre
const FONT_TIMEOUT = 1000;

/** Attend les polices web, au plus FONT_TIMEOUT ms. */
function waitForFonts() {
  const timeout = new Promise((resolve) => window.setTimeout(resolve, FONT_TIMEOUT));
  return Promise.race([document.fonts?.ready, timeout]);
}

function placeUnderHeader(element, gap) {
  const header = document.querySelector(".entete");
  const offset = (header?.getBoundingClientRect().height ?? 0) + gap;
  jumpTo({ top: element.getBoundingClientRect().top + window.scrollY - offset });
}

/**
 * Amène un élément visé par un lien partagé sous l'en-tête collant, à `gap`
 * px. Calcul explicite plutôt que scrollIntoView : l'élément doit apparaître
 * sous l'en-tête, avec un peu d'air, quel que soit le navigateur.
 * Les polices web (display=swap) peuvent arriver après FONT_TIMEOUT et
 * remettre le texte en page ; overflow-anchor: none empêche alors toute
 * compensation. La position est donc recalculée une fois à
 * document.fonts.ready, sauf si le visiteur a défilé entre-temps : la page
 * n'est plus là où le dernier jumpTo / jumpBy l'a laissée, ou un écart a été
 * constaté avant une compensation (jumpBy) intermédiaire.
 * @param {Element} element
 * @param {number} gap
 */
export async function scrollUnderHeader(element, gap) {
  await waitForFonts();
  placeUnderHeader(element, gap);
  userScrolled = false;

  if (!document.fonts || document.fonts.status === "loaded") {
    return;
  }

  // Recalage différé, sans retenir l'appelant (apparition des éléments)
  document.fonts.ready.then(() => {
    const untouched = !userScrolled && lastJumpY !== null && Math.abs(window.scrollY - lastJumpY) <= 1;

    if (untouched && element.isConnected) {
      placeUnderHeader(element, gap);
    }
  });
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

// État « inert » de chaque élément avant qu'il soit rendu inerte : restauré
// tel quel ensuite, sans libérer un élément déjà inerte pour une autre raison.
const inertBefore = new WeakMap();

function setInert(elements, inert) {
  elements.forEach((element) => {
    if (inert) {
      if (!inertBefore.has(element)) {
        inertBefore.set(element, element.inert === true);
      }

      element.inert = true;
    } else {
      element.inert = inertBefore.get(element) ?? false;
      inertBefore.delete(element);
    }
  });
}

/* --- Piège de focus et fenêtres modales ---------------------------------- */

// Sans « inert » (avant Safari 15.5 ou Firefox 112), l'affectation de
// element.inert est sans effet : un piège de focus manuel prend le relais.
const SUPPORTS_INERT = "inert" in HTMLElement.prototype;
// <dialog>.showModal() n'existe qu'à partir de Safari 15.4 (iOS 15.0 à 15.3,
// navigateurs intégrés d'Instagram et TikTok compris) : repli dans createModal.
const SUPPORTS_DIALOG =
  typeof HTMLDialogElement === "function" && typeof HTMLDialogElement.prototype.showModal === "function";
const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/**
 * Fait boucler Tab et Maj+Tab dans un conteneur (plan ouvert sans inert,
 * visionneuse sans <dialog> natif). À appeler sur un keydown « Tab ».
 * @param {KeyboardEvent} event
 * @param {HTMLElement} container
 */
export function trapFocus(event, container) {
  const focusables = [...container.querySelectorAll(FOCUSABLE)]
    .filter((element) => element.getClientRects().length > 0);

  if (focusables.length === 0) {
    return;
  }

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;

  if (!container.contains(active)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/** Le focus est-il dans un champ de saisie (les flèches y déplacent le curseur) ? */
function isTyping(target) {
  return target instanceof Element && (target.matches("input, textarea, select") || target.isContentEditable);
}

/**
 * Fenêtre modale sur un <dialog>.
 * - Chemin natif : showModal(), Échap et événement « close » du navigateur.
 * - Repli (pas de showModal) : attribut open, rôle dialog et aria-modal,
 *   reste de la page inerte si possible, piège de focus, Échap géré ici.
 * Pendant l'ouverture seulement, un écouteur keydown est posé sur document
 * (et non sur le dialogue) : Safari ne donne pas le focus à un bouton cliqué,
 * qui retombe alors sur <body>, hors du dialogue. Il relaie les autres
 * touches à onKeydown, sauf avec Alt, Ctrl ou Meta et dans un champ de saisie.
 * Dans les deux chemins, onClose est appelé une seule fois par fermeture.
 * @param {HTMLDialogElement} dialog
 * @param {{ onClose: () => void, onKeydown?: (event: KeyboardEvent) => void, fallbackClass?: string }} options
 *   fallbackClass : classe CSS posée en repli (mise en page plein écran)
 * @returns {{ open: () => void, close: () => void }}
 */
export function createModal(dialog, { onClose, onKeydown = () => {}, fallbackClass = "" }) {
  const relay = (event) => {
    if (!event.altKey && !event.ctrlKey && !event.metaKey && !isTyping(event.target)) {
      onKeydown(event);
    }
  };

  if (SUPPORTS_DIALOG) {
    // Échap reste au navigateur (événement « close ») : pas de double fermeture
    dialog.addEventListener("close", () => {
      document.removeEventListener("keydown", relay);
      onClose();
    });

    return {
      open: () => {
        dialog.showModal();
        document.addEventListener("keydown", relay);
      },
      close: () => dialog.close(),
    };
  }

  let background = [];
  const isOpen = () => dialog.hasAttribute("open");

  if (fallbackClass) {
    dialog.classList.add(fallbackClass);
  }

  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");

  const close = () => {
    if (!isOpen()) {
      return;
    }

    document.removeEventListener("keydown", handleKeydown);
    dialog.removeAttribute("open");
    setInert(background, false);
    background = [];
    onClose();
  };

  function handleKeydown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      // Ramène aussi le focus tombé sur <body> après un clic (Safari)
      trapFocus(event, dialog);
    } else {
      relay(event);
    }
  }

  const open = () => {
    if (isOpen()) {
      return;
    }

    dialog.setAttribute("open", "");
    background = [...document.body.children].filter((element) => !element.contains(dialog));
    setInert(background, true);
    // L'attribut autofocus n'est pas appliqué hors <dialog> natif
    (dialog.querySelector("[autofocus]") ?? dialog.querySelector(FOCUSABLE))?.focus();
    document.addEventListener("keydown", handleKeydown);
  };

  return { open, close };
}

/* --- Plan du musée : ouverture et fermeture ------------------------------- */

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
    } else if (event.key === "Tab" && isOpen() && !SUPPORTS_INERT) {
      trapFocus(event, nav);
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

/* --- Avis de recherche (page 404) ----------------------------------------- */

// Au-delà, l'adresse demandée est abrégée : l'avis reste lisible à 375 px
const MAX_ADDRESS_LENGTH = 80;

/**
 * Adresse demandée, décodée pour la lecture (« %C3%A9 » devient « é »).
 * Une adresse mal encodée est affichée telle quelle.
 * @returns {string}
 */
function requestedAddress() {
  const raw = window.location.pathname;

  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Remplit l'avis de recherche : adresse demandée et date du constat.
 * L'adresse vient du visiteur : elle est insérée par textContent uniquement.
 * Ouverte directement (/404.html), la page garde « Non communiquée ».
 */
function initMissingNotice() {
  const address = document.querySelector("[data-adresse-demandee]");
  const date = document.querySelector("[data-date-constat]");
  const path = requestedAddress();

  if (address && !/\/404\.html$/i.test(path)) {
    address.textContent =
      path.length > MAX_ADDRESS_LENGTH ? `${path.slice(0, MAX_ADDRESS_LENGTH - 1)}…` : path;
  }

  if (date) {
    const today = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    // Date locale (toISOString donnerait la date UTC, décalée la nuit)
    date.dateTime = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    date.textContent = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(today);
  }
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

/**
 * Quitte la page vers une adresse du site, avec le fondu au noir de
 * --duree-fondu. Sans fondu si le visiteur a demandé moins d'animations.
 * @param {string} href adresse absolue
 */
function leavePage(href) {
  if (reducedMotion.matches) {
    window.location.href = href;
    return;
  }

  document.body.classList.add("page--sortie");
  window.setTimeout(() => {
    window.location.href = href;
  }, readFadeDuration());
}

function initPageTransitions() {
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");

    if (!link || reducedMotion.matches || !isInternalNavigation(link, event)) {
      return;
    }

    event.preventDefault();
    leavePage(link.href);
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

/* --- Déclencheurs de la Réserve ------------------------------------------ */

/**
 * Interface occupée : plan plein écran ou fenêtre modale ouverte (natif ou
 * repli de createModal). Les déclencheurs cachés y sont ignorés.
 */
function isInterfaceBusy() {
  return document.querySelector(".plan-nav--ouvert, dialog[open], .visionneuse--repli[open]") !== null;
}

/* --- Initialisation ------------------------------------------------------- */

anchorFragmentLinksToPage();
initMuseumMap();
markCurrentPage();
initPageTransitions();
renderYear();
renderFooterLinks();
initTicket();
initMissingNotice();
revealOnScroll(document.querySelectorAll("[data-apparition]"));
initEasterEggs({ isTyping, isBusy: isInterfaceBusy, leavePage });
