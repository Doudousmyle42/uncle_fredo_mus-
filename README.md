# Les Archives de Fredo

Musée numérique fictif consacré à la « légende » de Fredo., photographe,
réalisateur et créateur de contenu basé à Dakar. Le site se présente comme un
musée d'histoire très sérieux : frise chronologique, coupures de presse
d'époque, collection permanente, cinémathèque et bureau du conservateur.

Site statique : HTML, CSS et JavaScript vanilla (modules ES). Aucun framework,
aucun outil de build, aucune dépendance à installer.

## Lancer le site en local

Les modules ES et le chargement des fichiers JSON exigent un serveur HTTP
(ouvrir `index.html` directement depuis l'explorateur ne fonctionne pas).
Depuis la racine du projet :

```sh
python -m http.server 8000
# puis ouvrir http://localhost:8000
```

ou, avec Node.js :

```sh
npx serve
```

## Arborescence

```
.
├── index.html              Hall d'entrée
├── 404.html                « Cette œuvre a été volée » (voir « Page 404 »)
├── favicon.svg
├── salles/
│   ├── legende.html        Salle I — La Légende
│   ├── presse.html         Salle II — Archives de presse
│   ├── collection.html     Salle III — Collection permanente
│   ├── cinematheque.html   Salle IV — Cinémathèque
│   ├── bureau.html         Bureau du conservateur (contact, requêtes, comptes)
│   └── reserve.html        Réserve, salle secrète non liée (noindex, voir « La Réserve »)
├── css/
│   ├── base.css            reset, variables (palette, polices), typographie
│   ├── layout.css          en-tête, plan du musée, pied de page, gabarit de salle
│   ├── components.css      bouton, tampon, billet, cartel, filtres, galerie, visionneuse, avis, frise, coupures, bobines, bureau, réserve, lettre
│   └── effects.css         grain, vignettage, fondus, animations
├── js/
│   ├── main.js             commun à toutes les pages (plan, fondus, pied de page, billet)
│   ├── easter-eggs.js      déclencheurs cachés de la Réserve (importé par main.js)
│   ├── data.js             chargement des JSON, chemins d'images, utilitaires
│   ├── legende.js          frise chronologique de la Salle I
│   ├── presse.js           coupures de presse et lecture en grand de la Salle II
│   ├── collection.js       filtres par aile, galerie, visionneuse
│   ├── oeuvres.js          cartel et image d'une œuvre (Collection, Réserve)
│   ├── cinematheque.js     chargement des bobines de la Salle IV, ancre partagée
│   ├── bobines.js          bobines et projection à la demande (Cinémathèque, Réserve)
│   ├── reserve.js          bêtisier, coulisses, pièces déclassées et lettre de la Réserve
│   └── bureau.js           formulaire de requête, registre des comptes, coordonnées
├── data/
│   ├── legende.json        entrées de la frise
│   ├── presse.json         coupures de presse
│   ├── collection.json     œuvres de la collection permanente
│   ├── films.json          films de la cinémathèque
│   ├── reserve.json        pièces de la Réserve et message de Doudou
│   └── liens.json          comptes et contact (pied de page, bureau)
└── assets/
    ├── icons/              icônes style gravure (SVG)
    ├── img/
    │   ├── collection/     vraies photos de Fred (WebP)
    │   ├── presse/         montages et coupures
    │   ├── legende/        images de la frise
    │   ├── films/          affiches des films
    │   ├── reserve/        affiches du bêtisier, photos de coulisses et photos ratées
    │   └── og/             images de partage 1200 × 630, une par page
    └── textures/           vide (voir « Notes »)
```

Les dossiers vides contiennent un fichier `.gitkeep` pour que git les conserve.
Il peut être supprimé dès que le dossier reçoit un vrai fichier.

## Ajouter du contenu

Tout le contenu vit dans `/data`. Ajouter une pièce = ajouter un objet dans le
tableau JSON correspondant, sans toucher au code. Attention à la syntaxe JSON :
guillemets doubles, virgule entre deux objets, pas de virgule après le dernier.

### Une œuvre (`data/collection.json`)

```json
{
  "id": "FR-1957-042",
  "aile": "dakar-diary",
  "titre": "Sans titre (Dakar, le soir)",
  "date_fictive": "1957 (présumé)",
  "date_reelle": "2025",
  "technique": "Tirage argentique imaginaire",
  "dimensions": "30 × 40 cm",
  "provenance": "Don anonyme de l'artiste lui-même",
  "image": "assets/img/collection/fr-1957-042.webp",
  "alt": "Silhouette d'un homme face à la mer au coucher du soleil",
  "source": "https://www.instagram.com/p/XXXX/"
}
```

- `aile` : `fredo`, `teranga`, `beaux-arts`, `dakar-diary`, `foodax` ou `commandes`.
- `alt` : décrire la photo réelle, pas la blague.
- `source` : lien `https://` uniquement (les autres liens sont ignorés).

### Un film (`data/films.json`)

```json
{
  "titre": "Titre du film",
  "annee": "2026",
  "plateforme": "tiktok",
  "url": "https://www.tiktok.com/@compte/video/1234567890123456789",
  "affiche": "assets/img/films/titre-du-film.webp",
  "alt": "Description fidèle de l'image d'affiche",
  "synopsis": "Deux phrases, ton conservateur."
}
```

- **Ordre** : les bobines s'affichent exactement dans l'ordre du fichier. La
  « cote » de chaque bobine (`Cote IV-02`) suit cet ordre.
- `plateforme` : `tiktok`, `instagram` ou `youtube` (minuscules).
- `url` : adresse publique de la vidéo, en `https://`. Formats reconnus :

  | Plateforme | Adresses acceptées | Format de l'écran |
  |---|---|---|
  | `tiktok` | `https://www.tiktok.com/@compte/video/1234567890123456789` (ou sans `www.`) | vertical 9/16, lecteur nu `tiktok.com/player/v1/ID` (vidéo seule, lecture automatique) |
  | `instagram` | `https://www.instagram.com/reel/CODE/`, `https://www.instagram.com/p/CODE/`, éventuellement précédés du nom du compte (`/compte/reel/CODE/`), avec ou sans `www.` | 9/16 (`reel`), 4/5 (`p`) ; pendant la projection, la carte Instagram (en-tête, légende) prend la hauteur nécessaire |
  | `youtube` | `https://www.youtube.com/watch?v=ID`, `https://youtu.be/ID`, `https://www.youtube.com/shorts/ID` (aussi `youtube.com` et `m.youtube.com`) | 16/9, 9/16 pour un Short |

  Les paramètres de partage ajoutés par les applications (`?is_from_webapp=1`,
  `?igsh=…`, `&t=42s`) sont sans effet. Les liens courts `vm.tiktok.com/…`
  ne sont **pas** reconnus : ouvrir le lien dans un navigateur et copier
  l'adresse complète.
- **Projection** : rien n'est chargé depuis TikTok, Instagram ou YouTube tant
  que le visiteur n'a pas cliqué sur « Lancer la projection ». Le lecteur de
  la plateforme remplace alors l'affiche, au même format (Instagram n'ayant
  pas de lecteur nu, sa carte reçoit plus de hauteur). YouTube passe par
  `youtube-nocookie.com`. Une seule bobine est projetée à la fois : lancer
  une autre bobine arrête la précédente, qui retrouve son affiche. Un lien « Voir sur TikTok / Instagram / YouTube »
  (nouvel onglet) reste toujours affiché sous la bobine.
