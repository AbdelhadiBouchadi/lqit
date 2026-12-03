# 03-business-profile — approved screens

Approved 3 December 2026. Source: «Profil d'entreprise» in `design/lqit-screens-v1.html`.

All onboarding screens share the **onboarding shell**: white header bar with the Lqit lockup left, the stepper centred (done step = check in a tinted square, current = cobalt square with its number, upcoming = outlined number, steps joined by thin lines), «Se déconnecter» right. No sidebar.

## step-1-website.png — `/bienvenue` (étape site)

Centred column (~560px). Title «Commençons par votre site web», description «Lqit lit quelques pages publiques et rédige votre profil d'entreprise. Vous le corrigez ensuite.» `InputGroup` with the `https://` addon and the domain, cobalt «Analyser» next to it. Hint under: «Accueil, à propos, produits : 5 pages au maximum, environ 20 secondes.» Link «Pas de site ? Remplir à la main».

Validation: empty or not a domain ⇒ field error under the input.

## step-1-reading.png — reading in progress

Title «Lecture de atlas-emballage.ma», description «Gardez la page ouverte, c'est presque fini.» A list: each page read has a check and its time («Accueil 1 s», «/produits 2 s»), the current one a spinner («/a-propos»), then a pending row «Rédaction du profil». Rows appear live from the task's metadata. Max 5 pages. A reload re-subscribes (`getLiveToken`) or, if done, moves on.

## step-1-unreadable.png — site unreadable

Step 1 again with the URL kept, plus a destructive alert: «Impossible de lire ce site. Il n'a pas répondu en 15 secondes. Vérifiez l'adresse ou réessayez dans un instant.» Buttons «Réessayer» (outline) and «Remplir à la main». Other reasons (robots.txt, no text, AI quota reached for today) use the same alert with their own message.

## step-2-profile.png — `/bienvenue?etape=profil`

Two columns. Left (form): title «Voici ce que nous avons compris», description «Corrigez ce qui ne va pas : ce profil guide les profils cibles et la notation de chaque lead.»

- Row: «Nom de l'entreprise» (input) | «Site web» (`https://` addon, read-only look but editable).
- «Ce que vous vendez» (textarea, 2–4 rows, auto-grow).
- «Vos clients aujourd'hui» (input or 1-row textarea).
- «Points forts»: chips with ×, free-text «Ajouter…» at the end (Enter adds).
- «Zone desservie»: city chips with a pin icon; hint «Reprise par défaut dans vos profils cibles.»
- Each AI-drafted field shows the badge «✦ Proposé par l'IA» right-aligned on its label row until edited.
- Footer: «‹ Changer de site» (outline, left), «Enregistrer et continuer ›» (cobalt, right).

Right (~400px): card «Pages lues» with «4 pages, il y a 1 min»; each page = file icon + path, and its quote in «…» under it, muted. Info alert at the bottom: «Seules des pages publiques sont lues. Rien n'est envoyé à l'IA en dehors de leur texte.» On mobile the panel moves under the form, collapsed.

## Not designed, derived (review in the PR)

- `/entreprise`: the step-2 layout inside the dashboard shell, `PageHeader` «Mon entreprise», actions «Relire le site» and «Enregistrer».
- Manual mode: step 2 empty, no badges, the right panel replaced by «Vous remplissez votre profil à la main. Vous pourrez faire lire votre site plus tard depuis Mon entreprise.»
- Step 3 «Premier profil cible» is designed as the ICP suggestions in `04-icps`.
