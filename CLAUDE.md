# Contexte pour Claude Code

## Nature du projet
Site statique d'une seule page. Pas de framework, pas de bundler, pas de
`package.json`, pas de tests. Ouvrir `index.html` dans un navigateur suffit à
tester. Le déploiement est un `git push` sur `main` (GitHub Pages).

## Fichiers
- `index.html` — toute l'application, images et police à part : styles, données du programme, logique.
- `sw.js` — service worker, stratégie réseau d'abord avec repli sur le cache.
  Il ne garde que les fichiers de l'app, jamais une réponse du Worker ni une
  page d'erreur.
  Le nom du cache (`CACHE`) est à incrémenter si le cache doit être purgé de force.
  Les images et la police sont servies depuis le cache D'ABORD : en changer une
  sans incrémenter `CACHE` ne la montrerait jamais aux téléphones déjà équipés.
- `gestes/` — l'image 3D de chaque exercice (WebP, animée et fixe). Rendues hors
  dépôt avec Blender, corps MakeHuman (CC0). Fichiers générés, à ne pas retoucher.
  L'utilisateur copie ces gestes à la lettre : l'image et le texte doivent montrer la même
  chose, appuis et charge compris (`mollets-mur` existe pour la version sans charge).
- `mannequin.js`, `gestes/mannequin.bin` — le mannequin que le doigt fait tourner, en
  WebGL sans bibliothèque. Le fichier `.bin` tient un seul corps, les poses de chaque
  geste (neuf positions, par os) et les accessoires ; il sort du même modèle Blender que
  les images. `VUES` y donne l'angle de départ de chaque geste. Un seul canvas pour toute
  l'app, posé sur l'image de `.fig[data-geste]` ; sans WebGL, l'image reste et rien ne
  manque. Un geste ajouté va dans les images, dans le `.bin` et dans `VUES`.
- `gestes/formes.bin` — les formes du corps qui évolue (étapes 0, 5, 10, 15), en décalages
  par sommet de `mannequin.bin`, dans le même ordre : refaire l'un oblige à refaire l'autre.
  `data-corps` sur la figure donne l'étape. Mains, pieds et articulations n'y bougent pas,
  donc un geste ne s'exporte qu'une fois. Contrôler que le corps n'entre ni dans la barre
  ni dans le banc à chaque étape. Les images WebP gardent le corps d'origine.
- `gestes/evolution-<étape>-face.webp` et `-dos.webp` — le mannequin qui évolue, étapes
  0 à 15, même modèle Blender. Jamais les traits ni les mesures de l'utilisateur.
- `polices/figtree.woff2` — Figtree (licence OFL, texte à côté), servie par le
  site et jamais par Google : l'app doit fonctionner hors ligne.
- `manifest.webmanifest`, `icone-*.png` — installation sur l'écran d'accueil.
- `sync/worker.js`, `sync/wrangler.toml` — Worker Cloudflare + KV, déployé
  séparément avec `npx wrangler deploy`. Le secret Wrangler `SYNC_KEY` est le
  jeton dérivé de la phrase, jamais la phrase elle-même, jamais une valeur du
  dépôt. `ALLOWED_ORIGIN` doit correspondre à l'origine du site (sans le
  sous-dossier). Le Worker ne voit passer que des enveloppes chiffrées : il ne
  les inspecte pas, il vérifie seulement que c'est du JSON.

