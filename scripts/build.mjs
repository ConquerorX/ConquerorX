// Rebuilds README.md, README.en.md and the hero images from GitHub data.
// Any API failure throws before a file is written, so the last good page stays up.
import { readFile, writeFile } from "node:fs/promises";
import { renderHero, renderReadme, selectRepos } from "./lib.mjs";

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
    contributionsCollection { contributionCalendar { weeks { contributionDays { date contributionCount } } } }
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
const { weeks } = data.user.contributionsCollection.contributionCalendar;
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
const font = async (f) => (await readFile(new URL(`assets/fonts/${f}`, root))).toString("base64");
const fonts = { display: await font("archivo-expanded-800.woff2"), text: await font("archivo-500.woff2") };
const days = weeks.flatMap((w) => w.contributionDays);

const now = new Date();
const files = Object.entries({ tr: "README.md", en: "README.en.md" }).flatMap(([lang, readme]) => [
  [readme, renderReadme(lang, config, repos, { now, siteUp })],
  [`assets/hero-${lang}.svg`, renderHero(lang, config, days, fonts)],
]);
await Promise.all(files.map(([path, text]) => writeFile(new URL(path, root), text)));
console.log(`Built with ${repos.length} projects: ${repos.map((r) => r.name).join(", ")}`);
