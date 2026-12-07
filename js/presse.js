// presse.js — Salle II : rendu des coupures de presse (data/presse.json)
// et visionneuse de lecture en grand format.
// L'ordre du fichier est respecté tel quel : les dates sont du texte libre.
// Chaque coupure porte un identifiant ancrable (#coupure-1962-soleil) pour
// être partagée seule, et une inclinaison stable, dérivée de son titre.

import { loadData, imageVariants, isPending, LOADING_ERROR } from "./data.js";
import { revealOnScroll, setScrollLock } from "./main.js";

// Largeur réelle de l'image (voir .presse et .coupure dans components.css) :
// écran − marges du conteneur − padding de la vitrine − padding du papier
// − gouttières, divisé par le nombre de colonnes.
//   < 480 px     : 100vw − 2 − 2 − 2 rem
//   480-767 px   : vitrine plafonnée à 30 rem → 30 − 2 − 3 = 25 rem au plus
//   768-1023 px  : 2 colonnes, ((100vw − 4 − 4 − 2) / 2) − 3 rem
//   ≥ 1024 px    : 3 colonnes, ((min(100vw, 76rem) − 4 − 4 − 4) / 3) − 3 rem
//   ≥ 1440 px    : conteneur au maximum (76 rem), gouttières de 3 rem
const CARD_IMAGE_SIZES = [
  "(min-width: 1440px) 18rem",
  "(min-width: 1024px) calc((min(100vw, 76rem) - 21rem) / 3)",
  "(min-width: 768px) calc((100vw - 16rem) / 2)",
  "(min-width: 480px) min(25rem, 100vw - 7rem)",
  "calc(100vw - 6rem)",
].join(", ");
// Visionneuse : coupure de 46 rem au plus, papier de 3 rem de padding dès 768 px
const VIEWER_IMAGE_SIZES =
  "(min-width: 768px) min(40rem, 100vw - 11rem), (min-width: 480px) calc(100vw - 6rem), calc(100vw - 5rem)";
// Images chargées sans attendre : une par colonne du mur, soit la première
// rangée, seule visible au premier écran (CLAUDE.md §7.1 : lazy ailleurs).
// Mêmes points de rupture que .presse dans components.css.
const WALL_COLUMNS = [
  { query: "(min-width: 1024px)", columns: 3 },
  { query: "(min-width: 768px)", columns: 2 },
];
const MISSING_TEXT = "Cliché non reproduit dans cette édition";
const PENDING_DATE = "Date à paraître";
const TARGET_CLASS = "presse__element--cible";
const MAX_ANGLE = 2;     // inclinaison maximale (degrés), CLAUDE.md §4.3
const EDGE_VARIANTS = 3; // nombre de découpes de bord (.coupure--bord-1 à 3)
const FONT_TIMEOUT = 1000;
// Espace (px) entre l'en-tête collant et la coupure visée par un lien partagé
const SCROLL_GAP = 16;

const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];
// Corps commençant par une ponctuation (« « Si cela… ») : pas de lettrine
const LEADING_PUNCTUATION = /^\p{P}/u;
// « 14 mars 1962 », « 1er octobre 1984 », « 1ᵉʳ octobre 1984 »
const FRENCH_DATE = /^(\d{1,2})(?:er|ᵉʳ)?\s+(\p{L}+)\s+(\d{4})$/u;

const ICON_MISSING = `
  <svg class="coupure__absente-icone" viewBox="0 0 40 32" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <rect x="2" y="2" width="36" height="28" />
    <rect x="7" y="7" width="26" height="18" stroke-dasharray="2 2" />
    <path d="M12 21l5-6 4 4 3-3 4 5" stroke-width="1.2" />
  </svg>`;

const state = {
  clippings: [],
  ids: [],
  triggers: [],
  current: 0,
};

/* --- Utilitaires ---------------------------------------------------------- */

function textOr(value, fallback) {
  return isPending(value) ? fallback : value;
}

function clippingTitle(clipping) {
  return textOr(clipping.titre, "Article sans titre");
}

function clippingJournal(clipping) {
  return textOr(clipping.journal, "Journal non identifié");
}

