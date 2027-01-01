"""HomeView-sized Playwright journeys for the recipe book."""

from __future__ import annotations

import json
from html.parser import HTMLParser

import pytest
from playwright.sync_api import Page, expect

pytestmark = pytest.mark.e2e

HOMEVIEW = {"width": 448, "height": 364}


class _LdParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._in_ld = False
        self._chunks: list[str] = []
        self.blocks: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        mapping = {key: value or "" for key, value in attrs}
        if tag == "script" and mapping.get("type") == "application/ld+json":
            self._in_ld = True
            self._chunks = []

    def handle_endtag(self, tag: str) -> None:
        if tag == "script" and self._in_ld:
            self.blocks.append("".join(self._chunks))
            self._in_ld = False

    def handle_data(self, data: str) -> None:
        if self._in_ld:
            self._chunks.append(data)


@pytest.fixture
def homeview(page: Page, live_server: str) -> Page:
    page.set_viewport_size(HOMEVIEW)
    page.goto(live_server + "/cook/", wait_until="domcontentloaded")
    return page


def test_list_filter_search_and_open_recipe(homeview: Page) -> None:
    expect(homeview.get_by_role("heading", name="Recipes")).to_be_visible()
    cards = homeview.locator(".recipe-card")
    expect(cards.first).to_be_visible()
    assert cards.count() >= 2

    homeview.get_by_role("button", name="Chicken").click()
    visible = homeview.locator(".recipe-card:not([hidden])")
    expect(visible).to_have_count(1)
    expect(visible.get_by_role("link").first).to_contain_text("Chicken thighs")

    homeview.get_by_role("button", name="Any protein").click()
    homeview.get_by_label("Search recipes").fill("spaghetti")
    visible = homeview.locator(".recipe-card:not([hidden])")
    expect(visible).to_have_count(1)
    visible.get_by_role("link").first.click()

    expect(homeview.get_by_role("heading", level=1)).to_contain_text("spaghetti")
    expect(homeview.get_by_role("heading", name="Ingredients")).to_be_visible()
    expect(homeview.get_by_role("heading", name="Steps")).to_be_visible()

    parser = _LdParser()
    parser.feed(homeview.content())
    recipes = [json.loads(block) for block in parser.blocks]
    recipe = next(item for item in recipes if item.get("@type") == "Recipe")
    assert recipe["author"]["name"] == "Sean Frank"
    assert recipe["image"].startswith("https://seanpfrank.com/")
    assert recipe["recipeInstructions"][0]["@type"] == "HowToStep"


def test_homeview_filters_stay_inside_the_viewport(homeview: Page) -> None:
    metrics = homeview.evaluate(
        """() => {
          const row = document.getElementById('method-filters');
          const toaster = [...row.querySelectorAll('button')].find((button) =>
            button.textContent.includes('Toaster')
          );
          const box = toaster.getBoundingClientRect();
          return {
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            toasterRight: box.right,
            toasterLeft: box.left,
          };
        }"""
    )
    assert metrics["scrollWidth"] == metrics["clientWidth"]
    assert metrics["toasterLeft"] >= 0
    assert metrics["toasterRight"] <= 448


def test_today_redirects_to_the_book(page: Page, live_server: str) -> None:
    page.set_viewport_size(HOMEVIEW)
    page.goto(live_server + "/cook/today/", wait_until="domcontentloaded")
    expect(page).to_have_url(live_server + "/cook/")
    expect(page.get_by_role("heading", name="Recipes")).to_be_visible()
