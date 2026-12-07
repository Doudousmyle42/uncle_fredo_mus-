// bureau.js — Bureau du conservateur : formulaire de requête, registre des
// comptes et coordonnées.
//
// Envoi du formulaire :
// - identifiant Formspree renseigné (attribut data-formspree du <form>) :
//   envoi en POST par fetch vers https://formspree.io/f/<identifiant>, avec
//   « Accept: application/json ». Un échec propose l'envoi par messagerie.
// - identifiant en attente ([À REMPLIR …]) ou mal formé : aucun envoi réseau.
//   La messagerie du visiteur s'ouvre avec la requête préremplie (mailto:),
//   et un lien mailto: reste affiché si aucune messagerie ne s'ouvre.
// Aucune donnée n'est jamais placée dans une URL http(s) : Formspree reçoit
// un corps POST, le mailto: est remis à la messagerie locale du visiteur.

import { isPending, LOADING_ERROR } from "./data.js";
import { loadLinks, isUsableLink, platformLabel, createAccountAnchor } from "./main.js";

const FORMSPREE_ENDPOINT = "https://formspree.io/f/";
// Identifiant Formspree : lettres et chiffres (ex. « xpwzabcd »)
const FORMSPREE_ID = /^[a-z0-9]{6,16}$/i;
// Délai maximal d'attente de Formspree avant de déclarer l'échec
const REQUEST_TIMEOUT = 15000;
// Délai maximal d'attente de liens.json avant un repli par messagerie
const ADDRESS_TIMEOUT = 8000;
const EMAIL_PLATFORM = "email";
const MAILTO_PREFIX = /^mailto:/i;
// Longueur maximale du lien mailto: complet (caractères encodés). Outlook et
// le gestionnaire de protocoles de Windows plafonnent vers 2 000 caractères.
const MAILTO_MAX_LENGTH = 1800;
// Fin de ligne des corps mailto: (RFC 6068 : %0D%0A)
const MAILTO_NEWLINE = "\r\n";
const TRUNCATION_NOTE = "[...] Message abrégé : merci de compléter avant l'envoi.";
// Longueur maximale du nom dans l'objet du courrier (points de code)
const SUBJECT_NAME_MAX = 40;
// Paire valide (gardée) ou moitié d'émoji isolée (remplacée, car
// encodeURIComponent la refuse). Pas de lookbehind : un littéral (?<!…)
// ferait rejeter tout le module par Safari < 16.4 (iOS 15, 16.0 à 16.3).
const SURROGATE = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g;

const STATUS = {
  sending: "Votre requête est en cours d'acheminement vers le bureau…",
  success:
    "Votre requête a bien été transmise. Le conservateur l'a déposée sur le bureau du photographe.",
  failure: "Le pli s'est égaré en chemin : votre requête n'a pas été envoyée.",
  failureHint: "Vous pouvez l'expédier depuis votre propre messagerie :",
  mailto:
    "Votre messagerie s'ouvre avec la requête préremplie. Il ne vous reste qu'à l'envoyer.",
  mailtoHint: "Si rien ne s'ouvre, écrivez directement à",
  preparing: "Le conservateur prépare votre courrier…",
  bodyOmitted:
    "Votre requête était trop longue pour être préremplie : la messagerie s'ouvre avec le seul objet. Recopiez-y votre message avant l'envoi.",
  truncated:
    "Votre message dépassait la longueur admise par les messageries : il a été abrégé. Complétez-le avant l'envoi.",
  noAddress:
    "Le bureau ne dispose pas encore d'adresse de correspondance. Contactez le photographe par l'un des comptes du registre.",
};

const MODE_HINT = {
  formspree: "Votre requête sera transmise directement au photographe.",
  mailto: "L'envoi ouvrira votre messagerie, avec la requête déjà rédigée.",
};

// Messages d'erreur par champ, selon l'état de validité natif (ValidityState)
const FIELD_MESSAGES = {
  nom: {
    valueMissing: "Veuillez indiquer votre nom.",
    tooLong: "Votre nom dépasse la longueur admise par le registre.",
  },
  email: {
    valueMissing: "Veuillez indiquer votre adresse e-mail.",
    typeMismatch: "Cette adresse e-mail semble incomplète (exemple : nom@domaine.com).",
  },
  prestation: {
    valueMissing: "Veuillez choisir l'objet de votre requête.",
  },
  date: {
    badInput: "Cette date n'est pas valide.",
    rangeUnderflow: "La date souhaitée ne peut pas être déjà passée.",
  },
  message: {
    valueMissing: "Veuillez rédiger votre message.",
    tooShort: "Votre message est un peu court pour être versé au registre.",
    tooLong: "Votre message dépasse la longueur admise par le registre.",
  },
};