/** Texte alternatif ; à défaut, le titre de l'article plutôt qu'un alt vide. */
function clippingAlt(clipping) {
  return textOr(clipping.alt, clippingTitle(clipping));
}

/** Champ "image" absent ou vide : coupure volontairement sans illustration. */
function hasImage(clipping) {
  return typeof clipping.image === "string" && clipping.image.trim() !== "";
}

/** « 14 mars 1962 » → « 14-mars-1962 », « L'Écho » → « l-echo ». */
function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Hachage FNV-1a (32 bits) : même texte, même nombre, à chaque visite.
 * @param {string} text
 * @returns {number}
 */
function hashText(text) {
  let hash = 0x811c9dc5;

  for (const character of text) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  return hash;
}

/** Inclinaison entre -2° et 2°, au centième de degré, dérivée du titre. */
function clippingAngle(clipping) {
  const hundredths = MAX_ANGLE * 100;
  // Calcul en entiers, division en dernier : « 1.8 » et non « 1.7999999… »
  return ((hashText(clippingTitle(clipping)) % (2 * hundredths + 1)) - hundredths) / 100;
}

/** Découpe de bord (1 à 3), elle aussi dérivée du titre. */
function clippingEdge(clipping) {
  return (Math.floor(hashText(clippingTitle(clipping)) / 1000) % EDGE_VARIANTS) + 1;
}

function warnMissingAlts(clippings) {
  const missing = clippings
    .filter((clipping) => hasImage(clipping) && isPending(clipping.alt))
    .map(clippingTitle);

  if (missing.length > 0) {
    console.warn(`Presse — texte alternatif à remplir (titre utilisé en attendant) : ${missing.join(" ; ")}`);
  }
}

/** Les entrées inexploitables (non-objets) sont écartées sans bloquer la salle. */
function validateClippings(data) {
  if (!Array.isArray(data)) {
    throw new TypeError("presse.json doit contenir un tableau de coupures.");
  }

  return data.filter((clipping) => clipping !== null && typeof clipping === "object");
}

/* --- Identifiants partageables -------------------------------------------- */

/**
 * Base de l'identifiant : le nom de l'image (« 1962-soleil »), stable et
 * court ; à défaut, la date et le journal.
 */
function idSource(clipping) {
  if (hasImage(clipping) && !isPending(clipping.image)) {
    const name = clipping.image.split("/").pop().replace(/\.[a-z0-9]+$/i, "");
    const slug = slugify(name);

    if (slug) {
      return slug;
    }
  }

  const date = isPending(clipping.date) ? "sans-date" : clipping.date;
  return slugify(`${date} ${clippingJournal(clipping)}`) || "sans-titre";
}

/**
 * Identifiants uniques : une deuxième « coupure-1962-soleil » reçoit « -2 »,
 * ou le premier suffixe libre si « coupure-1962-soleil-2 » existe déjà.
 */
function buildIds(clippings) {
  const used = new Set();

  return clippings.map((clipping) => {
    const base = `coupure-${idSource(clipping)}`;
    let id = base;

    for (let count = 2; used.has(id); count += 1) {
      id = `${base}-${count}`;
    }

    used.add(id);
    return id;
  });
}

/* --- Date ----------------------------------------------------------------- */

