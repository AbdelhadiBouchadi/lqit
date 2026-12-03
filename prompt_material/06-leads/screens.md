# 06-leads — approved screens

Approved 3 December 2026. Source: «Leads» and «Fiche lead et preuves» in `design/lqit-screens-v1.html`. Full specs: `../06-leads.md` §6.

## leads-list.png — `/leads?score=50&tri=score`

Header «Leads» / «86 leads, dont 23 nouveaux.» / «Exporter en CSV». Filter row: search input, «Score ≥ 50» chip (active, cobalt tint), «Statut», «Profil cible», «Source», «Recherche» (outline selects with chevrons), «Réinitialiser» link. Bordered table, 46px rows, sticky header: checkbox · Entreprise (name + domain) · Quartier · Profil cible · Score · Statut · Source · Trouvé · ⋯. New leads have the citron square before the name. Score badges: ≥75 cobalt fill, 50–74 pale cobalt, <50 grey. Status badges per status colour. Two rows selected (accent tint) and the floating selection bar at the bottom: «2 sélectionnés · Changer le statut · Exporter · Supprimer». Footer «1 à 10 sur 37 leads» + pages 1–4. `OsmAttribution` under the table.

## leads-empty.png — no lead yet

Shared `EmptyState` inside the table card: icon tile, «Aucun lead pour l'instant», «Lancez une première recherche à partir d'un profil cible. Les leads apparaîtront ici, notés sur 100.», cobalt «Nouvelle recherche». Filters hidden.

## leads-no-results.png — filters match nothing

«Aucun lead ne correspond à ces filtres», «Score ≥ 90 et statut « Gagné » ne donnent rien. Retirez un filtre pour élargir.», outline «Réinitialiser les filtres». Filters stay visible.

## leads-loading.png — loading

Table header + 5 skeleton rows (name bar, short bar, score pill, status pill).

## leads-error.png — error

`ErrorState`: «Impossible de charger les leads», «La base de données n'a pas répondu. Vos leads sont intacts : réessayez dans un instant.», «Réessayer».

## leads-mobile.png — mobile list

Header «Leads», search «Rechercher…», «Filtres» button with a count badge «1». «37 leads, triés par score». Cards: name (600) + score badge right; domain, neighbourhood; status badge + relative time. Tap → lead page.

## leads-mobile-filters.png — filter drawer

Bottom Drawer «Filtres»: «Score minimum» segmented (Tous, 50, 75, 90), «Statut» chips (Nouveau, Qualifié, Contacté, Gagné, Perdu, Écarté), «Profil cible» select («Tous les profils»), footer «Réinitialiser» + cobalt «Voir 37 leads».

## lead-detail.png — `/leads/[id]`

Header bar: breadcrumb «Leads › Café Bloom», right «2 sur 37» with ‹ › buttons. Title «Café Bloom» + «Nouveau» badge (citron square inside). Links: globe «bloomcafe.ma», pin «Maârif, Casablanca». Actions: «Statut : Nouveau ⌄», «⋯».

Main column: score card (91 big cobalt mono, «sur 100», «Correspondance forte» tint label; reason paragraph; criteria rows: ✓ Secteur «Café, tag amenity=cafe», ✓ Zone «Maârif, à 4 km du centre de Casablanca», ✓ Vente à emporter «Indiquée sur OpenStreetMap et sur le site», ✓ Site web «Actif, 6 pages», ? Taille «2 adresses d'après la page Contact : probable, non confirmé»). «Preuves · 3 pages lues par l'IA pour ce score»: cards with URL (cobalt link + external icon), date right, quote with a citron-highlighted phrase.

Right column: «Coordonnées publiques» (icons: globe, phone, mail, pin, clock) + privacy note; «Origine» (Lieu `node/11823456721` link, Recherche «Cafés à emporter, 2 déc.» link, Profil, OSM attribution); «Historique» («Trouvé par la recherche · Aujourd'hui, 17:48»).

## lead-detail-mobile.png — mobile

One column: name, domain + neighbourhood, score 91 + «Statut : Nouveau», short reason, criteria labels, «Preuves» cards. Contacts, origin and history follow below the fold.
