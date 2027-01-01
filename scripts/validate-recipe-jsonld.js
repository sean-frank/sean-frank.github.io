#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { checkCookDir } = require("./recipe-standard");

const root = path.resolve(__dirname, "..");
const siteDir = path.join(root, "_site");
const cookDir = path.join(siteDir, "cook");
const ISO_DURATION = /^P(?!$)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?$/;
const REQUIRED = [
  "name",
  "image",
  "recipeYield",
  "recipeIngredient",
  "recipeInstructions",
  "prepTime",
  "cookTime",
  "totalTime",
  "recipeCategory",
  "recipeCuisine",
  "keywords",
  "author",
];

function fail(errors, message) {
  errors.push(message);
}

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

function extractJsonLd(html) {
  const blocks = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html))) {
    blocks.push(match[1]);
  }
  return blocks;
}

function asArray(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function imageUrls(image) {
  return asArray(image).flatMap((item) => {
    if (typeof item === "string") return [item];
    if (item && typeof item === "object") return [item.url || item.contentUrl].filter(Boolean);
    return [];
  });
}

function validateSteps(steps, errors, page) {
  const list = asArray(steps);
  if (!list.length) {
    fail(errors, `${page}: recipeInstructions is empty`);
    return;
  }
  for (const [index, step] of list.entries()) {
    if (!step || typeof step !== "object") {
      fail(errors, `${page}: recipeInstructions[${index}] is not an object`);
      continue;
    }
    if (step["@type"] === "HowToSection") {
      if (!step.name) fail(errors, `${page}: HowToSection[${index}] missing name`);
      validateSteps(step.itemListElement, errors, page);
      continue;
    }
    if (step["@type"] !== "HowToStep") {
      fail(errors, `${page}: recipeInstructions[${index}] must be HowToStep or HowToSection`);
    }
    if (!step.text || typeof step.text !== "string" || !step.text.trim()) {
      fail(errors, `${page}: HowToStep[${index}] missing text`);
    }
  }
}

function localImagePath(url) {
  try {
    const parsed = new URL(url);
    if (parsed.origin !== "https://seanpfrank.com") return null;
    return path.join(siteDir, parsed.pathname.replace(/^\//, ""));
  } catch {
    return null;
  }
}

function validateRecipe(recipe, html, page, errors) {
  if (recipe["@type"] !== "Recipe") {
    fail(errors, `${page}: JSON-LD @type is not Recipe`);
  }
  for (const field of REQUIRED) {
    if (recipe[field] == null || recipe[field] === "") {
      fail(errors, `${page}: missing ${field}`);
    }
  }
  for (const field of ["prepTime", "cookTime", "totalTime"]) {
    if (recipe[field] && !ISO_DURATION.test(recipe[field])) {
      fail(errors, `${page}: ${field} is not an ISO 8601 duration (${recipe[field]})`);
    }
  }
  const urls = imageUrls(recipe.image);
  if (!urls.length) fail(errors, `${page}: image is missing`);
  for (const url of urls) {
    if (!/^https:\/\/seanpfrank\.com\//.test(url)) {
      fail(errors, `${page}: image is not an absolute public URL (${url})`);
    }
    const file = localImagePath(url);
    if (!file || !fs.existsSync(file)) {
      fail(errors, `${page}: image file is not in the built site (${url})`);
    }
  }
  const ingredients = asArray(recipe.recipeIngredient);
  if (!ingredients.length) fail(errors, `${page}: recipeIngredient is empty`);
  if (!ingredients.some((item) => /\d|½|⅓|⅔|¼|¾/.test(String(item)))) {
    fail(errors, `${page}: recipeIngredient has no quantities`);
  }
  validateSteps(recipe.recipeInstructions, errors, page);
  const author = recipe.author;
  const authorName = typeof author === "string" ? author : author && author.name;
  if (authorName !== "Sean Frank") {
    fail(errors, `${page}: author must be Sean Frank`);
  }
  if (recipe.nutrition) {
    if (recipe.nutrition["@type"] !== "NutritionInformation") {
      fail(errors, `${page}: nutrition must be NutritionInformation`);
    }
    if (recipe.nutrition.calories && !recipe.recipeYield) {
      fail(errors, `${page}: nutrition.calories requires recipeYield`);
    }
  }
  if (!/name=["']robots["'][^>]*noindex/i.test(html) && !/noindex/i.test(html)) {
    fail(errors, `${page}: missing noindex robots meta`);
  }
}

function frontMatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  return match ? match[1] : "";
}

function field(fm, key) {
  const match = fm.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
  return match ? match[1].trim().replace(/^["']|["']$/g, "") : "";
}

function validateDishes(errors) {
  const cookSrc = path.join(root, "_cook");
  const files = fs.readdirSync(cookSrc).filter((name) => name.endsWith(".md"));
  const dishes = new Map();
  const redirects = {
    "taco-rice-bowl": "beef-taco-rice-bowl",
    "beef-rice-bowl": "beef-taco-rice-bowl",
    "beef-taco-bowl": "beef-taco-rice-bowl",
    "instant-pot-taco-rice-bowl": "beef-taco-rice-bowl",
    "taco-rice-bowl-roasted": "beef-taco-rice-bowl",
    "chicken-thighs-broccoli-rice": "chicken-thigh-bowl",
    "seared-chicken-thighs-rice-broccoli": "chicken-thigh-bowl",
    "skillet-chicken-broccoli-rice": "chicken-thigh-bowl",
    "one-pot-meat-sauce-spaghetti": "instant-pot-spaghetti",
    "skillet-meat-sauce-spaghetti": "instant-pot-spaghetti",
    "skillet-ny-strip": "seans-steak-dinner",
  };

  for (const name of files) {
    const slug = name.replace(/\.md$/, "");
    const fm = frontMatter(fs.readFileSync(path.join(cookSrc, name), "utf8"));
    const dish = field(fm, "dish");
    if (!dish) fail(errors, `${name}: missing required dish field`);
    if (/^variants:/m.test(fm)) {
      fail(errors, `${name}: method variants are not allowed; keep one recipe per dish`);
    }
    if (dish) {
      if (dishes.has(dish)) {
        fail(errors, `dish "${dish}" is used by both ${dishes.get(dish)} and ${name}`);
      } else {
        dishes.set(dish, name);
      }
    }
    if (redirects[slug]) {
      fail(errors, `${name}: retired method slug must redirect, not stay as its own recipe`);
    }
  }

  for (const [from, to] of Object.entries(redirects)) {
    const page = path.join(cookDir, from, "index.html");
    if (!fs.existsSync(page)) {
      fail(errors, `Missing redirect page for /cook/${from}/`);
      continue;
    }
    const html = fs.readFileSync(page, "utf8");
    if (!html.includes(`/cook/${to}/`)) {
      fail(errors, `/cook/${from}/ does not redirect to /cook/${to}/`);
    }
  }
}

function main() {
  const errors = [];
  if (!fs.existsSync(cookDir)) {
    console.error("Build the site first: _site/cook is missing");
    process.exit(1);
  }
  validateDishes(errors);
  errors.push(...checkCookDir(root));

  const pages = walk(cookDir).filter((file) => file.endsWith(".html"));
  const recipePages = [];
  for (const file of pages) {
    const html = fs.readFileSync(file, "utf8");
    const rel = path.relative(siteDir, file);
    const blocks = extractJsonLd(html);
    const recipes = [];
    for (const block of blocks) {
      try {
        const data = JSON.parse(block);
        for (const node of asArray(data)) {
          if (node && node["@type"] === "Recipe") recipes.push(node);
        }
      } catch (error) {
        fail(errors, `${rel}: JSON-LD is not valid JSON (${error.message})`);
      }
    }
    if (recipes.length) {
      recipePages.push(rel);
      recipes.forEach((recipe) => validateRecipe(recipe, html, rel, errors));
    }
  }

  const sources = fs.readdirSync(path.join(root, "_cook")).filter((name) => name.endsWith(".md"));
  if (recipePages.length !== sources.length) {
    fail(
      errors,
      `Expected ${sources.length} recipe pages from _cook, found ${recipePages.length}`
    );
  }
  if (!recipePages.length) fail(errors, "No recipe pages with Recipe JSON-LD");

  const index = path.join(cookDir, "index.html");
  const today = path.join(cookDir, "today", "index.html");
  if (!fs.existsSync(index)) fail(errors, "Missing /cook/");
  if (!fs.existsSync(today)) fail(errors, "Missing /cook/today/");

  if (errors.length) {
    console.error(errors.map((item) => `- ${item}`).join("\n"));
    process.exit(1);
  }
  console.log(`Validated Recipe JSON-LD on ${recipePages.length} pages`);
}

main();