- **URL non reconnue** (autre site, ancien format, identifiant mal copié) :
  pas de lecteur, seulement un lien « Voir sur … » si l'adresse est en
  `https://`. Une adresse non `https://` (`http:`, `javascript:`…) est
  ignorée. La console le signale (« url non reconnue »).
- **URL en attente** (`[À REMPLIR`) : pas de bouton de lecture, aucune
  requête ; la bobine affiche « Bobine en cours de restauration ».
- `affiche` : voir « Convention d'images » (`titre-du-film-800.webp` et
  `titre-du-film-1600.webp` dans `assets/img/films/`), **au format de la
  vidéo** (portrait 9/16 pour TikTok et les Reels, 16/9 pour YouTube) : elle
  est recadrée pour remplir l'écran. Tant que le fichier manque, une bobine
  projetable affiche une amorce de pellicule (compte à rebours 3, 2, 1) ; une
  bobine non projetable n'affiche pas d'écran du tout. `"affiche": ""` : pas
  d'affiche, volontairement.
- `alt` (facultatif mais recommandé) : décrire l'image réelle de l'affiche.
  À défaut, « Affiche de la bobine « Titre » » est utilisé et la console le
  signale.
- `titre`, `annee`, `synopsis` : tant qu'ils contiennent `[À REMPLIR`, la
  bobine affiche « Titre en cours d'attribution », « Année inconnue » et une
  phrase neutre du conservateur. La console liste, en un seul message, les
  champs à fournir pour chaque cote.
- **Adresse de partage** : chaque bobine a une ancre tirée du **nom de son
  affiche** : `"affiche": "assets/img/films/film-01.webp"` donne
  `salles/cinematheque.html#film-01`, et `…/soleil.webp` donne `#film-soleil`
  (le préfixe `film-` n'est pas doublé). Sans affiche, l'ancre est tirée du
  titre. Deux bobines de même ancre : la seconde reçoit `-2`. Le lien « Cote »
  pointe vers cette adresse ; à l'arrivée, la page défile jusqu'à la bobine
  et l'encadre. Renommer l'affiche change donc le lien.

### Une entrée de frise (`data/legende.json`)

```json
{
  "annee": "1888",
  "titre": "Titre de l'événement",
  "texte": "Une ou deux phrases, au vouvoiement, ton d'historien.",
  "image": "assets/img/legende/1888.webp",
  "alt": "Description fidèle de l'image",
  "tampon": "NON VÉRIFIÉ"
}
```

- **Ordre** : les étapes s'affichent exactement dans l'ordre du fichier (aucun
  tri automatique). Pour insérer une étape, placer l'objet à l'endroit voulu
  du tableau.
- `annee` : texte libre, un nombre (`"1962"`) ou une mention (`"Date
  inconnue"`, `"Aujourd'hui"`). Elle sert aussi d'adresse de partage :
  `salles/legende.html#annee-1962`, `#annee-date-inconnue`,
  `#annee-aujourd-hui` (minuscules, sans accent, espaces et apostrophes
  remplacés par `-`). Si deux étapes ont la même année, la seconde reçoit
  `-2` (`#annee-1962-2`). Changer l'année d'une étape change donc son lien.
- `texte` : les mentions « Salle II, Archives de presse », « Salle III »,
  « Salle IV » ou « Bureau du conservateur » deviennent automatiquement des
  liens vers la salle correspondante.
- `image` : voir « Convention d'images ». Tant que le fichier manque (ou que le
  champ contient `[À REMPLIR`), une ligne discrète « Document iconographique en
  cours d'acquisition » remplace l'image. Pour une étape volontairement sans
  illustration, mettre `"image": ""` : rien n'est affiché.
- `alt` : décrire l'image réelle. En attendant, le titre de l'étape est utilisé
  et la console liste les années concernées.
- `tampon` : texte court en capitales (« NON VÉRIFIÉ », « AUTHENTIFIÉ PAR
  FREDO. »…), affiché sur une étiquette de papier. Laisser vide (`""`) pour
  ne pas en mettre.

### Une coupure de presse (`data/presse.json`)