const VALIDITY_KEYS = ["valueMissing", "typeMismatch", "badInput", "rangeUnderflow", "tooShort", "tooLong"];

/* --- Données ---------------------------------------------------------------- */

/**
 * Lit l'identifiant Formspree du formulaire. Renvoie null tant qu'il est en
 * attente ou mal formé (le formulaire se replie alors sur mailto:).
 * @param {HTMLFormElement} form
 * @returns {string | null}
 */
function readFormspreeId(form) {
  const value = form.dataset.formspree ?? "";

  if (isPending(value)) {
    return null;
  }

  if (!FORMSPREE_ID.test(value.trim())) {
    console.warn(`Bureau : identifiant Formspree « ${value} » non reconnu, envoi par messagerie.`);
    return null;
  }

  return value.trim();
}

/**
 * Adresse e-mail de correspondance : premier compte « email » utilisable.
 * @param {object[]} links
 * @returns {object | null}
 */
function findEmailLink(links) {
  return links.find((link) => link.plateforme === EMAIL_PLATFORM && isUsableLink(link)) ?? null;
}

/** « mailto:nom@domaine.com?subject=… » devient « nom@domaine.com ». */
function emailAddress(link) {
  return link.url.trim().replace(MAILTO_PREFIX, "").split("?")[0];
}

/** Date du jour au format des champs date (AAAA-MM-JJ), en heure locale. */
function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatLongDate(iso) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(`${iso}T00:00`));
}

/**
 * Remplace les moitiés d'émoji isolées par U+FFFD, sans toucher aux paires
 * valides (String.prototype.toWellFormed quand le navigateur le connaît).
 * @param {string} value
 * @returns {string}
 */
function toWellFormed(value) {
  return typeof value.toWellFormed === "function"
    ? value.toWellFormed()
    : value.replace(SURROGATE, (match) => (match.length === 2 ? match : "\uFFFD"));
}

/** Abrège un texte à `max` points de code (sans couper un émoji). */
function abbreviate(text, max) {
  const characters = Array.from(text);
  return characters.length <= max ? text : `${characters.slice(0, max).join("").trimEnd()}…`;
}

/**
 * Valeurs saisies, prêtes à être rédigées dans un courrier.
 * @param {HTMLFormElement} form
 */
function readRequest(form) {
  const { nom, email, prestation, date, message } = form.elements;

  const clean = (value) => toWellFormed(value).trim();

  return {
    name: clean(nom.value),
    email: clean(email.value),
    service: clean(prestation.selectedOptions[0]?.textContent ?? prestation.value),
    date: date.value ? formatLongDate(date.value) : "",
    message: clean(message.value),
  };
}

function buildSubject(request) {
  return `Requête : ${request.service} — ${abbreviate(request.name, SUBJECT_NAME_MAX)}`;
}

/**
 * Corps du courrier : les métadonnées d'abord (jamais tronquées), puis le
 * message, éventuellement abrégé.
 */
function buildMailBody(request, message) {
  return [
    `Nom : ${request.name}`,
    `Adresse de réponse : ${request.email}`,
    `Objet de la requête : ${request.service}`,
    `Date souhaitée : ${request.date || "non précisée"}`,
    "",
    message,
  ].join(MAILTO_NEWLINE);
}

/**
 * Lien mailto: prérempli (objet et corps) vers l'adresse du bureau, plafonné
 * à MAILTO_MAX_LENGTH caractères encodés :
 * - au-delà, seul le message est abrégé (recherche dichotomique) ;
 * - si les métadonnées seules dépassent encore, le corps est abandonné et le
 *   lien ne porte que l'objet (bodyOmitted) ;
 * - si même l'adresse et l'objet dépassent, null (aucun lien prérempli).
 * @param {string} address
 * @param {ReturnType<typeof readRequest>} request
 * @returns {{ href: string, truncated: boolean, bodyOmitted: boolean } | null}
 */
