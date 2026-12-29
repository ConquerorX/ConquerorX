const L = {
  tr: { locale: "tr-TR", stars: (n) => `${n} yıldız`, half: "0,50 ms", normal: "15,6 ms", refreshed: (d) => `Her gün kendini yeniler. Son yenileme: ${d}.`, projects: "Projeler", others: "Diğer projeler", open: "Siteyi aç", code: "Kaynak kod", download: (v) => `${v} indir`, other: ["English", "README.en.md"] },
  en: { locale: "en-GB", stars: (n) => `${n} ${n === 1 ? "star" : "stars"}`, half: "0.50 ms", normal: "15.6 ms", refreshed: (d) => `Refreshes itself every day. Last refreshed: ${d}.`, projects: "Projects", others: "Other projects", open: "Open site", code: "Source code", download: (v) => `Download ${v}`, other: ["Türkçe", "README.md"] },
};
const DARK = { bg: "#000", ink: "#f5f5f7", soft: "#a1a1a6" };
const LIGHT = { bg: "#f5f5f7", ink: "#1d1d1f", soft: "#6e6e73" };

export const xml = (s) => String(s).replace(/\s+/g, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Public, original, live repositories: the lead first, then most starred, then most recently pushed. */
export function selectRepos(repos, config) {
  const seen = new Set();
  const lead = (r) => Number(r.nameWithOwner === config.lead);
  return repos
    .filter((r) => r && r.visibility === "PUBLIC" && !r.isFork && !r.isArchived && !r.isEmpty)
    .filter((r) => r.nameWithOwner !== `${config.login}/${config.login}` && !config.hide.includes(r.nameWithOwner))
    .filter((r) => !seen.has(r.nameWithOwner) && seen.add(r.nameWithOwner))
    .sort((a, b) => lead(b) - lead(a) || b.stargazerCount - a.stargazerCount || b.pushedAt.localeCompare(a.pushedAt));
}

const text = (x, y, size, fill, s, { bold = false, anchor = "middle" } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" class="${bold ? "b" : "r"}">${xml(s)}</text>`;

function svg(w, h, label, fonts, body, css = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${xml(label)}">
<style>
@font-face{font-family:B;src:url(data:font/woff2;base64,${fonts.bold}) format("woff2")}
@font-face{font-family:R;src:url(data:font/woff2;base64,${fonts.regular}) format("woff2")}
.b{font-family:B,Archivo,Arial,sans-serif;letter-spacing:-.03em}.r{font-family:R,Archivo,Arial,sans-serif;letter-spacing:-.01em}${css}
</style>
<clipPath id="c"><rect width="${w}" height="${h}" rx="36"/></clipPath>
<g clip-path="url(#c)">${body}</g>
</svg>
`;
}

export const hero = (lang, config, dark, fonts) => {
  const c = dark ? DARK : LIGHT;
  return svg(1200, 300, config.name, fonts,
    text(600, 178, 190, c.ink, config.name, { bold: true }) + text(600, 262, 42, c.soft, config.tagline[lang]));
};

/** A pill button. Width is estimated from the label, with room to spare. */
export function button(label, primary, fonts) {
  const w = Math.round([...label].length * 8.3 + 40);
  const [bg, ink] = primary ? ["#f4c51c", "#121c33"] : ["#e3e5ea", "#1d1d1f"];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="36" viewBox="0 0 ${w} 36" role="img" aria-label="${xml(label)}">
<style>@font-face{font-family:R;src:url(data:font/woff2;base64,${fonts.regular}) format("woff2")}</style>
<rect width="${w}" height="36" rx="18" fill="${bg}"/><text x="${w / 2}" y="23.5" text-anchor="middle" font-size="15" fill="${ink}" style="font-family:R,Archivo,Arial,sans-serif">${xml(label)}</text>
</svg>
`;
}

const screen = (shot, x, y, w, border) =>
  `<clipPath id="s"><rect x="${x}" y="${y}" width="${w}" height="${w * 0.625}" rx="18"/></clipPath>
<image href="data:image/webp;base64,${shot}" x="${x}" y="${y}" width="${w}" height="${w * 0.625}" clip-path="url(#s)"/>
<rect x="${x}" y="${y}" width="${w}" height="${w * 0.625}" rx="18" fill="none" stroke="${border}" stroke-width="2"/>`;

export const siteTile = (config, shot, fonts) =>
  svg(1200, 520, config.site.name, fonts, `<rect width="1200" height="520" fill="#f4c51c"/>${screen(shot, 130, 60, 940, "#121c33")}`);

/** The two rows are to scale: marks 15.6 ms apart above, 0.5 ms apart below. */
function timerTile(lang, p, fonts) {
  const px = 11, x0 = 60, x1 = 1140;
  const row = (ms, y, h) => { let d = ""; for (let x = x0; x <= x1; x += ms * px) d += `M${x.toFixed(1)} ${y}v${h}`; return d; };
  return svg(1200, 460, p.name, fonts, `<rect width="1200" height="460" fill="#000"/>
<image href="data:image/png;base64,${p.icon}" x="60" y="82" width="150" height="150" style="image-rendering:pixelated"/>
${text(1140, 236, 230, DARK.ink, L[lang].half, { bold: true, anchor: "end" })}
<path d="${row(15.6, 316, 36)}" stroke="#6e6e73" stroke-width="3"/>
<path d="${row(0.5, 380, 80)}" stroke="#30d158" stroke-width="2"/>
${text(1140, 304, 26, DARK.soft, L[lang].normal, { anchor: "end" })}`);
}

const ART = {
  wave: () => {
    let bars = "";
    for (let i = 0; i < 29; i++) {
      const h = 26 + 190 * Math.exp(-(((i - 14) / 9) ** 2)) * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7)));
      bars += `<rect x="${(12 + i * 20).toFixed(0)}" y="${(405 - h / 2).toFixed(1)}" width="10" height="${h.toFixed(1)}" rx="5"/>`;
    }
    return `<g fill="#34d399">${bars}</g><rect x="195" y="300" width="210" height="210" rx="50" fill="#18211d" stroke="#000" stroke-width="14"/>
<svg x="230" y="335" width="140" height="140" viewBox="14 18 2990 2478"><path fill="#fff" d="m17 2486.33l1229.15-2465.33 525.92 1.98 1210.39 2463.35h-518.75c-45.22 0-124.14-56.55-149.73-95.26l-226.06-443.39h-902.71l277.76-579.46h334.94l-285.65-590.95-16.84-0.97-782.65 1584.91c-25.1 52.79-109.42 125.12-168.85 125.12z"/><path fill="#34d399" d="m2680.3 1506.95l-441.24-889.49 706.73 301.8c34.39 37.9 48.35 89.66 21.76 136.19-98.04 148.79-182.18 308.06-287.25 451.5z"/></svg>`;
  },
  // Four frames, the last a copy of the first, so the loop has no visible seam.
  snap: (p) => {
    const scene = (y, sky, sun, hill, cx) => `<g transform="translate(0 ${y})"><rect width="232" height="420" fill="${sky}"/><circle cx="${cx}" cy="130" r="42" fill="${sun}"/><path d="M0 270Q70 190 140 250T232 220V420H0z" fill="${hill}"/></g>`;
    const first = ["#0a84ff", "#ffd60a", "#003a75", 160];
    return `<rect x="172" y="218" width="256" height="480" rx="48" fill="#1d1d1f"/><clipPath id="p"><rect x="184" y="230" width="232" height="420" rx="38"/></clipPath>
<g clip-path="url(#p)"><g transform="translate(184 230)"><g class="reel">${scene(0, ...first)}${scene(420, "#ff9f0a", "#fff", "#a13c00", 76)}${scene(840, "#bf5af2", "#ffd1f0", "#4a1470", 130)}${scene(1260, ...first)}</g></g></g>
<image href="data:image/png;base64,${p.icon}" x="452" y="450" width="104" height="104"/>`;
  },
};
const SNAP_CSS = `
.reel{animation:reel 7.5s cubic-bezier(.3,0,.1,1) infinite}
@keyframes reel{0%,24%{transform:translateY(0)}33%,57%{transform:translateY(-420px)}66%,90%{transform:translateY(-840px)}100%{transform:translateY(-1260px)}}
@media(prefers-reduced-motion:reduce){.reel{animation:none}}`;

