// collection.js — Salle III : filtres par aile, galerie et visionneuse.
// L'aile sélectionnée est reflétée dans l'URL (?aile=foodax) pour que chaque
// aile puisse être partagée seule.

import { loadData, imageVariants, isPending, isSafeUrl, LOADING_ERROR } from "./data.js";
import { revealOnScroll, stopRevealing, setScrollLock, createModal } from "./main.js";

const WINGS = [
  {
    key: "toutes",
    name: "Toutes les ailes",
    description: "L'ensemble de la collection permanente, présenté sans distinction d'époque ni de genre.",
  },
  {
    key: "fredo",
    name: "Aile Fredo.",
    description: "Autoportraits. L'artiste fut, de son propre aveu, son modèle le plus fiable.",
  },
  {
    key: "teranga",
    name: "Aile Teranga",
    description: "Le Sénégal, sa culture et son hospitalité, saisis avec la patience d'un invité qui reste dîner.",
  },
  {
    key: "beaux-arts",
    name: "Aile des Beaux-Arts",
    description: "Travaux artistiques et monochromes. La couleur n'y est admise qu'à titre de visiteuse.",
  },
  {
    key: "dakar-diary",
    name: "Aile Dakar Diary",
    description: "La ville, ses rues et ses soirs. Dakar y pose, la plupart du temps sans le savoir.",
  },
  {
    key: "foodax",
    name: "Aile FOODAX",
    description: "Photographie culinaire. Il est déconseillé de visiter cette aile à jeun.",
  },
  {
    key: "commandes",
    name: "Aile des Commandes",
    description: "Travaux réalisés pour des commanditaires. L'artiste accepte de nouvelles commandes : adressez-vous au Bureau du conservateur.",
  },
];

const DEFAULT_WING = "toutes";
// Vignettes visibles dès le chargement : ni apparition au défilement, ni lazy
const ABOVE_FOLD = 4;
const EAGER_IMAGES = 2;
const ICON_MISSING = `
  <svg class="oeuvre__absente-icone" viewBox="0 0 48 40" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <rect x="3" y="9" width="42" height="28" rx="2" />
    <path d="M16 9l3-6h10l3 6" />
    <circle cx="24" cy="23" r="8" />
    <path d="M4 4l40 34" />
  </svg>`;

const state = {
  works: [],
  visible: [],
  triggers: [],
  wing: DEFAULT_WING,
  current: 0,
};

/* --- Utilitaires ---------------------------------------------------------- */

function textOr(value, fallback) {
  return isPending(value) ? fallback : value;
}

function workTitle(work) {
  return textOr(work.titre, `Œuvre N° ${work.id}`);
}

/** Texte alternatif ; à défaut, le titre (ou le numéro) plutôt qu'un alt vide. */
function workAlt(work) {
  return textOr(work.alt, workTitle(work));
}

function warnMissingAlts(works) {
  const missing = works.filter((work) => isPending(work.alt)).map((work) => work.id);

  if (missing.length > 0) {
    console.warn(`Texte alternatif à remplir (titre utilisé en attendant) : ${missing.join(", ")}`);
  }
}

function readWingFromUrl() {
  const key = new URLSearchParams(window.location.search).get("aile");
  return WINGS.some((wing) => wing.key === key) ? key : DEFAULT_WING;
}