function buildMailto(address, request) {
  const subjectOnly = `mailto:${address}?subject=${encodeURIComponent(buildSubject(request))}`;
  const hrefFor = (message) => `${subjectOnly}&body=${encodeURIComponent(buildMailBody(request, message))}`;
  const fits = (href) => href.length <= MAILTO_MAX_LENGTH;
  const full = hrefFor(request.message);

  if (fits(full)) {
    return { href: full, truncated: false, bodyOmitted: false };
  }

  // Array.from : on ne coupe jamais au milieu d'un caractère (émoji, etc.)
  const characters = Array.from(request.message);
  const abridged = (count) =>
    `${characters.slice(0, count).join("").trimEnd()}${MAILTO_NEWLINE}${TRUNCATION_NOTE}`;

  if (fits(hrefFor(abridged(0)))) {
    let low = 0;
    let high = characters.length;

    while (low < high) {
      const middle = Math.ceil((low + high) / 2);

      if (fits(hrefFor(abridged(middle)))) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }

    return { href: hrefFor(abridged(low)), truncated: true, bodyOmitted: false };
  }

  return fits(subjectOnly) ? { href: subjectOnly, truncated: true, bodyOmitted: true } : null;
}

/* --- Validation ------------------------------------------------------------ */

function errorNodeFor(field) {
  return document.getElementById(`${field.id}-erreur`);
}

function messageFor(field) {
  const messages = FIELD_MESSAGES[field.name] ?? {};
  const key = VALIDITY_KEYS.find((name) => field.validity[name]);
  return (key && messages[key]) || field.validationMessage;
}

/**
 * Affiche (ou efface) l'erreur d'un champ, reliée par aria-describedby.
 * @param {HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement} field
 * @returns {boolean} true si le champ est valide
 */
function checkField(field) {
  // Un champ obligatoire fait uniquement d'espaces passe « required » : refusé
  const blank = field.required && field.value !== "" && field.value.trim() === "";
  field.setCustomValidity?.(blank ? (FIELD_MESSAGES[field.name]?.valueMissing ?? "Champ vide.") : "");

  const valid = field.checkValidity();
  const errorNode = errorNodeFor(field);

  if (errorNode) {
    errorNode.textContent = valid ? "" : messageFor(field);
  }

  if (valid) {
    field.removeAttribute("aria-invalid");
  } else {
    field.setAttribute("aria-invalid", "true");
  }

  return valid;
}

/**
 * Valide tous les champs et place le focus sur le premier champ fautif.
 * @param {HTMLFormElement} form
 * @returns {boolean}
 */
function validateForm(form) {
  const fields = [...form.querySelectorAll("[data-champ]")];
  const invalid = fields.filter((field) => !checkField(field));

  invalid[0]?.focus();
  return invalid.length === 0;
}

/** Une fois signalé, un champ est revalidé à chaque saisie. */
function watchFields(form) {
  form.querySelectorAll("[data-champ]").forEach((field) => {
    const recheck = () => {
      if (field.getAttribute("aria-invalid") === "true") {
        checkField(field);
      }
    };

    field.addEventListener("input", recheck);
    field.addEventListener("change", recheck);
  });
}

/* --- Statut de l'envoi ----------------------------------------------------- */

/**
 * Remplace le contenu de la région de statut (role="status").
 * @param {HTMLElement} region
 * @param {"attente" | "succes" | "echec"} state
 * @param {(string | Node)[]} content
 */
function setStatus(region, state, content) {
  region.className = `requete__statut requete__statut--${state}`;
  region.replaceChildren(...content);
}

function clearStatus(region) {
  region.className = "requete__statut";
  region.replaceChildren();
}

/** Un succès ou un échec s'efface dès que le visiteur reprend la saisie. */
function clearFinalStatusOnInput(form, region) {
  const clear = () => {
    if (/--(succes|echec)\b/.test(region.className)) {
      clearStatus(region);
    }
  };

  form.addEventListener("input", clear);
  form.addEventListener("change", clear);
}

function mailtoLink(href, text) {
  const link = document.createElement("a");
  link.href = href;
  link.textContent = text;
  return link;
}

/** Message d'échec ou de repli, avec un lien mailto: prérempli. */
function mailtoFallback(lead, hint, address, mailto) {
  const content = [`${lead} ${hint} `, mailtoLink(mailto.href, address), "."];

  if (mailto.bodyOmitted) {
    return [...content, ` ${STATUS.bodyOmitted}`];
  }

  return mailto.truncated ? [...content, ` ${STATUS.truncated}`] : content;
}

/**
 * Filet de sécurité : lien mailto: nu (aucun encodage, rien ne peut lever),
 * ou renvoi vers le registre.
 * @param {Promise<object | null>} emailRequest
 */
async function plainFailure(emailRequest) {
  const emailLink = await withTimeout(emailRequest);

  if (!emailLink) {
    return [`${STATUS.failure} ${STATUS.noAddress}`];
  }

  const address = emailAddress(emailLink);
  return [`${STATUS.failure} ${STATUS.failureHint} `, mailtoLink(`mailto:${address}`, address), "."];
}

