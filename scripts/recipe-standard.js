#!/usr/bin/env node
"use strict";

/**
 * Title and layout checks for /cook/ recipes.
 *
 * Imperative heuristic: a step is imperative when its first word is on
 * IMPERATIVE_VERBS, or when it starts with "Do not" / "Don't". The list is
 * the cooking verbs this book actually uses, plus close synonyms so a
 * rewritten step can stay imperative without inventing a new checker.
 */

const fs = require("fs");
const path = require("path");

const REQUIRED_ORDER = [
  "title",
  "dish",
  "description",
  "protein",
  "method",
  "equipment",
  "servings",
  "prep_time",
  "cook_time",
  "total_time",
  "ingredients",
  "steps",
  "image",
  "source",
];

const OPTIONAL_BEFORE_IMAGE = ["notes", "nutrition"];

const FILLER_WORDS = ["easy", "best", "quick", "one-pot", "with", "all"];

// Longer names first so "toaster oven" is not read as "oven".
const APPLIANCES = [
  "instant pot",
  "air fryer",
  "toaster oven",
  "slow cooker",
  "skillet",
  "microwave",
  "grill",
  "oven",
];

const IMPERATIVE_VERBS = new Set([
  "add",
  "allow",
  "break",
  "brown",
  "check",
  "cook",
  "cover",
  "crisp",
  "dice",
  "drain",
  "flip",
  "fluff",
  "heat",
  "keep",
  "lay",
  "leave",
  "measure",
  "melt",
  "microwave",
  "open",
  "pat",
  "plate",
  "poke",
  "pour",
  "preheat",
  "press",
  "pressure",
  "put",
  "release",
  "rest",
  "rinse",
  "roast",
  "salt",
  "saute",
  "sauté",
  "scoop",
  "scrape",
  "sear",
  "season",
  "serve",
  "set",
  "simmer",
  "skip",
  "slice",
  "sprinkle",
  "start",
  "steam",
  "stir",
  "stop",
  "taste",
  "top",
  "toss",
  "turn",
  "uncover",
  "wait",
  "warm",
]);

const QUANTITY =
  /(\d|[½⅓⅔¼¾⅛]|pinch|dash|handful|splash|pat\b|to taste)/i;

function kebabTitle(title) {
  return String(title)
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function unquote(value) {
  const trimmed = String(value).trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function coerce(value) {
  if (value === "") return "";
  if (/^-?\d+$/.test(value)) return Number(value);
  return value;
}

function frontMatterBlock(text) {
  const match = String(text).match(/^---\n([\s\S]*?)\n---/);
  return match ? match[1] : "";
}

function frontMatterKeys(fm) {
  const keys = [];
  for (const line of fm.split("\n")) {
    const match = line.match(/^([A-Za-z0-9_]+):/);
    if (match) keys.push(match[1]);
  }
  return keys;
}

function parseFrontMatter(fm) {
  const data = {};
  const lines = fm.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) {
      i += 1;
      continue;
    }
    const keyMatch = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!keyMatch) {
      i += 1;
      continue;
    }
    const key = keyMatch[1];
    const rest = keyMatch[2];
    if (rest === "" || rest === "|" || rest === ">") {
      const items = [];
      const nested = {};
      let sawNested = false;
      i += 1;
      while (i < lines.length && /^\s+/.test(lines[i])) {
        const itemLine = lines[i];
        const listMatch = itemLine.match(/^\s+-\s+(.*)$/);
        if (listMatch) {
          items.push(coerce(unquote(listMatch[1])));
        } else {
          const nestedMatch = itemLine.match(/^\s+([A-Za-z0-9_]+):\s*(.*)$/);
          if (nestedMatch) {
            sawNested = true;
            nested[nestedMatch[1]] = coerce(unquote(nestedMatch[2]));
          }
        }
        i += 1;
      }
      data[key] = items.length ? items : sawNested ? nested : [];
      continue;
    }
    data[key] = coerce(unquote(rest));
    i += 1;
  }
  return data;
}

function asList(value) {
  if (value == null || value === "") return [];
  return Array.isArray(value) ? value : [value];
}

function normalizeMethod(value) {
  return asList(value).map((item) => String(item).trim().toLowerCase());
}

