const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkCookDir, checkRecipeSource } = require("../scripts/recipe-standard");
const path = require("path");

const VALID = `---
title: Beef Chili Bowl
dish: beef-chili-bowl
description: A bowl of beef chili with beans.
protein: Beef
method:
  - Instant Pot
equipment:
  - Instant Pot
servings: 1
prep_time: 10
cook_time: 30
total_time: 40
ingredients:
  - 6 oz ground beef
  - 1 cup beans
steps:
  - Brown 6 oz ground beef for 8 min.
  - Add 1 cup beans and simmer 10 min.
image: /assets/cook/beef-chili-bowl.jpg
source: Sean Frank
---
`;

function check(slug, text, imageExists = true) {
  return checkRecipeSource(slug, text, { imageExists, label: `${slug}.md` });
}

function assertFails(errors, snippet) {
  assert.ok(
    errors.some((error) => error.includes(snippet)),
    `expected an error containing "${snippet}", got:\n${errors.join("\n")}`
  );
}

test("the four published recipes pass the title and layout standard", () => {
  const errors = checkCookDir(path.join(__dirname, ".."));
  assert.deepEqual(errors, []);
});

test("a valid recipe fixture passes every title and layout rule", () => {
  assert.deepEqual(check("beef-chili-bowl", VALID), []);
});

test("Instant Pot Spaghetti passes when method is only Instant Pot", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: Instant Pot Spaghetti")
    .replace("dish: beef-chili-bowl", "dish: meat-sauce-spaghetti")
    .replace("image: /assets/cook/beef-chili-bowl.jpg", "image: /assets/cook/instant-pot-spaghetti.jpg");
  assert.deepEqual(check("instant-pot-spaghetti", text), []);
});

test("Instant Pot Spaghetti fails when methods include skillet", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: Instant Pot Spaghetti")
    .replace("dish: beef-chili-bowl", "dish: meat-sauce-spaghetti")
    .replace("image: /assets/cook/beef-chili-bowl.jpg", "image: /assets/cook/instant-pot-spaghetti.jpg")
    .replace("method:\n  - Instant Pot", "method:\n  - Instant Pot\n  - Skillet");
  assertFails(check("instant-pot-spaghetti", text), "method is not that single method");
});

test("Skillet Chicken Bowl fails when the method is mixed", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: Skillet Chicken Bowl")
    .replace("protein: Beef", "protein: Chicken")
    .replace("image: /assets/cook/beef-chili-bowl.jpg", "image: /assets/cook/skillet-chicken-bowl.jpg")
    .replace("method:\n  - Instant Pot", "method:\n  - Skillet\n  - Microwave");
  assertFails(check("skillet-chicken-bowl", text), "method is not that single method");
});

test("planted violation: title is not Title Case", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: beef chili bowl");
  assertFails(check("beef-chili-bowl", text), "not Title Case");
});

test("planted violation: title is over 40 characters", () => {
  const title = "Beef Chili Bowl With Extra Long Title Words";
  const text = VALID.replace("title: Beef Chili Bowl", `title: ${title}`);
  assertFails(check("beef-chili-bowl-with-extra-long-title-words", text), "over 40 characters");
});

test("planted violation: title has more than 3 parts", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: Beef, Chili, Rice & Beans");
  assertFails(check("beef-chili-rice-beans", text), "more than 3 parts");
});

test("planted violation: title contains a filler word", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: Easy Beef Chili Bowl");
  assertFails(check("easy-beef-chili-bowl", text), 'filler word "easy"');
});

test("planted violation: title has parentheses", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: Beef Chili Bowl (Mild)");
  assertFails(check("beef-chili-bowl-mild", text), "parentheses, a colon, or a dash");
});

test("planted violation: title has a colon", () => {
  const text = VALID.replace("title: Beef Chili Bowl", 'title: "Beef Chili: Bowl"');
  assertFails(check("beef-chili-bowl", text), "parentheses, a colon, or a dash");
});

test("planted violation: title has a dash", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: Beef Chili-Bowl");
  assertFails(check("beef-chili-bowl", text), "parentheses, a colon, or a dash");
});

test("planted violation: slug is not the kebab-case title", () => {
  assertFails(check("weeknight-chili", VALID), "kebab-case title");
});

test("planted violation: front-matter fields are missing", () => {
  const text = VALID.replace("source: Sean Frank\n", "");
  assertFails(check("beef-chili-bowl", text), "missing front-matter field source");
});

