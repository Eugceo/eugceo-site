// Robot client : joue une cliente sur le site (téléphone et ordinateur).
// La base et le paiement sont simulés : aucune vraie commande, aucun e-mail, aucune notification.
import { test, expect } from "@playwright/test";

const P = (id, x = {}) => ({ id, type: "Marchandise", modele: "Pixie Curly", construction: "Bundle (Tissage)", lace_taille: "", lace_qualite: "", longueur: "18", densite: "", cheveux: "Virgin Hair", couleur: "Noir Naturel", disponible: 3, site: { mode: "auto", prix: 75, titre: "", photos: [], enLigne: true, description: "" }, ...x });
const CATALOGUE = [P("a18"), P("a20", { longueur: "20", site: { mode: "auto", prix: 85, photos: [], enLigne: true } }), P("cmd", { modele: "Burmese Curly", construction: "Perruque", disponible: 0, site: { mode: "auto", prix: 300, photos: [], enLigne: true } })];
const REGLAGES = { livraisonFR: 12.99, livraisonDOM: 19, acomptePct: 40, lotTaille: 3, lotRemise: 0, lotPct: 0, lotPctNom: "", lotsRemise: 0, lotsNom: "", lotsCompo: [{ m: "Pixie Curly", items: [{ produitId: "a18", qte: 2 }, { produitId: "a20", qte: 1 }], rem: 15, nom: "" }] };
const HEURES = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((j) => [j, [["10:00", "18:00"]]]));

async function ouvrir(page, route = "", { ferme = false, statut = ["en_attente"], panier = null } = {}) {
  const env = { envois: [], erreurs: [], inconnus: [] };
  page.on("pageerror", (e) => env.erreurs.push(String(e)));
  let n = 0;
  const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
  await page.route(/supabase\.co\//, async (r) => {
    const q = r.request(), u = new URL(q.url()), rep = (b) => r.fulfill({ status: 200, headers: H, body: JSON.stringify(b) });
    if (q.method() === "OPTIONS") return r.fulfill({ status: 200, headers: H, body: "" });
    const f = u.pathname.split("/").pop();
    if (f === "site_contenu") return rep([{ id: "attente", data: { ouvert: !ferme, titre: "La Maison ouvre bientôt", texte: "" } }, { id: "rdv", data: { actif: true, ville: "Cesson-Sévigné", prestations: [{ nom: "Pose simple", duree: 90, bloc: 180 }, { nom: "Pose de tissage", duree: 240, bloc: 240, heures: ["10:00", "14:00"] }], jours: HEURES, fermes: [], pas: 120, delaiH: 24, horizonJ: 45, marge: 30, domicile: true, km: { forfait: 20 } } }]);
    if (f === "catalogue_public") return rep(ferme ? [] : CATALOGUE);
    if (f === "reglages_boutique") return rep(REGLAGES);
    if (f === "rdv_occupes") return rep([]);
    if (f === "rdv_tarifs") return rep({ "Pose simple": 35 });
    if (f === "commande_statut") return rep(statut[Math.min(n++, statut.length - 1)]);
    const corps = q.postDataJSON();
    env.envois.push({ f, corps });
    if (f === "paiement-creer" || f === "rdv-reserver") return rep({ url: "http://127.0.0.1:8123/robots.txt", suivi: "qonto_00000000-0000-0000-0000-000000000000" });
    if (f === "retractation") return rep({ ok: true, accuse: true, quand: "17 décembre 2026 à 18 h 37" });
    if (["demandes", "qonto-webhook", "notifier-rdv"].includes(f)) return rep({ ok: true });
    env.inconnus.push(f); return rep(null);
  });
  if (panier) await page.addInitScript((c) => { if (!sessionStorage.getItem("robot")) { sessionStorage.setItem("robot", "1"); localStorage.setItem("eug_panier", JSON.stringify(c)); } }, panier);
  await page.goto("/#/" + route);
  await expect(page.locator("#main")).not.toContainText("Chargement");
  return env;
}
const total = (page) => page.locator("[data-apayer]");
const prix = (t) => new RegExp("^\\s*" + t.replace(".", "\\.") + "\\s€\\s*$");

