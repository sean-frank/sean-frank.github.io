const { test, expect } = require("@playwright/test");

test("HomeView recipe book list, filter, search, and recipe page", async ({ page }) => {
  await page.goto("/cook/");
  await expect(page.getByRole("heading", { name: "Recipe book" })).toBeVisible();

  const cards = page.locator("[data-recipe-card]:not([hidden])");
  await expect(cards.first()).toBeVisible();
  const total = await cards.count();
  expect(total).toBe(4);

  await page.getByRole("button", { name: "Chicken" }).click();
  await expect(page.getByRole("button", { name: "Chicken" })).toHaveAttribute("aria-pressed", "true");
  const chickenCount = await cards.count();
  expect(chickenCount).toBeGreaterThan(0);
  expect(chickenCount).toBeLessThan(total);
  await expect(page.getByRole("link", { name: /chicken thigh/i }).first()).toBeVisible();
  await page.getByRole("button", { name: "All proteins" }).click();
  await page.getByRole("button", { name: "Instant Pot" }).click();
  await expect(page.getByRole("link", { name: /spaghetti/i }).first()).toBeVisible();

  await page.getByRole("button", { name: "All methods" }).click();
  await page.getByLabel("Search recipes").fill("NY strip");
  await expect(cards).toHaveCount(1);
  await page.getByRole("link", { name: /Sean's Steak Dinner/i }).click();

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sean's Steak Dinner");
  await expect(page.getByRole("heading", { name: "Ingredients" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Steps" })).toBeVisible();

  const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
  const recipe = JSON.parse(jsonLd);
  expect(recipe["@type"]).toBe("Recipe");
  expect(recipe.name).toMatch(/Sean's Steak Dinner/);
  expect(recipe.image).toMatch(/^https:\/\/seanpfrank\.com\//);
  expect(recipe.author.name).toBe("Sean Frank");
});

test("/cook/today/ still resolves to the recipe book", async ({ page }) => {
  await page.goto("/cook/today/");
  await expect(page).toHaveURL(/\/cook\/$/);
  await expect(page.getByRole("heading", { name: "Recipe book" })).toBeVisible();
});

test("retired method URLs redirect to the surviving dish", async ({ page }) => {
  const redirects = {
    "/cook/taco-rice-bowl/": "/cook/beef-taco-rice-bowl/",
    "/cook/beef-rice-bowl/": "/cook/beef-taco-rice-bowl/",
    "/cook/beef-taco-bowl/": "/cook/beef-taco-rice-bowl/",
    "/cook/instant-pot-taco-rice-bowl/": "/cook/beef-taco-rice-bowl/",
    "/cook/taco-rice-bowl-roasted/": "/cook/beef-taco-rice-bowl/",
    "/cook/chicken-thighs-broccoli-rice/": "/cook/chicken-thigh-bowl/",
    "/cook/seared-chicken-thighs-rice-broccoli/": "/cook/chicken-thigh-bowl/",
    "/cook/skillet-chicken-broccoli-rice/": "/cook/chicken-thigh-bowl/",
    "/cook/one-pot-meat-sauce-spaghetti/": "/cook/instant-pot-spaghetti/",
    "/cook/skillet-meat-sauce-spaghetti/": "/cook/instant-pot-spaghetti/",
    "/cook/skillet-ny-strip/": "/cook/seans-steak-dinner/",
  };
  for (const [from, to] of Object.entries(redirects)) {
    // redirect_from emits an absolute site.url hop; stay on the local build.
    const html = await (await page.request.get(from)).text();
    expect(html).toContain(to);
    await page.goto(to);
    await expect(page.getByRole("heading", { name: "Ingredients" })).toBeVisible();
  }
});
