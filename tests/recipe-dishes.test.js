const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const {
  checkCookDir,
  frontMatterBlock,
  parseFrontMatter,
} = require("../scripts/recipe-standard");

const cookDir = path.join(__dirname, "..", "_cook");

test("each dish has exactly one recipe and no method variants", () => {
  const files = fs.readdirSync(cookDir).filter((name) => name.endsWith(".md"));
  assert.equal(files.length, 4);
  const dishes = new Map();
  for (const name of files) {
    const fm = frontMatterBlock(fs.readFileSync(path.join(cookDir, name), "utf8"));
    const data = parseFrontMatter(fm);
    const dish = data.dish == null ? "" : String(data.dish).trim();
    assert.ok(dish, `${name} is missing dish`);
    assert.equal(data.variants != null, false, `${name} still has variants`);
    assert.equal(dishes.has(dish), false, `duplicate dish ${dish}`);
    dishes.set(dish, name);
  }
});

test("published recipes follow the title and layout standard", () => {
  const errors = checkCookDir(path.join(__dirname, ".."));
  assert.deepEqual(errors, []);
});
