# 02-auth — approved screens

Approved 3 December 2026. Source: «Connexion et inscription» in `design/lqit-screens-v1.html`.

## sign-in.png — `/connexion`

**Layout:** two columns on ≥1024px. Left: Lqit lockup top-left; form column (~360px) vertically centred; footer line bottom-left «Données d'entreprises publiques uniquement.» (13px muted). Right: cobalt panel with radius 10, inset from the window edges: «لقيت» large in Alexandria, a tile grid with one citron tile, a sample lead card overlapping the citron tile (name, area, «Nouveau» with citron square, score 91), tagline at the bottom in white Alexandria 600.

**Form:** title «Bon retour» (Alexandria), description, «E-mail», «Mot de passe» (with show/hide toggle from `PasswordField`), cobalt «Se connecter» full width, divider «ou» + outline «Explorer la démo, sans compte» (**added in `07-demo-and-limits`**, not in `02`), link line «Pas encore de compte ? Créer un compte».

**States:** idle; submitting (button disabled with spinner, fields locked); error (see below); already signed in ⇒ redirected by the `(auth)` layout to `/recherches`.

## sign-up.png — `/inscription`

Same shell. Small label «Inscription» above the title «Créer votre compte», description «Gratuit, sans carte bancaire. Vous décrirez votre entreprise juste après.» Fields «Nom», «E-mail», «Mot de passe» + hint «8 caractères minimum.» Button «Créer mon compte». Link «Déjà un compte ? Se connecter». Success ⇒ `/bienvenue` (from `03`).

Field errors (Zod keys translated): required, invalid e-mail, password too short. «Un compte existe déjà avec cet e-mail.» for the duplicate code, shown inline like the sign-in error.

## sign-in-error.png — wrong credentials

The e-mail keeps its value; the password field is emptied with placeholder «Saisissez à nouveau» and focused; a destructive inline message «E-mail ou mot de passe incorrect.» sits between the fields and the submit button. Other errors (network, too many requests) use the same slot with their mapped message.

## sign-in-mobile.png — under 1024px

Brand panel hidden. Lockup at the top, form full width with 16px gutters, same order of elements.
