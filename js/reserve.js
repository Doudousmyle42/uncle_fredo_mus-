// reserve.js — Réserve (salle secrète, non liée dans la navigation) :
// bêtisier, coulisses, photographies déclassées et message personnel de
// Doudou, chargés depuis data/reserve.json.
// Les bobines du bêtisier réutilisent la projection à la demande de la
// Cinémathèque (bobines.js) ; les photos réutilisent le cartel et l'image de
// la Collection (oeuvres.js). Chaque pièce porte un identifiant ancrable
// (#betisier-01, #piece-res-c-01, #lettre) pour être partagée seule.

import { loadData, isPending, slugify, uniqueIds, LOADING_ERROR } from "./data.js";
import { revealOnScroll, scrollUnderHeader } from "./main.js";
import { renderReels, renderListMessage } from "./bobines.js";
import { buildCartel, buildImage, GALLERY_SIZES } from "./oeuvres.js";

// Espace (px) entre l'en-tête collant et la pièce visée par un lien partagé
const SCROLL_GAP = 16;
// Repères de lecture pour la compensation du défilement (bobines.js) : un
// écran replié dans le bêtisier décale aussi les pièces placées dessous
const LANDMARKS = ".cinematheque__element, .reserve__element, .lettre";
// Élément mis en évidence à l'arrivée par un lien partagé, et sa classe
const TARGETS = [
  [".cinematheque__element", "cinematheque__element--cible"],
  [".reserve__element", "reserve__element--cible"],
  [".lettre", "lettre--cible"],
];

const EMPTY_SHELF = "Aucune pièce n'est inventoriée sur cette étagère pour le moment.";
const MISSING_TEXT = ["Pièce en cours", "d'inventaire"];
const DECLASSIFIED = {
  verdict: "Pièce déclassée",
  motif: "Restauration jugée inutile par le comité.",
};
// Ancre de la lettre, posée en JS comme celles des autres pièces : un id
// présent dès le HTML déclencherait le défilement natif (doux) vers le
// fragment, qui entrerait en conflit avec scrollUnderHeader
const LETTER_ID = "lettre";
const LETTER_PENDING =
  "Le contenu de ce pli est en cours de transcription. Le conservateur s'interdit d'en divulguer la teneur.";

// Bêtisier : mêmes champs que data/films.json
const BLOOPER_OPTIONS = {
  idPrefix: "betisier-",
  inventoryPrefix: "RES-B",
  label: "Réserve, bêtisier",
  headingLevel: 3,
  aboveFold: false,
  landmarks: LANDMARKS,
};

// Étagères de photos : mêmes champs que data/collection.json, plus
// "auteur" (coulisses) et "verdict" / "motif" (photos déclassées)
const PHOTO_SHELVES = {
  coulisses: {
    code: "C",
    label: "Réserve, coulisses",
    defaultAuthor: "Photographe de plateau non identifié",
    declassified: false,
  },
  ratees: {
    code: "R",
    label: "Réserve, photos déclassées",
    defaultAuthor: "Fredo.",
    declassified: true,
  },
};

/* --- Utilitaires ---------------------------------------------------------- */

