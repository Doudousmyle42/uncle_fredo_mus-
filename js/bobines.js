// bobines.js — fiches de film (« bobines ») et projection à la demande,
// partagées par la Cinémathèque (Salle IV, data/films.json) et le bêtisier
// de la Réserve (data/reserve.json).
// Aucun lecteur, aucun script ni aucune requête vers TikTok, Instagram ou
// YouTube n'est émis avant le clic du visiteur sur « Lancer la projection »
// (façade, CLAUDE.md §7.1). Une seule bobine est projetée à la fois sur la
// page, quelle que soit la liste qui la contient.

import { imageVariants, isPending, isSafeUrl, slugify, uniqueIds } from "./data.js";
import { jumpBy } from "./main.js";

// Largeur réelle de l'affiche (voir .cinematheque et .bobine dans
// components.css) : l'écran occupe toute la largeur de la fiche, moins son
// filet de 1 px de chaque côté (négligé). Le conteneur est plafonné à
// 76 rem (--largeur-max) et garde 2 rem de marge de chaque côté dès 768 px.
//   < 480 px     : 100vw − 2 × 1 rem de conteneur
//   480-767 px   : fiche plafonnée à 24 rem
//   768-1439 px  : 2 colonnes, (min(100vw, 76 rem) − 4 rem − 2 rem de gouttière) / 2
//   ≥ 1440 px    : 3 colonnes, (min(100vw, 76 rem) − 4 rem − 2 × 3 rem) / 3
const POSTER_SIZES = [
  "(min-width: 1440px) calc((min(100vw, 76rem) - 10rem) / 3)",
  "(min-width: 768px) calc((min(100vw, 76rem) - 6rem) / 2)",
  "(min-width: 480px) 24rem",
  "calc(100vw - 2rem)",
].join(", ");
// Affiches chargées sans attendre : une par colonne, soit la première rangée.
// Mêmes points de rupture que .cinematheque dans components.css. Trois
// colonnes seulement dès 1440 px : le lecteur Instagram exige ~326 px.
const GRID_COLUMNS = [
  { query: "(min-width: 1440px)", columns: 3 },
  { query: "(min-width: 768px)", columns: 2 },
];
const NUMERIC_YEAR = /^\d{4}$/;

const FALLBACK = {
  title: "Titre en cours d'attribution",
  year: "Année inconnue",
  synopsis: "Le synopsis de cette bobine est en cours de rédaction par le service des archives.",
  restoration: "Bobine en cours de restauration",
};

// Options par défaut : celles de la Cinémathèque (Salle IV)
const DEFAULT_OPTIONS = {
  idPrefix: "film-",          // ancre partageable : #film-01
  inventoryPrefix: "IV",      // cote affichée : Cote IV-01
  label: "Cinémathèque",      // préfixe de l'avertissement en console
  headingLevel: 2,            // niveau du titre de chaque bobine
  aboveFold: true,            // première rangée chargée sans attendre
  landmarks: ".cinematheque__element", // repères de lecture (voir collapseScreen)
};

// Format de l'écran : réserve la place du lecteur avant même le clic (pas de CLS)
const FORMATS = {
  vertical: "bobine__ecran--vertical",       // 9/16 : TikTok, Reels, Shorts
  paysage: "bobine__ecran--paysage",         // 16/9 : YouTube
  publication: "bobine__ecran--publication", // 4/5 : publication Instagram (/p/)
};

// Autorisations accordées au lecteur intégré, par plateforme
const PLAYER_PERMISSIONS =
  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const TIKTOK_ID = /^\d{10,25}$/;
const TIKTOK_ACCOUNT = /^@[A-Za-z0-9._]{1,40}$/;
const INSTAGRAM_CODE = /^[A-Za-z0-9_-]{5,40}$/;
const INSTAGRAM_ACCOUNT = /^[A-Za-z0-9._]{1,40}$/;
const INSTAGRAM_KINDS = ["p", "reel"];

// Projection en cours ({ screen, player, button }) : une seule à la fois.
// Portée du module, invisible hors de ce fichier.
let activeProjection = null;

/* --- Plateformes ---------------------------------------------------------- */

/**
 * youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID.
 * @param {URL} url
 * @param {string[]} segments
 */