/** Attend une promesse au plus ADDRESS_TIMEOUT ms (null au-delà). */
function withTimeout(promise) {
  const timeout = new Promise((resolve) => window.setTimeout(() => resolve(null), ADDRESS_TIMEOUT));
  return Promise.race([promise, timeout]);
}

/**
 * Attend l'adresse de correspondance (liens.json), au plus ADDRESS_TIMEOUT ms.
 * @param {Promise<object | null>} emailRequest
 * @param {ReturnType<typeof readRequest>} request
 * @returns {Promise<{ address: string, mailto: { href: string, truncated: boolean } } | null>}
 */
async function prepareMail(emailRequest, request) {
  const emailLink = await withTimeout(emailRequest);

  if (!emailLink) {
    return null;
  }

  const address = emailAddress(emailLink);
  const mailto = buildMailto(address, request);
  return mailto ? { address, mailto } : null;
}

function setBusy(form, button, busy) {
  form.setAttribute("aria-busy", String(busy));

  // aria-disabled plutôt que disabled : le bouton garde le focus clavier
  if (busy) {
    button.setAttribute("aria-disabled", "true");
  } else {
    button.removeAttribute("aria-disabled");
  }
}

/* --- Envoi ----------------------------------------------------------------- */

/**
 * Envoie la requête à Formspree (POST, réponse JSON). Lève une erreur si la
 * requête échoue, expire ou est refusée.
 * @param {string} formspreeId
 * @param {HTMLFormElement} form
 * @param {string} subject
 */
async function sendToFormspree(formspreeId, form, subject) {
  const body = new FormData(form);
  body.set("_subject", subject);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

  try {
    const response = await fetch(`${FORMSPREE_ENDPOINT}${encodeURIComponent(formspreeId)}`, {
      method: "POST",
      body,
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      const details = await response.json().catch(() => null);
      throw new Error(`Formspree a refusé la requête (${response.status}) ${JSON.stringify(details ?? "")}`);
    }
  } finally {
    window.clearTimeout(timer);
  }
}

/** Le champ piège (_gotcha) n'est rempli que par les robots. */
function isSpam(form) {
  return (form.elements._gotcha?.value ?? "").trim() !== "";
}

/**
 * Gère la soumission : validation, puis Formspree ou repli mailto:.
 * Le verrou (aria-busy) est posé avant toute attente : un second appui
 * pendant l'envoi est ignoré.
 * @param {object} context
 */
async function handleSubmit({ form, button, status, formspreeId, emailRequest }) {
  if (form.getAttribute("aria-busy") === "true") {
    return;
  }

  // Onglet resté ouvert après minuit : la date minimale suit le calendrier
  form.elements.date.min = todayIso();

  if (!validateForm(form)) {
    return;
  }

  const request = readRequest(form);

  // Robot : on simule un succès, sans rien envoyer
  if (isSpam(form)) {
    form.reset();
    setStatus(status, "succes", [STATUS.success]);
    return;
  }

  setBusy(form, button, true);

  try {
    if (formspreeId) {
      await sendWithFormspree({ form, status, formspreeId, emailRequest, request });
    } else {
      await sendByMail(status, emailRequest, request);
    }
  } catch (error) {
    // Filet de sécurité : le visiteur ne reste jamais sur « en cours »
    console.error(error);
    setStatus(status, "echec", await plainFailure(emailRequest));
  } finally {
    setBusy(form, button, false);
  }
}

/** Envoi Formspree ; l'adresse e-mail n'est attendue qu'en cas d'échec. */
async function sendWithFormspree({ form, status, formspreeId, emailRequest, request }) {
  setStatus(status, "attente", [STATUS.sending]);

  try {
    await sendToFormspree(formspreeId, form, buildSubject(request));
    form.reset();
    setStatus(status, "succes", [STATUS.success]);
  } catch (error) {
    console.error(error);
    const mail = await prepareMail(emailRequest, request);
    const content = mail
      ? mailtoFallback(STATUS.failure, STATUS.failureHint, mail.address, mail.mailto)
      : [`${STATUS.failure} ${STATUS.noAddress}`];
    setStatus(status, "echec", content);
  }
}

/** Repli sans Formspree : ouverture de la messagerie, lien de secours affiché. */
async function sendByMail(status, emailRequest, request) {
  setStatus(status, "attente", [STATUS.preparing]);
  const mail = await prepareMail(emailRequest, request);

  if (!mail) {
    setStatus(status, "echec", [STATUS.noAddress]);
    return;
  }

  setStatus(status, "attente", mailtoFallback(STATUS.mailto, STATUS.mailtoHint, mail.address, mail.mailto));
  window.location.href = mail.mailto.href;
}

/* --- Formulaire ------------------------------------------------------------ */

function initRequestForm(emailRequest) {
  const form = document.querySelector("[data-requete]");

  if (!form) {
    return;
  }

  const button = form.querySelector("[data-requete-envoi]");
  const status = form.querySelector("[data-requete-statut]");
  const modeHint = form.querySelector("[data-requete-mode]");
  const formspreeId = readFormspreeId(form);

  // Messages d'erreur du site à la place des bulles du navigateur ; les
  // contraintes (required, type, min, maxlength) restent celles du HTML.
  form.noValidate = true;
  form.elements.date.min = todayIso();

  // Même cible que l'attribut action écrit en dur (envoi natif sans JS)
  if (formspreeId) {
    form.action = `${FORMSPREE_ENDPOINT}${encodeURIComponent(formspreeId)}`;
  }

  if (modeHint) {
    modeHint.textContent = formspreeId ? MODE_HINT.formspree : MODE_HINT.mailto;
  }

  watchFields(form);
  clearFinalStatusOnInput(form, status);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    handleSubmit({ form, button, status, formspreeId, emailRequest }).catch(console.error);
  });
}

