(function () {
  var search = document.getElementById("recipe-search");
  var cards = Array.prototype.slice.call(document.querySelectorAll(".recipe-card"));
  var count = document.getElementById("recipe-count");
  var empty = document.querySelector(".recipe-empty-filter");
  if (!cards.length) return;

  var state = { q: "", protein: "", method: "" };

  function uniqueValues(attr, split) {
    var seen = {};
    var values = [];
    cards.forEach(function (card) {
      var raw = card.getAttribute(attr) || "";
      var parts = split ? raw.split("|") : [raw];
      parts.forEach(function (part) {
        var value = part.trim();
        var key = value.toLowerCase();
        if (!value || seen[key]) return;
        seen[key] = true;
        values.push(value);
      });
    });
    values.sort(function (a, b) {
      return a.localeCompare(b);
    });
    return values;
  }

  function addFilterButtons(rowId, values) {
    var row = document.getElementById(rowId);
    if (!row) return;
    values.forEach(function (value) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "recipe-filter";
      button.setAttribute("data-filter-value", value);
      button.setAttribute("aria-pressed", "false");
      button.textContent = value.charAt(0).toUpperCase() + value.slice(1);
      row.appendChild(button);
    });
  }

  function pressed(group, value) {
    var buttons = document.querySelectorAll('[data-filter-group="' + group + '"] .recipe-filter');
    Array.prototype.forEach.call(buttons, function (button) {
      var match = (button.getAttribute("data-filter-value") || "") === value;
      button.setAttribute("aria-pressed", match ? "true" : "false");
    });
  }

  function apply() {
    var visible = 0;
    var query = state.q.trim().toLowerCase();
    cards.forEach(function (card) {
      var protein = (card.getAttribute("data-protein") || "").toLowerCase();
      var methods = (card.getAttribute("data-method") || "").toLowerCase().split("|");
      var haystack = card.getAttribute("data-search") || "";
      var okProtein = !state.protein || protein === state.protein;
      var okMethod = !state.method || methods.indexOf(state.method) !== -1;
      var okQuery = !query || haystack.indexOf(query) !== -1;
      var show = okProtein && okMethod && okQuery;
      card.hidden = !show;
      if (show) visible += 1;
    });
    if (count) {
      count.textContent = visible === 1 ? "1 recipe" : visible + " recipes";
    }
    if (empty) empty.hidden = visible !== 0;
  }

  addFilterButtons("protein-filters", uniqueValues("data-protein", false));
  addFilterButtons("method-filters", uniqueValues("data-method", true));

  document.querySelectorAll("[data-filter-group]").forEach(function (row) {
    row.addEventListener("click", function (event) {
      var button = event.target.closest(".recipe-filter");
      if (!button) return;
      var group = row.getAttribute("data-filter-group");
      var raw = button.getAttribute("data-filter-value") || "";
      state[group] = raw.toLowerCase();
      pressed(group, raw);
      apply();
    });
  });

  if (search) {
    search.addEventListener("input", function () {
      state.q = search.value || "";
      apply();
    });
    if (search.form) {
      search.form.addEventListener("submit", function (event) {
        event.preventDefault();
        state.q = search.value || "";
        apply();
      });
    }
  }

  apply();
})();