```json
{
  "journal": "La Gazette de la Teranga",
  "date": "14 mars 1962",
  "titre": "TITRE EN CAPITALES",
  "chapeau": "Une phrase d'accroche.",
  "corps": "Le texte de l'article.",
  "image": "assets/img/presse/1962-soleil.webp",
  "alt": "Description fidèle de l'image"
}
```

- **Ordre** : les coupures s'affichent exactement dans l'ordre du fichier
  (aucun tri : les dates sont du texte). Pour insérer une coupure, placer
  l'objet à l'endroit voulu du tableau. La « cote » affichée sous chaque
  coupure (`Cote II-04`) suit cet ordre.
- `journal` : **toujours un titre inventé** (« Le Petit Fredonien », « L'Écho
  du Plateau »…). Ne jamais reprendre le nom, la maquette ou le logo d'un vrai
  titre de presse. La mise en page du site est volontairement générique.
- `date` : texte libre. Une date de la forme `14 mars 1962` ou `1er octobre
  1984` est aussi fournie aux machines (`<time datetime="1962-03-14">`).
  Tant que le champ contient `[À REMPLIR`, la coupure affiche « Date à
  paraître ».
- `titre`, `chapeau`, `corps` : le corps est tronqué sur le mur (aperçu de
  quatre lignes) et lisible en entier dans la vue agrandie, ouverte par un
  clic sur la coupure (ou Entrée / Espace sur « Agrandir »). Dans cette
  vue : ← et → passent d'une coupure à l'autre, Échap referme.
- `image` : voir « Convention d'images » (variantes `-800.webp` et
  `-1600.webp` dans `assets/img/presse/`). L'image est affichée en noir et
  blanc légèrement réchauffé, comme un cliché imprimé. Tant que le fichier
  manque (ou que le champ contient `[À REMPLIR`), une ligne discrète « Cliché
  non reproduit dans cette édition » la remplace. Pour une coupure sans
  illustration, mettre `"image": ""`.
- `alt` : décrire l'image réelle. En attendant, le titre de l'article est
  utilisé et la console liste les coupures concernées.
- **Adresse de partage** : chaque coupure a une ancre tirée du **nom de son
  image** : `"image": "assets/img/presse/1962-soleil.webp"` donne
  `salles/presse.html#coupure-1962-soleil`. Le lien « Cote » de chaque
  coupure pointe vers cette adresse ; à l'arrivée, la page défile jusqu'à la
  coupure et l'encadre. Renommer l'image change donc le lien. Sans image, l'ancre
  est tirée de la date et du journal (`#coupure-14-mars-1962-la-gazette-de-la-teranga`).
  Deux coupures de même ancre : la seconde reçoit `-2`.
- **Inclinaison** : chaque coupure est légèrement penchée (entre -2° et 2°)
  et reçoit l'une de trois découpes de bords. Les deux sont calculées à partir
  du titre : elles restent identiques d'une visite à l'autre et ne changent
  que si le titre change.

### Un compte ou un contact (`data/liens.json`)

```json
{
  "pseudo": "@nouveau.compte",
  "plateforme": "instagram",
  "url": "https://www.instagram.com/nouveau.compte/",
  "description": "Une ligne, ton conservateur.",
  "principal": false
}
```

- `plateforme` : `instagram`, `tiktok`, `youtube` (libellés connus) ou tout
  autre mot, affiché tel quel. `email` est réservé à l'adresse de contact.
- `url` : `https://` ou `mailto:` uniquement ; tout autre lien est ignoré
  (la console le signale). Tant que `pseudo` ou `url` contient
  `[À REMPLIR`, le compte n'est affiché nulle part.
- `description` : tant qu'elle contient `[À REMPLIR`, elle n'est pas affichée.
- `principal` : `true` affiche le compte dans le pied de page de toutes les
  pages et le place en tête du registre du Bureau, encadré d'un double filet.
- **Ordre** : celui du fichier, comptes principaux d'abord dans le registre.
- Le premier compte `"plateforme": "email"` (avec `"url": "mailto:…"`)
  fournit l'adresse des Coordonnées du Bureau et le destinataire du repli
  par messagerie du formulaire. Il n'apparaît pas dans le registre.
- Liens externes : nouvel onglet, `rel="noopener"` (comme le pied de page
  et la cinémathèque).

## Bureau du conservateur (formulaire de contact)

