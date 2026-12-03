# 01-design-system — approved screens

Approved by Abdelhadi on 3 December 2026. Source of truth for layout and copy: `design/lqit-screens-v1.html` (sections «Structure de l'app» and «États partagés»). Sample companies and people are fictitious.

## shell-desktop.png — app shell, here on `/recherches`

**Layout:** inset sidebar (dashboard-01), 256px wide, surface background. Content in a rounded white inset with a 1px border.

- Sidebar top: Lqit mark (rounded cobalt tile) + «Lqit» and the company name under it («Atlas Emballage»).
- Full-width cobalt button «+ Nouvelle recherche».
- Group label «Prospection»: «Recherches» (count 4), «Leads» (86), «Profils cibles» (3). Active item: white fill, 1px border, cobalt icon.
- Group label «Compte»: «Mon entreprise».
- Footer: card «Recherches aujourd'hui» / «1 sur 3» with a cobalt progress bar; under it the user row (initials avatar «SB», «Salma Bennani», e-mail, up/down chevrons opening the account menu).
- Header bar: sidebar toggle icon, thin separator, breadcrumb («Recherches» › current page). No search box, no theme toggle.
- The page content shown (searches table) belongs to `05-lead-searches`.

**Interactions:** `Ctrl/⌘+B` collapses to icons; collapsed state persists in a cookie; nav item click navigates and sets `aria-current="page"`.

## shell-collapsed.png — sidebar collapsed to icons

52px rail: mark, «+» button, three nav icons, building icon, avatar at the bottom. Tooltips with the label on hover/focus. Counts and quota card hidden.

## shell-mobile-sheet.png — under 768px

Sidebar opens as a Sheet from the left over the page (dimmed backdrop, close «×» on the backdrop side), same content as desktop including counts, quota card and user row. Opened by the header's menu button. The sheet closes on navigation.

## toasts.png — feedback

Four toasts, bottom-right on desktop, top on mobile:
- Success with title + description: «Profil enregistré» / «Vos profils cibles l'utiliseront dès la prochaine recherche.»
- Success with link action: «Recherche lancée» / «Cafés à emporter, Casablanca» + «Suivre».
- Success with undo: «Statut changé : Qualifié» / «Torréfaction Amal» + «Annuler».
- Error: «Export impossible» / «Réessayez dans un instant.»

Icons: green check for success, red alert for error. No coloured toast backgrounds.

## confirm-dialog.png — `useConfirm`

Title «Supprimer Café Bloom ?», description «Le lead et ses 3 preuves seront supprimés. Si une prochaine recherche retrouve cette entreprise, elle reviendra comme nouveau lead.», buttons «Garder» (outline) and «Supprimer» (destructive). Dialog on desktop, Drawer from the bottom on mobile (through `ResponsiveDialog`). Focus starts on the safe button.

## States the design system must cover (seen in later branches' PNGs)

- Empty, loading (skeleton rows), error (with «Réessayer»): `06-leads/leads-empty.png`, `leads-loading.png`, `leads-error.png`.
- Score badge bands and the citron «found» square: `06-leads/leads-list.png`.
- Run status badges (En file, En cours, Terminée, Échouée, Annulée): `05-lead-searches/searches-list.png` and `run-*.png`.
- Alerts: amber warning (`04-icps/icp-edit.png`, OSM coverage; `05-lead-searches/run-running.png`, AI fallback), cobalt info (`04-icps/icp-edit.png`).
- «Proposé par l'IA» badge: `03-business-profile/step-2-profile.png`.
