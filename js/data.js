// data.js — chargement des fichiers JSON du dossier /data et résolution des
// chemins d'images. Les chemins sont calculés à partir de ce module, ce qui
// permet de les utiliser aussi bien depuis index.html que depuis /salles/.

export const LOADING_ERROR =
  "Les archives sont momentanément inaccessibles. Le conservateur fait la sieste.";

const PENDING_MARKER = "[À REMPLIR";

// Seuls les liens https: et mailto: issus des JSON sont acceptés
const SAFE_URL = /^(https:\/\/[^\s]+|mailto:[^\s]+)$/i;
const EXTENSION = /\.[a-z0-9]+$/i;

/**
 * Charge un fichier JSON de /data.
 * @param {string} name nom du fichier sans extension (ex. "collection")
 * @returns {Promise<any>}
 */
export async function loadData(name) {
  const url = new URL(`../data/${name}.json`, import.meta.url);
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Chargement impossible de ${name}.json (${response.status})`);
  }

  return response.json();
}

/**
 * Transforme un chemin relatif à la racine du site (« assets/img/… »)
 * en URL absolue utilisable depuis n'importe quelle page.
 * @param {string} path
 * @returns {string}
 */
export function resolveAsset(path) {
  return new URL(`../${path}`, import.meta.url).href;
}

/**
 * Construit les variantes d'une image selon la convention du projet :
 * pour « assets/img/collection/fr-1957-042.webp », les fichiers attendus sont
 * « fr-1957-042-800.webp » et « fr-1957-042-1600.webp ».
 * L'extension indiquée dans le JSON est ignorée : les variantes sont
 * toujours cherchées en WebP (un avertissement signale l'écart).
 * @param {string} path
 * @returns {{ src: string, srcset: string }}
 */
export function imageVariants(path) {
  if (!/\.webp$/i.test(path)) {
    console.warn(`Image « ${path} » : extension attendue .webp, variantes WebP utilisées.`);
  }

  const base = path.replace(EXTENSION, "");
  const small = resolveAsset(`${base}-800.webp`);
  const large = resolveAsset(`${base}-1600.webp`);

  return {
    src: small,
    srcset: `${small} 800w, ${large} 1600w`,
  };
}

/**
 * Indique si une valeur attend encore d'être fournie par Doudou.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPending(value) {
  return typeof value !== "string" || value.trim() === "" || value.includes(PENDING_MARKER);
}

/**
 * Transforme un texte en fragment d'ancre : « Le Soleil d'abord » devient
 * « le-soleil-d-abord ».
 * @param {string} value
 * @returns {string}
 */
export function slugify(value) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Rend des identifiants uniques : un deuxième « film-01 » reçoit « film-01-2 »
 * (ou le premier suffixe libre).
 * @param {string[]} bases
 * @param {Set<string>} [used] identifiants déjà pris, complété au passage :
 *   un même Set partagé entre plusieurs listes d'une page évite les doublons
 * @returns {string[]}
 */
export function uniqueIds(bases, used = new Set()) {

  return bases.map((base) => {
    let id = base;

    for (let count = 2; used.has(id); count += 1) {
      id = `${base}-${count}`;
    }

    used.add(id);
    return id;
  });
}

/**
 * Indique si une URL issue des JSON peut être utilisée dans un lien
 * (https: ou mailto: uniquement ; javascript:, http:, data:… sont refusés).
 * @param {unknown} value
 * @returns {boolean}
 */
export function isSafeUrl(value) {
  return typeof value === "string" && SAFE_URL.test(value.trim());
}