Le formulaire de `salles/bureau.html` envoie les requêtes par
[Formspree](https://formspree.io) (offre gratuite), sans serveur à maintenir.

### Renseigner l'identifiant Formspree

1. Créer un compte Formspree avec l'adresse qui doit **recevoir** les
   requêtes, puis un nouveau formulaire.
2. Formspree fournit une adresse de la forme `https://formspree.io/f/xpwzabcd` :
   l'identifiant est la dernière partie (`xpwzabcd`).
3. Dans `salles/bureau.html`, remplacer la valeur de l'attribut
   `data-formspree` du `<form class="requete">` :

   ```html
   <form class="requete" method="post" data-requete data-formspree="xpwzabcd">
   ```

4. Ajouter aussi l'attribut `action` avec l'adresse complète, pour que le
   formulaire fonctionne sans JavaScript (envoi natif en `POST`, Formspree
   affiche alors sa propre page de confirmation) :

   ```html
   <form class="requete" method="post" action="https://formspree.io/f/xpwzabcd"
     data-requete data-formspree="xpwzabcd">
   ```

   Avec JavaScript, `bureau.js` pose la même `action` à partir de
   `data-formspree` et envoie la requête sans quitter la page. Sans
   JavaScript, un formulaire **sans** `action` est masqué (il posterait vers
   `bureau.html`, refusé en 405 par GitHub Pages) : voir « Sans JavaScript ».
5. Envoyer une requête de test depuis le site en ligne et la confirmer dans
   l'e-mail de vérification de Formspree (première soumission uniquement).

### Fonctionnement

- **Identifiant renseigné** : envoi en `POST` (`fetch`, en-tête
  `Accept: application/json`) vers `https://formspree.io/f/<identifiant>`.
  États affichés : « en cours d'acheminement », succès (formulaire vidé) ou
  échec ; un échec (refus, réseau, délai de 15 s) propose un lien `mailto:`
  prérempli avec la requête, la saisie est conservée.
- **Identifiant en attente** (`[À REMPLIR`) ou mal formé (lettres et
  chiffres attendus) : aucun envoi réseau. À la validation, la messagerie du
  visiteur s'ouvre avec l'objet et le corps préremplis, adressés au compte
  `email` de `liens.json` ; un lien `mailto:` et l'adresse en clair restent
  affichés si aucune messagerie ne s'ouvre. Sans compte `email`, le
  formulaire renvoie vers le registre des comptes.
- Champs envoyés : `nom`, `email`, `prestation`, `date` (facultative),
  `message`, plus `_subject` (objet de l'e-mail reçu) et `_gotcha` (piège
  anti-robots de Formspree, invisible : s'il est rempli, rien n'est envoyé).
- Aucune donnée n'est placée dans une URL `http(s)`, aucun traceur.
- Validation : contraintes HTML (`required`, `type="email"`, date non
  passée, longueurs maximales) ; les messages d'erreur sont écrits sous
  chaque champ et reliés par `aria-describedby`, le statut d'envoi est
  annoncé par une région `role="status"`.
- **Sans JavaScript** : un bloc `<noscript>` donne l'adresse e-mail publique
  (écrite en dur dans `bureau.html`, à tenir identique au compte `email` de
  `liens.json`), dans le formulaire et dans les Coordonnées. Le formulaire
  reste affiché seulement s'il porte un attribut `action` (étape 4).
- **Messagerie** : le lien `mailto:` est plafonné à 1 800 caractères encodés
  (Outlook et Windows refusent les liens plus longs). L'objet reprend au plus
  40 caractères du nom. Nom, adresse de réponse, prestation et date sont
  placés en tête du corps ; au-delà du plafond, le message est abrégé, suivi
  de « [...] Message abrégé : merci de compléter avant l'envoi. ». Si les
  seules métadonnées dépassent encore (nom et adresse très longs), le corps
  est abandonné : la messagerie s'ouvre avec l'objet seul. Le visiteur est
  averti dans les deux cas. Les moitiés d'émoji isolées sont remplacées par
  « � » avant l'encodage. En cas d'erreur imprévue, le statut affiche
  l'échec et un lien `mailto:` simple : l'envoi ne reste jamais bloqué.
- Types de prestation : modifier les `<option>` du `<select name="prestation">`.
- Téléphone, adresse du studio, horaires : emplacements prévus en
  commentaire `[À REMPLIR : …]` dans le bloc « Coordonnées », à ne remplir
  qu'avec l'accord de Fred.

## La Réserve (`data/reserve.json`)

Salle secrète, « interdite au public » : `salles/reserve.html`, sans lien
dans la navigation, `noindex`. Adresse à partager :
`salles/reserve.html`. Tout son contenu vient de `data/reserve.json`, un
objet à quatre rubriques :

```json
{
  "betisier": [ … ],
  "coulisses": [ … ],
  "ratees": [ … ],
  "message": { … }
}
```

Une rubrique absente ou mal formée est affichée vide (« Aucune pièce n'est
inventoriée sur cette étagère ») et signalée dans la console : le reste de la
salle s'affiche quand même. Si le fichier entier est illisible, la salle
affiche le message d'erreur commun des archives.

### Étagère A — Bêtisier (`betisier`)

Même modèle qu'un film de `films.json` (voir « Un film ») : mêmes
plateformes, même projection au clic (aucune requête vers TikTok, Instagram
ou YouTube avant le clic), même affiche, une seule bobine projetée à la fois.

```json
{
  "titre": "Titre de la prise ratée",
  "annee": "2025",
  "plateforme": "tiktok",
  "url": "https://www.tiktok.com/@uncle.fredtherence/video/1234567890123456789",
  "affiche": "assets/img/reserve/betisier-01.webp",
  "alt": "Description fidèle de l'image d'affiche",
  "synopsis": "Deux phrases, ton conservateur."
}
```

- Cote affichée : `RES-B-01`, `RES-B-02`… dans l'ordre du fichier.
- Ancre : tirée du nom de l'affiche, préfixe `betisier-` (non doublé) :
  `betisier-01.webp` donne `salles/reserve.html#betisier-01`.

### Étagère B — Coulisses (`coulisses`) et étagère C — Pièces déclassées (`ratees`)

Même modèle qu'une œuvre de `collection.json` (voir « Une œuvre »), sans
`aile`, avec quelques champs propres :

```json
{
  "id": "RES-C-01",
  "titre": "Le réalisateur dirigeant la lumière",
  "auteur": "Nom de la personne qui a pris la photo",
  "date_fictive": "1931 (présumé)",
  "date_reelle": "2025",
  "technique": "Document de tournage",
  "provenance": "Archives de plateau, non inventoriées",
  "image": "assets/img/reserve/res-c-01.webp",
  "alt": "Description fidèle de la vraie photo"
}
```

- `id` : numéro d'inventaire affiché sur le cartel (`RES-C-…` pour les
  coulisses, `RES-R-…` pour les pièces déclassées). Il donne aussi l'ancre :
  `RES-C-01` donne `salles/reserve.html#piece-res-c-01`. Sans `id`, le
  numéro est calculé d'après la position (`RES-C-01`, `RES-C-02`…).
- `auteur` (facultatif) : auteur de la photo. Sans lui, le cartel indique
  « Photographe de plateau non identifié » (coulisses) ou « Fredo. »
  (pièces déclassées). Ne jamais inventer un nom réel.