/** « 14 mars 1962 » → « 1962-03-14 » ; null si la date n'est pas reconnue. */
function toIsoDate(text) {
  const match = text.trim().match(FRENCH_DATE);

  if (!match) {
    return null;
  }

  const [, day, monthName, year] = match;
  const month = MONTHS.indexOf(monthName.toLowerCase()) + 1;

  // Refuse les dates impossibles (« 31 février ») : Date.UTC les reporterait
  const calendar = new Date(Date.UTC(Number(year), month - 1, Number(day)));

  if (month === 0 || calendar.getUTCDate() !== Number(day) || calendar.getUTCMonth() !== month - 1) {
    return null;
  }

  return `${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** <time> si la date est reconnue, sinon texte simple (ou « Date à paraître »). */
function buildDateLabel(clipping) {
  if (isPending(clipping.date)) {
    const pending = document.createElement("span");
    pending.textContent = PENDING_DATE;
    return pending;
  }

  const iso = toIsoDate(clipping.date);
  const label = document.createElement(iso ? "time" : "span");
  label.textContent = clipping.date;

  if (iso) {
    label.dateTime = iso;
  }

  return label;
}

/* --- Illustration ou remplaçant ------------------------------------------- */

function buildMissing() {
  const missing = document.createElement("p");
  const text = document.createElement("span");

  missing.className = "coupure__absente";
  missing.innerHTML = ICON_MISSING;
  text.textContent = MISSING_TEXT;
  missing.append(text);
  return missing;
}

/**
 * @param {object} clipping
 * @param {{ sizes: string, eager: boolean, priority?: boolean, onMissing: (figure: HTMLElement) => void }} options
 */
function buildFigure(clipping, { sizes, eager, priority = false, onMissing }) {
  const figure = document.createElement("figure");
  const image = document.createElement("img");
  const { src, srcset } = imageVariants(clipping.image);

  figure.className = "coupure__figure";
  image.className = "coupure__image";
  image.src = src;
  image.srcset = srcset;
  image.sizes = sizes;
  image.alt = clippingAlt(clipping);
  image.decoding = "async";
  image.loading = eager ? "eager" : "lazy";

  if (priority) {
    image.fetchPriority = "high";
  }

  // Image pas encore déposée dans /assets : remplaçant compact
  image.addEventListener("error", () => onMissing(figure), { once: true });

  figure.append(image);
  return figure;
}

/** Figure, remplaçant compact (image à fournir) ou rien (pas d'image prévue). */
function buildIllustration(clipping, options) {
  if (!hasImage(clipping)) {
    return null;
  }

  return isPending(clipping.image) ? buildMissing() : buildFigure(clipping, options);
}

/** Hauteur masquée par l'en-tête collant (scroll-padding-top de base.css). */
function readingTop() {
  return Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
}

/** Première coupure qui commence dans la zone de lecture (sous l'en-tête). */
function firstClippingInView(wall) {
  const top = readingTop() - 1;
  return [...wall.querySelectorAll(".presse__element")]
    .find((item) => item.getBoundingClientRect().top >= top) ?? null;
}

/**
 * Remplace, sur le mur, une image introuvable par le remplaçant compact. Si ce
 * repli décale la coupure en cours de lecture (après l'arrivée par un lien
 * #coupure-…, par exemple), le défilement est compensé.
 */
function collapseWallFigure(figure) {
  const wall = figure.closest("[data-presse]");

  if (!wall) {
    return;
  }

  const anchor = firstClippingInView(wall);
  const before = anchor?.getBoundingClientRect().top;

  figure.replaceWith(buildMissing());

  const shift = anchor ? anchor.getBoundingClientRect().top - before : 0;

  if (shift !== 0) {
    window.scrollBy({ top: shift, behavior: "instant" });
  }
}

/** Dans la visionneuse, aucun défilement de page à compenser. */
function collapseViewerFigure(figure) {
  figure.replaceWith(buildMissing());
}

/** Nombre de colonnes du mur à la largeur actuelle (1 sous 768 px). */
function wallColumns() {
  return WALL_COLUMNS.find(({ query }) => window.matchMedia(query).matches)?.columns ?? 1;
}

/* --- Coupure -------------------------------------------------------------- */

/** Bandeau du journal : nom entre deux filets, puis date d'édition. */
function buildMasthead(clipping) {
  const masthead = document.createElement("header");
  const journal = document.createElement("p");
  const edition = document.createElement("p");

  masthead.className = "coupure__entete";
  journal.className = "coupure__journal";
  journal.textContent = clippingJournal(clipping);
  edition.className = "coupure__date";
  edition.append(buildDateLabel(clipping));
  masthead.append(journal, edition);
  return masthead;
}

function buildParagraph(className, text) {
  const paragraph = document.createElement("p");
  paragraph.className = className;
  paragraph.textContent = text;
  return paragraph;
}

/**
 * Contenu commun au mur et à la visionneuse : bandeau, titre, chapeau,
 * illustration et corps.
 * @param {HTMLElement} article
 * @param {object} clipping
 * @param {{ titleId: string, figure: object }} options
 */
function fillClipping(article, clipping, { titleId, figure }) {
  const title = document.createElement("h2");
  title.className = "coupure__titre";
  title.id = titleId;
  title.textContent = clippingTitle(clipping);

  article.setAttribute("aria-labelledby", titleId);
  article.classList.add(`coupure--bord-${clippingEdge(clipping)}`);
  article.append(buildMasthead(clipping), title);

  if (!isPending(clipping.chapeau)) {
    article.append(buildParagraph("coupure__chapeau", clipping.chapeau));
  }

  const illustration = buildIllustration(clipping, figure);

  if (illustration) {
    article.append(illustration);
  }

  if (!isPending(clipping.corps)) {
    const body = buildParagraph("coupure__corps", clipping.corps);
    body.classList.toggle("coupure__corps--sans-lettrine", LEADING_PUNCTUATION.test(clipping.corps.trim()));
    article.append(body);
  }
}

/** Pied de vignette : cote (lien direct) et bouton de lecture en grand. */
function buildCardFooter(clipping, id, index) {
  const footer = document.createElement("p");
  const anchor = document.createElement("a");
  const anchorHint = document.createElement("span");
  const trigger = document.createElement("button");
  const triggerHint = document.createElement("span");

  footer.className = "coupure__pied";

  anchor.className = "coupure__cote";
  anchor.href = `#${id}`;
  anchorHint.className = "visuellement-cache";
  anchorHint.textContent = " (lien direct vers cette coupure)";
  anchor.append(`Cote II-${String(index + 1).padStart(2, "0")}`, anchorHint);

  // Le bouton couvre toute la coupure (voir .coupure__agrandir::after)
  trigger.type = "button";
  trigger.className = "coupure__agrandir";
  triggerHint.className = "visuellement-cache";
  triggerHint.textContent = ` : ${clippingTitle(clipping)}`;
  trigger.append("Agrandir", triggerHint);
  trigger.addEventListener("click", () => openViewer(index));
  state.triggers[index] = trigger;

  footer.append(anchor, trigger);
  return footer;
}

