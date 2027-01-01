(function () {
  var form = document.getElementById("cook-filters");
  var search = document.getElementById("recipe-search");
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-recipe-card]"));
  var status = document.getElementById("recipe-status");
  var empty = document.getElementById("recipe-empty");
  if (!form || !search || !cards.length) return;

  var protein = "all";
  var method = "all";

  function selected(group) {
    var pressed = form.querySelector('[data-filter-group="' + group + '"][aria-pressed="true"]');
    return pressed ? pressed.getAttribute("data-filter-value") : "all";
  }

  function matches(card) {
    var query = search.value.trim().toLowerCase();
    var haystack = (card.getAttribute("data-search") || "").toLowerCase();
    var proteins = (card.getAttribute("data-protein") || "").toLowerCase();
    var methods = (card.getAttribute("data-methods") || "").toLowerCase();
    if (query && haystack.indexOf(query) === -1) return false;
    if (protein !== "all" && proteins.split("|").indexOf(protein) === -1) return false;
    if (method !== "all" && methods.split("|").indexOf(method) === -1) return false;
    return true;
  }

  function render() {
    protein = selected("protein");
    method = selected("method");
    var shown = 0;
    cards.forEach(function (card) {
      var ok = matches(card);
      card.hidden = !ok;
      if (ok) shown += 1;
    });
    if (status) {
      status.textContent = shown === 1 ? "1 recipe" : shown + " recipes";
    }
    if (empty) empty.hidden = shown !== 0;
  }

  form.addEventListener("click", function (event) {
    var button = event.target.closest("[data-filter-group]");
    if (!button) return;
    var group = button.getAttribute("data-filter-group");
    form.querySelectorAll('[data-filter-group="' + group + '"]').forEach(function (peer) {
      peer.setAttribute("aria-pressed", peer === button ? "true" : "false");
    });
    render();
  });

  search.addEventListener("input", render);
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    render();
  });
  render();
})();