function titleParts(title) {
  return String(title)
    .split(/\s*(?:,|&)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function isTitleCaseWord(word) {
  const cleaned = word.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, "");
  if (!cleaned || cleaned === "&") return true;
  if (/^[A-Z]{2,3}$/.test(cleaned)) return true;
  const possessive = cleaned.match(/^([A-Za-z]+)'s$/);
  const base = possessive ? possessive[1] : cleaned;
  return /^[A-Z][a-z0-9]*$/.test(base);
}

function isTitleCase(title) {
  return String(title)
    .split(/\s+/)
    .filter(Boolean)
    .every(isTitleCaseWord);
}

function appliancesInTitle(title) {
  const lower = String(title).toLowerCase();
  const found = [];
  let remaining = lower;
  for (const appliance of APPLIANCES) {
    const pattern = new RegExp(`\\b${appliance.replace(/ /g, "\\s+")}\\b`);
    if (pattern.test(remaining)) {
      found.push(appliance);
      remaining = remaining.replace(pattern, " ");
    }
  }
  return found;
}

function wordCount(text) {
  return String(text)
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function firstWord(text) {
  const match = String(text)
    .trim()
    .match(/^([\p{L}']+)/u);
  return match ? match[1].toLowerCase() : "";
}

function isImperative(text) {
  const trimmed = String(text).trim();
  if (/^(do not|don't)\b/i.test(trimmed)) return true;
  const verb = firstWord(trimmed).normalize("NFD").replace(/\p{M}/gu, "");
  return IMPERATIVE_VERBS.has(firstWord(trimmed)) || IMPERATIVE_VERBS.has(verb);
}

function timerViolation(text) {
  const timer = /\b\d+(?:\s*[-–]\s*\d+)?\s*(minutes?|mins?|min)\b/gi;
  let match;
  while ((match = timer.exec(text))) {
    if (!/^\d+(?:-\d+)? min$/.test(match[0].replace(/\s+/g, " ").trim())) {
      return match[0];
    }
  }
  if (/\b\d+\s*(minutes?|mins)\b/i.test(text)) {
    return text.match(/\b\d+\s*(minutes?|mins)\b/i)[0];
  }
  return "";
}

function sentenceCount(description) {
  const trimmed = String(description).trim();
  if (!trimmed) return 0;
  const body = trimmed.replace(/[.!?]+$/, "");
  const extras = body.match(/[.!?]/g);
  return 1 + (extras ? extras.length : 0);
}

function expectedKnownOrder(keys) {
  const present = new Set(keys);
  const order = REQUIRED_ORDER.slice(0, 12);
  for (const optional of OPTIONAL_BEFORE_IMAGE) {
    if (present.has(optional)) order.push(optional);
  }
  order.push("image", "source");
  return order;
}

function checkFieldOrder(keys, errors, label) {
  for (const key of REQUIRED_ORDER) {
    if (!keys.includes(key)) {
      errors.push(`${label}: missing front-matter field ${key}`);
    }
  }
  const known = expectedKnownOrder(keys);
  const seenKnown = keys.filter((key) => known.includes(key));
  if (seenKnown.join(",") !== known.filter((key) => keys.includes(key)).join(",")) {
    errors.push(
      `${label}: front-matter fields are out of order (want ${known.join(", ")})`
    );
  }
  const sourceIndex = keys.indexOf("source");
  if (sourceIndex !== -1) {
    const extrasBefore = keys
      .slice(0, sourceIndex)
      .filter((key) => !known.includes(key));
    if (extrasBefore.length) {
      errors.push(
        `${label}: extra field ${extrasBefore[0]} must come after source`
      );
    }
  }
}

function checkTitle(title, method, errors, label) {
  if (!title) {
    errors.push(`${label}: missing title`);
    return;
  }
  if (!isTitleCase(title)) {
    errors.push(`${label}: title is not Title Case (${title})`);
  }
  if (title.length > 40) {
    errors.push(`${label}: title is over 40 characters (${title.length})`);
  }
  if (titleParts(title).length > 3) {
    errors.push(`${label}: title has more than 3 parts (${title})`);
  }
  const lower = title.toLowerCase();
  for (const filler of FILLER_WORDS) {
    const pattern = new RegExp(`\\b${filler.replace("-", "[- ]")}\\b`, "i");
    if (pattern.test(lower)) {
      errors.push(`${label}: title contains filler word "${filler}"`);
    }
  }
  if (/[():]/.test(title) || /[-–—]/.test(title)) {
    errors.push(`${label}: title has parentheses, a colon, or a dash`);
  }
  const named = appliancesInTitle(title);
  if (named.length) {
    const methods = normalizeMethod(method);
    const allowed =
      methods.length === 1 && named.length === 1 && methods[0] === named[0];
    if (!allowed) {
      errors.push(
        `${label}: title names ${named.join(", ")} but method is not that single method`
      );
    }
  }
}

function checkRecipeSource(slug, text, options = {}) {
  const errors = [];
  const label = options.label || `${slug}.md`;
  const fm = frontMatterBlock(text);
  if (!fm) {
    errors.push(`${label}: missing front matter`);
    return errors;
  }
  const keys = frontMatterKeys(fm);
  const data = parseFrontMatter(fm);
  checkFieldOrder(keys, errors, label);
  checkTitle(data.title, data.method, errors, label);

  if (data.title && kebabTitle(data.title) !== slug) {
    errors.push(
      `${label}: slug "${slug}" is not the kebab-case title "${kebabTitle(data.title)}"`
    );
  }

  const description = data.description == null ? "" : String(data.description);
  if (description.length > 120) {
    errors.push(`${label}: description is over 120 characters (${description.length})`);
  }
  if (sentenceCount(description) > 1) {
    errors.push(`${label}: description is more than one sentence`);
  }

  const prep = Number(data.prep_time);
  const cook = Number(data.cook_time);
  const total = Number(data.total_time);
  if (![prep, cook, total].every((value) => Number.isInteger(value))) {
    errors.push(`${label}: prep_time, cook_time, and total_time must be minutes`);
  } else if (total !== prep + cook) {
    errors.push(`${label}: total_time ${total} != prep_time ${prep} + cook_time ${cook}`);
  }

  const ingredients = asList(data.ingredients);
  if (!ingredients.length) {
    errors.push(`${label}: ingredients are missing`);
  }
  for (const item of ingredients) {
    if (!QUANTITY.test(String(item))) {
      errors.push(`${label}: ingredient lacks a quantity (${item})`);
    }
  }

  const steps = asList(data.steps);
  if (!steps.length) {
    errors.push(`${label}: steps are missing`);
  }
  for (const [index, step] of steps.entries()) {
    const stepText = typeof step === "object" && step ? step.text || "" : String(step);
    if (wordCount(stepText) > 25) {
      errors.push(`${label}: step ${index + 1} is over 25 words`);
    }
    if (!isImperative(stepText)) {
      errors.push(`${label}: step ${index + 1} is not imperative (${stepText})`);
    }
    const badTimer = timerViolation(stepText);
    if (badTimer) {
      errors.push(`${label}: step ${index + 1} timer must be written as "N min" (${badTimer})`);
    }
  }

  const expectedImage = `/assets/cook/${slug}.jpg`;
  if (data.image !== expectedImage) {
    errors.push(`${label}: image path must be ${expectedImage}`);
  }
  if (options.imageExists === false) {
    errors.push(`${label}: image file is missing (${expectedImage})`);
  }
  return errors;
}

function checkCookDir(root) {
  const cookDir = path.join(root, "_cook");
  const errors = [];
  const files = fs.readdirSync(cookDir).filter((name) => name.endsWith(".md"));
  for (const name of files) {
    const slug = name.replace(/\.md$/, "");
    const text = fs.readFileSync(path.join(cookDir, name), "utf8");
    const imagePath = path.join(root, "assets", "cook", `${slug}.jpg`);
    errors.push(
      ...checkRecipeSource(slug, text, {
        label: name,
        imageExists: fs.existsSync(imagePath),
      })
    );
  }
  return errors;
}

function main() {
  const root = path.resolve(__dirname, "..");
  const errors = checkCookDir(root);
  if (errors.length) {
    console.error(errors.map((item) => `- ${item}`).join("\n"));
    process.exit(1);
  }
  console.log("Recipe titles and layout match the book standard");
}

if (require.main === module) main();

module.exports = {
  APPLIANCES,
  FILLER_WORDS,
  IMPERATIVE_VERBS,
  REQUIRED_ORDER,
  checkCookDir,
  checkRecipeSource,
  kebabTitle,
  parseFrontMatter,
  frontMatterBlock,
};