export function tile(lang, p, dark, fonts) {
  if (p.art === "timer") return timerTile(lang, p, fonts);
  const c = dark ? DARK : LIGHT;
  let body;
  if (ART[p.art]) body = `<g transform="translate(0 -205)">${ART[p.art](p)}</g>`;
  else if (p.shot) body = screen(p.shot, 44, 44, 640, dark ? "#424245" : "#d2d2d7");
  else body = text(300, 270, 200, dark ? "#48484a" : "#c7c7cc", p.name.slice(0, 2), { bold: true });
  return svg(600, 400, p.name, fonts, `<rect width="600" height="400" fill="${c.bg}"/>${body}`, p.art === "snap" ? SNAP_CSS : "");
}

export const slug = (s) => s.toLowerCase().replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Each project's buttons: download or open first, source code after. */
const actions = (lang, p) => [
  p.version && [L[lang].download(p.version), p.release, true],
  p.site && [L[lang].open, p.site, !p.version],
  [L[lang].code, p.repo, false],
].filter(Boolean);

/** Returns the page and every button image it needs, as [path, label, primary]. */
export function renderReadme(lang, config, projects, { now, siteUp }) {
  const t = L[lang];
  const buttons = new Map();
  const row = (list) => list.map(([label, href, primary]) => {
    const path = `assets/buttons/${slug(label)}${primary ? "-primary" : ""}.svg`;
    buttons.set(path, [path, label, primary]);
    return `<a href="${xml(href)}"><img src="${path}" height="36" alt="${xml(label)}"></a>`;
  }).join(" ");
  const facts = (p) => [p.language, p.stars > 0 && t.stars(p.stars)].filter(Boolean).join(", ");
  const image = (p, width) => `<a href="${xml(p.site ?? p.repo)}"><img src="assets/${lang}/${p.file}.svg" width="${width}" alt="${xml(p.name)}"></a>`;
  const words = (p) => `<h3>${xml(p.name)}</h3>\n<p>${xml(p.line)}</p>\n<p><sub>${xml(facts(p))}</sub></p>\n<p>${row(actions(lang, p))}</p>`;
  const cards = (list) => {
    const rows = [];
    for (let i = 0; i < list.length; i += 2) rows.push(`<tr>\n${list.slice(i, i + 2).map((p) => `<td width="50%" valign="top">\n${image(p, "100%")}\n${words(p)}\n</td>`).join("\n")}\n</tr>`);
    return rows.length ? `<table>\n${rows.join("\n")}\n</table>\n` : "";
  };
  const wide = projects.filter((p) => p.art === "timer");
  const small = projects.filter((p) => p.art !== "timer");
  const date = new Intl.DateTimeFormat(t.locale, { dateStyle: "long", timeZone: "Europe/Istanbul" }).format(now);
  const site = siteUp ? `## ${xml(config.site.name)}

<a href="${xml(config.site.url)}"><img src="assets/${lang}/site.svg" width="100%" alt="${xml(config.site.name)}"></a>

${xml(config.site.line[lang])}

${row([[t.open, config.site.url, true]])}
` : "";
  const page = `<!-- Generated by scripts/build.mjs. Edit profile.json instead. -->
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/${lang}/hero-dark.svg"><img src="assets/${lang}/hero-light.svg" width="100%" alt="${xml(`${config.name}. ${config.tagline[lang]}`)}"></picture>

<div align="center">

${xml(config.intro[lang])}

${row([...(siteUp ? [[config.site.name, config.site.url, true]] : []), [t.other[0], t.other[1], false]])}

</div>

## ${t.projects}

${wide.map((p) => `${image(p, "100%")}\n\n${words(p)}\n`).join("\n")}
${cards(small.slice(0, 2))}
${site}
${small.length > 2 ? `## ${t.others}\n\n${cards(small.slice(2))}` : ""}
<sub>${t.refreshed(date)}</sub>
`;
  return { page, buttons: [...buttons.values()] };
}
