// legende.js — Salle I : rendu de la frise chronologique (data/legende.json).
// L'ordre du fichier est respecté tel quel : aucun tri, certaines « années »
// ne sont pas des nombres (« Date inconnue », « Aujourd'hui »).
// Chaque étape porte un identifiant ancrable (#annee-1962) pour être
// partagée seule.

import { loadData, imageVariants, isPending, LOADING_ERROR } from "./data.js";
import { revealOnScroll } from "./main.js";

// Largeur réellement occupée par l'image (voir .frise dans components.css)
const IMAGE_SIZES =
  "(min-width: 1440px) 30rem, (min-width: 1024px) 38vw, (min-width: 768px) 36rem, calc(100vw - 6rem)";
const NUMERIC_YEAR = /^\d{3,4}$/;
const MISSING_TEXT = "Document iconographique en cours d'acquisition";
const TARGET_CLASS = "frise__article--cible";
const FONT_TIMEOUT = 1000;
// Espace (px) entre l'en-tête collant et l'étape visée par un lien partagé
const SCROLL_GAP = 16;

// Renvois vers les autres salles détectés dans les textes (« voir Salle II… »).
// Les libellés longs sont essayés avant les courts.
const ROOM_REFERENCES = [
  { label: "Salle II, Archives de presse", href: "presse.html" },
  { label: "Salle III, Collection permanente", href: "collection.html" },
  { label: "Salle IV, Cinémathèque", href: "cinematheque.html" },
  { label: "Bureau du conservateur", href: "bureau.html" },
  { label: "Salle III", href: "collection.html" },
  { label: "Salle II", href: "presse.html" },
  { label: "Salle IV", href: "cinematheque.html" },
];

const ROOM_PATTERN = new RegExp(
  `(?:${ROOM_REFERENCES.map(({ label }) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![A-Za-z])`,
  "g"
);

const ICON_MISSING = `
  <svg class="frise__absente-icone" viewBox="0 0 40 32" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <rect x="2" y="2" width="36" height="28" />
    <rect x="7" y="7" width="26" height="18" stroke-dasharray="2 2" />
    <path d="M12 21l5-6 4 4 3-3 4 5" stroke-width="1.2" />
  </svg>`;

/* --- Utilitaires ---------------------------------------------------------- */

function textOr(value, fallback) {
  return isPending(value) ? fallback : value;
}

function stepYear(step) {
  return textOr(step.annee, "Date inconnue");
}

function stepTitle(step) {
  return textOr(step.titre, "Événement non documenté");
}

/** Texte alternatif ; à défaut, le titre de l'étape plutôt qu'un alt vide. */
function stepAlt(step) {
  return textOr(step.alt, stepTitle(step));
}

/** « Date inconnue » → « date-inconnue », « Aujourd'hui » → « aujourd-hui ». */
function slugify(value) {
  const slug = value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "sans-date";
}