function writeWingToUrl(key) {
  const url = new URL(window.location.href);

  if (key === DEFAULT_WING) {
    url.searchParams.delete("aile");
  } else {
    url.searchParams.set("aile", key);
  }

  window.history.replaceState({}, "", url);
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

function buildCartel(work, { withSource = false } = {}) {
  const cartel = document.createDocumentFragment();
  const lines = [
    ["cartel__inventaire", `N° INV. ${work.id}`],
    ["cartel__titre", `« ${textOr(work.titre, "Sans titre (attribution en cours)")} »`],
    ["cartel__auteur", `Fredo. — ${textOr(work.date_fictive, "date inconnue")}`],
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

function buildMissing(label) {
  const missing = document.createElement("div");
  const hidden = document.createElement("span");
  const text = document.createElement("span");

  missing.className = "oeuvre__absente";
  missing.innerHTML = ICON_MISSING;
  hidden.className = "visuellement-cache";
  hidden.textContent = `${label}. `;
  text.append("Œuvre en cours ", document.createElement("br"), "de restauration");
  missing.append(hidden, text);
  return missing;
}

function buildImage(work, { sizes, eager = false, priority = false, className }) {
  if (isPending(work.image)) {
    return buildMissing(workAlt(work));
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
  image.addEventListener("error", () => image.replaceWith(buildMissing(workAlt(work))), { once: true });

  return image;
}

/* --- Filtres -------------------------------------------------------------- */

function renderFilters(container) {
  const list = document.createElement("div");
  list.className = "filtres__liste";

  WINGS.forEach((wing) => {
    const count = wing.key === DEFAULT_WING
      ? state.works.length
      : state.works.filter((work) => work.aile === wing.key).length;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "filtres__bouton";
    button.dataset.aile = wing.key;
    button.textContent = `${wing.name} (${count})`;
    button.setAttribute("aria-pressed", String(wing.key === state.wing));
    button.addEventListener("click", () => selectWing(wing.key));
    list.append(button);
  });

  container.replaceChildren(list);

  // Lien partagé vers une aile (?aile=…) : en mobile, la liste défile
  // horizontalement, on amène donc le filtre actif dans le champ.
  const active = list.querySelector('[aria-pressed="true"]');

  if (active && state.wing !== DEFAULT_WING) {
    list.scrollLeft = active.offsetLeft - list.offsetLeft;
  }
}

function selectWing(key) {
  state.wing = key;
  writeWingToUrl(key);

  document.querySelectorAll("[data-filtres] [data-aile]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.aile === key));
  });

  renderGallery();
}

/* --- Galerie -------------------------------------------------------------- */

function buildGalleryItem(work, index) {
  const item = document.createElement("li");
  const figure = document.createElement("figure");
  const trigger = document.createElement("button");
  const label = document.createElement("span");
  const frame = document.createElement("div");
  const caption = document.createElement("figcaption");

  item.className = "galerie__element";
  figure.className = "oeuvre";

  // Nom accessible : « Agrandir l'œuvre : » + texte alternatif de l'image
  trigger.type = "button";
  trigger.className = "oeuvre__declencheur";
  trigger.addEventListener("click", () => openLightbox(index));
  label.className = "visuellement-cache";
  label.textContent = "Agrandir l'œuvre : ";

  frame.className = "oeuvre__cadre";
  frame.append(buildImage(work, {
    className: "oeuvre__image",
    sizes: "(min-width: 1440px) 22vw, (min-width: 1024px) 30vw, (min-width: 480px) 46vw, 92vw",
    eager: index < EAGER_IMAGES,
    priority: index === 0,
  }));

  caption.className = "cartel";
  caption.append(buildCartel(work));

  trigger.append(label, frame);
  figure.append(trigger, caption);
  item.append(figure);
  state.triggers[index] = trigger;
  return item;
}

function renderGallery() {
  const gallery = document.querySelector("[data-galerie]");
  const description = document.querySelector("[data-aile-description]");
  const wing = WINGS.find((item) => item.key === state.wing);

  description.textContent = wing.description;
  state.visible = state.wing === DEFAULT_WING
    ? state.works
    : state.works.filter((work) => work.aile === state.wing);
  state.triggers = [];
  stopRevealing(gallery.children);

  if (state.visible.length === 0) {
    const empty = document.createElement("li");
    empty.className = "etat";
    empty.textContent = "Cette aile est momentanément vide. Les œuvres sont parties en restauration.";
    gallery.replaceChildren(empty);
    return;
  }

  const items = state.visible.map(buildGalleryItem);
  gallery.replaceChildren(...items);
  // Les premières vignettes sont affichées d'emblée (LCP)
  revealOnScroll(items.slice(ABOVE_FOLD));
}

/* --- Visionneuse (lightbox) ----------------------------------------------- */

function renderLightbox() {
  const dialog = document.querySelector("[data-visionneuse]");
  const work = state.visible[state.current];
  const frame = dialog.querySelector("[data-visionneuse-cadre]");
  const cartel = dialog.querySelector("[data-visionneuse-cartel]");
  const position = dialog.querySelector("[data-visionneuse-position]");
  const announcement = dialog.querySelector("[data-visionneuse-annonce]");
  const counter = `${state.current + 1} / ${state.visible.length}`;

  frame.replaceChildren(buildImage(work, {
    className: "visionneuse__image",
    sizes: "100vw",
    eager: true,
  }));
  cartel.replaceChildren(buildCartel(work, { withSource: true }));
  position.textContent = counter;
  announcement.textContent = `${counter} — ${workTitle(work)}`;
}

// Fenêtre modale de la visionneuse (<dialog> natif ou repli), créée par initLightbox
let lightbox = null;

function openLightbox(index) {
  state.current = index;
  renderLightbox();
  // Le focus va sur le bouton Fermer (autofocus natif, ou posé par le repli)
  lightbox.open();
  setScrollLock("visionneuse", true);
}

/** Toutes les fermetures (bouton, Échap natif ou de repli) passent par ici. */
function closeLightbox() {
  lightbox.close();
}

/**
 * Fin de fermeture, appelée une seule fois par createModal. Le focus revient
 * sur la vignette de l'œuvre affichée en dernier, pas sur celle qui a ouvert
 * la visionneuse.
 */
function handleLightboxClosed() {
  setScrollLock("visionneuse", false);
  state.triggers[state.current]?.focus();
}

function stepLightbox(direction) {
  const total = state.visible.length;
  state.current = (state.current + direction + total) % total;
  renderLightbox();
}

/**
 * Flèches ← → pendant l'ouverture, relayées par createModal depuis document
 * (Alt, Ctrl, Meta et champs de saisie déjà écartés).
 */
function handleLightboxKeydown(event) {
  if (event.key === "ArrowLeft") {
    stepLightbox(-1);
  } else if (event.key === "ArrowRight") {
    stepLightbox(1);
  }
}

function initLightbox() {
  const dialog = document.querySelector("[data-visionneuse]");
  lightbox = createModal(dialog, {
    onClose: handleLightboxClosed,
    onKeydown: handleLightboxKeydown,
    fallbackClass: "visionneuse--repli",
  });

  dialog.querySelector("[data-visionneuse-precedent]").addEventListener("click", () => stepLightbox(-1));
  dialog.querySelector("[data-visionneuse-suivant]").addEventListener("click", () => stepLightbox(1));
  dialog.querySelector("[data-visionneuse-fermer]").addEventListener("click", closeLightbox);
}

/* --- Initialisation ------------------------------------------------------- */

async function initCollection() {
  const gallery = document.querySelector("[data-galerie]");
  const filters = document.querySelector("[data-filtres]");

  try {
    state.works = await loadData("collection");
  } catch (error) {
    console.error(error);
    const message = document.createElement("li");
    message.className = "etat etat--erreur";
    message.setAttribute("role", "alert");
    message.textContent = LOADING_ERROR;
    gallery.replaceChildren(message);
    return;
  }

  warnMissingAlts(state.works);
  state.wing = readWingFromUrl();
  renderFilters(filters);
  renderGallery();
  initLightbox();
}

initCollection();
