const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const cookDir = path.join(__dirname, "..", "_cook");

function frontMatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  return match ? match[1] : "";
}

test("each dish has exactly one recipe and no method variants", () => {
  const files = fs.readdirSync(cookDir).filter((name) => name.endsWith(".md"));
  assert.equal(files.length, 4);
  const dishes = new Map();
  for (const name of files) {
    const fm = frontMatter(fs.readFileSync(path.join(cookDir, name), "utf8"));
    const dish = (fm.match(/^dish:\s*(.+)$/m) || [])[1];
    assert.ok(dish, `${name} is missing dish`);
    assert.equal(/^variants:/m.test(fm), false, `${name} still has variants`);
    assert.equal(dishes.has(dish), false, `duplicate dish ${dish}`);
    dishes.set(dish, name);
  }
});
