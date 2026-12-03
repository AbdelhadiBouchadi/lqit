# 04-icps — approved screens

Approved 3 December 2026. Source: «Profils cibles (ICP)» in `design/lqit-screens-v1.html`. The design's URL `/icp/cafes-casablanca` is illustrative: the real route uses the nanoid (`/icp/<id>`), like `/recherches/<id>` and `/leads/<id>`.

## icp-list.png — `/icp`

- `PageHeader`: «Profils cibles», «Qui vous cherchez : secteur, zone et signaux. Chaque recherche part d'un profil.» Actions: «✦ Suggérer avec l'IA» (outline), «+ Nouveau profil» (cobalt).
- Table in a bordered card, 46px rows: **Profil** (600 weight), **Secteurs** (grey chips), **Zone** («Casablanca, 15 km»; several cities «Rabat et Salé, 10 km»), **Signaux** (grey chips), **Leads** (tabular number), **Dernière** («Aujourd'hui», «21 nov.», «27 nov., échouée»), then a «Lancer ›» outline button per row. The design clips this last column: it must be fully visible (truncate chips with «+N»).
- «✦ Suggestions de l'IA» + muted «d'après votre profil d'entreprise». Cards with a **dashed** border, 2 columns: name (600), «Ignorer» (ghost) and «+ Ajouter» (outline) top-right, rationale (muted), chips (sector, zone).

States: no profile ⇒ `EmptyState` with «Suggérer avec l'IA» as the main action (not drawn; use the shared empty state). Suggesting ⇒ dashed skeleton cards. Suggestion failed ⇒ warning alert in the section with «Réessayer». No suggestion and none running ⇒ the section is hidden.

## icp-edit.png — `/icp/[id]`

Breadcrumb «Profils cibles › Cafés à emporter, Casablanca». Title = name; description «54 leads trouvés par ce profil, en 2 recherches.»; action «Lancer une recherche ›» (outline).

Left card (form), top to bottom:
1. «Nom du profil» input.
2. «Secteurs»: combobox with chips, each chip = label + mono tag in muted («Café amenity=cafe ×»), input placeholder «Rechercher un secteur…». Hint «Chaque secteur correspond à un tag OpenStreetMap.»
3. «Ville» (pin icon, select; multi in our build) and «Rayon» (select: 5, 10, 15, 20, 30 km) side by side.
4. «Taille visée» select («Indépendants et petites chaînes (1 à 5 adresses)»…), hint «OpenStreetMap ne donne pas la taille : l'IA l'estime en lisant le site.»
5. «Signaux recherchés»: 2×2 checkbox cards, label + mono tag (`takeaway=yes`, `website`, `opening_hours`, `outdoor_seating=yes`). «A un site web» checked by default.
6. «À exclure» input, hint «Appliqué par l'IA au moment de la notation.»
7. Divider, then «Supprimer» (red outline, trash icon) left; «Annuler» (outline) and «Enregistrer» (cobalt) right.

Right card «Ce que Lqit va chercher»: three check lines with the tags in bold («Les lieux tagués **amenity=cafe** ou **amenity=fast_food**», «avec **takeaway=yes** et une adresse **website**», «dans un rayon de **15 km** autour de Casablanca»), an amber warning about OSM coverage in Morocco, a cobalt-tint note with a sparkle icon about AI scoring. Lines update live while editing.

On mobile: the panel moves above the form footer, collapsed to its first line.