function buildCard(clipping, id, index, eagerCount) {
  const item = document.createElement("li");
  const article = document.createElement("article");

  item.className = "presse__element";
  // Posé sur le <li> : hérité par la coupure et par son ombre (::before)
  item.style.setProperty("--coupure-angle", `${clippingAngle(clipping)}deg`);
  article.className = "coupure";
  article.id = id;

  fillClipping(article, clipping, {
    titleId: `titre-${id}`,
    figure: {
      sizes: CARD_IMAGE_SIZES,
      eager: index < eagerCount,
      priority: index === 0,
      onMissing: collapseWallFigure,
    },
  });
  article.append(buildCardFooter(clipping, id, index));
  item.append(article);
  return item;
}

function renderWall(wall) {
  const eagerCount = wallColumns();
  const items = state.clippings.map((clipping, index) => buildCard(clipping, state.ids[index], index, eagerCount));

  wall.replaceChildren(...items);
  return items;
}

function renderError(wall) {
  const message = document.createElement("li");
  message.className = "etat etat--erreur";
  message.setAttribute("role", "alert");
  message.textContent = LOADING_ERROR;
  wall.replaceChildren(message);
}

/* --- Visionneuse (lecture en grand format) -------------------------------- */

/** Exemplaire de consultation : la coupure droite, texte intégral, tampon. */
function buildEnlargedClipping(clipping) {
  const article = document.createElement("article");
  const stamp = document.createElement("p");

  article.className = "coupure coupure--agrandie";
  fillClipping(article, clipping, {
    titleId: "visionneuse-titre",
    figure: { sizes: VIEWER_IMAGE_SIZES, eager: true, onMissing: collapseViewerFigure },
  });

  stamp.className = "tampon coupure__tampon";
  stamp.textContent = "Exemplaire de consultation";
  article.append(stamp);
  return article;
}

