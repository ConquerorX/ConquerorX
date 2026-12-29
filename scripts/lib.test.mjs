import test from "node:test";
import assert from "node:assert/strict";
import { renderHero, renderReadme, selectRepos } from "./lib.mjs";

const config = {
  login: "me", name: "Me", site: { url: "https://site.test", name: "Site" }, featuredCount: 1, hide: ["me/hidden"],
  text: { tr: { tagline: "a\nb", intro: "i", site: "s: " }, en: { tagline: "a\nb", intro: "i", site: "s: " } }, descriptions: {},
};
const repo = (name, o = {}) => ({
  name, nameWithOwner: `me/${name}`, url: `https://github.com/me/${name}`, description: "d", visibility: "PUBLIC",
  isFork: false, isArchived: false, isEmpty: false, stargazerCount: 0, pushedAt: "2026-01-15T00:00:00Z", ...o,
});
const names = (rs) => selectRepos(rs, config).map((r) => r.name);

test("private, forked, archived, empty, hidden, missing and profile repos never show", () => {
  assert.deepEqual(names([
    repo("ok"), repo("p", { visibility: "PRIVATE" }), repo("f", { isFork: true }), repo("a", { isArchived: true }),
    repo("e", { isEmpty: true }), repo("hidden"), repo("me"), null, repo("ok"),
  ]), ["ok"]);
});

test("orders by stars, then by latest push", () => {
  assert.deepEqual(names([repo("old"), repo("new", { pushedAt: "2026-05-01T00:00:00Z" }), repo("star", { stargazerCount: 3 })]), ["star", "new", "old"]);
});

test("a new repo without curated text uses its GitHub description, safely escaped", () => {
  const md = renderReadme("tr", config, [repo("x"), repo("y", { description: "a | <b>" })], { now: new Date("2026-12-29T12:00:00Z"), siteUp: true });
  assert.match(md, /a \\\| &lt;b>/);
  assert.match(md, /29 Aralık 2026/);
});

test("a dead site is left out", () => {
  const md = renderReadme("en", config, [repo("x")], { now: new Date(), siteUp: false });
  assert.doesNotMatch(md, /site\.test/);
});

test("hero draws one mark per day for a year", () => {
  const days = Array.from({ length: 370 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), contributionCount: i === 369 ? 2 : 0 }));
  assert.equal(renderHero("tr", config, days, { display: "", text: "" }).match(/M[\d.]+ 372v-/g).length, 365);
});
