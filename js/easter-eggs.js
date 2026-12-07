// easter-eggs.js — déclencheurs cachés de la Réserve (CLAUDE.md §3.3) :
//   1. cinq clics rapprochés sur le buste du logo (data-buste) ;
//   2. le mot « FREDO » tapé au clavier, sur n'importe quelle page ;
//   3. l'adresse directe salles/reserve.html (rien à faire ici).
// Module sans dépendance : main.js lui fournit ce dont il a besoin
// (détection d'un champ de saisie, fondu de sortie, état des fenêtres
// modales). On évite ainsi un import circulaire avec main.js.

// Mot secret, comparé en majuscules (insensible à la casse)
const SECRET_WORD = "FREDO";
// Pause au-delà de laquelle le mot en cours est oublié (ms)
const KEY_PAUSE = 2000;
// Nombre de clics sur le buste et fenêtre glissante dans laquelle ils
// doivent tenir (ms). 2,5 s laissent le temps de cinq tapes franches au
// pouce, mais écartent les clics épars d'un visiteur qui ne cherche rien.
const CLICKS_REQUIRED = 5;
const CLICK_WINDOW = 2500;
// Annonce lue par les lecteurs d'écran avant le départ
const ANNOUNCEMENT = "Accès à la réserve autorisé. Le conservateur vous prie de ne rien toucher.";

// Adresse calculée depuis ce module (racine/js/easter-eggs.js) et non depuis
// la page : elle reste juste depuis le Hall, depuis une salle et depuis la
// 404, dont la balise <base> ne concerne pas import.meta.url.
const RESERVE_URL = new URL("../salles/reserve.html", import.meta.url);

/** Chemin comparable : sans « .html » final (adresses « propres » de Netlify). */
function comparablePath(pathname) {
  return pathname.replace(/\.html$/i, "").toLowerCase();
}

function isOnReserve() {
  return comparablePath(window.location.pathname) === comparablePath(RESERVE_URL.pathname);
}

/** Zone d'annonce invisible (role="status"), créée vide dès le chargement. */
function createAnnouncer() {
  const region = document.createElement("p");
  region.className = "visuellement-cache";
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  document.body.append(region);
  return region;
}

/**
 * Prépare l'ouverture de la Réserve : annonce, puis fondu de sortie.
 * @param {(url: string) => void} leavePage
 * @returns {() => void}
 */
function createReserveOpener(leavePage) {
  const announcer = createAnnouncer();
  let opening = false;

  return () => {
    if (opening || isOnReserve()) {
      return;
    }

    opening = true;
    announcer.textContent = ANNOUNCEMENT;
    leavePage(RESERVE_URL.href);
  };
}

/* --- « FREDO » au clavier ------------------------------------------------- */

/**
 * Écoute le mot secret. Ignorés : touches avec Alt, Ctrl ou Meta, saisie
 * dans un champ, composition (IME), interface occupée (fenêtre modale, plan).
 * Les touches sans caractère (Maj, flèches…) ne cassent pas le mot en cours.
 */
function initSecretWord({ isTyping, isBusy, openReserve }) {
  let buffer = "";
  let lastKeyTime = 0;

  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) {
      return;
    }

    if (isTyping(event.target) || isBusy()) {
      buffer = "";
      return;
    }

    if (event.key.length !== 1 || event.repeat) {
      return;
    }

    if (event.timeStamp - lastKeyTime > KEY_PAUSE) {
      buffer = "";
    }

    lastKeyTime = event.timeStamp;
    buffer = (buffer + event.key.toUpperCase()).slice(-SECRET_WORD.length);

    if (buffer === SECRET_WORD) {
      buffer = "";
      openReserve();
    }
  });
}

/* --- Cinq clics sur le buste ---------------------------------------------- */

/** Relance le frémissement du buste (coupé en CSS sous reduced-motion). */
function shiver(bust) {
  bust.classList.remove("entete__buste--fremit");
  // Lecture forcée de la mise en page : l'animation repart de zéro
  void bust.offsetWidth;
  bust.classList.add("entete__buste--fremit");
}

/**
 * Compte les clics du buste dans une fenêtre glissante. Le buste est un
 * <span> voisin du lien « Les Archives de Fredo », pas un lien : un clic ne
 * déclenche ni navigation ni fondu, et le lien du logo reste intact (clic,
 * toucher, Entrée). L'écouteur est posé sur le buste lui-même : iOS Safari
 * n'émet pas de « click » sur un élément non interactif sans écouteur propre.
 */
function initBustClicks({ openReserve }) {
  const bust = document.querySelector("[data-buste]");

  if (!bust) {
    return;
  }

  let clicks = [];

  bust.addEventListener("click", (event) => {
    const now = event.timeStamp;
    clicks = clicks.filter((time) => now - time < CLICK_WINDOW);
    clicks.push(now);
    shiver(bust);

    if (clicks.length >= CLICKS_REQUIRED) {
      clicks = [];
      openReserve();
    }
  });

  bust.addEventListener("animationend", () => {
    bust.classList.remove("entete__buste--fremit");
  });
}

/**
 * Active les déclencheurs de la Réserve.
 * @param {{
 *   isTyping: (target: EventTarget | null) => boolean,
 *   isBusy: () => boolean,
 *   leavePage: (url: string) => void
 * }} options
 *   isTyping : le focus est-il dans un champ de saisie ?
 *   isBusy : une fenêtre modale ou le plan plein écran est-il ouvert ?
 *   leavePage : quitte la page avec le fondu au noir commun
 */
export function initEasterEggs({ isTyping, isBusy, leavePage }) {
  const openReserve = createReserveOpener(leavePage);
  initSecretWord({ isTyping, isBusy, openReserve });
  initBustClicks({ openReserve });
}