- `dimensions` (facultatif) : ajouté à la ligne de technique.
- Pièces déclassées seulement : `verdict` (texte du tampon, par défaut
  « Pièce déclassée ») et `motif` (une phrase, ton conservateur, par défaut
  « Restauration jugée inutile par le comité. »), affichés sur une fiche de
  déclassement sous le cartel.

```json
{
  "id": "RES-R-01",
  "titre": "Sans titre (le doigt devant l'objectif)",
  "date_fictive": "1949 (présumé)",
  "date_reelle": "2024",
  "technique": "Tirage argentique imaginaire",
  "dimensions": "13 × 18 cm",
  "provenance": "Retirée des collections sur décision du comité",
  "image": "assets/img/reserve/res-r-01.webp",
  "alt": "Description fidèle de la vraie photo",
  "verdict": "Pièce déclassée",
  "motif": "Le comité a voté le déclassement à l'unanimité moins une voix."
}
```

Images : même convention que la Collection (voir « Convention d'images »),
dans `assets/img/reserve/` (`res-c-01-800.webp` et `res-c-01-1600.webp`).
Tant que le fichier manque, la pièce affiche « Pièce en cours d'inventaire ».
Les photos s'affichent dans leur passe-partout, sans visionneuse plein écran.

### Coffre — Message de Doudou (`message`)

C'est **ici** que Doudou écrit son message personnel à Fred :

```json
"message": {
  "texte": [
    "Premier paragraphe.",
    "Deuxième paragraphe.\nUne ligne simple reste une ligne simple."
  ],
  "signature": "Doudou",
  "date": "Dakar, le 24 décembre 2026"
}
```

- `texte` : un tableau de paragraphes (ou une seule chaîne, paragraphes
  séparés par une ligne vide). `\n` force un retour à la ligne.
- `signature` et `date` : texte libre, alignés à droite sous le message.
  Laissés à `[À REMPLIR`, ils ne s'affichent pas.
- Les paragraphes encore marqués `[À REMPLIR` ne sont jamais affichés, les
  autres le sont. Si aucun n'est rempli, la lettre affiche « Le contenu de ce
  pli est en cours de transcription… ». La console signale tout paragraphe en
  attente.
- Le texte est affiché tel quel (pas de HTML). Ancre de partage :
  `salles/reserve.html#lettre`.

La console liste, pour chaque étagère et pour la lettre, les champs encore
marqués `[À REMPLIR`.

## Convention d'images

Le champ `"image"` indique un nom de base ; le site charge deux variantes WebP
via `srcset`. Pour

```json
"image": "assets/img/collection/fr-1957-042.webp"
```

il faut déposer dans `assets/img/collection/` :

- `fr-1957-042-800.webp` (800 px de large)
- `fr-1957-042-1600.webp` (1600 px de large, 250 Ko maximum)

Formats : WebP uniquement. Si une autre extension est écrite dans le JSON, le
site cherche quand même les variantes `.webp` et le signale dans la console.
Tant que les fichiers sont absents, un remplaçant « Œuvre en cours de
restauration » s'affiche.

Images Open Graph : 1200 × 630 px dans `assets/img/og/`, une par salle.

## Contenu à fournir : le marqueur `[À REMPLIR : …]`

Toute donnée manquante est écrite `[À REMPLIR : description de ce qu'il faut]`,
dans les JSON comme dans le HTML. Le site détecte ce marqueur et affiche un texte
de remplacement neutre (ou rien) au lieu du marqueur. Pour lister ce qui reste à
fournir :

```sh
grep -rn "À REMPLIR" --include=*.html --include=*.json .
```

Les textes alternatifs manquants de la collection sont aussi listés dans la
console du navigateur (le titre de l'œuvre sert d'`alt` en attendant).

## Ajouter une salle

Une salle peut d'abord être publiée « en travaux » (bloc `<section class="avis">`,
voir le gabarit ci-dessous), puis ce bloc est remplacé par le contenu réel.
Pour créer une salle entièrement nouvelle :

1. Copier une page de `salles/` (ou le gabarit ci-dessous, en recopiant le
   `<svg>` du buste) sous le nouveau nom (minuscules, sans accent).
2. Adapter le `<title>`, `description`, `og:title`, `og:description`,
   `og:url`, `og:image` et `og:image:alt`.
3. Changer la classe du `<body>` (`page page--nom`) et du `<main>`
   (`salle salle--nom conteneur`).
4. Dans le plan, déplacer `aria-current="page"` sur le lien de la salle (aucun
   lien courant pour une page non listée, comme la Réserve).
5. Si la salle doit figurer au plan : ajouter le lien dans le `<nav>` de
   **toutes** les pages (`index.html`, `404.html` et chaque fichier de
   `salles/`) et une carte dans le plan du Hall (`index.html`).
6. Écrire le numéro, le titre et l'introduction dans `salle__entete`, puis le
   contenu (ou le bloc `avis` en attendant).
7. Si la salle a un module JS : créer `js/nom.js` et ajouter
   `<script type="module" src="../js/nom.js"></script>` sous `main.js`.
8. Déposer l'image de partage `assets/img/og/nom.jpg` (1200 × 630).
9. Vérifier : ouverture à 375 px puis en desktop, aucune erreur en console,
   navigation au clavier (Tab, Échap sur le plan).

### Gabarit commenté

Structure d'une salle « en travaux » (bloc `.avis` en attendant le contenu) : seuls
les textes sont remplacés par des indications, le `<svg>` du buste est abrégé
et des commentaires sont ajoutés. Depuis
`salles/`, tous les chemins vers la racine commencent par `../`. L'en-tête, le
plan et le pied de page sont dupliqués dans chaque page (site statique, sans
outil de build) : toute modification doit être reportée partout.