## Organisation de `index.html`
Le `<script>` principal est découpé en sections numérotées en commentaires :
1. PROGRAMME — constante `PROGRAM` : 3 séances, chacune avec ses exercices
   (`n`, `type` reps ou time, `sets`, `reps`/`dur`, `rest`, `load`, `def`, `side`,
   puis `geste` l'image, `mus`/`mus2` les muscles, `faire` les étapes, `cues` les
   points d'attention, `stop` la mise en garde, `duo` l'exercice suivant avec
   lequel il s'alterne). `n` est la clé de tout
   l'historique : ne jamais renommer un exercice. Un exercice retiré passe dans
   `ANCIENS` avec sa fiche, un exercice ajouté porte `depuis` : sans eux les bilans
   des vieilles séances perdraient des lignes ou en inventeraient.
   Exercices alternés : `duo` va sur le premier, le second est placé juste après.
   `ordreDe()` déroule alors A1, B1, repos, A2, B2, repos… et `advance()`/`reculer()`
   s'y déplacent : ne jamais avancer en touchant `S.i` ou `S.set` à la main.
   `estimate()` calcule la durée d'une séance : elle doit rester sous 45 minutes.
1 bis. GESTES — `figureDe(e)` rend l'image 3D de l'exercice, animée ou fixe
   (`FIXES`). Le rouge désigne les muscles qui travaillent. L'animation s'arrête au
   toucher, un glissé à l'horizontale tourne autour (le bouton rond aussi), et elle
   ne démarre pas si le téléphone limite les mouvements. `chargeSVG()`
   dessine la charge en 3D avec la barre ENTIÈRE, ses deux côtés : un seul côté se lisait
   comme la moitié du travail. Elle pose les morceaux de `gestes/charge.webp` (barre,
   poignée, écrou, un disque par poids) de gauche à droite, `PIECES` dit où ils sont dans
   la planche. Le nombre sous chaque disque vient de l'inventaire, jamais de l'image. `compo()` dit la même chose en toutes lettres.
1 ter. CATALOGUE ET REMPLACEMENTS — `CATALOGUE` tient les exercices hors programme,
   `EQUIV` les groupes qui font le même travail : on ne remplace que dans un groupe.
   Un choix « à chaque fois » va dans `DATA.repl` (« séance|exercice d'origine »,
   daté, `n` à null pour revenir), réuni par `fusionRepl()`. `poserRemplacements()`,
   appelé par `buildLoads()`, recompose `PROGRAM` à partir de `BASE`, qui ne change
   jamais. Le remplaçant porte `place`, le nom d'origine. `remplacer()` retire une
   série plutôt que de passer 45 minutes. `remplacerIci()` ne vaut que pour la séance
   en cours. Relire une vieille séance passe par `programmeDu(h)`, jamais par
   `seanceDe()` : sans liste enregistrée, c'est le programme d'ORIGINE qui fait foi.
   Un exercice ajouté au catalogue va aussi dans `EQUIV`, sinon il ne sert à rien.
2. DONNÉES — `localStorage` (clé `workout:data`), export/import JSON, et
   sauvegarde chiffrée : `localSave()` écrit en local, `save()` ajoute
   l'horodatage et déclenche `syncNow()`, `merge()` réunit deux états sans rien
   perdre. `DATA.sync` (adresse + phrase) ne doit jamais être poussé au serveur
   ni commité. `derive()` tire de la phrase, par deux sels distincts, un jeton
   d'authentification et une clé AES-GCM ; `seal()`/`unseal()` encadrent l'état.
   Une phrase qui ne déchiffre pas interrompt la synchronisation **avant** le
   PUT : sinon on écraserait une sauvegarde encore bonne.
   Les séances supprimées laissent leur date dans `DATA.deleted`, que `merge()`
   respecte — sans quoi la copie du serveur les ferait revenir.
   L'historique n'a pas de plafond : en remettre un effacerait les séances les
   plus anciennes, ici puis sur le serveur. Le Worker refuse au-delà de 1 Mo,
   soit environ 200 séances : il faudra compresser l'enveloppe avant.
   `lireExport()` contrôle un fichier en entier avant que `importData()` ne touche
   à `DATA`, puis `merge()` réunit : un import n'écrase jamais. Un stockage local
   illisible est recopié sous `workout:data:illisible` avant toute écriture.
2 ter. COMPOSITION CORPORELLE — `DATA.body`, une mesure par jour importée d'un
   export de balance. `lireCSV()` devine le séparateur sur la ligne d'entête et
   lui seul découpe (un export français sépare en `;` et écrit ses décimales en
   `,`) ; `lireBalance()` reconnaît les colonnes par mots-clés, français comme
   anglais, et lève un message explicite plutôt que d'inventer. `fusionCorps()`
   déduplique par jour en gardant la PREMIÈRE pesée — celle du matin à jeun ;
   une pesée du soir pèse un à deux kilos de plus et ferait remonter la courbe
   pour rien. Withings nomme sa colonne « Gras (kg) », pas « Masse grasse » :
   toute nouvelle marque de balance demande d'élargir `COLONNES`.
   `DATA.bodyFrom` écarte les mesures antérieures à une date sans les effacer :
   une balance qui change de mode ou de profil produit une rupture, et ce qui
   précède n'est pas comparable. Toute lecture des mesures passe par
   `mesuresRetenues()`, jamais par `DATA.body` directement.
   `periodes()` et `tendance()` mettent l'entraînement en regard des mesures
   sans jamais affirmer de causalité, et se taisent quand la mesure de référence
   est bien plus ancienne que la fenêtre demandée.
2 quater. BALANCE CONNECTÉE — `DATA.balanceLiee` retient si la liaison tient :
   seul le Worker le sait, et sans cette mémoire l'écran proposait de connecter
   une balance déjà connectée. Tant que l'état est inconnu, le relevé se refait
   au bout d'une minute et non de six heures, sinon l'écran mentirait une
   demi-journée. Le secret Withings ne peut pas vivre dans l'app,
   qui est publiée : c'est le Worker qui le détient et qui parle à Withings.
   `auWorker()` l'appelle avec le même jeton que la sauvegarde, donc la liaison
   suit la sauvegarde en ligne — pas de Worker, pas de balance. Le relevé est
   automatique à l'ouverture de l'écran Suivi, au plus une fois toutes les six
   heures (`RELEVE`), avec un jour de recouvrement pour rattraper une pesée
   arrivée en retard. Les mesures relevées passent par `fusionCorps()` comme
   celles du fichier : même forme, même déduplication.
   Côté Worker : `/withings/callback` est la seule route non authentifiée — c'est
   Withings qui y renvoie le navigateur, sans en-tête — et elle est protégée par
   un `state` tiré au sort, gardé dix minutes et brûlé à l'usage. Le Worker
   rafraîchit le jeton de lui-même et retient le nouveau `refresh_token` :
   l'ancien ne vaut plus rien après usage.
2 bis. NIVEAU DE DIFFICULTÉ — `DATA.level` par séance, `DATA.reps`, `DATA.dur`,
   `DATA.rest` par exercice. `levelUp()` applique un cran (répétitions, puis
   charge, puis récupération) ; `raiseLevel()` est le seul point d'entrée : il
   tient le budget de 45 minutes et refuse un cran qui ne changerait rien.
   `lowerEx()` fait l'inverse, sur UN exercice : en pleine séance, « trop dur » se
   juge tout de suite et sur celui-là. Quand le cran
   de charge retirerait plus de 15 % du poids — inventaire court — c'est une
   répétition qui part à la place. Même seuil à la montée (`GRAND_SAUT`) : un
   cran de plus de 15 % demande `MAX_REPS` répétitions gagnées et se reprend à
   `repsFloor()`, sinon 9 × 35 kg devenait 8 × 45. Mesure d'attente, en attendant
   une progression réglée exercice par exercice.
   Pendant la récupération, `S.i` désigne déjà la suite : « trop dur » passe par
   `exConcerne()` pour viser l'exercice qui vient de finir.
   À la fin, « Comment c'était ? » ne règle rien : la réponse nourrit les
   propositions du Coach (6 bis), que l'utilisateur accepte ou non.
   `calerSurLeFait()` recale les réglages sur la dernière séance réelle : une charge
   ne reste en mémoire que si elle a été soulevée ou méritée. Une ancienne règle
   avait inscrit 45 kg au couché après 4 × 9 à 35, seul et sans pareur. Rejouée au
   chargement, à l'import, à la fusion et à la montée ; elle ne dépend que de
   l'historique, donc deux appareils tombent sur le même résultat. Elle ne touche
   pas aux séances qui portent `coach` : là, la correction est une proposition.
2 quinquies. REPRISE ET QUINZE MINUTES — deux variantes d'une séance du programme,
   décrites par `S.v` et recopiées dans l'historique (`leger`, `court`, `ex`).
   `repriseEnCours()` : après 14 jours sans séance, les trois suivantes sont à deux
   séries, à la plus grande charge composable sous 86 % (`ALLEGE`). Après
   28 jours, elles sont précédées de quatre séances « tout le corps » (`CORPS`,
   identifiant `R`). `CORPS` est hors du cycle : elle ne fait pas avancer `nextIdx`,
   ses objectifs viennent de `objectif()` et de `s2` (deuxième palier, `palier2()`, accepté dans le Coach),
   jamais des réglages. Toute recherche d'une séance par identifiant passe par
   `seanceDe()` ou `SEANCES`, pas `PROGRAM`, qui ne contient que A, B et C.
   Une séance légère ne touche JAMAIS aux réglages et ne sert de référence ni à la
   progression ni à `calerSurLeFait()`. Le refus est une préférence d'appareil
   (`workout:plein`).
3. SON, VIBRATION, VEILLE — `AudioContext` créé au premier geste utilisateur, `wakeLock`.
   `prefs` (clé `workout:appareil`) : son, vibration, veille, thème. Préférences
   d'appareil, ni sauvegardées en ligne ni exportées.
4. TIMER — décompte basé sur un horodatage de fin, pour rester juste après une
   mise en arrière-plan. `stop()` exécute la suite du minuteur, `cancel()` le
   referme sans l'exécuter : quitter ou sauter un exercice pendant une
   récupération passe par `cancel()`, sinon la séance avancerait au passage.
   Il occupe tout l'écran, vert puis ambre à zéro, et la page dessous est inerte.
   Tout ce qui doit rester possible pendant une récupération — revenir, « trop dur »,
   passer, arrêter — vit dans `ouvrirOptions()`, par-dessus. Pendant un effort au
   temps, `peindreEnsuite()` garde les consignes à l'écran. À l'ambre le bouton
   devient « Série faite » : il ignore les 900 premières millisecondes, le temps
   qu'un doigt déjà parti ne valide pas une série qui n'a pas eu lieu.
   L'alarme (`alarmeDemarre()`) se répète jusqu'au premier contact, plafonnée :
   sonner dans le vide use la batterie et la patience. Onde carrée, pas
   sinusoïde — à volume égal elle porte bien plus loin.
   `keepAwake()` doit tester `wake.released` : le téléphone relâche le verrou de
   veille tout seul dès que l'app passe en arrière-plan, et le sentinel périmé
   reste en main. Sans ce test, l'écran s'éteint pour tout le reste de la séance.
   « Combien de répétitions aurais-tu pu faire en plus ? » : `reserveDe()` pose la question une
   fois par exercice, après sa dernière série, seulement si le nombre visé est
   atteint. La réponse va dans `res` de cette série (4 = 4 ou plus). Une séance qui
   finit sans récupération la pose sur l'écran de fin.
4 bis. JOURNAL ET BILAN — chaque série inscrit le prévu ET le réalisé. Le prévu
   vient de `S.plan`, figé au démarrage de la séance : relire les réglages
   courants donnerait une comparaison qui change à chaque montée de niveau.
   `noterRepos()` attribue la récupération réellement prise à la série qui la
   précède — elle n'est connue qu'à la fin du décompte. Sur un exercice au
   temps, la durée tenue vient de `Timer.ecoule()`, jamais de l'horloge murale :
   celle-ci comptait aussi le délai de réaction à l'alarme et les pauses, et un
   gainage tenu tout juste jusqu'au bout affichait 113 %. `S.events` garde les
   crans montés ou descendus et les exercices passés. `bilan()` compare les deux,
   et `volumeCorps()` estime la part du poids du corps (coefficient `part` de
   l'exercice × poids mesuré le jour de la séance). Ces deux calculs se font à la
   LECTURE et non à l'enregistrement : c'est ce qui les rend rétroactifs sur les
   séances déjà faites, et ce qui laisse une pesée arrivée en retard les
   compléter. La charge du poids du corps ne se mélange jamais au volume externe :
   trois séries de pompes pèsent plus lourd que toute la barre d'une séance, et
   les additionner rendrait l'historique incomparable du jour au lendemain.
   Une séance enregistrée avant ce journal n'a pas de prévu : `bilan()` le
   reconstitue à partir de la PREMIÈRE série — répétitions et durée comprises,
   pas seulement la charge — et écarte de la moyenne les exercices sans trace
   ou passés (s'arrêter après le premier exercice est permis),
   plutôt que de faire passer une absence pour un échec. Se rabattre sur le
   programme de base comparerait à un objectif que la séance n'avait pas : au
   niveau 2, faire exactement sa cible donnait 125 %.
   Règle à tenir : une séance faite exactement comme prévu vaut 100 %, jamais
   plus. Le test parcourt les trois séances et le vérifie exercice par exercice.
   Chaque ligne du bilan écrit l'objectif contre lequel elle se compare : sans
   lui, un pourcentage qui surprend ne se discute pas, il s'encaisse. Et cet
   objectif est celui de la séance, pas celui du programme — « Trop dur » a pu
   l'abaisser une fois pour toutes, et dépasser une cible abaissée dépasse bien
   100 %.
5. ÉTAT DE SÉANCE — `S` en mémoire, recopié dans `DATA.cur` à chaque changement
   par `saveCur()` (appelé depuis `render()`), relu au démarrage par
   `reprendre()`. La séance en cours reste locale : exclue du PUT, conservée
   telle quelle par `merge()`. `validateSet()` fait avancer la séance **une
   seule fois** ; la récupération ne fait que s'afficher par-dessus et sa fin ne
   rejoue pas l'avancement.
6. RENDU, 7. INTERACTIONS, 8. DÉMARRAGE.
   `ecran` retient l'écran affiché hors séance et `aller()` en change ;
   Le bouton retour du téléphone passe par l'historique du navigateur : `aligner()`
   (appelé par `render()`) y garde un cran par écran ouvert, `retourArriere()` recule.
   Un nouvel écran s'ouvre par `aller()`, sinon il n'aurait pas de cran. En séance, ce
   bouton ferme ou ouvre les options : il ne valide, n'arrête et ne perd rien.
   `rafraichir()` redessine après une synchronisation, sans toucher à un formulaire
   en cours de saisie. Cinq onglets : Aujourd'hui, Programme, Coach, Suivi, Réglages.
   Dans une série, les molettes ne redessinent que `#reglages-serie`, sinon
   l'animation repartirait à zéro à chaque appui.
   Écran « Suivi » : `courbes()` trace trois petits graphiques superposés plutôt
   qu'un axe commun — poids, masse musculaire et masse grasse n'ont pas le même
   ordre de grandeur. Un tracé par cadre, donc pas de légende : le titre nomme la
   série. Les trois teintes de `SERIES` sont validées sur le fond clair ; ne pas les
   changer sans revalider. Le tableau sous les courbes est la version lisible sans
   couleur, il ne doit pas disparaître. Le quatrième cadre porte le volume
   d'entraînement sur le même axe de temps : une mise en regard, pas un coefficient.
   `borneBasse()` ancre la plage sur l'événement le plus récent, mesure ou séance.
   `blocMois()` montre l'historique un mois à la fois (`ecran.mois`, 0 = ce mois-ci),
   par les flèches ou en glissant le calendrier. `mois()` compte
   les jours venus : rien n'y marque un jour manqué, c'est voulu.
   Côté accueil : `nextSession()` choisit la séance mise en avant — le cycle
   `DATA.nextIdx`, repris où il s'est arrêté même au changement de semaine : le
   retour à A chaque lundi écartait la C à deux séances par semaine. `paramsOf()` rend les paramètres réels d'un exercice (séries, répétitions,
   charge ou durée, récup), niveau de difficulté compris.
6 bis. COACH — `retenir(h)` dit ce que la dernière séance montre, `propositions(h)`
   ce qui pourrait changer, avec la raison. Rien ne s'applique sans « Accepter » :
   `essai()` joue le changement sur les réglages, relève les écarts, puis remet tout.
   `repondre()` applique ou défait ces écarts et range la réponse dans la séance
   (`coach.rep`), datée par `maj` pour que `merge()` garde la plus récente. Seule la
   dernière séance propose. Une hausse demande toutes les séries réussies deux
   séances de suite, ou une seule avec 3 répétitions en réserve, et tient en 45 minutes.
   Sans réserve (moins de 2 au développé à la barre), pas de hausse. Une séance légère ne compte jamais
   comme une baisse. Quand le repos prévu n'a pas été pris, le Coach le dit et ne
   change pas le réglage. Pas de tendance de poids sans trois pesées dans chacune des
   deux dernières quinzaines, jamais de cause affirmée entre séances et poids.
   La synchronisation remplace les objets de l'historique : écrire dans une séance
   passe par `vivant(h)`.
   `DATA.tests` garde les quatre tests, un résultat par jour (`fusionTests()`). Ni la
   photo ni le pouls ne s'enregistrent. L'écran Prudence est un texte fixe, jamais
   déclenché ni masqué par un calcul. Aucune donnée de santé dans le code.

6 ter. ÉVOLUTION — le mannequin gagne une étape toutes les trois séances (`etapeDe()`),
   légères et courtes comprises, comptées par `comptees()` depuis `DEPART` (29/12/2026, sa
   reprise), jamais par `DATA.history.length`. L'étape se déduit de l'historique et ne s'enregistre pas ;
   une pause ne le fait jamais reculer. Les récompenses des paliers (6, 12, 24, 36), écrites
   par l'utilisateur, vont dans `DATA.prix`, datées et réunies par `fusionPrix()`.
   L'écran ne montre pas les étapes à venir. C'est un jeu, jamais une mesure du corps.

## Habillage
Direction « Magnésie » : fond clair, un seul vert (`--signal`) pour ce qui se
touche ou se lit en premier, l'ambre (`--ambre`) réservé à « c'est à toi », le
rouge (`--hot`) aux mises en garde. Titre d'écran 30 px (40 sur l'accueil et la fin
de séance), groupe 20, texte 17, secondaire 16, jamais moins de 14 hors des
graphiques : le téléphone se lit posé par terre. Tout passe par les variables de
`:root`, jamais une couleur en dur dans un composant : la version sombre
(`[data-theme=sombre]`) ne fait que changer ces variables. Les images 3D gardent leur
fond clair dans les deux.
Phrases simples, tutoiement, pas de tiret long ni de flèche dans les textes
affichés.

## Contraintes à respecter
- Aucun exercice à l'élastique ne doit supposer un point d'ancrage fixe dans la
  pièce : l'utilisateur n'en a pas. L'ancrage est le pied ou la main libre, et
  il doit se voir sur le schéma. Le réglage de charge est la longueur utile —
  reculer le pied, raccourcir la prise.
- L'élastique est une BOUCLE FERMÉE, et courte : elle atteint les pieds depuis
  les mains assis jambes tendues, pas plus. Tout montage demandant plus d'un
  mètre sous tension — du pied jusqu'à la nuque, par exemple — est infaisable et
  n'a pas sa place dans `PROGRAM`.
- Charges : uniquement les combinaisons symétriques calculées par `buildLoads()`
  à partir de l'inventaire. Ne jamais proposer une charge non composable —
  `getW()` ramène de lui-même toute valeur sur la liste de l'exercice.
- DEUX inventaires, jamais mélangés : les disques de barre olympique (comptés
  par PAIRE, alésage 50 mm) et ceux d'haltère (comptés à la PIÈCE, alésage 28).
  `listeDe(e)` choisit la bonne liste. Un exercice à un seul haltère (`uni:true`)
  ne consomme que deux disques par cran au lieu de quatre, donc monte deux fois
  plus haut : `DB_UNI`, pas `DB`.
- `uni:true` sert aussi au volume : un haltère unique compte une fois, pas deux.
  L'oublier double silencieusement les kilos de l'exercice — c'est arrivé au
  rowing unilatéral et au pullover.
- Le minuteur doit rester exact si l'écran s'éteint ou si l'app passe en arrière-plan.
- Pas de dépendance externe : le fichier doit fonctionner hors ligne. Le
  chiffrement passe par `crypto.subtle`, natif au navigateur. Les images et la
  police sont dans le dépôt et gardées par le service worker. Le lien vidéo est le
  seul élément qui demande le réseau : il pointe sur une recherche, jamais sur une
  vidéo précise, qui finirait par disparaître.
- Tout exercice ajouté à `PROGRAM` ou à `CATALOGUE` doit recevoir ses images dans `gestes/`, son nom
  dans la liste de `sw.js`, ses étapes et ses points d'attention.
- Aucune partie du corps n'est mise de côté : on ajoute du dos sans retirer les
  mollets, c'est une demande explicite de l'utilisateur.
- `estimate()` doit rester sous 45 minutes à tous les niveaux de difficulté :
  c'est `raiseLevel()` qui en répond, et c'est ce qui justifie les plafonds
  `MAX_REPS`, `MAX_DUR` et le plancher de récupération.
- Un exercice au poids du corps dont l'appui au sol allège la charge porte un
  coefficient `part` ; sans lui il ne compte pour rien dans la charge estimée.
- Tout couple texte/fond doit tenir 4,5:1 (3:1 pour le gros texte), et toute
  commande tactile 44 px de haut — par du remplissage, pas en grossissant la
  typographie. Le test du navigateur parcourt chaque écran et le vérifie.
- Ne jamais envoyer l'état en clair au serveur, ni écrire la phrase ailleurs que
  dans le `localStorage` de l'appareil. L'export JSON en fait partie : il en est
  retiré, avec la séance en cours. Un fichier qui traîne dans les
  téléchargements, s'envoie par mail ou se dépose dans une discussion est bien
  plus exposé qu'un serveur, et la phrase est la seule chose qui protège la
  sauvegarde chiffrée. À l'import, c'est la phrase de l'appareil qui reste en
  place, jamais celle du fichier.
- Jamais de second axe vertical sur un même graphique : deux échelles côte à
  côte inventent une corrélation. Deux mesures d'ordres différents, deux cadres.
- Une séance en cours ne se perd que par « Arrêter », et seulement après deux
  confirmations. Ni un rafraîchissement, ni un onglet fermé, ni l'app tuée par
  le téléphone ne doivent coûter quoi que ce soit.