test("planted violation: front-matter fields are out of order", () => {
  const text = VALID.replace(
    "title: Beef Chili Bowl\ndish: beef-chili-bowl\n",
    "dish: beef-chili-bowl\ntitle: Beef Chili Bowl\n"
  );
  assertFails(check("beef-chili-bowl", text), "out of order");
});

test("planted violation: description is over 120 characters", () => {
  const description = "A".repeat(121);
  const text = VALID.replace(
    "description: A bowl of beef chili with beans.",
    `description: ${description}`
  );
  assertFails(check("beef-chili-bowl", text), "over 120 characters");
});

test("planted violation: description is more than one sentence", () => {
  const text = VALID.replace(
    "description: A bowl of beef chili with beans.",
    "description: A bowl of beef chili. It has beans."
  );
  assertFails(check("beef-chili-bowl", text), "more than one sentence");
});

test("planted violation: total_time is not prep plus cook", () => {
  const text = VALID.replace("total_time: 40", "total_time: 45");
  assertFails(check("beef-chili-bowl", text), "total_time 45 != prep_time 10 + cook_time 30");
});

test("planted violation: an ingredient lacks a quantity", () => {
  const text = VALID.replace("  - 1 cup beans", "  - beans");
  assertFails(check("beef-chili-bowl", text), "ingredient lacks a quantity");
});

test("planted violation: a step is over 25 words", () => {
  const long =
    "Brown the beef in the pot until it is cooked through and no pink remains anywhere in the pan while you stir often and keep the heat steady.";
  const text = VALID.replace("  - Brown 6 oz ground beef for 8 min.", `  - ${long}`);
  assertFails(check("beef-chili-bowl", text), "over 25 words");
});

test("planted violation: a step is not imperative", () => {
  const text = VALID.replace(
    "  - Brown 6 oz ground beef for 8 min.",
    "  - The beef should brown for 8 min."
  );
  assertFails(check("beef-chili-bowl", text), "not imperative");
});

test("planted violation: a timer is not written as N min", () => {
  const text = VALID.replace("for 8 min.", "for 8 minutes.");
  assertFails(check("beef-chili-bowl", text), 'timer must be written as "N min"');
});

test("planted violation: image path is not /assets/cook/<slug>.jpg", () => {
  const text = VALID.replace(
    "image: /assets/cook/beef-chili-bowl.jpg",
    "image: /assets/cook/other.jpg"
  );
  assertFails(check("beef-chili-bowl", text), "image path must be");
});

test("planted violation: image file is missing", () => {
  assertFails(check("beef-chili-bowl", VALID, false), "image file is missing");
});

test("regression: a folded > description with two sentences fails", () => {
  const first = "A bowl of beef chili with beans and a long weeknight note that keeps going today.";
  let second = "It also hides a second sentence so the published text is 174 characters.";
  while (`${first} ${second}`.length < 174) second += "x";
  const published = `${first} ${second}`;
  assert.equal(published.length, 174);
  const text = VALID.replace(
    "description: A bowl of beef chili with beans.",
    `description: >\n  ${first}\n  ${second}`
  );
  const errors = check("beef-chili-bowl", text);
  assertFails(errors, "over 120 characters");
  assertFails(errors, "more than one sentence");
});

test("regression: a literal | description with two sentences fails", () => {
  const text = VALID.replace(
    "description: A bowl of beef chili with beans.",
    "description: |\n  A bowl of beef chili with beans.\n  It has a second sentence."
  );
  const errors = check("beef-chili-bowl", text);
  assertFails(errors, "more than one sentence");
});

test("regression: a multi-line step fails for length and timer form", () => {
  const text = VALID.replace(
    "  - Brown 6 oz ground beef for 8 min.",
    "  - Brown the beef in the pot until it is cooked through and no pink\n    remains anywhere in the pan while you stir often and keep the heat steady for 8 minutes."
  );
  const errors = check("beef-chili-bowl", text);
  assertFails(errors, "over 25 words");
  assertFails(errors, 'timer must be written as "N min"');
});

test("apostrophe-s is allowed in Title Case", () => {
  const text = VALID.replace("title: Beef Chili Bowl", "title: Sean's Steak Dinner")
    .replace("protein: Beef", "protein: Steak")
    .replace("image: /assets/cook/beef-chili-bowl.jpg", "image: /assets/cook/seans-steak-dinner.jpg");
  assert.deepEqual(check("seans-steak-dinner", text), []);
});
