# 05-lead-searches — approved screens

Approved 3 December 2026. Source: «Structure de l'app» (searches table), «Nouvelle recherche», «Recherche en cours» in `design/lqit-screens-v1.html`. Full specs per screen are in `../05-lead-searches.md` §6; this file lists what each PNG shows and the states around it.

## searches-list.png — `/recherches`

Use the **content area** only (the shell is `01`). Header «Recherches» + description + «+ Nouvelle recherche». Bordered table: Profil cible · Statut · Lancée · Leads trouvés · Requêtes IA · chevron. Sample rows: running («En cours», «Aujourd'hui, 17:42», «—», «4 / 10»), completed («Terminée», «21 nov., 10:05», «22», «8 / 10»), failed («Échouée», «27 nov., 11:12», «0», «1 / 10»). Status badges: running = cobalt tint + spinner icon, completed = green outline, failed = red outline. States not drawn: empty, loading (skeleton rows), error (shared patterns).

## new-search.png — `/recherches/nouvelle?icp=…`

Two columns: choices left, sticky «Récapitulatif» right. Selected radio card and checked source cards get a 2px cobalt border and a pale cobalt fill. Google Maps card is greyed with the «Plus tard» badge. Toggle group 10 / 20 / 30 with 20 selected (cobalt fill). Recap stats in Martian Mono («1», «≤ 10», «~25»). Button with a search icon.

## new-search-user-cap.png — personal cap reached

Recap card only differs: «Recherches aujourd'hui 3 sur 3» with a full bar, an amber alert «Limite du jour atteinte. Vous pourrez relancer demain à partir de 00:00, heure du Maroc.», «Lancer la recherche» disabled.

## new-search-global-cap.png — global cap reached

Usage «1 sur 3», amber alert «Lqit a atteint sa limite partagée pour aujourd'hui. Elle protège les quotas gratuits de tous. Réessayez demain.», button disabled.

(The demo-account variant is in `07-demo-and-limits/new-search-demo.png`.)

## run-running.png — `/recherches/[id]`, running

Left «Étapes» card (stepper of 7), right column «Consommation» then «Trouvés jusqu'ici». The amber fallback alert sits inside the «Lire les sites» step. A progress bar under the running step. `OsmAttribution` under the cards. Found rows: citron square, name, neighbourhood, score badge (91 cobalt fill, 74 and 68 pale), last row «Moka Station · Anfa · en lecture» without a badge.

## run-completed.png — completed

Card with title + «Terminée», three big stats (18 leads trouvés / 12 nouveaux / 6 déjà connus), detail rows (Durée, Requêtes IA, Pages lues), buttons «Voir les 12 nouveaux leads» and «Relancer».

## run-failed.png — failed

«Hôtels 3-4 étoiles, Marrakech» + «Échouée». Steps: «Préparer la requête 2 s» done, «Interroger OpenStreetMap» failed (red icon) with «Le serveur Overpass n'a pas répondu après 3 essais.» and «1 min 34». Note «Aucun lead enregistré. Cette recherche ne compte pas dans votre limite du jour.» Buttons «Relancer», «Modifier le profil».

## run-cancel-confirm.png — cancel confirmation

`useConfirm` dialog (Drawer on mobile). Confirm button is destructive and labelled «Annuler la recherche»; the safe one is «Continuer la recherche».

## run-mobile.png — running, mobile

Header «Recherche» with back; title, «En cours» badge, «Lancée à 17:42, objectif 20 leads.»; compact stepper (5 visible steps); three stats in a row; full-width «Annuler la recherche» pinned at the bottom.