```html
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <!-- Titre partagé : « Salle N — Nom · Les Archives de Fredo » -->
  <title>Salle I — La Légende · Les Archives de Fredo</title>
  <meta name="description" content="Description de la salle pour les moteurs de recherche.">
  <!-- Page non référencée (Réserve) : ajouter <meta name="robots" content="noindex"> -->
  <meta name="theme-color" content="#0E0C0A">

  <!-- Open Graph : [À REMPLIR : domaine définitif]. og:url et og:image exigent une URL absolue. -->
  <meta property="og:type" content="website">
  <meta property="og:locale" content="fr_FR">
  <meta property="og:site_name" content="Les Archives de Fredo">
  <meta property="og:title" content="Salle I — La Légende · Les Archives de Fredo">
  <meta property="og:description" content="Description de partage.">
  <meta property="og:url" content="[À REMPLIR : domaine]/salles/legende.html">
  <meta property="og:image" content="[À REMPLIR : domaine]/assets/img/og/legende.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Description de l'image de partage">
  <meta name="twitter:card" content="summary_large_image">

  <link rel="icon" href="../favicon.svg" type="image/svg+xml">

  <!-- Polices : même URL sur toutes les pages -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&family=EB+Garamond:ital,wght@0,400;1,400&family=IM+Fell+English&family=IM+Fell+English+SC&family=Playfair+Display:ital,wght@0,700;1,400&display=swap">

  <link rel="stylesheet" href="../css/base.css">
  <link rel="stylesheet" href="../css/layout.css">
  <link rel="stylesheet" href="../css/components.css">
  <link rel="stylesheet" href="../css/effects.css">

  <!-- main.js sur toutes les pages ; le module de la salle se place juste dessous -->
  <script type="module" src="../js/main.js"></script>
  <!-- [À REMPLIR : module de la salle, ex. ../js/legende.js (phase 3)] -->
</head>
<!-- La classe « page » active le grain, le vignettage et les fondus -->
<body class="page page--legende">
  <a class="lien-evitement" href="#contenu">Aller au contenu</a>

  <header class="entete">
    <div class="conteneur entete__barre">
      <!-- Buste : copier le <svg> d'une page existante à l'identique -->
      <span class="entete__buste" data-buste aria-hidden="true"><!-- svg du buste --></span>
      <a class="entete__marque" href="../index.html">Les Archives<br>de Fredo</a>

      <button class="entete__bouton-plan" type="button" aria-expanded="false" aria-controls="plan-nav" data-plan-bouton>
        Plan du musée
      </button>

      <!-- aria-current="page" est aussi posé automatiquement par main.js -->
      <nav class="plan-nav" id="plan-nav" aria-label="Plan du musée" data-plan-nav>
        <p class="plan-nav__titre">Plan du musée</p>
        <ul class="plan-nav__liste" role="list">
          <li><a class="plan-nav__lien" href="../index.html"><span class="plan-nav__numero">—</span>Hall</a></li>
          <li><a class="plan-nav__lien" href="legende.html" aria-current="page"><span class="plan-nav__numero">I</span>La Légende</a></li>
          <li><a class="plan-nav__lien" href="presse.html"><span class="plan-nav__numero">II</span>Archives de presse</a></li>
          <li><a class="plan-nav__lien" href="collection.html"><span class="plan-nav__numero">III</span>Collection</a></li>
          <li><a class="plan-nav__lien" href="cinematheque.html"><span class="plan-nav__numero">IV</span>Cinémathèque</a></li>
          <li><a class="plan-nav__lien" href="bureau.html"><span class="plan-nav__numero">✒</span>Bureau du conservateur</a></li>
        </ul>
        <button class="plan-nav__fermer" type="button" data-plan-fermer>Fermer le plan</button>
      </nav>
    </div>
  </header>

  <main id="contenu" class="salle salle--legende conteneur">
    <header class="salle__entete">
      <p class="salle__numero">Salle I</p>
      <h1 class="salle__titre">La Légende</h1>
      <p class="salle__introduction">
        Une ou deux phrases du conservateur, au vouvoiement.
      </p>
    </header>

    <!-- Bloc « en travaux » (composant .avis, components.css) : à remplacer
         par le contenu de la salle. Le tampon reste sur fond --papier. -->
    <section class="avis" aria-labelledby="titre-avis">
      <div class="avis__feuille">
        <p class="avis__surtitre">Avis au public</p>
        <h2 class="avis__titre" id="titre-avis">Salle en cours d'aménagement</h2>
        <p class="avis__texte">
          Une phrase sobre sur les travaux en cours.
        </p>
        <p class="tampon avis__tampon">Fermé pour<br>réaménagement</p>
      </div>
      <p class="avis__actions">
        <a class="bouton" href="../index.html#titre-plan">Retour au plan du musée</a>
      </p>
    </section>
  </main>

  <footer class="pied">
    <div class="conteneur pied__grille">
      <div>
        <p class="pied__devise">Photographie, Films &amp; Good Vibes.</p>
        <p class="pied__mention">Musée conçu et offert par Doudou.</p>
      </div>
      <div>
        <p class="pied__titre">Correspondance</p>
        <!-- main.js ajoute les comptes de liens.json après ce lien -->
        <ul class="pied__comptes" data-liens-pied>
          <li><a href="bureau.html">Bureau du conservateur</a></li>
        </ul>
      </div>
      <div>
        <p class="pied__titre">Mentions</p>
        <p class="pied__mention">© <span data-annee>2026</span> Fredo. Tous droits réservés, y compris ceux du soleil.</p>
      </div>
    </div>
  </footer>
</body>
</html>
```

## Effets et salle secrète

### Accès à la Réserve

La Réserve (`salles/reserve.html`) n'apparaît dans aucun menu. Trois accès :

