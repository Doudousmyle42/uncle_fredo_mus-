// cinematheque.js — Salle IV : chargement des bobines (data/films.json),
// ancre partagée et apparition au défilement.
// Le rendu des bobines et la projection à la demande (façade, aucune requête
// vers une plateforme avant le clic) vivent dans bobines.js, partagé avec le
// bêtisier de la Réserve.
// L'ordre du fichier est respecté tel quel. Chaque bobine porte un
// identifiant ancrable (#film-01) pour être partagée seule.

import { loadData, LOADING_ERROR } from "./data.js";
import { revealOnScroll, scrollUnderHeader } from "./main.js";
import { renderReels, renderListMessage } from "./bobines.js";

const TARGET_CLASS = "cinematheque__element--cible";
// Espace (px) entre l'en-tête collant et la bobine visée par un lien partagé
const SCROLL_GAP = 16;

/** Les entrées inexploitables (non-objets) sont écartées sans bloquer la salle. */
function validateFilms(data) {
  if (!Array.isArray(data)) {
    throw new TypeError("films.json doit contenir un tableau de films.");
  }

  return data.filter((film) => film !== null && typeof film === "object");
}

/* --- Ancre partagée et apparition ----------------------------------------- */

function readHashId() {
  try {
    return decodeURIComponent(window.location.hash.slice(1));
  } catch {
    return "";
  }
}

/**
 * Lien partagé vers une bobine (#film-01) : la grille étant construite après
 * le chargement, le navigateur n'a pas pu s'y rendre seul. Défilement
 * explicite sous l'en-tête collant et mise en évidence par une classe,
 * retirée au changement d'ancre.
 */
async function scrollToRequestedReel(grid) {
  const id = readHashId();
  const target = id ? document.getElementById(id) : null;
  const item = target?.closest(".cinematheque__element");

  if (!item || !grid.contains(item)) {
    return;
  }

  item.classList.add(TARGET_CLASS);
  await scrollUnderHeader(item, SCROLL_GAP);
  window.addEventListener("hashchange", () => item.classList.remove(TARGET_CLASS), { once: true });
}

/** Les bobines déjà visibles (ou au-dessus) s'affichent sans animation. */
function revealBelowFold(items) {
  const below = items.filter((item) => item.getBoundingClientRect().top >= window.innerHeight);
  revealOnScroll(below);
}

/* --- Initialisation ------------------------------------------------------- */

async function initCinematheque() {
  const grid = document.querySelector("[data-cinematheque]");

  if (!grid) {
    return;
  }

  let films;

  try {
    films = validateFilms(await loadData("films"));
  } catch (error) {
    console.error(error);
    renderListMessage(grid, LOADING_ERROR, true);
    return;
  }

  if (films.length === 0) {
    renderListMessage(grid, "Les bobines sont parties en restauration. Les séances reprendront sous peu.");
    return;
  }

  const items = renderReels(grid, films);
  await scrollToRequestedReel(grid);
  revealBelowFold(items);
}

initCinematheque();
