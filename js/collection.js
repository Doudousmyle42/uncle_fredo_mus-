// collection.js — Salle III : filtres par aile, galerie et visionneuse.
// L'aile sélectionnée est reflétée dans l'URL (?aile=foodax) pour que chaque
// aile puisse être partagée seule.

import { loadData, isPending, LOADING_ERROR } from "./data.js";
import { revealOnScroll, stopRevealing, setScrollLock, createModal } from "./main.js";
import { buildCartel, buildImage, workTitle, GALLERY_SIZES } from "./oeuvres.js";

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

const state = {
  works: [],
  visible: [],
  triggers: [],
  wing: DEFAULT_WING,
  current: 0,
};

/* --- Utilitaires ---------------------------------------------------------- */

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
    sizes: GALLERY_SIZES,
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