1. **Cinq clics sur le buste** du logo, dans l'en-tête, en moins de 2,5 s
   (fenêtre glissante : ce sont les 5 derniers clics qui comptent). Le buste
   frémit à chaque clic. Il n'est pas un lien : il est posé à côté du lien
   « Les Archives de Fredo ». Ses clics ne mènent donc nulle part avant le
   cinquième, et le lien du logo reste un lien normal (clic, toucher, Entrée).
2. **Taper « FREDO »** au clavier, sur n'importe quelle page, majuscules ou
   minuscules. Le mot est oublié après 2 s sans frappe. Il est ignoré :
   - pendant la saisie dans un champ (formulaire du Bureau) ;
   - avec Alt, Ctrl ou Cmd enfoncé ;
   - quand une visionneuse ou le plan plein écran est ouvert.
3. **Adresse directe** : `salles/reserve.html`, à partager telle quelle.

Avant le départ, une annonce est lue par les lecteurs d'écran (« Accès à la
réserve autorisé… »), puis la page s'éteint avec le fondu habituel. Sur la
Réserve elle-même, les déclencheurs ne font rien.

Le code est dans `js/easter-eggs.js`, importé par `js/main.js` : toutes les
pages en profitent, la 404 comprise, sans balise supplémentaire. L'adresse de
la Réserve est calculée depuis l'emplacement du script et non depuis la page :
elle reste juste depuis le Hall, les salles et la 404 (balise `<base>`).

**Modifier les déclencheurs** : en tête de `js/easter-eggs.js`.

| Constante | Valeur | Rôle |
|---|---|---|
| `SECRET_WORD` | `"FREDO"` | mot à taper (lettres et chiffres, en majuscules) |
| `KEY_PAUSE` | `2000` | pause (ms) au-delà de laquelle le mot est oublié |
| `CLICKS_REQUIRED` | `5` | nombre de clics sur le buste |
| `CLICK_WINDOW` | `2500` | délai (ms) dans lequel ces clics doivent tenir |
| `ANNOUNCEMENT` | texte | annonce lue avant le départ |

**Désactiver les déclencheurs** : dans `js/main.js`, supprimer la ligne
`initEasterEggs(...)` en fin de fichier (et l'import correspondant). La Réserve
reste accessible par son adresse.

### Ambiance (`css/effects.css`)

- **Grain de film** : pseudo-élément `body::after`, fixe, `z-index: 90`
  (au-dessus de l'en-tête à 50, sous le lien d'évitement à 100 et la
  visionneuse de repli à 110), `pointer-events: none` : il ne capte aucun
  clic. Texture SVG (bruit `feTurbulence`) écrite dans le CSS : aucune image
  à télécharger. Le bruit est calculé une seule fois ; l'animation ne fait que
  déplacer la couche (`transform` en `steps(4)`), sans filtre recalculé à
  chaque image, ce qui ménage les téléphones. Opacité `0.07` (maximum
  autorisé : `0.08`) ; même dans le pire cas, le texte courant reste au-dessus
  du seuil de contraste AA. Pour l'atténuer, baisser `opacity` ; pour le
  supprimer, retirer le bloc `.page::after`.
- **Vignettage** : `body::before`, dégradé radial vers `--encre`.
- **Fondu au noir** entre les salles : sortie de 400 ms (`--duree-fondu`
  dans `base.css`, relue par `main.js`), entrée plus courte (`--duree-entree`,
  250 ms) pour ne pas retarder l'affichage. Les déclencheurs de la Réserve
  utilisent le même fondu.
- **Billet d'entrée** (Hall) : apparition, numéro de série aléatoire, puis au
  compostage talon déchiré et tampon « Entrée validée ».
- **Frémissement du buste** : `.entete__buste--fremit`.

### Mouvement réduit

Quand le visiteur a activé « Réduire les animations » dans son système
(`prefers-reduced-motion: reduce`), tout mouvement est coupé : grain figé,
pas de frémissement, pas d'apparition du billet ni de déchirure animée, pas
d'apparition au défilement, changement de page sans fondu. Les déclencheurs
de la Réserve fonctionnent toujours. Toute nouvelle animation doit être
ajoutée au bloc `@media (prefers-reduced-motion: reduce)` en fin
d'`effects.css` (le bloc de `base.css` sert de filet de sécurité).

## Page 404

« Cette œuvre a été volée. Une enquête est en cours. »

### Contenu

- un titre unique (`h1`) et une introduction au ton de conservateur ;
- un avis de recherche sur papier (bloc `.avis`) avec une fiche signalétique
  (`.signalement`) : pièce recherchée, numéro d'inventaire, dernière adresse
  connue, date du constat, signalement, récompense, puis le tampon
  « Enquête en cours » (rouge cachet, posé sur `--papier` pour le contraste) ;
- des sorties : bouton « Retour au Hall », plan des salles
  (`index.html#titre-plan`), Collection permanente, Bureau du conservateur ;
- l'en-tête, le plan et le pied de page habituels (comptes de `liens.json`).

`main.js` (`initMissingNotice`) remplit deux champs :

- **Dernière adresse connue** : l'adresse demandée (`location.pathname`,
  décodée, abrégée au-delà de 80 caractères), insérée par `textContent`
  uniquement, jamais par `innerHTML`. Ouverte directement (`/404.html`), la
  page affiche « Non communiquée ».
- **Constat de disparition** : la date du jour.

La page porte `noindex` et ses balises Open Graph (`og:image` :
`assets/img/og/404.jpg`, à déposer, et `og:url` en `[À REMPLIR : domaine]`).

### Racine du site et `REPO_PATH`

GitHub Pages sert `404.html` pour **toute** adresse introuvable, quelle que soit
sa profondeur (`/salles/inconnue.html`, `/a/b/c`…), et le site sera publié sous
un sous-chemin : `https://<compte>.github.io/uncle_fredo_mus-/`. Les chemins
relatifs habituels y cassent, puisqu'ils partiraient de l'adresse affichée.