function renderViewer() {
  const dialog = document.querySelector("[data-visionneuse]");
  const reader = dialog.querySelector("[data-visionneuse-lecture]");
  const position = dialog.querySelector("[data-visionneuse-position]");
  const announcement = dialog.querySelector("[data-visionneuse-annonce]");
  const clipping = state.clippings[state.current];
  const counter = `${state.current + 1} / ${state.clippings.length}`;

  reader.replaceChildren(buildEnlargedClipping(clipping));
  reader.scrollTop = 0;
  position.textContent = counter;
  announcement.textContent = `${counter} — ${clippingTitle(clipping)}`;
}

function openViewer(index) {
  const dialog = document.querySelector("[data-visionneuse]");
  state.current = index;
  renderViewer();
  // showModal place le focus sur le bouton Fermer (attribut autofocus)
  dialog.showModal();
  setScrollLock("visionneuse", true);
}

function stepViewer(direction) {
  const total = state.clippings.length;
  state.current = (state.current + direction + total) % total;
  renderViewer();
}

function initViewer() {
  const dialog = document.querySelector("[data-visionneuse]");

  dialog.querySelector("[data-visionneuse-precedent]").addEventListener("click", () => stepViewer(-1));
  dialog.querySelector("[data-visionneuse-suivant]").addEventListener("click", () => stepViewer(1));
  dialog.querySelector("[data-visionneuse-fermer]").addEventListener("click", () => dialog.close());

  dialog.addEventListener("keydown", (event) => {
    // Alt+← / Alt+→ (historique du navigateur) et raccourcis : non interceptés
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepViewer(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stepViewer(1);
    }
  });

  // Échap est géré nativement par <dialog>. Le focus revient sur la coupure
  // affichée en dernier, pas forcément sur celle qui a ouvert la visionneuse.
  dialog.addEventListener("close", () => {
    setScrollLock("visionneuse", false);
    state.triggers[state.current]?.focus();
  });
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
 * hauteur des coupures et décalerait la coupure visée après le défilement.
 */
function waitForFonts() {
  const timeout = new Promise((resolve) => window.setTimeout(resolve, FONT_TIMEOUT));
  return Promise.race([document.fonts?.ready, timeout]);
}

/**
 * Lien partagé vers une coupure (#coupure-1962-soleil) : le mur étant
 * construit après le chargement, le navigateur n'a pas pu s'y rendre seul et
 * :target ne s'applique pas. Défilement explicite sous l'en-tête collant et
 * mise en évidence par une classe, retirée au changement d'ancre.
 */
async function scrollToRequestedClipping(wall) {
  const id = readHashId();
  const target = id ? document.getElementById(id) : null;
  const item = target?.closest(".presse__element");

  if (!item || !wall.contains(item)) {
    return;
  }

  item.classList.add(TARGET_CLASS);
  await waitForFonts();

  const header = document.querySelector(".entete");
  const offset = (header?.getBoundingClientRect().height ?? 0) + SCROLL_GAP;
  const top = item.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top, behavior: "instant" });
  window.addEventListener("hashchange", () => item.classList.remove(TARGET_CLASS), { once: true });
}

/** Les coupures déjà visibles (ou au-dessus) s'affichent sans animation. */
function revealBelowFold(items) {
  const below = items.filter((item) => item.getBoundingClientRect().top >= window.innerHeight);
  revealOnScroll(below);
}

/* --- Initialisation ------------------------------------------------------- */

async function initPress() {
  const wall = document.querySelector("[data-presse]");

  if (!wall) {
    return;
  }

  try {
    state.clippings = validateClippings(await loadData("presse"));
  } catch (error) {
    console.error(error);
    renderError(wall);
    return;
  }

  if (state.clippings.length === 0) {
    const empty = document.createElement("li");
    empty.className = "etat";
    empty.textContent = "Les coupures sont parties en restauration. Elles reviendront sous verre sous peu.";
    wall.replaceChildren(empty);
    return;
  }

  warnMissingAlts(state.clippings);
  state.ids = buildIds(state.clippings);
  const items = renderWall(wall);
  initViewer();
  await scrollToRequestedClipping(wall);
  revealBelowFold(items);
}

initPress();