function textOr(value, fallback) {
  return isPending(value) ? fallback : value;
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Rubrique de reserve.json : un tableau d'objets. Une rubrique absente ou
 * malformée est traitée comme vide (avertissement) sans fermer la salle.
 * @param {object} data
 * @param {string} key
 * @returns {object[]}
 */
function readShelf(data, key) {
  const shelf = data[key];

  if (!Array.isArray(shelf)) {
    console.warn(`reserve.json : la rubrique « ${key} » doit être un tableau ; étagère laissée vide.`);
    return [];
  }

  return shelf.filter(isRecord);
}

function validateReserve(data) {
  if (!isRecord(data)) {
    throw new TypeError("reserve.json doit contenir un objet (betisier, coulisses, ratees, message).");
  }

  return {
    betisier: readShelf(data, "betisier"),
    coulisses: readShelf(data, "coulisses"),
    ratees: readShelf(data, "ratees"),
    message: isRecord(data.message) ? data.message : {},
  };
}

/** Champs encore marqués « [À REMPLIR » (ou vides), alt compris s'il manque. */
function pendingFields(entry) {
  const fields = Object.keys(entry).filter((key) => typeof entry[key] === "string" && isPending(entry[key]));

  if (!("alt" in entry)) {
    fields.push("alt");
  }

  return fields;
}

function warnPendingPieces(label, works) {
  const report = works
    .map((work) => ({ id: work.id, fields: pendingFields(work) }))
    .filter(({ fields }) => fields.length > 0)
    .map(({ id, fields }) => `${id} (${fields.join(", ")})`);

  if (report.length > 0) {
    console.warn(`${label} — champs à remplir : ${report.join(" ; ")}`);
  }
}

/* --- Photos : coulisses et pièces déclassées ------------------------------ */

/** Numéro d'inventaire garanti : RES-C-01 si l'"id" du JSON manque. */
function withInventoryNumber(entry, code, index) {
  const fallback = `RES-${code}-${String(index + 1).padStart(2, "0")}`;
  return { ...entry, id: isPending(entry.id) ? fallback : entry.id.trim() };
}

/** Fiche de déclassement : tampon sur papier (le rouge cachet n'est pas lisible sur --charbon). */
function buildDeclassification(work) {
  const slip = document.createElement("div");
  const stamp = document.createElement("p");
  const reason = document.createElement("p");

  slip.className = "declassement";
  stamp.className = "tampon declassement__tampon";
  stamp.textContent = textOr(work.verdict, DECLASSIFIED.verdict);
  reason.className = "declassement__motif";
  reason.textContent = `Motif : ${textOr(work.motif, DECLASSIFIED.motif)}`;
  slip.append(stamp, reason);
  return slip;
}

function buildDirectLink(id, inventory) {
  const link = document.createElement("a");
  const hint = document.createElement("span");

  link.className = "cartel__ancre";
  link.href = `#${id}`;
  hint.className = "visuellement-cache";
  hint.textContent = ` vers la pièce ${inventory}`;
  link.append("Lien direct", hint);
  return link;
}

function buildPiece(work, id, shelf) {
  const item = document.createElement("li");
  const figure = document.createElement("figure");
  const mount = document.createElement("div");
  const frame = document.createElement("div");
  const caption = document.createElement("figcaption");

  item.className = "reserve__element";
  figure.className = "oeuvre reserve__piece";
  figure.id = id;
  mount.className = "reserve__passe-partout";
  frame.className = "oeuvre__cadre";
  frame.append(buildImage(work, { className: "oeuvre__image", sizes: GALLERY_SIZES, missingText: MISSING_TEXT }));
  mount.append(frame);

  caption.className = "cartel";
  caption.append(buildCartel(work, { defaultAuthor: shelf.defaultAuthor }));

  if (shelf.declassified) {
    caption.append(buildDeclassification(work));
  }

  caption.append(buildDirectLink(id, work.id));
  figure.append(mount, caption);
  item.append(figure);
  return item;
}

/**
 * @param {HTMLElement} list
 * @param {object[]} entries
 * @param {typeof PHOTO_SHELVES.coulisses} shelf
 * @param {Set<string>} usedIds ancres déjà attribuées, partagées entre les
 *   étagères : une entrée recopiée d'une étagère à l'autre avec le même "id"
 *   reçoit « -2 » au lieu de dupliquer l'ancre
 * @returns {HTMLLIElement[]}
 */
function renderPhotoShelf(list, entries, shelf, usedIds) {
  if (entries.length === 0) {
    renderListMessage(list, EMPTY_SHELF);
    return [];
  }

  const works = entries.map((entry, index) => withInventoryNumber(entry, shelf.code, index));
  const ids = uniqueIds(works.map((work) => `piece-${slugify(work.id) || shelf.code.toLowerCase()}`), usedIds);
  const items = works.map((work, index) => buildPiece(work, ids[index], shelf));

  warnPendingPieces(shelf.label, works);
  list.replaceChildren(...items);
  return items;
}

/* --- Bêtisier ------------------------------------------------------------- */

function renderBloopers(grid, films) {
  if (films.length === 0) {
    renderListMessage(grid, EMPTY_SHELF);
    return [];
  }

  return renderReels(grid, films, BLOOPER_OPTIONS);
}

/* --- Message de Doudou ---------------------------------------------------- */

/**
 * Paragraphes du message : "texte" est un tableau de paragraphes ou une
 * chaîne (paragraphes séparés par une ligne vide). Les paragraphes encore
 * marqués « [À REMPLIR » ne sont jamais affichés.
 * @param {object} message
 * @returns {{ paragraphs: string[], pending: boolean }}
 */
function letterParagraphs(message) {
  const raw = typeof message.texte === "string" ? message.texte.split(/\n\s*\n/) : message.texte;
  const list = Array.isArray(raw) ? raw : [];
  const paragraphs = list.filter((paragraph) => !isPending(paragraph)).map((paragraph) => paragraph.trim());

  return { paragraphs, pending: list.length === 0 || paragraphs.length < list.length };
}

function buildLetterParagraph(text, className) {
  const paragraph = document.createElement("p");
  paragraph.className = className;
  paragraph.textContent = text;
  return paragraph;
}

/** Signature ou date : remplie si fournie, retirée sinon. Renvoie vrai si affichée. */
function fillOrRemove(node, value) {
  if (!node) {
    return false;
  }

  if (isPending(value)) {
    node.remove();
    return false;
  }

  node.textContent = value.trim();
  return true;
}

function warnPendingLetter(message, pending) {
  const fields = [
    ["texte", pending],
    ["signature", isPending(message.signature)],
    ["date", isPending(message.date)],
  ].filter(([, missing]) => missing).map(([field]) => field);

  if (fields.length > 0) {
    console.warn(`Réserve, message de Doudou — champs à remplir : ${fields.join(", ")}`);
  }
}

/**
 * Remplit la lettre déjà présente dans le HTML (en-tête, tampon et lien
 * direct y sont écrits en dur) : corps, signature et date.
 * @param {HTMLElement} letter
 * @param {object} message
 * @returns {HTMLElement}
 */
function renderLetter(letter, message) {
  const body = letter.querySelector("[data-lettre-corps]");
  const footer = letter.querySelector("[data-lettre-pied]");
  const { paragraphs, pending } = letterParagraphs(message);

  body.replaceChildren(...(paragraphs.length > 0
    ? paragraphs.map((text) => buildLetterParagraph(text, "lettre__paragraphe"))
    : [buildLetterParagraph(LETTER_PENDING, "lettre__attente")]));

  const signed = fillOrRemove(letter.querySelector("[data-lettre-signature]"), message.signature);
  const dated = fillOrRemove(letter.querySelector("[data-lettre-date]"), message.date);

  if (footer) {
    footer.hidden = !signed && !dated;
  }

  letter.id = LETTER_ID;
  warnPendingLetter(message, pending);
  return letter;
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
 * Lien partagé vers une pièce (#piece-res-c-01, #betisier-01, #lettre) : les
 * étagères étant construites après le chargement, le navigateur n'a pas pu
 * s'y rendre seul. Défilement explicite sous l'en-tête collant et mise en
 * évidence par une classe --cible, retirée au changement d'ancre.
 * @param {HTMLElement} main
 */
async function scrollToRequestedPiece(main) {
  const id = readHashId();
  const target = id ? document.getElementById(id) : null;

  if (!target || !main.contains(target)) {
    return;
  }

  const match = TARGETS.find(([selector]) => target.closest(selector));

  // Ancres statiques (titres de section, #contenu) : laissées au navigateur
  if (!match) {
    return;
  }

  const [selector, targetClass] = match;
  const holder = target.closest(selector);

  holder.classList.add(targetClass);
  await scrollUnderHeader(holder, SCROLL_GAP);
  window.addEventListener("hashchange", () => holder.classList.remove(targetClass), { once: true });
}

/** Les pièces déjà visibles (ou au-dessus) s'affichent sans animation. */
function revealBelowFold(items) {
  const below = items.filter((item) => item.getBoundingClientRect().top >= window.innerHeight);
  revealOnScroll(below);
}

/* --- Initialisation ------------------------------------------------------- */

function findContainers() {
  return {
    main: document.querySelector("main"),
    bloopers: document.querySelector("[data-betisier]"),
    backstage: document.querySelector("[data-coulisses]"),
    rejects: document.querySelector("[data-ratees]"),
    letter: document.querySelector("[data-lettre]"),
  };
}

/**
 * Archives inaccessibles : un seul message d'erreur, les autres étagères et
 * la note de projection (sans objet sans bobine) sont masquées.
 */
function renderLoadingError(containers) {
  renderListMessage(containers.bloopers, LOADING_ERROR, true);

  const note = containers.bloopers.closest("section")?.querySelector(".cinematheque__note");

  if (note) {
    note.hidden = true;
  }

  [containers.backstage, containers.rejects, containers.letter].forEach((node) => {
    const section = node.closest("section");

    if (section) {
      section.hidden = true;
    }
  });
}

async function initReserve() {
  const containers = findContainers();

  if (Object.values(containers).some((node) => !node)) {
    return;
  }

  let reserve;

  try {
    reserve = validateReserve(await loadData("reserve"));
  } catch (error) {
    console.error(error);
    renderLoadingError(containers);
    return;
  }

  // Les ancres du bêtisier (« betisier-… ») ne peuvent pas croiser celles des
  // photos (« piece-… ») ni la lettre : seules les étagères B et C partagent
  // ce registre, amorcé avec l'ancre de la lettre par précaution
  const usedIds = new Set([LETTER_ID]);
  const items = [
    ...renderBloopers(containers.bloopers, reserve.betisier),
    ...renderPhotoShelf(containers.backstage, reserve.coulisses, PHOTO_SHELVES.coulisses, usedIds),
    ...renderPhotoShelf(containers.rejects, reserve.ratees, PHOTO_SHELVES.ratees, usedIds),
    renderLetter(containers.letter, reserve.message),
  ];

  await scrollToRequestedPiece(containers.main);
  revealBelowFold(items);
}

initReserve();
