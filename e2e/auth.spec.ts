import {
  collectErrors,
  DATABASE_SKIP_REASON,
  expect,
  freshCredentials,
  hasDatabase,
  openAccountMenu,
  signUpThroughApi,
  test,
} from "./support/auth";

/**
 * 02-auth (prompt §6.3; the anonymous redirect is in smoke.spec.ts): the page-level redirect, sign-up, sign-in, wrong credentials, sign-out, and the bounce
 * away from /connexion for a signed-in user. Tests that need an account skip cleanly without the Neon secret.
 */

const SCREENSHOTS = "test-results/screens";
/** After a submit: scrypt hashing, a few Neon round trips, then a full page load (compiled on first hit in dev). */
const AFTER_SUBMIT = { timeout: 15_000 };

test.describe("signed out", () => {
  test("a forged session cookie is not a session: the page itself redirects", async ({ page, context, baseURL }) => {
    // The proxy only checks presence, so this cookie gets past it; the page's getSession must still refuse it.
    await context.addCookies([{ name: "better-auth.session_token", value: "forged.value", url: baseURL }]);
    await page.goto("/recherches");
    await expect(page).toHaveURL(/\/connexion$/);
  });

  test("/connexion renders the approved screen in French", async ({ page }) => {
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/connexion");
    await page.waitForLoadState("networkidle");

    await expect(page).toHaveTitle("Connexion · Lqit");
    await expect(page.getByRole("heading", { level: 1, name: "Bon retour" })).toBeVisible();
    await expect(page.getByLabel("E-mail")).toHaveAttribute("autocomplete", "email");
    await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveAttribute("autocomplete", "current-password");
    await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Créer un compte" })).toHaveAttribute("href", "/inscription");
    await expect(page.getByText("Données d’entreprises publiques uniquement.")).toBeVisible();
    // The brand panel is there from 1024px.
    await expect(page.getByText("Trouvez les entreprises marocaines")).toBeVisible();

    await page.screenshot({ path: `${SCREENSHOTS}/connexion-desktop.png` });
    expect(errors).toEqual([]);
  });

  test("under 1024px the brand panel is hidden", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/connexion");
    await expect(page.getByRole("heading", { level: 1, name: "Bon retour" })).toBeVisible();
    await expect(page.getByText("Trouvez les entreprises marocaines")).toBeHidden();
    await page.screenshot({ path: `${SCREENSHOTS}/connexion-390.png` });
  });

  test("the password toggle shows and hides the password", async ({ page }) => {
    await page.goto("/connexion");
    const password = page.getByLabel("Mot de passe", { exact: true });
    await password.fill("motdepasse");
    await expect(password).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Masquer le mot de passe" }).click();
    await expect(password).toHaveAttribute("type", "password");
  });

  test("a request that never reaches the server shows the network message and frees the form", async ({ page }) => {
    await page.route("**/api/auth/sign-in/email", (route) => route.abort("internetdisconnected"));
    await page.goto("/connexion");
    await expect(page.getByLabel("E-mail")).toHaveAttribute("aria-required", "true");
    await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveAttribute("aria-required", "true");

    await page.getByLabel("E-mail").fill("hors-ligne@e2e.lqit.test");
    await page.getByLabel("Mot de passe", { exact: true }).fill("un-mot-de-passe");
    await page.getByRole("button", { name: "Se connecter" }).click();

    await expect(page.getByTestId("auth-form-error")).toHaveText(
      "Connexion au serveur impossible. Vérifiez votre réseau, puis réessayez.",
    );
    await expect(page.getByRole("button", { name: "Se connecter" })).toBeEnabled();
    await expect(page.getByLabel("E-mail")).toBeEnabled();
  });

  test("/inscription validates in French before calling the server", async ({ page }) => {
    const authCalls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/auth/sign-up")) authCalls.push(request.url());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/inscription");
    await expect(page).toHaveTitle("Inscription · Lqit");
    await expect(page.getByRole("heading", { level: 1, name: "Créer votre compte" })).toBeVisible();
    await expect(page.getByText("8 caractères minimum.")).toBeVisible();
    await expect(page.getByLabel("Mot de passe", { exact: true })).toHaveAttribute("autocomplete", "new-password");
    await page.screenshot({ path: `${SCREENSHOTS}/inscription-desktop.png` });

    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("Ce champ est obligatoire.")).toHaveCount(3);

    await page.getByLabel("Nom").fill("Salma Bennani");
    await page.getByLabel("E-mail").fill("salma@");
    await page.getByLabel("Mot de passe", { exact: true }).fill("1234567");
    await page.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText("Cette adresse e-mail n’est pas valide.")).toBeVisible();
    await expect(page.getByText("Le mot de passe doit contenir au moins 8 caractères.")).toBeVisible();

    expect(authCalls).toEqual([]);
  });
});