Solution retenue, sans outil de build : un petit script en tête de `404.html`

1. calcule la racine du site : `/uncle_fredo_mus-/` si l'adresse commence par
   ce sous-chemin (sans tenir compte des majuscules), sinon `/` ;
2. pose une balise `<base href="…">` vers cette racine ;
3. écrit ensuite le favicon, les quatre CSS et `main.js` (écrits en dur dans le
   HTML, le navigateur les pré-chargerait depuis la mauvaise adresse, avant la
   `<base>`, avec des erreurs 404 en console).

Tous les chemins de `404.html` sont donc écrits **depuis la racine**, comme dans
`index.html` (`css/…`, `salles/bureau.html`). `main.js` rattache les ancres
(`#contenu`) à la page affichée, sinon elles mèneraient au Hall. Ne pas ajouter
d'`<img src="…">` relative dans le `<body>` : le pré-chargeur la demanderait,
lui aussi, avant la `<base>`.

**À modifier si le dépôt est renommé** : la constante `REPO_PATH` en tête de
`404.html` (seul endroit à changer).

```js
const REPO_PATH = "/uncle_fredo_mus-/";
```

| Hébergement | Adresse type | Racine retenue | À faire |
|---|---|---|---|
| GitHub Pages (dépôt `uncle_fredo_mus-`) | `https://<compte>.github.io/uncle_fredo_mus-/a/b` | `/uncle_fredo_mus-/` | rien |
| GitHub Pages, dépôt renommé | `https://<compte>.github.io/nouveau-nom/a/b` | `/nouveau-nom/` | `REPO_PATH = "/nouveau-nom/"` |
| Domaine personnalisé ou Netlify | `https://domaine.com/a/b` | `/` | rien |
| Local (`python -m http.server`, lancé à la racine du projet) | `http://localhost:8080/404.html` | `/` | rien |

Le serveur local doit être lancé **depuis le dossier du projet** : servi depuis
un dossier parent (`/fredo_musée/404.html`), la racine `/` ne correspond plus
au site et la 404 s'affiche sans mise en forme.

### Pourquoi `document.write`

`document.write` est d'ordinaire déconseillé. Il est conservé ici car il est
le seul moyen, sans build, d'obtenir à la fois :

- une `<base>` posée **avant** que l'analyseur ne rencontre la moindre adresse ;
- des feuilles de style **bloquantes pour le rendu**, comme sur les autres
  pages. Des `<link>` créés par le DOM ne le sont pas : la page s'afficherait
  un instant sans mise en forme. L'attribut `blocking="render"`, qui
  corrigerait cela, n'existe ni dans Safari 15 ni dans Firefox 115.

Les risques habituels ne s'appliquent pas : l'écriture a lieu pendant
l'analyse (la page n'est pas effacée), le seul script écrit est un module du
même site (non concerné par l'intervention de Chrome sur les scripts tiers
bloquants) et les balises écrites ne contiennent que des constantes, jamais
l'adresse visitée. Si `document.write` est refusé (politique de document,
contexte XML), un repli crée les mêmes balises par le DOM et ajoute `main.js`
à `DOMContentLoaded`.

### Tester la 404 en local

`python -m http.server` ne sert pas `404.html` pour les adresses inconnues (il
affiche sa propre page d'erreur) :

1. **Ouverture directe** : `python -m http.server 8080` à la racine du projet,
   puis `http://localhost:8080/404.html`.
2. **Adresse profonde inexistante** : `npx serve` sert `404.html`
   automatiquement à la racine (`http://localhost:3000/salles/x/y/z.html`).
   Pour simuler GitHub Pages sous `/uncle_fredo_mus-/`, utiliser un petit
   serveur qui monte le site sous ce préfixe et renvoie `404.html` avec le
   statut 404 pour tout chemin inconnu.
3. Vérifier : mise en forme et favicon chargés, liens du plan et du pied de
   page menant à des pages existantes, adresse demandée affichée dans l'avis,
   aucune erreur en console hormis le « 404 (Not Found) » du document,
   navigation au clavier (Tab, Échap sur le plan), affichage à 375 px.

Limites connues :

- sans JavaScript, la 404 s'affiche sans mise en forme ; sur une adresse
  profonde, ses liens partent alors de l'adresse affichée et peuvent mener à
  une autre 404 ;
- la console affiche une erreur « 404 (Not Found) » pour le document lui-même :
  c'est normal, c'est le statut renvoyé par le serveur.

## Notes

- Le grain de film est un SVG (bruit fractal) généré directement dans
  `css/effects.css` : le dossier `assets/textures` reste vide (il est prévu par
  le cahier des charges pour une éventuelle texture de papier).
- Le composant `.avis` (feuille de papier, tampon, bouton de retour) sert aux
  salles en travaux et à l'avis de recherche de la 404.
- La Réserve (`salles/reserve.html`) n'est liée nulle part et porte
  `noindex`. On y entre par ses déclencheurs cachés ou par son adresse
  directe (voir « Effets et salle secrète »).
- `data/reserve.json`, `js/reserve.js`, `js/bobines.js` et `js/oeuvres.js`
  ne figurent pas dans l'arborescence du cahier des charges (`CLAUDE.md`
  §3.4) : ils ont été ajoutés pour la Réserve (contenu modifiable sans
  toucher au code) et pour partager la projection et le cartel sans les
  dupliquer.
- Tous les effets en mouvement sont coupés quand le visiteur a activé
  « Réduire les animations » dans son système.
- `CLAUDE.md` (cahier des charges) et `COLLECTE.md` (documents de travail) sont
  volontairement exclus du dépôt via `.gitignore`.