for (const [route, texte] of [["", "Préparées une à une"], ["creations", "Pixie Curly"], ["prestations", "Pose"], ["rendezvous", "Pose simple"], ["maison", "La Maison"], ["entretien", "lavage"], ["contact", "Contact"], ["legal", "CM2C"], ["cgv", "CM2C"], ["confidentialite", "Qonto"], ["retractation", "Renoncer à une commande"], ["panier", "Votre panier est vide"]]) {
  test("page " + (route || "accueil"), async ({ page }) => {
    const env = await ouvrir(page, route);
    await expect(page.locator("#main")).toContainText(texte, { ignoreCase: true });
    const deborde = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(deborde, "la page ne doit pas déborder sur le côté").toBeLessThanOrEqual(1);
    await expect(page.getByRole("link", { name: "Renoncer au contrat ici" })).toHaveCount(1);
    expect(env.erreurs).toEqual([]); expect(env.inconnus).toEqual([]);
  });
}

test("site fermé : le public ne voit que la page d'attente", async ({ page }) => {
  await ouvrir(page, "creations", { ferme: true });
  await expect(page.locator("h1")).toContainText("ouvre bientôt");
  await expect(page.locator("#main")).not.toContainText("Pixie");
});

test("ajout au panier : continuer mes achats ou voir mon panier", async ({ page }) => {
  const env = await ouvrir(page, "creation/a18");
  await page.getByRole("button", { name: "Ajouter au panier" }).click();
  const d = page.locator("#ajout");
  await expect(d).toContainText("Ajouté au panier");
  await d.getByRole("button", { name: "Continuer mes achats" }).click();
  await expect(page).toHaveURL(/#\/creations$/);
  await page.locator('a[href="#/creation/a20"]').first().click();
  await page.getByRole("button", { name: "Ajouter au panier" }).click();
  await d.getByRole("button", { name: /Voir mon panier \(2\)/ }).click();
  await expect(page).toHaveURL(/#\/panier$/);
  await expect(total(page)).toHaveText(prix("172,99"));
  expect(env.erreurs).toEqual([]);
});

test("panier : livraison France, outre-mer et retrait", async ({ page }) => {
  await ouvrir(page, "panier", { panier: [{ id: "a18", qte: 1 }] });
  await expect(total(page)).toHaveText(prix("87,99"));
  await page.locator("#f_liv").selectOption("dom"); await expect(total(page)).toHaveText(prix("94,00"));
  await expect(page.locator(".cart-total > div").filter({ hasText: "Livraison" })).toContainText("19,00");
  await page.locator("#f_liv").selectOption("retrait"); await expect(total(page)).toHaveText(prix("75,00"));
  await expect(page.locator("#cartForm")).toContainText("Cesson-Sévigné");
  await expect(page.locator("#f_ligne1")).toHaveCount(0);
});

test("panier : la remise d'un lot complet s'applique", async ({ page }) => {
  await ouvrir(page, "panier", { panier: [{ id: "a18", qte: 2 }, { id: "a20", qte: 1 }] });
  await page.locator("#f_liv").selectOption("retrait");
  await expect(total(page)).toHaveText(prix("220,00"));
});

test("création sur commande : acompte de 40 %", async ({ page }) => {
  await ouvrir(page, "panier", { panier: [{ id: "cmd", qte: 1 }] });
  await page.locator("#f_liv").selectOption("retrait");
  await expect(total(page)).toHaveText(prix("120,00"));
  await expect(page.locator("[data-reste]")).toHaveText(prix("180,00"));
});

test("panier : un formulaire incomplet ne part pas", async ({ page }) => {
  const env = await ouvrir(page, "panier", { panier: [{ id: "a18", qte: 1 }] });
  await page.locator("[data-payer]").click();
  await expect(page.locator("#cartForm .msg.err")).toBeVisible();
  expect(env.envois.filter((x) => x.f === "paiement-creer")).toEqual([]);
});

test("paiement : la page passe toute seule à « Merci »", async ({ page }) => {
  const env = await ouvrir(page, "panier", { panier: [{ id: "a18", qte: 1 }], statut: ["en_attente", "payé"] });
  await page.locator("#f_liv").selectOption("retrait");
  await page.fill("#f_nom", "Cliente Robot"); await page.fill("#f_email", "robot@example.com"); await page.fill("#f_telephone", "0600000000");
  await page.locator('#cartForm input[name="cgv"]').check();
  await page.locator("[data-payer]").click();
  await expect(page.locator("h1")).toContainText("Paiement en cours");
  await expect(page).toHaveURL(/#\/merci/, { timeout: 20000 });
  const c = env.envois.find((x) => x.f === "paiement-creer").corps;
  expect(c).toMatchObject({ type: "commande", livraison: "retrait", adresse: null, cgv: true, items: [{ id: "a18", qte: 1 }] });
  expect(env.envois.some((x) => x.f === "qonto-webhook" && x.corps.commande), "la page doit vérifier le paiement elle-même").toBe(true);
  expect(env.erreurs).toEqual([]);
});

test("rétractation : formulaire et accusé", async ({ page }) => {
  const env = await ouvrir(page, "retractation");
  const b = page.getByRole("button", { name: "Confirmer la rétractation" });
  await b.click(); await expect(page.locator("#retForm .msg.err")).toBeVisible(); expect(env.envois).toEqual([]);
  await page.fill("#f_nom", "Cliente Robot"); await page.fill("#f_email", "robot@example.com"); await page.fill("#f_commande", "EC-2026-000");
  await b.click(); await expect(page.locator("#retForm")).toContainText("bien été enregistrée");
});

test("rendez-vous : de la prestation à l'envoi", async ({ page }) => {
  const env = await ouvrir(page, "rendezvous");
  await expect(page.locator("#main")).toContainText("à partir de 4 h");
  await page.locator('[data-rv="prest"]').nth(1).click();
  await page.locator('[data-rv="lieu"][data-v="cesson"]').click();
  await page.locator('[data-rv="jour"]').nth(2).click();
  await expect(page.locator('[data-rv="heure"]')).toHaveText(["10 h 00", "14 h 00"]); // tissage : 10 h ou 14 h seulement
  await page.locator('[data-rv="heure"]').first().click();
  await page.fill("#f_nom", "Cliente Robot"); await page.fill("#f_telephone", "0600000000");
  await page.locator('#rvForm input[name="ok"]').check();
  await page.getByRole("button", { name: "Demander ce rendez-vous" }).click();
  await expect(page.locator("#rvForm .msg.err")).toContainText("ambiance");
  await page.locator('[data-rv="ambiance"]').nth(2).click();
  await expect(page.locator("#f_nom")).toHaveValue("Cliente Robot"); // le choix ne vide pas le formulaire
  await page.getByRole("button", { name: "Demander ce rendez-vous" }).click();
  await expect(page.locator("#main")).toContainText("Demande envoyée"); // prestation sans prix en ligne : pas d'acompte
  expect(env.envois.find((x) => x.f === "demandes").corps.data).toMatchObject({ type: "rdv", prestation: "Pose de tissage", duree: 240, lieu: "cesson", ambiance: "Un petit Papotin" });
});

test("rendez-vous : acompte de 40 % payé en ligne", async ({ page }) => {
  const env = await ouvrir(page, "rendezvous", { statut: ["en_attente", "payé"] });
  await page.locator('[data-rv="prest"]').first().click();
  await page.locator('[data-rv="lieu"][data-v="cesson"]').click();
  await page.locator('[data-rv="jour"]').nth(2).click();
  await page.locator('[data-rv="heure"]').first().click();
  await expect(page.locator("#rvForm .rv-recap")).toContainText("acompte à payer maintenant : 14,00");
  await expect(page.locator('[data-rv="heure"]')).toHaveText(["10 h 00", "12 h 00", "14 h 00"]); // pose : 3 h bloquées, la dernière à 14 h
  await page.fill("#f_nom", "Cliente Robot"); await page.fill("#f_telephone", "0600000000"); await page.fill("#f_email", "robot@example.com");
  await page.locator('[data-rv="ambiance"]').first().click();
  await page.locator('#rvForm input[name="ok"]').check();
  const bouton = page.getByRole("button", { name: /Payer l'acompte de 14,00.€ et réserver/ });
  await bouton.click();
  await expect(page.locator("#rvForm .msg.err")).toContainText("conditions");
  expect(env.envois.filter((x) => x.f === "rdv-reserver")).toHaveLength(0);
  await page.locator('#rvForm input[name="cgv"]').check();
  await bouton.click();
  await expect(page.locator("#main")).toContainText("Paiement en cours", { timeout: 15000 });
  const envoi = env.envois.find((x) => x.f === "rdv-reserver").corps;
  expect(envoi).toMatchObject({ rdv: { prestation: "Pose simple", lieu: "cesson", nom: "Cliente Robot", ambiance: "Rendez-vous silencieux" } });
  expect(env.envois.filter((x) => x.f === "demandes")).toHaveLength(0); // le rendez-vous est créé par le serveur, pas par la page
  await expect(page.locator("#main")).toContainText("Acompte reçu", { timeout: 20000 });
  expect(env.erreurs).toEqual([]);
});