test.describe("with an account", () => {
  test.skip(!hasDatabase, DATABASE_SKIP_REASON);

  test("sign-up with a fresh e-mail lands on /recherches, signed in", async ({ page }) => {
    const errors = collectErrors(page);
    const credentials = freshCredentials();

    await page.goto("/inscription");
    await page.getByLabel("Nom").fill(credentials.name);
    await page.getByLabel("E-mail").fill(credentials.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(credentials.password);
    await page.getByRole("button", { name: "Créer mon compte" }).click();

    // TODO(03): /bienvenue once the onboarding exists (AUTH_SIGN_UP_REDIRECT).
    await expect(page).toHaveURL(/\/recherches$/, AFTER_SUBMIT);
    await expect(page.getByRole("button", { name: "Menu du compte" }).first()).toContainText(credentials.name);
    await expect(page.getByRole("button", { name: "Menu du compte" }).first()).toContainText(credentials.email);
    expect(errors).toEqual([]);
  });

  test("sign-up with an e-mail already in use shows the inline message", async ({ page, baseURL, context }) => {
    const credentials = freshCredentials();
    await signUpThroughApi(page, credentials, baseURL ?? "");
    await context.clearCookies();

    await page.goto("/inscription");
    await page.getByLabel("Nom").fill("Autre Nom");
    await page.getByLabel("E-mail").fill(credentials.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill("un-autre-mot-de-passe");
    await page.getByRole("button", { name: "Créer mon compte" }).click();

    await expect(page.getByTestId("auth-form-error")).toHaveText("Un compte existe déjà avec cet e-mail.", AFTER_SUBMIT);
    await expect(page).toHaveURL(/\/inscription$/);
    await expect(page.getByLabel("E-mail")).toBeFocused();
  });

  test("a wrong password shows the inline message and empties the password field", async ({ page, baseURL, context }) => {
    const credentials = freshCredentials();
    await signUpThroughApi(page, credentials, baseURL ?? "");
    await context.clearCookies();

    await page.goto("/connexion");
    await page.getByLabel("E-mail").fill(credentials.email);
    const password = page.getByLabel("Mot de passe", { exact: true });
    await password.fill("pas-le-bon-mot-de-passe");
    await page.getByRole("button", { name: "Se connecter" }).click();

    await expect(page.getByTestId("auth-form-error")).toHaveText("E-mail ou mot de passe incorrect.", AFTER_SUBMIT);
    await expect(page.getByLabel("E-mail")).toHaveValue(credentials.email);
    await expect(password).toHaveValue("");
    await expect(password).toHaveAttribute("placeholder", "Saisissez à nouveau");
    await expect(password).toHaveAttribute("aria-invalid", "true");
    const alertId = await page.getByTestId("auth-form-error").getAttribute("id");
    await expect(password).toHaveAttribute("aria-describedby", new RegExp(`(^| )${alertId}( |$)`));
    await expect(password).toBeFocused();
    await expect(page).toHaveURL(/\/connexion$/);
    await page.screenshot({ path: `${SCREENSHOTS}/connexion-erreur.png` });

    // The right password then gets in.
    await password.fill(credentials.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/recherches$/, AFTER_SUBMIT);
  });

  test("a signed-in user opening /connexion or /inscription is sent to /recherches", async ({ page, signedIn }) => {
    void signedIn;
    await page.goto("/connexion");
    await expect(page).toHaveURL(/\/recherches$/);
    await page.goto("/inscription");
    await expect(page).toHaveURL(/\/recherches$/);
  });

  test("sign-out from the account menu returns to /connexion and closes the app", async ({ page, signedIn }) => {
    await page.goto("/recherches");
    await expect(page.getByRole("button", { name: "Menu du compte" }).first()).toContainText(signedIn.name);

    await openAccountMenu(page);
    // «Thème» stays above «Se déconnecter».
    await expect(page.getByRole("menuitemradio", { name: "Sombre" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Se déconnecter" }).click();

    await expect(page).toHaveURL(/\/connexion$/, AFTER_SUBMIT);
    await expect(page.getByText("Déconnexion réussie. À bientôt.")).toBeVisible();

    await page.goto("/recherches");
    await expect(page).toHaveURL(/\/connexion$/);
  });
});