/* --- Registre des comptes -------------------------------------------------- */

function textNode(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * Une entrée du registre : plateforme, pseudo (lien externe) et description.
 * @param {object} link
 * @returns {HTMLLIElement}
 */
function buildRegistryEntry(link) {
  const item = document.createElement("li");
  const platform = platformLabel(link.plateforme);
  const anchor = createAccountAnchor(link, link.pseudo);
  const pseudo = document.createElement("p");

  item.className = link.principal ? "registre__entree registre__entree--principal" : "registre__entree";

  // Deux comptes peuvent porter le même pseudo : la plateforme est lue avec le lien
  anchor.className = "registre__lien";
  anchor.append(textNode("span", "visuellement-cache", ` (${platform}, nouvel onglet)`));
  pseudo.className = "registre__pseudo";
  pseudo.append(anchor);

  if (link.principal) {
    item.append(textNode("p", "registre__distinction", "Compte principal"));
  }

  item.append(textNode("p", "registre__plateforme", platform), pseudo);

  if (!isPending(link.description)) {
    item.append(textNode("p", "registre__description", link.description.trim()));
  }

  return item;
}

/** Comptes affichables, hors adresse e-mail ; les comptes principaux d'abord. */
function registryAccounts(links) {
  const accounts = links.filter((link) => link.plateforme !== EMAIL_PLATFORM);
  const skipped = accounts.filter((link) => !isUsableLink(link));

  if (skipped.length > 0) {
    console.warn("Registre : comptes ignorés (pseudo ou URL manquant ou non sûr) :", skipped);
  }

  const usable = accounts.filter(isUsableLink);
  return [...usable.filter((link) => link.principal), ...usable.filter((link) => !link.principal)];
}

function renderRegistryMessage(list, text, isError) {
  const message = textNode("li", isError ? "etat etat--erreur" : "etat", text);

  if (isError) {
    message.setAttribute("role", "alert");
  }

  list.replaceChildren(message);
}

async function renderRegistry() {
  const list = document.querySelector("[data-registre]");

  if (!list) {
    return;
  }

  try {
    const accounts = registryAccounts(await loadLinks());

    if (accounts.length === 0) {
      renderRegistryMessage(list, "Le registre est en cours de reliure. Les comptes y seront consignés sous peu.", false);
      return;
    }

    list.replaceChildren(...accounts.map(buildRegistryEntry));
  } catch (error) {
    console.error(error);
    renderRegistryMessage(list, LOADING_ERROR, true);
  }
}

/* --- Coordonnées ----------------------------------------------------------- */

/**
 * Affiche l'adresse e-mail publique du bureau.
 * @param {Promise<object | null>} emailRequest
 */
async function renderContactEmail(emailRequest) {
  const slot = document.querySelector("[data-coordonnees-courriel]");

  if (!slot) {
    return;
  }

  const emailLink = await emailRequest;

  if (!emailLink) {
    slot.textContent = "Adresse momentanément indisponible. Consultez le registre des comptes.";
    return;
  }

  slot.replaceChildren(createAccountAnchor(emailLink, emailAddress(emailLink)));
}

/* --- Initialisation -------------------------------------------------------- */

function initBureau() {
  // Une seule lecture de liens.json, partagée avec le pied de page (main.js)
  const emailRequest = loadLinks()
    .then(findEmailLink)
    .catch(() => null);

  initRequestForm(emailRequest);
  renderRegistry();
  renderContactEmail(emailRequest);
}

initBureau();