function parseYouTube(url, segments) {
  let id = null;
  let format = "paysage";

  if (url.hostname === "youtu.be" && segments.length === 1) {
    [id] = segments;
  } else if (url.hostname !== "youtu.be" && segments.length === 1 && segments[0] === "watch") {
    id = url.searchParams.get("v");
  } else if (url.hostname !== "youtu.be" && segments.length === 2 && segments[0] === "shorts") {
    [, id] = segments;
    format = "vertical";
  }

  if (!id || !YOUTUBE_ID.test(id)) {
    return null;
  }

  return {
    src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`,
    format,
  };
}

/**
 * tiktok.com/@compte/video/1234567890123456789 (identifiant numérique).
 * Lecteur nu « player/v1 » (vidéo seule, 9/16, sans carte ni légende).
 * Paramètres documentés par TikTok (developers.tiktok.com/doc/embed-player) :
 * autoplay=1 lance la lecture, rel=0 ne propose ensuite que les vidéos du
 * même auteur.
 * @param {URL} url
 * @param {string[]} segments
 */
function parseTikTok(url, segments) {
  const [account, kind, id] = segments;

  if (segments.length !== 3 || !TIKTOK_ACCOUNT.test(account) || kind !== "video" || !TIKTOK_ID.test(id)) {
    return null;
  }

  return { src: `https://www.tiktok.com/player/v1/${id}?autoplay=1&rel=0`, format: "vertical" };
}

/**
 * instagram.com/p/CODE/, instagram.com/reel/CODE/, avec ou sans le nom du
 * compte devant (instagram.com/compte/reel/CODE/).
 * @param {URL} url
 * @param {string[]} segments
 */
function parseInstagram(url, segments) {
  const path = segments.length === 3 && INSTAGRAM_ACCOUNT.test(segments[0]) ? segments.slice(1) : segments;
  const [kind, code] = path;

  if (path.length !== 2 || !INSTAGRAM_KINDS.includes(kind) || !INSTAGRAM_CODE.test(code)) {
    return null;
  }

  return {
    src: `https://www.instagram.com/${kind}/${code}/embed/`,
    format: kind === "reel" ? "vertical" : "publication",
    // Pas de lecteur nu chez Instagram : la carte (en-tête, média, pied) a
    // besoin de plus de hauteur que l'affiche, libérée pendant la projection
    card: true,
  };
}

const PLATFORMS = {
  youtube: {
    name: "YouTube",
    hosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
    format: "paysage",
    parse: parseYouTube,
  },
  tiktok: {
    name: "TikTok",
    hosts: ["www.tiktok.com", "tiktok.com"],
    format: "vertical",
    parse: parseTikTok,
  },
  instagram: {
    name: "Instagram",
    hosts: ["www.instagram.com", "instagram.com"],
    format: "vertical",
    parse: parseInstagram,
  },
};

/* --- Utilitaires ---------------------------------------------------------- */

function textOr(value, fallback) {
  return isPending(value) ? fallback : value;
}

function filmTitle(film) {
  return textOr(film.titre, FALLBACK.title);
}

function filmYear(film) {
  return textOr(film.annee, FALLBACK.year).trim();
}

function filmPlatform(film) {
  const key = typeof film.plateforme === "string" ? film.plateforme.trim().toLowerCase() : "";
  // hasOwnProperty.call : la méthode statique équivalente manque avant Safari 15.4
  return Object.prototype.hasOwnProperty.call(PLATFORMS, key) ? PLATFORMS[key] : null;
}

/** Texte alternatif ; à défaut, une description neutre plutôt qu'un alt vide. */
function posterAlt(film) {
  return textOr(film.alt, `Affiche de la bobine « ${filmTitle(film)} »`);
}

/** Champ "affiche" vide : bobine volontairement sans affiche. */
function hasPoster(film) {
  return typeof film.affiche === "string" && film.affiche.trim() !== "" && !isPending(film.affiche);
}

function inventoryNumber(prefix, index) {
  return `${prefix}-${String(index + 1).padStart(2, "0")}`;
}

/* --- Source de la projection ---------------------------------------------- */

/** URL https:// analysable, sans identifiants ni port ; null sinon. */
function toHttpsUrl(value) {
  if (isPending(value) || !isSafeUrl(value)) {
    return null;
  }

  try {
    const url = new URL(value.trim());
    const clean = url.protocol === "https:" && !url.username && !url.password && !url.port;
    return clean ? url : null;
  } catch {
    return null;
  }
}

/**
 * Détermine ce que la bobine peut offrir :
 *   - "projection" : URL reconnue → façade, lecteur au clic et lien externe ;
 *   - "lien"       : URL https:// non reconnue → lien externe seul ;
 *   - "restauration" : URL en attente ou refusée → aucun lien, aucune requête.
 * @param {object} film
 * `platform` est la plateforme déclarée dans le JSON ; `site` nomme le lien
 * externe (nom de la plateforme, ou domaine de l'URL s'il ne lui appartient pas).
 * @returns {{ status: string, platform: object|null, url: URL|null, site: string, embed: object|null, format: string }}
 */
function resolveSource(film) {
  const platform = filmPlatform(film);
  const url = toHttpsUrl(film.url);
  const format = platform?.format ?? "vertical";

  if (!url) {
    return { status: "restauration", platform, url: null, site: "", embed: null, format };
  }

  const knownHost = platform?.hosts.includes(url.hostname) ?? false;
  const segments = url.pathname.split("/").filter(Boolean);
  const embed = knownHost ? platform.parse(url, segments) : null;
  const site = knownHost ? platform.name : url.hostname;

  if (!embed) {
    return { status: "lien", platform, url, site, embed: null, format };
  }

  return { status: "projection", platform, url, site, embed, format: embed.format };
}

/** Champs à fournir, pour un seul avertissement en console. */
function missingFields(film, source) {
  const checks = [
    ["titre", isPending(film.titre)],
    ["année", isPending(film.annee)],
    ["plateforme", !filmPlatform(film)],
    ["url", isPending(film.url)],
    ["url non reconnue", !isPending(film.url) && source.status !== "projection"],
    ["synopsis", isPending(film.synopsis)],
    // "affiche": "" signifie « sans affiche, volontairement » : rien à signaler
    ["affiche", film.affiche !== "" && isPending(film.affiche)],
    ["alt de l'affiche", hasPoster(film) && isPending(film.alt)],
  ];

  return checks.filter(([, missing]) => missing).map(([field]) => field);
}

function warnMissingFields(films, sources, { label, inventoryPrefix }) {
  const report = films
    .map((film, index) => ({
      number: inventoryNumber(inventoryPrefix, index),
      fields: missingFields(film, sources[index]),
    }))
    .filter(({ fields }) => fields.length > 0)
    .map(({ number, fields }) => `${number} (${fields.join(", ")})`);

  if (report.length > 0) {
    console.warn(`${label} — champs à remplir : ${report.join(" ; ")}`);
  }
}

/* --- Identifiants partageables -------------------------------------------- */

/**
 * Base de l'identifiant : le nom de l'affiche (« film-01 »), stable et court ;
 * à défaut, le titre.
 */
function idSource(film) {
  if (hasPoster(film)) {
    const name = film.affiche.split("/").pop().replace(/\.[a-z0-9]+$/i, "");
    const slug = slugify(name);

    if (slug) {
      return slug;
    }
  }

  return isPending(film.titre) ? "sans-titre" : slugify(film.titre) || "sans-titre";
}

/** Avec le préfixe « film- » : « film-01 » reste « film-01 », « soleil » devient « film-soleil ». */
function prefixed(slug, prefix) {
  return slug.startsWith(prefix) ? slug : `${prefix}${slug}`;
}

/* --- Écran : affiche, amorce, façade et lecteur --------------------------- */

const ICON_PLAY = `
  <svg class="bobine__lancer-icone" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <circle cx="24" cy="24" r="22" />
    <circle cx="24" cy="24" r="18" stroke-dasharray="1.5 3" />
    <path d="M19 15v18l15-9z" fill="currentColor" stroke-linejoin="round" />
  </svg>`;

const ICON_REEL = `
  <svg class="bobine__restauration-icone" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <circle cx="20" cy="20" r="17" />
    <circle cx="20" cy="20" r="3" />
    <circle cx="20" cy="9.5" r="4" />
    <circle cx="20" cy="30.5" r="4" />
    <circle cx="9.5" cy="20" r="4" />
    <circle cx="30.5" cy="20" r="4" />
  </svg>`;

/** Amorce de pellicule : trois images de compte à rebours (3, 2, 1), statiques. */
function buildLeader() {
  const leader = document.createElement("div");
  leader.className = "bobine__amorce";
  leader.setAttribute("aria-hidden", "true");

  ["3", "2", "1"].forEach((digit) => {
    const frame = document.createElement("span");
    frame.className = "bobine__amorce-image";
    frame.textContent = digit;
    leader.append(frame);
  });

  return leader;
}

/**
 * @param {object} film
 * @param {{ eager: boolean, priority: boolean, onMissing: () => void }} options
 */
function buildPoster(film, { eager, priority, onMissing }) {
  const image = document.createElement("img");
  const { src, srcset } = imageVariants(film.affiche);

  image.className = "bobine__affiche";
  image.src = src;
  image.srcset = srcset;
  image.sizes = POSTER_SIZES;
  image.alt = posterAlt(film);
  image.decoding = "async";
  image.loading = eager ? "eager" : "lazy";

  if (priority) {
    image.fetchPriority = "high";
  }

  // Affiche pas encore déposée dans /assets
  image.addEventListener("error", onMissing, { once: true });
  return image;
}

function buildPlayer(film, embed) {
  const player = document.createElement("iframe");

  player.className = "bobine__lecteur";
  player.src = embed.src;
  player.title = `Projection : ${filmTitle(film)}`;
  player.loading = "lazy";
  // Les plateformes exigent l'origine du site (et rien de plus) pour servir le lecteur
  player.referrerPolicy = "strict-origin-when-cross-origin";
  // « fullscreen » figure dans allow : allowfullscreen serait redondant (avertissement Chrome)
  player.allow = PLAYER_PERMISSIONS;
  return player;
}

/**
 * Arrête la projection en cours : le lecteur est retiré (la lecture cesse),
 * la façade, restée dans l'écran mais masquée, réapparaît. Si le focus était
 * dans le lecteur, il revient sur le bouton de lancement de cette bobine.
 */
function stopProjection() {
  if (!activeProjection) {
    return;
  }

  const { screen, player, button } = activeProjection;
  const hadFocus = player.contains(document.activeElement) || document.activeElement === player;

  activeProjection = null;
  player.remove();
  screen.classList.remove("bobine__ecran--projection");

  if (hadFocus) {
    button.focus();
  }
}

/**
 * Lance le lecteur dans l'écran et y place le focus. Une seule projection à
 * la fois : la précédente retrouve d'abord sa façade. La façade n'est pas
 * détruite, seulement masquée (.bobine__ecran--projection) : elle peut être
 * rétablie telle quelle, affiche ou amorce comprise.
 */
function startProjection(screen, button, film, embed) {
  if (activeProjection?.screen === screen) {
    return;
  }

  // La bobine arrêtée peut changer de hauteur (carte Instagram rendue à son
  // format) : si elle est au-dessus, l'écran lancé remonterait sous le doigt.
  // Le défilement est compensé comme dans collapseScreen, une fois le nouveau
  // lecteur inséré : la page a alors sa hauteur finale et la compensation
  // n'est pas bornée par le bas de page.
  const before = screen.getBoundingClientRect().top;
  stopProjection();

  const player = buildPlayer(film, embed);
  screen.classList.add("bobine__ecran--projection");
  screen.append(player);

  const shift = screen.getBoundingClientRect().top - before;

  if (shift !== 0) {
    jumpBy({ top: shift });
  }

  activeProjection = { screen, player, button };
  // Le lecteur occupe la place de la façade qui vient d'être activée : il est
  // déjà sous les yeux, inutile de laisser focus() faire défiler la page
  player.focus({ preventScroll: true });
}

function buildLaunchButton(screen, film, embed) {
  const button = document.createElement("button");
  const label = document.createElement("span");
  const hint = document.createElement("span");

  button.type = "button";
  button.className = "bobine__lancer";
  // Plaque en bas de l'écran : icône (constante, décorative) et libellé
  label.className = "bobine__lancer-texte";
  label.innerHTML = ICON_PLAY;
  hint.className = "visuellement-cache";
  hint.textContent = ` : ${filmTitle(film)}`;
  label.append("Lancer la projection", hint);
  button.append(label);
  // Sans { once } : la façade rétablie doit pouvoir relancer la projection
  button.addEventListener("click", () => startProjection(screen, button, film, embed));
  return button;
}

/**
 * Écran de la bobine, ou null s'il n'y a rien à y montrer.
 * Bobine projetable : affiche (ou amorce si elle manque) et bouton de lancement.
 * Bobine non projetable : affiche seule ; si elle manque, l'écran disparaît.
 * @param {object} film
 * @param {object} source résultat de resolveSource
 * @param {{ eager: boolean, priority: boolean, landmarks: string }} options
 */
function buildScreen(film, source, { eager, priority, landmarks }) {
  const playable = source.status === "projection";

  if (!playable && !hasPoster(film)) {
    return null;
  }

  const screen = document.createElement("div");
  screen.className = `bobine__ecran ${FORMATS[source.format]}`;
  screen.classList.toggle("bobine__ecran--instagram", Boolean(source.embed?.card));

  const onMissing = () => {
    if (playable) {
      screen.querySelector(".bobine__affiche")?.replaceWith(buildLeader());
    } else {
      collapseScreen(screen, landmarks);
    }
  };

  screen.append(hasPoster(film) ? buildPoster(film, { eager, priority, onMissing }) : buildLeader());

  if (playable) {
    screen.append(buildLaunchButton(screen, film, source.embed));
  }

  return screen;
}

/* --- Repli d'un écran sans affiche ---------------------------------------- */

/** Hauteur masquée par l'en-tête collant (scroll-padding-top de base.css). */
function readingTop() {
  return Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
}

/**
 * Repère de lecture : le premier qui commence sous l'en-tête ; à défaut
 * (lecture au milieu de la dernière pièce, ex. une longue lettre), le premier
 * encore visible qui ne contient pas l'écran replié (son haut ne bougerait pas).
 * À appeler avant de retirer l'écran (contains exige qu'il soit encore en place).
 * @param {string} landmarks sélecteur des repères
 * @param {Element} screen écran sur le point d'être replié
 */
function firstLandmarkInView(landmarks, screen) {
  const top = readingTop() - 1;
  const items = [...document.querySelectorAll(landmarks)];

  return items.find((item) => item.getBoundingClientRect().top >= top)
    ?? items.find((item) => !item.contains(screen) && item.getBoundingClientRect().bottom > top)
    ?? null;
}

/**
 * Retire l'écran d'une bobine non projetable dont l'affiche est introuvable.
 * Si ce repli décale l'élément en cours de lecture (arrivée par un lien
 * partagé), le défilement est compensé. `landmarks` liste les éléments qui
 * servent de repère : les bobines seules dans la Cinémathèque, toutes les
 * pièces dans la Réserve (une pièce placée sous le bêtisier bouge aussi).
 */
function collapseScreen(screen, landmarks) {
  const anchor = firstLandmarkInView(landmarks, screen);
  const before = anchor?.getBoundingClientRect().top;

  screen.remove();

  const shift = anchor ? anchor.getBoundingClientRect().top - before : 0;

  if (shift !== 0) {
    jumpBy({ top: shift });
  }
}

/* --- Fiche de la bobine --------------------------------------------------- */

function buildParagraph(className, text) {
  const paragraph = document.createElement("p");
  paragraph.className = className;
  paragraph.textContent = text;
  return paragraph;
}

function buildRestorationNotice() {
  const notice = document.createElement("p");
  const text = document.createElement("span");

  notice.className = "bobine__restauration";
  notice.innerHTML = ICON_REEL;
  text.textContent = FALLBACK.restoration;
  notice.append(text);
  return notice;
}

function buildYearValue(film) {
  const year = filmYear(film);
  const value = document.createElement(NUMERIC_YEAR.test(year) ? "time" : "span");

  value.textContent = year;

  if (value.tagName === "TIME") {
    value.dateTime = year;
  }

  return value;
}

function supportLabel(source) {
  if (!source.platform) {
    return "Support non identifié";
  }

  const shape = { vertical: "format vertical", paysage: "format paysage", publication: "format portrait" };
  return `${source.platform.name}, ${shape[source.format]}`;
}

function buildEntry(term, value) {
  const row = document.createElement("div");
  const dt = document.createElement("dt");
  const dd = document.createElement("dd");

  row.className = "bobine__rubrique";
  dt.textContent = term;
  dd.append(value);
  row.append(dt, dd);
  return row;
}

/** Fiche technique : année et support. */
function buildDetails(film, source) {
  const list = document.createElement("dl");
  list.className = "bobine__fiche";
  list.append(buildEntry("Année", buildYearValue(film)), buildEntry("Support", supportLabel(source)));
  return list;
}

function buildExternalLink(source) {
  const link = document.createElement("a");
  const hint = document.createElement("span");

  link.className = "bobine__externe";
  link.href = source.url.href;
  link.target = "_blank";
  link.rel = "noopener";
  hint.className = "visuellement-cache";
  hint.textContent = " (nouvel onglet)";
  link.append(`Voir sur ${source.site}`, hint);
  return link;
}

/** Pied de fiche : cote (lien direct) et, si l'URL est sûre, lien externe. */
function buildFooter(source, id, number) {
  const footer = document.createElement("p");
  const anchor = document.createElement("a");
  const hint = document.createElement("span");

  footer.className = "bobine__pied";
  anchor.className = "bobine__cote";
  anchor.href = `#${id}`;
  hint.className = "visuellement-cache";
  hint.textContent = " (lien direct vers cette bobine)";
  anchor.append(`Cote ${number}`, hint);
  footer.append(anchor);

  if (source.url) {
    footer.append(buildExternalLink(source));
  }

  return footer;
}

function buildBody(film, source, id, number, headingLevel) {
  const body = document.createElement("div");
  const title = document.createElement(`h${headingLevel}`);

  body.className = "bobine__corps";
  title.className = "bobine__titre";
  title.id = `titre-${id}`;
  title.textContent = filmTitle(film);

  body.append(
    title,
    buildDetails(film, source),
    buildParagraph("bobine__synopsis", textOr(film.synopsis, FALLBACK.synopsis)),
    buildFooter(source, id, number)
  );
  return body;
}

/**
 * @param {object} film
 * @param {{ source: object, id: string, number: string, eager: boolean, priority: boolean }} card
 * @param {typeof DEFAULT_OPTIONS} options
 */
function buildCard(film, { source, id, number, eager, priority }, options) {
  const item = document.createElement("li");
  const article = document.createElement("article");
  const screen = buildScreen(film, source, { eager, priority, landmarks: options.landmarks });

  item.className = "cinematheque__element";
  article.className = "bobine";
  // Conteneur de requêtes pour la hauteur de la carte Instagram (components.css)
  article.classList.toggle("bobine--instagram", Boolean(source.embed?.card));
  article.id = id;
  article.setAttribute("aria-labelledby", `titre-${id}`);

  if (screen) {
    article.append(screen);
  }

  if (source.status === "restauration") {
    article.append(buildRestorationNotice());
  }

  article.append(buildBody(film, source, id, number, options.headingLevel));
  item.append(article);
  return item;
}

/** Nombre de colonnes de la grille à la largeur actuelle (1 sous 768 px). */
function gridColumns() {
  return GRID_COLUMNS.find(({ query }) => window.matchMedia(query).matches)?.columns ?? 1;
}

/* --- API ------------------------------------------------------------------- */

/**
 * Remplace le contenu d'une liste (<ol>, <ul>) par un message d'état.
 * @param {HTMLElement} list
 * @param {string} text
 * @param {boolean} [isError]
 */
export function renderListMessage(list, text, isError = false) {
  const message = document.createElement("li");
  message.className = isError ? "etat etat--erreur" : "etat";
  message.textContent = text;

  if (isError) {
    message.setAttribute("role", "alert");
  }

  list.replaceChildren(message);
}

/**
 * Construit les bobines dans la grille (<ol class="cinematheque">), dans
 * l'ordre du tableau, et signale en console les champs à fournir.
 * @param {HTMLElement} grid
 * @param {object[]} films entrées déjà validées (objets uniquement)
 * @param {Partial<typeof DEFAULT_OPTIONS>} [overrides]
 * @returns {HTMLLIElement[]} les éléments de liste créés
 */
export function renderReels(grid, films, overrides = {}) {
  const options = { ...DEFAULT_OPTIONS, ...overrides };
  const sources = films.map(resolveSource);
  const ids = uniqueIds(films.map((film) => prefixed(idSource(film), options.idPrefix)));
  const eagerCount = options.aboveFold ? gridColumns() : 0;

  warnMissingFields(films, sources, options);

  const items = films.map((film, index) => buildCard(film, {
    source: sources[index],
    id: ids[index],
    number: inventoryNumber(options.inventoryPrefix, index),
    eager: index < eagerCount,
    priority: options.aboveFold && index === 0,
  }, options));

  grid.replaceChildren(...items);
  return items;
}
