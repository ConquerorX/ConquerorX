// Rebuilds README.md, README.en.md and the tile images from GitHub data.
// Any API failure throws before a file is written, so the last good page stays up.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { button, hero, renderReadme, selectRepos, siteTile, slug, tile } from "./lib.mjs";
import { capture } from "./shots.mjs";

const root = new URL("../", import.meta.url);
const config = JSON.parse(await readFile(new URL("profile.json", root), "utf8"));
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");

const FIELDS = `name nameWithOwner url description homepageUrl visibility isFork isArchived isEmpty
  stargazerCount pushedAt primaryLanguage { name } latestRelease { tagName url }`;
const extra = config.extraRepos
  .map((full, i) => {
    const [owner, name] = full.split("/");
    return `extra${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${FIELDS} }`;
  }).join("\n");
const query = `query($login: String!, $after: String) {
  user(login: $login) {
    repositories(first: 100, after: $after, privacy: PUBLIC, ownerAffiliations: OWNER) {
      pageInfo { hasNextPage endCursor } nodes { ${FIELDS} }
    }
  }
  ${extra}
}`;

async function github(variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "user-agent": "profile-readme" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json();
  // A renamed or deleted extra repo is skipped; everything else is fatal.
  const fatal = (body.errors ?? []).filter((e) => !(e.type === "NOT_FOUND" && String(e.path?.[0]).startsWith("extra")));
  if (!res.ok || fatal.length || !body.data?.user) throw new Error(`GitHub API ${res.status}: ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
}

/** A link counts as dead only after three failures. 401/403/429 mean the site is up but blocks bots. */
async function isUp(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2000));
    try {
      const { ok, status } = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (ok || [401, 403, 429].includes(status)) return true;
    } catch {}
  }
  console.warn(`Hiding dead link: ${url}`);
  return false;
}

let data = await github({ login: config.login });
const all = Object.keys(data).filter((k) => k.startsWith("extra")).map((k) => data[k]);
for (;;) {
  const { nodes, pageInfo } = data.user.repositories;
  all.push(...nodes);
  if (!pageInfo.hasNextPage) break;
  data = await github({ login: config.login, after: pageInfo.endCursor });
}

const repos = await Promise.all(selectRepos(all, config).map(async (r) => ({
  ...r, homepageUrl: r.homepageUrl && (await isUp(r.homepageUrl)) ? r.homepageUrl : null,
})));
const siteUp = await isUp(config.site.url);

// Screenshots change a little on every run, so they are retaken weekly or on request, plus whenever one is missing.
const shotPath = (url) => new URL(`assets/shots/${slug(url)}.webp`, root);
const load = (url) => readFile(url).catch(() => null);
const sites = [...repos.filter((r) => r.homepageUrl && !config.projects[r.nameWithOwner]?.art).map((r) => r.homepageUrl), ...(siteUp ? [config.site.url] : [])];
const retake = process.env.RETAKE === "true" || new Date().getUTCDay() === 1;
const wanted = [];
for (const url of sites) if (retake || !(await load(shotPath(url)))) wanted.push(url);
await mkdir(new URL("assets/shots/", root), { recursive: true });
const fresh = await capture(wanted).catch((e) => (console.warn(`Screenshots skipped: ${e.message}`), new Map()));
for (const [url, image] of fresh) await writeFile(shotPath(url), image);

const b64 = async (url) => (await load(url))?.toString("base64");
const asset = (path) => b64(new URL(`assets/${path}`, root));
const fonts = { bold: await asset("fonts/archivo-700.woff2"), regular: await asset("fonts/archivo-500.woff2") };
const icons = { timer: await asset("art/memstand.png"), snap: await asset("art/shorts.png") };
const siteShot = siteUp && (await b64(shotPath(config.site.url)));

const now = new Date();
const files = [];
for (const [lang, readme] of [["tr", "README.md"], ["en", "README.en.md"]]) {
  const projects = await Promise.all(repos.map(async (r) => {
    const own = config.projects[r.nameWithOwner] ?? {};
    return {
      name: own.name ?? r.name, line: own.line?.[lang] ?? r.description ?? "", art: own.art, icon: icons[own.art],
      file: slug(r.name), repo: r.url, site: r.homepageUrl, release: r.latestRelease?.url, shot: r.homepageUrl && !own.art ? await b64(shotPath(r.homepageUrl)) : null,
      stars: r.stargazerCount, version: r.latestRelease?.tagName, language: r.primaryLanguage?.name,
    };
  }));
  const { page, buttons } = renderReadme(lang, config, projects, { now, siteUp: Boolean(siteShot) });
  files.push([readme, page], ...buttons.map(([path, label, primary]) => [path, button(label, primary, fonts)]));
  files.push([`assets/${lang}/hero-dark.svg`, hero(lang, config, true, fonts)], [`assets/${lang}/hero-light.svg`, hero(lang, config, false, fonts)]);
  if (siteShot) files.push([`assets/${lang}/site.svg`, siteTile(config, siteShot, fonts)]);
  // Dark and light alternate like a checkerboard.
  projects.filter((p) => p.art !== "timer").forEach((p, i) => { p.dark = [0, 3].includes(i % 4); });
  for (const p of projects) files.push([`assets/${lang}/${p.file}.svg`, tile(lang, p, p.dark, fonts)]);
}
// These folders hold only generated files; clearing them drops tiles and buttons that are no longer used.
for (const dir of ["tr", "en", "buttons"]) {
  await rm(new URL(`assets/${dir}/`, root), { recursive: true, force: true });
  await mkdir(new URL(`assets/${dir}/`, root), { recursive: true });
}
await Promise.all(files.map(([path, content]) => writeFile(new URL(path, root), content)));
console.log(`Built ${repos.length} projects, ${fresh.size}/${wanted.length} screenshots: ${repos.map((r) => r.name).join(", ")}`);
