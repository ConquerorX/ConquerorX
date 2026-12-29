import test from "node:test";
import assert from "node:assert/strict";
import { renderReadme, selectRepos, slug, tile } from "./lib.mjs";

const config = {
  login: "me", name: "Me", lead: "me/lead", hide: ["me/hidden"], tagline: { tr: "t", en: "t" }, intro: { tr: "i", en: "i" },
  site: { url: "https://site.test", name: "Site", line: { tr: "s", en: "s" } },
};
const repo = (name, o = {}) => ({
  name, nameWithOwner: `me/${name}`, visibility: "PUBLIC", isFork: false, isArchived: false, isEmpty: false,
  stargazerCount: 0, pushedAt: "2026-01-15T00:00:00Z", ...o,
});
const project = (name, o = {}) => ({ name, line: "l", file: slug(name), repo: `https://github.com/me/${name}`, stars: 0, ...o });
const names = (rs) => selectRepos(rs, config).map((r) => r.name);
const fonts = { bold: "", regular: "" };

test("private, forked, archived, empty, hidden, missing and profile repos never show", () => {
  assert.deepEqual(names([
    repo("ok"), repo("p", { visibility: "PRIVATE" }), repo("f", { isFork: true }), repo("a", { isArchived: true }),
    repo("e", { isEmpty: true }), repo("hidden"), repo("me"), null, repo("ok"),
  ]), ["ok"]);
});

test("lead comes first, then stars, then latest push", () => {
  assert.deepEqual(names([repo("old"), repo("new", { pushedAt: "2026-05-01T00:00:00Z" }), repo("star", { stargazerCount: 3 }), repo("lead")]), ["lead", "star", "new", "old"]);
});

test("a new repo gets a safe card without any setup", () => {
  const p = project("x<y", { line: 'a & "b" <c>', language: "Rust", stars: 2 });
  assert.match(tile("tr", p, true, fonts), /x&lt;/);
  const { page } = renderReadme("tr", config, [p], { now: new Date(), siteUp: false });
  assert.match(page, /a &amp; &quot;b&quot; &lt;c&gt;/);
  assert.match(page, /Rust, 2 yıldız/);
});

test("buttons match what a project offers, and each one has an image", () => {
  const p = project("a", { version: "v2", release: "https://r.test", site: "https://s.test" });
  const { page, buttons } = renderReadme("tr", config, [p], { now: new Date(), siteUp: false });
  assert.deepEqual(buttons.map((b) => b[1]), ["English", "v2 indir", "Siteyi aç", "Kaynak kod"]);
  for (const [path] of buttons) assert.ok(page.includes(path));
});

test("every project shows once and a dead site is left out", () => {
  const opts = { now: new Date("2026-12-29T12:00:00Z") };
  const projects = ["a", "b", "c"].map((n) => project(n));
  const down = renderReadme("tr", config, projects, { ...opts, siteUp: false }).page;
  assert.equal(down.match(/<h3>/g).length, 3);
  assert.doesNotMatch(down, /site\.test/);
  assert.match(down, /29 Aralık 2026/);
  assert.match(renderReadme("en", config, projects, { ...opts, siteUp: true }).page, /site\.test/);
});
