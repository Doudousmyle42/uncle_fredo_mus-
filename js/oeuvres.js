// oeuvres.js — cartel et image d'une œuvre photographique, partagés par la
// Collection permanente (Salle III) et la Réserve (coulisses, photos ratées).
// Une œuvre suit le modèle de data/collection.json (id, titre, date_fictive,
// date_reelle, technique, dimensions, provenance, image, alt, source).

import { imageVariants, isPending, isSafeUrl } from "./data.js";

// Largeur de la vignette dans .galerie (components.css)
export const GALLERY_SIZES = "(min-width: 1440px) 22vw, (min-width: 1024px) 30vw, (min-width: 480px) 46vw, 92vw";

const DEFAULT_MISSING_TEXT = ["Œuvre en cours", "de restauration"];
const ICON_MISSING = `
  <svg class="oeuvre__absente-icone" viewBox="0 0 48 40" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <rect x="3" y="9" width="42" height="28" rx="2" />
    <path d="M16 9l3-6h10l3 6" />
    <circle cx="24" cy="23" r="8" />
    <path d="M4 4l40 34" />
  </svg>`;

/* --- Utilitaires ---------------------------------------------------------- */

function textOr(value, fallback) {
  return isPending(value) ? fallback : value;
}

/**
 * Titre lisible de l'œuvre ; à défaut, son numéro d'inventaire.
 * @param {object} work
 * @returns {string}
 */
export function workTitle(work) {
  return textOr(work.titre, `Œuvre N° ${work.id}`);
}

/** Texte alternatif ; à défaut, le titre (ou le numéro) plutôt qu'un alt vide. */
function workAlt(work) {
  return textOr(work.alt, workTitle(work));
}

/* --- Cartel --------------------------------------------------------------- */

function techniqueLine(work) {
  const technique = textOr(work.technique, "Technique non documentée");
  return isPending(work.dimensions) ? technique : `${technique}, ${work.dimensions}`;
}

function buildSourceLink(url) {
  const link = document.createElement("a");
  link.className = "cartel__source";
  link.href = url.trim();
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = "Voir l'original sur Instagram";
  return link;
}

/**
 * Lignes du cartel (CLAUDE.md §4.3), à placer dans un <figcaption class="cartel">.
 * `defaultAuthor` est affiché si le champ facultatif "auteur" est absent ou
 * en attente (Collection : toujours « Fredo. »).
 * @param {object} work
 * @param {{ withSource?: boolean, defaultAuthor?: string }} [options]
 * @returns {DocumentFragment}
 */
export function buildCartel(work, { withSource = false, defaultAuthor = "Fredo." } = {}) {
  const cartel = document.createDocumentFragment();
  const lines = [
    ["cartel__inventaire", `N° INV. ${work.id}`],
    ["cartel__titre", `« ${textOr(work.titre, "Sans titre (attribution en cours)")} »`],
    ["cartel__auteur", `${textOr(work.auteur, defaultAuthor)} — ${textOr(work.date_fictive, "date inconnue")}`],
    ["cartel__technique", techniqueLine(work)],
    ["cartel__provenance", `${textOr(work.provenance, "Provenance à établir")}.`],
  ];

  if (!isPending(work.date_reelle)) {
    lines.push(["cartel__reel", `Prise de vue réelle : ${work.date_reelle}`]);
  }

  lines.forEach(([modifier, text]) => {
    const line = document.createElement("p");
    line.className = `cartel__ligne ${modifier}`;
    line.textContent = text;
    cartel.append(line);
  });

  if (withSource && !isPending(work.source) && isSafeUrl(work.source)) {
    cartel.append(buildSourceLink(work.source));
  }

  return cartel;
}

/* --- Image ou remplaçant -------------------------------------------------- */

function buildMissing(label, [first, second]) {
  const missing = document.createElement("div");
  const hidden = document.createElement("span");
  const text = document.createElement("span");

  missing.className = "oeuvre__absente";
  missing.innerHTML = ICON_MISSING;
  hidden.className = "visuellement-cache";
  hidden.textContent = `${label}. `;
  text.append(`${first} `, document.createElement("br"), second);
  missing.append(hidden, text);
  return missing;
}

/**
 * Image de l'œuvre (srcset 800w / 1600w) ; tant que la photo n'est pas
 * fournie ou déposée dans /assets, un remplaçant « en cours de restauration »
 * (ou `missingText`, en deux lignes) prend sa place.
 * @param {object} work
 * @param {{ className: string, sizes: string, eager?: boolean, priority?: boolean, missingText?: [string, string] }} options
 * @returns {HTMLElement}
 */
export function buildImage(work, { sizes, eager = false, priority = false, className, missingText = DEFAULT_MISSING_TEXT }) {
  if (isPending(work.image)) {
    return buildMissing(workAlt(work), missingText);
  }

  const { src, srcset } = imageVariants(work.image);
  const image = document.createElement("img");
  image.className = className;
  image.src = src;
  image.srcset = srcset;
  image.sizes = sizes;
  image.alt = workAlt(work);
  image.decoding = "async";
  image.loading = eager ? "eager" : "lazy";

  if (priority) {
    image.fetchPriority = "high";
  }

  // Photo pas encore déposée dans /assets : on affiche le remplaçant
  image.addEventListener("error", () => image.replaceWith(buildMissing(workAlt(work), missingText)), { once: true });

  return image;
}