/** Identifiants uniques : une deuxième étape « 1962 » devient « annee-1962-2 ». */
function buildIds(steps) {
  const seen = new Map();

  return steps.map((step) => {
    const base = `annee-${slugify(stepYear(step))}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  });
}

function warnMissingAlts(steps) {
  const missing = steps
    .filter((step) => hasImage(step) && isPending(step.alt))
    .map(stepYear);

  if (missing.length > 0) {
    console.warn(`Frise — texte alternatif à remplir (titre utilisé en attendant) : ${missing.join(", ")}`);
  }
}

/** Les entrées inexploitables (non-objets) sont écartées sans bloquer la frise. */
function validateSteps(data) {
  if (!Array.isArray(data)) {
    throw new TypeError("legende.json doit contenir un tableau d'étapes.");
  }

  return data.filter((step) => step !== null && typeof step === "object");
}

/* --- Année et texte ------------------------------------------------------- */

function buildYear(step, id) {
  const paragraph = document.createElement("p");
  const anchor = document.createElement("a");
  const year = stepYear(step);
  const label = NUMERIC_YEAR.test(year) ? document.createElement("time") : document.createElement("span");
  const hint = document.createElement("span");

  paragraph.className = "frise__annee";
  anchor.className = "frise__ancre";
  anchor.href = `#${id}`;
  label.textContent = year;

  if (label.tagName === "TIME") {
    label.dateTime = year;
  }

  hint.className = "visuellement-cache";
  hint.textContent = " (lien direct vers cette étape)";
  anchor.append(label, hint);
  paragraph.append(anchor);
  return paragraph;
}

function buildTitle(step, id) {
  const title = document.createElement("h2");
  title.className = "frise__titre";
  title.id = `titre-${id}`;
  title.textContent = stepTitle(step);
  return title;
}

function buildRoomLink(label) {
  const link = document.createElement("a");
  link.href = ROOM_REFERENCES.find((room) => room.label === label).href;
  link.textContent = label;
  return link;
}

/** Paragraphe dont les mentions « Salle II… » deviennent des liens. */
function buildText(text) {
  const paragraph = document.createElement("p");
  let cursor = 0;

  paragraph.className = "frise__texte";

  for (const match of text.matchAll(ROOM_PATTERN)) {
    paragraph.append(text.slice(cursor, match.index), buildRoomLink(match[0]));
    cursor = match.index + match[0].length;
  }

  paragraph.append(text.slice(cursor));
  return paragraph;
}

/* --- Illustration ou remplaçant ------------------------------------------- */

/** Champ "image" absent ou vide : étape volontairement sans illustration. */
function hasImage(step) {
  return typeof step.image === "string" && step.image.trim() !== "";
}

function buildMissing() {
  const missing = document.createElement("p");
  const text = document.createElement("span");

  missing.className = "frise__absente";
  missing.innerHTML = ICON_MISSING;
  text.textContent = MISSING_TEXT;
  missing.append(text);
  return missing;
}

function buildFigure(step, eager) {
  const figure = document.createElement("figure");
  const image = document.createElement("img");
  const { src, srcset } = imageVariants(step.image);

  figure.className = "frise__figure";
  image.className = "frise__image";
  image.src = src;
  image.srcset = srcset;
  image.sizes = IMAGE_SIZES;
  image.alt = stepAlt(step);
  image.decoding = "async";
  image.loading = eager ? "eager" : "lazy";

  // Image pas encore déposée dans /assets : remplaçant compact
  image.addEventListener("error", () => collapseFigure(figure), { once: true });

  figure.append(image);
  return figure;
}

/** Hauteur masquée par l'en-tête collant (scroll-padding-top de base.css). */
function readingTop() {
  return Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
}

/** Première étape qui commence dans la zone de lecture (sous l'en-tête). */
function firstStepInView(timeline) {
  const top = readingTop() - 1;
  return [...timeline.querySelectorAll(".frise__article")]
    .find((article) => article.getBoundingClientRect().top >= top) ?? null;
}

/**
 * Remplace un cadre d'image introuvable par le remplaçant compact. Si ce
 * repli décale l'étape en cours de lecture (cadre situé plus haut, par exemple
 * après l'arrivée par un lien #annee-…), le défilement est compensé.
 */
function collapseFigure(figure) {
  const timeline = figure.closest("[data-frise]");

  if (!timeline) {
    return;
  }

  const anchor = firstStepInView(timeline);
  const before = anchor?.getBoundingClientRect().top;

  figure.replaceWith(buildMissing());

  const shift = anchor ? anchor.getBoundingClientRect().top - before : 0;

  if (shift !== 0) {
    window.scrollBy({ top: shift, behavior: "instant" });
  }
}

/** Figure, remplaçant compact (image à fournir) ou rien (pas d'image prévue). */
function buildIllustration(step, eager) {
  if (!hasImage(step)) {
    return null;
  }

  return isPending(step.image) ? buildMissing() : buildFigure(step, eager);
}

/* --- Tampon --------------------------------------------------------------- */

/** Étiquette de papier : le rouge cachet n'est lisible que sur --papier. */
function buildLabel(stamp) {
  const label = document.createElement("p");
  const hidden = document.createElement("span");
  const mark = document.createElement("span");

  label.className = "frise__etiquette";
  hidden.className = "visuellement-cache";
  hidden.textContent = "Mention du conservateur : ";
  mark.className = "tampon frise__tampon";
  mark.textContent = stamp;
  label.append(hidden, mark);
  return label;
}

/* --- Étape et frise ------------------------------------------------------- */

function buildCard(step, id, eager) {
  const card = document.createElement("div");
  card.className = "frise__carte";
  card.append(buildTitle(step, id));

  if (!isPending(step.texte)) {
    card.append(buildText(step.texte));
  }

  const illustration = buildIllustration(step, eager);

  if (illustration) {
    card.append(illustration);
  }

  if (!isPending(step.tampon)) {
    card.append(buildLabel(step.tampon));
  }

  return card;
}

function buildStep(step, id, index) {
  const item = document.createElement("li");
  const article = document.createElement("article");

  item.className = "frise__etape";
  article.className = "frise__article";
  article.id = id;
  article.setAttribute("aria-labelledby", `titre-${id}`);
  article.append(buildYear(step, id), buildCard(step, id, index === 0));
  item.append(article);
  return item;
}

function renderTimeline(timeline, steps) {
  const ids = buildIds(steps);
  const items = steps.map((step, index) => buildStep(step, ids[index], index));

  timeline.replaceChildren(...items);
  timeline.classList.add("frise--chargee");
  return items;
}

function renderError(timeline) {
  const message = document.createElement("li");
  message.className = "etat etat--erreur";
  message.setAttribute("role", "alert");
  message.textContent = LOADING_ERROR;
  timeline.replaceChildren(message);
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
 * Attend les polices web (au plus FONT_TIMEOUT ms) : leur arrivée change la
 * hauteur des étapes et décalerait l'étape visée après le défilement.
 */
function waitForFonts() {
  const timeout = new Promise((resolve) => window.setTimeout(resolve, FONT_TIMEOUT));
  return Promise.race([document.fonts?.ready, timeout]);
}

/**
 * Lien partagé vers une étape (#annee-1962) : la frise étant construite après
 * le chargement, le navigateur n'a pas pu s'y rendre seul, et :target ne
 * s'applique pas. Défilement immédiat (pour que l'apparition ne concerne que
 * les étapes hors écran) et mise en évidence par une classe, retirée dès que
 * le visiteur suit une autre ancre (:target prend alors le relais).
 */
async function scrollToRequestedStep(timeline) {
  const id = readHashId();
  const target = id ? document.getElementById(id) : null;

  if (!target || !timeline.contains(target)) {
    return;
  }

  target.classList.add(TARGET_CLASS);
  await waitForFonts();

  // Calcul explicite plutôt que scrollIntoView : l'année doit apparaître
  // sous l'en-tête collant, avec un peu d'air, quel que soit le navigateur.
  const header = document.querySelector(".entete");
  const offset = (header?.getBoundingClientRect().height ?? 0) + SCROLL_GAP;
  const top = target.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: "instant" });
  window.addEventListener("hashchange", () => target.classList.remove(TARGET_CLASS), { once: true });
}

/** Les étapes déjà visibles (ou au-dessus) s'affichent sans animation. */
function revealBelowFold(items) {
  const below = items.filter((item) => item.getBoundingClientRect().top >= window.innerHeight);
  revealOnScroll(below);
}

/* --- Initialisation ------------------------------------------------------- */

async function initLegend() {
  const timeline = document.querySelector("[data-frise]");

  if (!timeline) {
    return;
  }

  let steps;

  try {
    steps = validateSteps(await loadData("legende"));
  } catch (error) {
    console.error(error);
    renderError(timeline);
    return;
  }

  warnMissingAlts(steps);
  const items = renderTimeline(timeline, steps);
  await scrollToRequestedStep(timeline);
  revealBelowFold(items);
}

initLegend();
