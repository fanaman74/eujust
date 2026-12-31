import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { assembleStaticSite } from './scripts/static-output.mjs';
import { BELGIAN_DATA_FILE, BELGIAN_SOURCE } from './belgian-laws.mjs';
import { parliamentPdf } from './scripts/ai-news-sources.mjs';

// The server caches assets, so use a new URL whenever their content changes.
const versionedAssets = new Map(["styles.css", "pages.css", "pages.js", "main.js"].map((file) => {
  const hash = createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 12);
  return [file, `${file}?v=${hash}`];
}));
const assetUrl = (file) => versionedAssets.get(file);

const site = JSON.parse(fs.readFileSync("data/site.json", "utf8"));
const news = JSON.parse(fs.readFileSync("data/ai-news.json", "utf8"))
  .sort((a, b) => b.adoptedOn.localeCompare(a.adoptedOn) || a.id.localeCompare(b.id));
const newsDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });
const cases = site.cases;
const topics = site.topics;
const topicBySlug = Object.fromEntries(topics.map((topic) => [topic.slug, topic]));
const caseById = Object.fromEntries(cases.map((entry) => [entry.id, entry]));

// Freshness and counts come from the data, never from typed-in copy.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const lastRunLog = (() => {
  try { return JSON.parse(fs.readFileSync("data/monitoring.json", "utf8")); } catch { return { runs: [] }; }
})();
const belgianData = JSON.parse(fs.readFileSync(BELGIAN_DATA_FILE, "utf8"));
const sourceRuns = [...(lastRunLog.runs || []), ...(belgianData.runs || [])]
  .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
const latestSourceReports = new Map();
for (const run of sourceRuns) {
  for (const source of run.sources || []) {
    if (!latestSourceReports.has(source.key)) latestSourceReports.set(source.key, { run, source });
  }
}
const feedCheckedISO = lastRunLog.runs?.[0]?.day || site.generatedAt;
const feedCheckedDate = new Date(feedCheckedISO + "T00:00:00Z");
const feedCheckedShort = `${String(feedCheckedDate.getUTCDate()).padStart(2, "0")}.${String(feedCheckedDate.getUTCMonth() + 1).padStart(2, "0")}.${String(feedCheckedDate.getUTCFullYear()).slice(2)}`;
const feedCheckedLabel = `${feedCheckedDate.getUTCDate()} ${MONTHS[feedCheckedDate.getUTCMonth()]} ${feedCheckedDate.getUTCFullYear()}`;
const caseCount = cases.length;

const esc = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const attr = (value = "") => esc(value).replace(/`/g, "&#96;");
const clean = (value = "") => String(value).replace(/\s+/g, " ").trim();
const stripTab = (value = "") => clean(value).replace(/\s*\(opens the official source in a new tab\)\s*$/i, "");
const dateShort = (value = "") => value;

const icon = (name, className = "") =>
  `<svg class="icon ${className}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

const sprite = `<svg class="svg-sprite" aria-hidden="true" focusable="false">
<symbol id="i-arrow" viewBox="0 0 24 24"><path d="M4 12h15M13 5l7 7-7 7"/></symbol>
<symbol id="i-arrow-ne" viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></symbol>
<symbol id="i-chevron" viewBox="0 0 24 24"><path d="m5 9 7 7 7-7"/></symbol>
<symbol id="i-search" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="7.2"/><path d="m16 16 5 5"/></symbol>
<symbol id="i-scale" viewBox="0 0 24 24"><path d="M12 3v18M8 21h8M4 7h16M6 7l-3 7h6L6 7ZM18 7l-3 7h6l-3-7Z"/></symbol>
<symbol id="i-book" viewBox="0 0 24 24"><path d="M3 5.3C5.8 4 8.9 4 12 5.8 15.1 4 18.2 4 21 5.3v14.2c-2.8-1.2-5.9-1.2-9 .6-3.1-1.8-6.2-1.8-9-.6V5.3Z"/><path d="M12 5.8V20"/></symbol>
<symbol id="i-pulse" viewBox="0 0 24 24"><path d="M2 12h4l2.2-6 4.1 13 2.8-9 1.9 2H22"/></symbol>
<symbol id="i-warning" viewBox="0 0 24 24"><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5M12 17.3v.2"/></symbol>
<symbol id="i-doc" viewBox="0 0 24 24"><path d="M6 2.8h8l4 4V21H6V2.8Z"/><path d="M14 2.8v4.4h4M9 11h6M9 15h6"/></symbol>
<symbol id="i-check" viewBox="0 0 24 24"><path d="m4 12.5 5 5L20 6.5"/></symbol>
<symbol id="i-close" viewBox="0 0 24 24"><path d="m5 5 14 14M19 5 5 19"/></symbol>
<symbol id="i-star" viewBox="0 0 24 24"><path d="m12 2 2.3 7.2H22l-6.1 4.4 2.4 7.2-6.3-4.5-6.3 4.5 2.4-7.2L2 9.2h7.7L12 2Z"/></symbol>
<symbol id="i-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V4H4v12h4"/></symbol>
<symbol id="i-filter" viewBox="0 0 24 24"><path d="M3 5h18l-7 8v5l-4 2v-7L3 5Z"/></symbol>
<symbol id="i-key" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 3l4 4M14 6l4 4"/></symbol>
<symbol id="i-eye" viewBox="0 0 24 24"><path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></symbol>
<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
<symbol id="i-grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></symbol>
<symbol id="i-topic" viewBox="0 0 24 24"><path d="M4 5h16M4 12h16M4 19h16"/><circle cx="7" cy="5" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="11" cy="19" r="1.4" fill="currentColor" stroke="none"/></symbol>
<symbol id="i-terminal" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="m7 9 3 3-3 3M13 15h4"/></symbol>
<symbol id="i-flag" viewBox="0 0 24 24"><path d="M5 21V4M5 4h12l-2 4 2 4H5"/></symbol>
</svg>`;

const navItems = [
  { key: "cases", label: "Court rulings", href: "cases/index.html", children: [
    { key: "pending", label: "Pending cases", href: "pending/index.html" }
  ] },
  { key: "rules", label: "Rules & updates", href: "rules/index.html" },
  { key: "decisions", label: "Selected records", href: "decisions/index.html", children: [
    { key: "discharge", label: "Budget discharge", href: "discharge/index.html" }
  ] },
  { key: "belgian-law", label: "Belgian Law", href: "belgian-law/index.html" },
  { key: "ai-news", label: "AI News", href: "ai-news/index.html" }
];

function brand(root) {
  return `<a class="brand" href="${root}index.html" aria-label="EU JUST — home">
    <span class="brand__mark"><svg class="brand__symbol" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M8 21h8M4 7h16M6 7l-3 7h6L6 7ZM18 7l-3 7h6l-3-7Z"/></svg><span class="brand__just">EU JUST</span></span>
    <span class="brand__sub">Workplace rights<br>traced to source</span>
  </a>`;
}

function header(root, active) {
  const navLink = (item) => `<a href="${root}${item.href}"${item.key === active ? ' aria-current="page"' : ""}>${esc(item.label)}</a>`;
  const navGroup = (item, mobile) => {
    if (!item.children) return navLink(item);
    const current = [item, ...item.children].some((entry) => entry.key === active);
    return `<details class="${mobile ? "mobile-nav-group" : "ops-menu nav-group"}${current ? " is-active" : ""}">
      <summary>${esc(item.label)} ${icon("chevron")}</summary>
      <div class="${mobile ? "mobile-nav-group__links" : "ops-menu__panel"}">
        ${navLink(item)}
        ${item.children.map(navLink).join("")}
      </div>
    </details>`;
  };
  const nav = navItems.map((item) => navGroup(item, false)).join("\n");
  const mobileNav = navItems.map((item) => navGroup(item, true)).join("\n");

  const opsActive = active === "monitoring";

  return `<header class="masthead">
  <div class="masthead__inner wrap">
    ${brand(root)}
    <nav class="primary-nav" aria-label="Primary">${nav}</nav>
    <div class="masthead__tools">
      <p class="masthead__check"><span class="live-dot"></span>Feed checked <time datetime="${feedCheckedISO}">${feedCheckedShort}</time></p>
      <details class="ops-menu${opsActive ? " is-active" : ""}">
        <summary>Operations ${icon("chevron")}</summary>
        <div class="ops-menu__panel">
          <a href="${root}monitoring/index.html"${active === "monitoring" ? ' aria-current="page"' : ""}><span>Monitoring</span><small>Source checks and schedule</small></a>
        </div>
      </details>
      <a class="btn btn--small magnet" href="${root}cases/index.html">Find a ruling ${icon("search")}</a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="mobile-menu">
        <span class="menu-toggle__lines" aria-hidden="true"><i></i><i></i></span>
        <span>Menu</span>
      </button>
    </div>
  </div>

  <nav class="mobile-menu" id="mobile-menu" aria-label="Mobile" aria-hidden="true">
    <p class="mobile-menu__label">Research file</p>
    ${mobileNav}
    <p class="mobile-menu__label">Operations</p>
    <a href="${root}monitoring/index.html"><span>06</span>Monitoring<small>Source checks and schedule</small></a>
    <a class="mobile-menu__cta" href="${root}cases/index.html">Find a ruling ${icon("arrow")}</a>
  </nav>
</header>`;
}

function footer(root) {
  return `<footer class="colophon">
  <div class="wrap colophon__inner">
    <div class="colophon__brand">
      <a class="brand brand--footer" href="${root}index.html" aria-label="EU JUST — back to home">
        <span class="brand__mark"><svg class="brand__symbol" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M8 21h8M4 7h16M6 7l-3 7h6L6 7ZM18 7l-3 7h6l-3-7Z"/></svg><span class="brand__just">EU JUST</span></span>
      </a>
      <p>European workplace law, institutional rules and accountability records linked to official sources. Research support only, not legal advice.</p>
      <a class="text-link text-link--light" href="${root}index.html">Back to home ${icon("arrow")}</a>
    </div>
    <nav class="colophon__nav" aria-labelledby="footer-research">
      <h2 id="footer-research">Research</h2>
      <ul>
        <li><a href="${root}topics/index.html">Research topics</a></li>
        <li><a href="${root}cases/index.html">Court rulings</a></li>
        <li><a href="${root}case-insights/index.html">Court charts</a></li>
        <li class="colophon__child"><a href="${root}pending/index.html">Pending cases</a></li>
        <li><a href="${root}rules/index.html">Rules &amp; updates</a></li>
        <li><a href="${root}decisions/index.html">Selected records</a></li>
        <li class="colophon__child"><a href="${root}discharge/index.html">Budget discharge</a></li>
        <li><a href="${root}belgian-law/index.html">Belgian Law</a></li>
        <li><a href="${root}ai-news/index.html">AI News</a></li>
      </ul>
    </nav>
    <nav class="colophon__nav" aria-labelledby="footer-operations">
      <h2 id="footer-operations">Operations</h2>
      <ul>
        <li><a href="${root}monitoring/index.html">Monitoring</a></li>
        <li><a href="${root}privacy/index.html">Privacy policy</a></li>
        <li><button class="cookie-preferences-link" type="button" data-cc="show-preferencesModal">Cookie preferences</button></li>
      </ul>
      <h2 class="colophon__nav-second" id="footer-sources">Official sources</h2>
      <ul aria-labelledby="footer-sources">
        <li><a href="https://eur-lex.europa.eu/" target="_blank" rel="noreferrer">EUR-Lex ${icon("arrow-ne")}</a></li>
        <li><a href="https://www.ombudsman.europa.eu/" target="_blank" rel="noreferrer">European Ombudsman ${icon("arrow-ne")}</a></li>
        <li><a href="https://ec.europa.eu/commission/presscorner/" target="_blank" rel="noreferrer">Commission Press Corner ${icon("arrow-ne")}</a></li>
      </ul>
    </nav>
    <div class="colophon__meta">
      <p class="colophon__label">File status</p>
      <p class="colophon__status"><span class="live-dot"></span>Feed checked ${feedCheckedLabel}</p>
      <p class="colophon__label">Coverage</p>
      <p>${caseCount} collected rulings<br>4 official feeds<br>5 latest records</p>
      <p class="colophon__label">Disclaimer</p>
      <p>The linked official document is always the authority.</p>
    </div>
  </div>
  <div class="colophon__lockup" aria-hidden="true"><span>EU</span><span>JUST</span></div>
  <div class="wrap colophon__base">
    <p>Research support only. Verify at the source.</p>
    <p>Closer to the source. / 2026</p>
  </div>
</footer>`;
}

function crumbs(root, items) {
  return `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>${items
    .map((item, index) => {
      if (index === items.length - 1) return `<li><span aria-current="page">${esc(item.label)}</span></li>`;
      return `<li><a href="${root}${item.href}">${esc(item.label)}</a></li>`;
    })
    .join("")}</ol></nav>`;
}

function shell({ root, title, description, active, body, bodyClass = "", page = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f0ead6">
  <title>${esc(title)}</title>
  <meta name="description" content="${attr(description)}">
${page === "privacy" ? `  <link rel="stylesheet" href="${root}privacy.css">\n` : ""}  <link rel="icon" href="${root}assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${root}assets/fonts/fonts.css">
  <link rel="stylesheet" href="${root}assets/vendor/cookieconsent.css">
  <link rel="stylesheet" href="${root}${assetUrl("styles.css")}">
  <link rel="stylesheet" href="${root}${assetUrl("pages.css")}">
  <script>document.documentElement.classList.add('js');</script>
</head>
<body class="page-shell ${bodyClass}" data-page="${attr(page || active)}">
  <a class="skip-link" href="#main">Skip to main content</a>
  ${sprite}
  <div class="grain" aria-hidden="true"></div>
  <div class="page-edge page-edge--left" aria-hidden="true"></div>
  <div class="page-edge page-edge--right" aria-hidden="true"></div>
  <div class="cursor" aria-hidden="true">
    <span class="cursor__dot"></span>
    <span class="cursor__ring"></span>
    <span class="cursor__label">OPEN</span>
  </div>
  ${header(root, active)}
  <main id="main" tabindex="-1">
    ${body}
  </main>
  ${footer(root)}
  <script src="${root}assets/vendor/cookieconsent.umd.js"></script>
  <script src="${root}cookie-consent.js"></script>
  <script src="${root}assets/vendor/gsap.min.js"></script>
  <script src="${root}assets/vendor/ScrollTrigger.min.js"></script>
  <script src="${root}${assetUrl("pages.js")}"></script>
  <script src="${root}freshness.js"></script>
  <script src="${root}freshness-banner.js"></script>
</body>
</html>`;
}

function pageHero({
  root,
  index,
  kicker,
  title,
  lede,
  stats = [],
  bgword = "RECORD",
  breadcrumb = [],
  aside = "",
  className = ""
}) {
  return `<section class="page-hero ${className}">
  <div class="page-hero__bg" aria-hidden="true"><span>${esc(bgword)}</span></div>
  <div class="wrap page-hero__wrap">
    ${crumbs(root, breadcrumb.length ? breadcrumb : [{ label: "Home", href: "index.html" }])}
    <div class="page-hero__grid">
      <div class="page-hero__copy">
${kicker ? `        <p class="section-index"><span>${esc(index)}</span> ${esc(kicker)}</p>` : ""}
        <h1>${title}</h1>
      </div>
      <div class="page-hero__aside">
        <p class="page-hero__lede">${lede}</p>
${stats.length ? `        <dl class="page-stats">${stats
          .map((stat) => `<div><dt>${esc(stat.label)}</dt><dd>${stat.value}</dd></div>`)
          .join("")}</dl>` : ""}
${aside ? `        ${aside}` : ""}
      </div>
    </div>
    <div class="page-hero__rule" aria-hidden="true"></div>
  </div>
</section>`;
}

function tagList(tags, root, { linked = false, className = "" } = {}) {
  if (!tags || !tags.length) return "";
  return `<ul class="tag-list ${className}" aria-label="Matched topics">${tags
    .map((tag) => {
      const topic = topics.find((entry) => entry.name === tag);
      if (linked && topic) return `<li><a class="tag" href="${root}topics/${topic.slug}/index.html">${esc(tag)}</a></li>`;
      return `<li><span class="tag">${esc(tag)}</span></li>`;
    })
    .join("")}</ul>`;
}

function fileTab(label, value) {
  return `<div class="file-tab"><span>${esc(label)}</span><strong>${value}</strong></div>`;
}

function sourceLink(href, label = "Official source", { root = "", className = "", external = true } = {}) {
  return `<a class="${className}" href="${attr(href)}"${external ? ' target="_blank" rel="noreferrer"' : ""}>${esc(label)} ${icon("arrow-ne")}</a>`;
}

/* ============================================================
   CASES INDEX
   ============================================================ */

/* Pending actions: OJ C "case brought" notices, harvested separately from Cellar. */
const pending = (() => {
  const file = "data/pending.json";
  if (!fs.existsSync(file)) return { count: 0, cases: [], generatedAt: "" };
  return JSON.parse(fs.readFileSync(file, "utf8"));
})();

const shortDate = (iso = "") => {
  const [y, m, d] = String(iso).split("-");
  return d ? `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}` : iso;
};

function pendingPage() {
  const root = "../";
  const rows = pending.cases || [];
  const topicsInPending = [...new Set(rows.flatMap((entry) => entry.topics || []))].sort((a, b) => a.localeCompare(b));
  const courts = [...new Set(rows.map((entry) => entry.court).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const focus = (entry) => entry.topics?.includes("Harassment at work");
  const harassmentCount = rows.filter(focus).length;
  const ordered = [...rows].sort((a, b) => Number(focus(b)) - Number(focus(a)) || String(b.filedISO || "").localeCompare(String(a.filedISO || "")));
  const dateOf = (entry) => String(entry.filedISO || entry.ojISO || "");
  const yearCounts = rows.reduce((acc, entry) => {
    const year = dateOf(entry).slice(0, 4);
    if (year) acc[year] = (acc[year] || 0) + 1;
    return acc;
  }, {});
  const years = Object.keys(yearCounts).sort((a, b) => b.localeCompare(a));
  const monthCounts = MONTHS.map((_, i) => rows.filter((entry) => dateOf(entry).slice(5, 7) === String(i + 1).padStart(2, "0")).length);
  const items = ordered.map((entry, index) => {
    const entryTopics = entry.topics || [];
    const entryDate = dateOf(entry);
    const search = [entry.caseNo, entry.court, entry.defendant || "", entry.lawyers || "", ...entryTopics].join(" ");
    const cardClass = `case-index-card${index % 9 === 0 ? " case-index-card--accent" : ""}`;
    return `<li class="${cardClass}" id="pending-${attr(entry.id)}" data-pending-case data-topics="${attr(entryTopics.join("|"))}" data-court="${attr(entry.court || "")}" data-year="${attr(entryDate.slice(0, 4))}" data-month="${attr(entryDate.slice(5, 7))}" data-search="${attr(search)}">
      <div class="case-index-card__top">
        <span class="case-index-card__no">Pending application</span>
        ${entry.ojISO ? `<time datetime="${attr(entry.ojISO)}">OJ ${esc(shortDate(entry.ojISO))}</time>` : `<span>OJ date not recorded</span>`}
      </div>
      <p class="case-index-card__topic">${esc(entryTopics[0] || "Court application")}</p>
      <h2><a href="${attr(entry.url)}" target="_blank" rel="noreferrer">${esc(entry.caseNo)}</a></h2>
      <p class="case-index-card__subject">Application awaiting judgment. The pleas are allegations; no findings have been made.</p>
      <p class="case-index-card__court">${esc(entry.court || "Court not recorded")}</p>
      ${entry.defendant ? `<p class="case-index-card__representative"><strong>Defendant:</strong> ${esc(entry.defendant)}</p>` : ""}
      ${entry.lawyers ? `<p class="case-index-card__representative"><strong>Lawyer${entry.lawyers.includes(" and ") || entry.lawyers.includes(",") ? "s" : ""}:</strong> ${esc(entry.lawyers)}</p>` : ""}
      ${tagList(entryTopics, root)}
      <div class="case-index-card__foot">
        <span>${entry.filedISO ? `Filed ${esc(shortDate(entry.filedISO))}` : "Filing date not recorded"}</span>
        <a class="case-index-card__open" href="${attr(entry.url)}" target="_blank" rel="noreferrer">Official notice ${icon("arrow-ne")}</a>
      </div>
    </li>`;
  }).join("");
  const body = `${pageHero({
    root,
    index: "02",
    kicker: "Applications awaiting judgment",
    title: `Pending <span class="marker">cases.</span>`,
    lede: "Applications lodged at the EU Courts that have not yet reached a judgment. These entries record that a case has been brought; the pleas are allegations, and no findings exist until the Court rules.",
    stats: [
      { label: "Pending applications", value: String(rows.length) },
      { label: "On workplace harassment", value: String(harassmentCount) },
      { label: "Source updated", value: esc(pending.generatedAt || "—") }
    ],
    bgword: "PENDING",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Court rulings", href: "cases/index.html" }, { label: "Pending cases" }]
  })}
  <section class="wrap page-section pending-page" aria-labelledby="pending-page-title">
    <div class="section-top">
      <p class="section-index"><span>01</span> Search pending cases</p>
      <p class="section-top__note"><span id="pending-count">${rows.length}</span> applications</p>
    </div>
    <div class="pending-page__head">
      <h2 class="section-title" id="pending-page-title">The cases still <span class="marker">in progress.</span></h2>
      <p>Search by case number, court or topic. Harassment matters are highlighted; entries are ordered newest first within that group.</p>
    </div>
    <form class="case-filter pending-filter" id="pending-filter" role="search" aria-label="Search and filter pending cases">
      <div class="case-filter__bar"><span>${icon("filter")} Filter pending cases</span><span>${rows.length} applications / EUR-Lex</span></div>
      <div class="case-filter__grid">
        <label class="field field--search" for="pending-q"><span>Search</span><span class="field__control">${icon("search")}<input id="pending-q" type="search" placeholder="Case number, court or topic" autocomplete="off"></span></label>
        <label class="field" for="pending-topic"><span>Topic</span><select id="pending-topic"><option value="">All topics</option>${topicsInPending.map((topic) => `<option value="${attr(topic)}">${esc(topic)}</option>`).join("")}</select></label>
        <label class="field" for="pending-court"><span>Court</span><select id="pending-court"><option value="">All courts</option>${courts.map((court) => `<option value="${attr(court)}">${esc(court)}</option>`).join("")}</select></label>
        <div class="case-filter__actions"><button class="btn btn--ink" type="submit">Search cases ${icon("arrow")}</button><button class="case-filter__reset" id="pending-reset" type="reset">Reset</button></div>
      </div>
    </form>
    <div class="date-chips" id="pending-date-chips">
      <div class="date-chips__row" role="group" aria-label="Filter by year">
        <span class="date-chips__label">Year</span>
        <button type="button" class="topic-chip is-active" data-year-filter="" aria-pressed="true">All years <span>${rows.length}</span></button>
        ${years.map((year) => `<button type="button" class="topic-chip" data-year-filter="${attr(year)}" aria-pressed="false">${esc(year)} <span>${yearCounts[year]}</span></button>`).join("")}
      </div>
      <div class="date-chips__row" role="group" aria-label="Filter by month">
        <span class="date-chips__label">Month</span>
        <button type="button" class="topic-chip is-active" data-month-filter="" aria-pressed="true">All months <span>${rows.length}</span></button>
        ${MONTHS.map((month, i) => `<button type="button" class="topic-chip" data-month-filter="${String(i + 1).padStart(2, "0")}" aria-pressed="false"${monthCounts[i] ? "" : " disabled"}>${month} <span>${monthCounts[i]}</span></button>`).join("")}
      </div>
      <p class="date-chips__note">Dates are the filing date, or the Official Journal date where no filing date is recorded.</p>
    </div>
    <p class="results-line" id="pending-result" role="status" aria-live="polite">Showing all ${rows.length} pending applications.</p>
    ${rows.length ? `<ol class="case-grid pending-card-grid" id="pending-list" aria-label="Pending court applications">${items}</ol>` : `<div class="case-empty"><h2>No pending cases are listed.</h2><p>New applications appear after the next EUR-Lex source check.</p></div>`}
    <p class="pending-source pending-page__source">Source: Official Journal C notices of actions brought (CELEX …TN…), harvested from EUR-Lex Cellar on ${esc(pending.generatedAt || "—")}. The linked notice is the official source.</p>
    <a class="text-link" href="${root}cases/index.html">Browse decided court rulings ${icon("arrow")}</a>
  </section>`;
  return shell({
    root,
    title: "Pending EU court cases on workplace rights — EU JUST",
    description: "Search pending EU Court of Justice and General Court applications on workplace rights, based on Official Journal notices from EUR-Lex.",
    active: "pending",
    page: "pending",
    body
  });
}

function caseCard(entry, root) {
  const primaryTopic = entry.tags[0] || "Unmatched";
  const searchBlob = [entry.title, entry.caseNo, entry.court, entry.subject, entry.dateISO, entry.dateLabel, ...entry.tags].join(" ");
  const date = new Date(entry.dateISO).getTime();
  return `<article class="case-index-card${entry.order % 9 === 1 ? " case-index-card--accent" : ""}" data-case data-id="${entry.id}" data-topic="${attr(entry.topicSlugs.join(" "))}" data-court="${attr(entry.court)}" data-date="${attr(entry.dateISO)}" data-name="${attr(entry.title)}" data-search="${attr(searchBlob)}">
    <div class="case-index-card__top">
      <span class="case-index-card__no">${esc(entry.caseNo)}</span>
      <time datetime="${attr(entry.dateISO)}">${esc(entry.dateLabel)}</time>
    </div>
    <p class="case-index-card__topic">${esc(primaryTopic)}</p>
    <h2><a href="${root}cases/${entry.id}/index.html">${esc(entry.title)}</a></h2>
    <p class="case-index-card__subject">${esc(entry.subject)}</p>
    <p class="case-index-card__court">${esc(entry.court)}</p>
    ${tagList(entry.tags, root)}
    <div class="case-index-card__foot">
      <span>File ${String(entry.order).padStart(2, "0")} / ${caseCount}</span>
      <span class="case-index-card__open">Open record ${icon("arrow")}</span>
    </div>
  </article>`;
}

function casesPage() {
  const root = "../";
  const topicCounts = topics.map((topic) => ({ ...topic, count: topic.cases.length }));
  const courts = [...new Set(cases.map((entry) => entry.court))].sort();
  const cards = cases.map((entry) => caseCard(entry, root)).join("");

  const stats = [
    { label: "Rulings on record", value: cases.length },
    { label: "Matched topics", value: topics.length },
    { label: "Newest judgment", value: "21 Oct 2026" }
  ];

  const body = `${pageHero({
    root,
    index: "01",
    kicker: "The docket",
    title: `Court <span class="marker">rulings.</span>`,
    lede: "Decisions of the Court of Justice and the General Court on harassment, discrimination and psychosocial risk at work. Search the record, then open the judgment itself.",
    stats,
    bgword: "CASE LAW",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Court rulings" }],
    aside: `<div class="research-more"><a class="text-link" href="${root}pending/index.html">Pending cases ${icon("arrow")}</a><a class="text-link" href="${root}case-insights/index.html">Court charts ${icon("arrow")}</a></div>`
  })}

  <section class="wrap page-section cases-index" aria-labelledby="cases-list-title">
    <div class="section-top">
      <p class="section-index"><span>02</span> Search the archive</p>
      <p class="section-top__note">Showing <strong id="case-count">all</strong> records</p>
    </div>

    <div class="cases-index__head">
      <h2 class="section-title" id="cases-list-title">Find the <span class="marker">right file.</span></h2>
      <p>Search by party, case number, court or keyword. Filters combine. The collection is bounded and keyword-based — relevant material may be missing.</p>
    </div>

    <div class="case-filter-wrap">
      <form class="case-filter" id="case-filter" role="search" aria-label="Search and filter rulings">
        <div class="case-filter__bar">
          <span>${icon("filter")} Filter the docket</span>
          <span>${caseCount} records / 4 feeds / 1 archive</span>
        </div>
        <div class="case-filter__grid">
          <label class="field field--search" for="case-q">
            <span>Search</span>
            <span class="field__control">${icon("search")}<input id="case-q" name="q" type="search" placeholder="Party, case number, court or words from the ruling" autocomplete="off"></span>
          </label>
          <label class="field" for="case-topic">
            <span>Topic</span>
            <select id="case-topic" name="topic">
              <option value="">All topics</option>
              ${topicCounts.map((topic) => `<option value="${attr(topic.slug)}">${esc(topic.name)} (${topic.count})</option>`).join("")}
            </select>
          </label>
          <label class="field" for="case-court">
            <span>Court</span>
            <select id="case-court" name="court">
              <option value="">All courts</option>
              ${courts.map((court) => `<option value="${attr(court)}">${esc(court)}</option>`).join("")}
            </select>
          </label>
          <label class="field" for="case-sort">
            <span>Sort by</span>
            <select id="case-sort" name="sort">
              <option value="newest">Newest judgment</option>
              <option value="oldest">Oldest judgment</option>
              <option value="name">Official title</option>
            </select>
          </label>
          <div class="case-filter__actions">
            <button class="btn btn--ink" type="submit">Search rulings ${icon("arrow")}</button>
            <button class="case-filter__reset" id="case-reset" type="reset">Reset</button>
          </div>
        </div>
      </form>

      <div class="topic-quick" aria-label="Quick topic filters">
        <button type="button" class="topic-chip is-active" data-topic-filter="">All topics <span>${caseCount}</span></button>
        ${topicCounts.map((topic) => `<button type="button" class="topic-chip" data-topic-filter="${attr(topic.slug)}">${esc(topic.name)} <span>${topic.count}</span></button>`).join("")}
      </div>

      <div class="results-line">
        <p id="case-result" role="status" aria-live="polite">${caseCount} rulings in the archive.</p>
        <p><span class="live-dot"></span>Keyword-matched coverage</p>
      </div>

      <div class="case-grid" id="case-grid">${cards}</div>

      <div class="case-empty" id="case-empty" hidden>
        <span class="case-empty__mark">${icon("search")}</span>
        <h2>No file matches that search.</h2>
        <p>Try a party name, a case number such as <strong>T-199/25</strong>, or clear the filters to see all ${caseCount} records.</p>
        <button class="btn" type="button" id="case-empty-reset">Clear filters ${icon("close")}</button>
      </div>

      <div class="load-row">
        <button class="btn btn--blue" type="button" id="case-load-more">Load more records ${icon("arrow")}</button>
        <p id="case-loaded-note">Showing 18 of ${caseCount}.</p>
      </div>
    </div>

    <div class="coverage-note">
      <span class="coverage-note__icon">${icon("warning")}</span>
      <p><strong>Coverage note.</strong> Rulings are found by keyword searches over a bounded window. A topic match is not a legal finding, and the collection is not exhaustive. The linked official document is always the authority.</p>
      <a class="text-link" href="${root}monitoring/index.html">Read the method ${icon("arrow")}</a>
    </div>
  </section>
  `;

  return shell({
    root,
    title: "Court rulings — EU JUST",
    description: "Search Court of Justice and General Court rulings on harassment, discrimination and psychosocial risks.",
    active: "cases",
    page: "cases",
    body
  });
}

function caseInsightsPage() {
  const root = "../";
  const years = new Map();
  const courts = new Map();
  for (const entry of cases) {
    const year = entry.dateISO.slice(0, 4);
    years.set(year, (years.get(year) || 0) + 1);
    courts.set(entry.court, (courts.get(entry.court) || 0) + 1);
  }
  const yearRows = [...years.entries()].sort(([a], [b]) => a.localeCompare(b));
  const courtRows = [...courts.entries()].sort((a, b) => b[1] - a[1]);
  const topicRows = topics.map((topic) => [topic, topic.cases.length]).sort((a, b) => b[1] - a[1]);
  const peak = Math.max(1, ...yearRows.map(([, count]) => count));
  const byYear = yearRows.map(([year, count]) => `<li class="chart-row">
    <a class="chart-row__label" href="${root}cases/index.html?q=${encodeURIComponent(year)}">${esc(year)}</a>
    <span class="chart-row__track" aria-hidden="true"><span style="--bar-width:${(count / peak * 100).toFixed(1)}%"></span></span>
    <strong class="chart-row__value">${count}</strong>
  </li>`).join("");
  const byCourt = courtRows.map(([court, count]) => `<li class="chart-row">
    <a class="chart-row__label" href="${root}cases/index.html?court=${encodeURIComponent(court)}">${esc(court)}</a>
    <span class="chart-row__track" aria-hidden="true"><span style="--bar-width:${(count / cases.length * 100).toFixed(1)}%"></span></span>
    <strong class="chart-row__value">${count}</strong>
  </li>`).join("");
  const byTopic = topicRows.map(([topic, count]) => `<li class="chart-row">
    <a class="chart-row__label" href="${root}topics/${attr(topic.slug)}/index.html">${esc(topic.name)}</a>
    <span class="chart-row__track" aria-hidden="true"><span style="--bar-width:${(count / cases.length * 100).toFixed(1)}%"></span></span>
    <strong class="chart-row__value">${count}</strong>
  </li>`).join("");
  const yearRange = yearRows.length ? `${yearRows[0][0]}–${yearRows[yearRows.length - 1][0]}` : "No dates recorded";
  const body = `${pageHero({
    root,
    index: "06",
    kicker: "The collection, measured",
    title: `Court <span class="marker">charts.</span>`,
    lede: "A visual summary of the collected court rulings by judgment year, court and matched topic. Select a chart label to open the relevant records or topic guide.",
    stats: [
      { label: "Rulings on record", value: String(cases.length) },
      { label: "Judgment years", value: String(yearRows.length) },
      { label: "Courts represented", value: String(courtRows.length) }
    ],
    bgword: "THE DOCKET",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Court rulings", href: "cases/index.html" }, { label: "Charts" }]
  })}
  <section class="wrap page-section case-insights" aria-labelledby="case-insights-title">
    <div class="section-top">
      <p class="section-index"><span>01</span> Collected rulings</p>
      <a class="text-link text-link--small" href="${root}cases/index.html">Search all ${cases.length} rulings ${icon("arrow-ne")}</a>
    </div>
    <div class="case-insights__head">
      <h2 class="section-title" id="case-insights-title">What the <span class="marker">record shows.</span></h2>
      <p>These charts cover ${cases.length} collected rulings with judgment dates from ${esc(yearRange)}. They describe this bounded, keyword-searched collection, not all EU case law.</p>
    </div>
    <div class="case-chart-grid">
      <figure class="case-chart case-chart--wide" aria-labelledby="chart-years-title">
        <figcaption><h3 id="chart-years-title">Rulings by judgment year</h3><p>Each ruling is counted once, by its recorded judgment date.</p></figcaption>
        <ol class="chart-rows chart-rows--years" aria-label="Ruling counts by judgment year">${byYear}</ol>
      </figure>
      <figure class="case-chart" aria-labelledby="chart-courts-title">
        <figcaption><h3 id="chart-courts-title">Rulings by court</h3><p>Choose a court to filter the archive.</p></figcaption>
        <ol class="chart-rows" aria-label="Ruling counts by court">${byCourt}</ol>
      </figure>
      <figure class="case-chart" aria-labelledby="chart-topics-title">
        <figcaption><h3 id="chart-topics-title">Matched topics</h3><p>A ruling can match more than one topic, so these counts overlap.</p></figcaption>
        <ol class="chart-rows" aria-label="Ruling counts by matched topic">${byTopic}</ol>
      </figure>
    </div>
    <aside class="coverage-note">
      <span class="coverage-note__icon">${icon("warning")}</span>
      <p><strong>Coverage note.</strong> Cases come from bounded searches of official sources; topic labels are keyword matches, not legal analysis. The linked official judgment remains the authority.</p>
      <a class="text-link" href="${root}cases/index.html">Browse the archive ${icon("arrow")}</a>
    </aside>
  </section>`;
  return shell({
    root,
    title: "EU court rulings — collection charts",
    description: "Charts of the collected EU court rulings by judgment year, court and matched topic.",
    active: "cases",
    page: "case-insights",
    body
  });
}

/* ============================================================
   CASE DETAIL
   ============================================================ */

function casePage(entry) {
  const root = "../../";
  const older = entry.olderId ? caseById[entry.olderId] : null;
  const newer = entry.newerId ? caseById[entry.newerId] : null;
  const abstract = entry.abstract || "No retrieved abstract is attached to this record. Open the official source to read the judgment.";
  const citation = `${entry.caseNo}, ${entry.title}, ${entry.court}, ${entry.dateLabel}. EU JUST record ${entry.id}. Official source: ${entry.source}`;

  const body = `<section class="case-detail-hero">
  <div class="page-hero__bg" aria-hidden="true"><span>CASE ${String(entry.order).padStart(2, "0")}</span></div>
  <div class="wrap">
    ${crumbs(root, [
      { label: "Home", href: "index.html" },
      { label: "Court rulings", href: "cases/index.html" },
      { label: entry.caseNo }
    ])}
    <div class="case-detail-hero__grid">
      <div class="case-detail-hero__copy">
        <p class="section-index"><span>${String(entry.order).padStart(2, "0")}</span> Case record / ${caseCount}</p>
        <p class="case-detail-hero__no">${esc(entry.caseNo)}</p>
        <h1>${esc(entry.title)}</h1>
        <p class="lede">${esc(entry.subject)}</p>
        <div class="case-detail-hero__actions">
          ${sourceLink(entry.source, "Open official document", { root, className: "btn btn--ink" })}
          <button class="btn case-copy-btn" type="button" data-copy-citation="${attr(citation)}">Copy citation ${icon("copy")}</button>
          <span class="copy-status" id="copy-status" role="status"></span>
        </div>
      </div>
      <aside class="case-detail-hero__aside" aria-label="Case summary">
        <div class="case-file-card">
          <div class="case-file-card__top"><span>EU JUST / record</span><span>File ${String(entry.order).padStart(2, "0")}</span></div>
          <dl>
            <div><dt>Court</dt><dd>${esc(entry.court)}</dd></div>
            <div><dt>Judgment</dt><dd>${esc(entry.dateLabel)}</dd></div>
            <div><dt>CELEX</dt><dd>${esc(entry.celex || "Not recorded")}</dd></div>
          </dl>
          <div class="case-file-card__stamp"><span>Official source</span><strong>LINKED</strong></div>
        </div>
      </aside>
    </div>
  </div>
</section>

<section class="wrap case-detail-body">
  <div class="case-detail-grid">
    <div class="case-detail-main">
      <section class="paper-panel" aria-labelledby="source-title">
        <div class="panel-heading"><p class="section-index"><span>01</span> Source</p><span class="panel-rule"></span></div>
        <h2 id="source-title">The official <span class="marker">record.</span></h2>
        <p class="case-abstract">${esc(abstract)}</p>
        ${entry.fullTitle ? `<details class="full-title"><summary>Full official title</summary><p>${esc(entry.fullTitle)}</p></details>` : ""}
        <div class="source-box">
          <div>
            <span class="source-box__label">Official source</span>
            <strong>${esc(entry.celex ? `EUR-Lex document ${entry.celex}` : "Open the publishing authority")}</strong>
            <span class="source-box__meta">Text retrieved ${feedCheckedLabel} · The linked document is the authority.</span>
          </div>
          ${sourceLink(entry.source, "Open source", { root, className: "source-box__action" })}
        </div>
      </section>

      <section class="paper-panel" aria-labelledby="topics-title">
        <div class="panel-heading"><p class="section-index"><span>02</span> Context</p><span class="panel-rule"></span></div>
        <h2 id="topics-title">Matched <span class="marker">topics.</span></h2>
        <p class="case-abstract">Topics are assigned by keyword match, not legal analysis. A match does not establish that the court found harassment, discrimination or a psychosocial risk.</p>
        ${tagList(entry.tags, root, { linked: true, className: "tag-list--large" })}
        <div class="topic-links">
          ${topics.filter((topic) => entry.topicSlugs.includes(topic.slug)).map((topic) => `<a href="${root}topics/${topic.slug}/index.html">${esc(topic.name)} ${icon("arrow")}</a>`).join("")}
          <a href="${root}cases/index.html?topic=${attr(entry.topicSlugs[0] || "")}">Search this topic in the archive ${icon("arrow")}</a>
        </div>
      </section>

      <section class="paper-panel" aria-labelledby="trail-title">
        <div class="panel-heading"><p class="section-index"><span>03</span> Provenance</p><span class="panel-rule"></span></div>
        <h2 id="trail-title">Follow the <span class="marker">trail.</span></h2>
        <ol class="provenance">
          <li><span>01</span><div><strong>Official document</strong><p>The publishing authority publishes the judgment or decision. This is the authority.</p></div></li>
          <li><span>02</span><div><strong>Record collected</strong><p>Title, court, date, CELEX and abstract are captured from the public record.</p></div></li>
          <li><span>03</span><div><strong>Topic matched</strong><p>English keyword matches group the record. They are navigation aids, not findings.</p></div></li>
          <li><span>04</span><div><strong>You read the source</strong><p>Open the official document, check the facts and outcome, and cite the original.</p></div></li>
        </ol>
      </section>
    </div>

    <aside class="case-detail-side" aria-label="Case details">
      <section class="paper-panel facts-panel">
        <div class="panel-heading"><p class="section-index"><span>A</span> Facts</p><span class="panel-rule"></span></div>
        <h2>Record <span class="marker">data.</span></h2>
        <dl class="facts-list">
          <div><dt>Case number</dt><dd>${esc(entry.caseNo)}</dd></div>
          <div><dt>CELEX</dt><dd>${esc(entry.celex || "Not recorded")}</dd></div>
          <div><dt>Court</dt><dd>${esc(entry.court)}</dd></div>
          <div><dt>Jurisdiction</dt><dd>European Union</dd></div>
          <div><dt>Judgment date</dt><dd>${esc(entry.dateLabel)}</dd></div>
          <div><dt>Language</dt><dd>${esc(entry.language)}</dd></div>
          <div><dt>Record updated</dt><dd>${esc(entry.updated)}</dd></div>
        </dl>
      </section>

      <section class="paper-panel citation-panel">
        <div class="panel-heading"><p class="section-index"><span>B</span> Cite</p><span class="panel-rule"></span></div>
        <h2>Take the <span class="marker">reference.</span></h2>
        <blockquote>${esc(entry.caseNo)} — ${esc(entry.title)}</blockquote>
        <button class="btn case-copy-btn" type="button" data-copy-citation="${attr(citation)}">Copy citation ${icon("copy")}</button>
        <span class="copy-status" id="copy-status-side" role="status"></span>
      </section>

      <section class="paper-panel file-nav-panel">
        <div class="panel-heading"><p class="section-index"><span>C</span> File</p><span class="panel-rule"></span></div>
        <h2>Move through <span class="marker">the docket.</span></h2>
        ${newer ? `<a class="file-nav" href="${root}cases/${newer.id}/index.html"><span>Newer</span><strong>${esc(newer.caseNo)} · ${esc(newer.title)}</strong>${icon("arrow")}</a>` : ""}
        ${older ? `<a class="file-nav" href="${root}cases/${older.id}/index.html"><span>Older</span><strong>${esc(older.caseNo)} · ${esc(older.title)}</strong>${icon("arrow")}</a>` : ""}
        <a class="text-link" href="${root}cases/index.html">All ${caseCount} rulings ${icon("arrow")}</a>
      </section>
    </aside>
  </div>
</section>`;

  return shell({
    root,
    title: `${entry.caseNo} — ${entry.title} — EU JUST`,
    description: entry.subject || entry.title,
    active: "cases",
    page: "case-detail",
    body
  });
}

/* ============================================================
   TOPICS
   ============================================================ */

function topicsPage() {
  const root = "../";
  const stats = [
    { label: "Research topics", value: topics.length },
    { label: "Linked rulings", value: caseCount },
    { label: "Keyword matches", value: "Not legal analysis" }
  ];

  const cards = topics
    .map((topic, index) => `<a class="topic-card${index === 0 ? " topic-card--blue" : ""}" href="${root}topics/${topic.slug}/index.html">
      <span class="topic-card__tab">Topic / ${String(index + 1).padStart(2, "0")}</span>
      <div class="topic-card__top"><span class="topic-card__count">${topic.cases.length}</span><span class="topic-card__arrow">${icon("arrow-ne")}</span></div>
      <h2>${esc(topic.name)}</h2>
      <p>${esc(topic.description)}</p>
      <span class="topic-card__cta">Explore this topic ${icon("arrow")}</span>
      <span class="topic-card__ghost" aria-hidden="true">${esc(topic.name.split(" ")[0].toUpperCase())}</span>
    </a>`)
    .join("");

  const body = `${pageHero({
    root,
    index: "00",
    kicker: "Research index",
    title: `Explore workplace rights<br><span class="marker">in EU law.</span>`,
    lede: "Choose a topic to find collected European court records, understand the scope of the collection and follow the official source.",
    stats,
    bgword: "TOPICS",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Research topics" }]
  })}

  <section class="wrap page-section" aria-labelledby="topics-title">
    <div class="section-top"><p class="section-index"><span>01</span> The index</p><span class="section-top__note">3 doors into the record</span></div>
    <div class="topics-head">
      <h2 class="section-title" id="topics-title">Pick a <span class="marker">thread.</span></h2>
      <p>Records are discovered through bounded searches of official sources and grouped using English keyword matches. A topic is a starting point, not a legal assessment.</p>
    </div>
    <div class="topic-grid">${cards}</div>

    <div class="coverage-note coverage-note--dark">
      <span class="coverage-note__icon">${icon("warning")}</span>
      <p><strong>A starting point for research.</strong> The collection is not exhaustive. A topic match is not a legal assessment. Always verify the facts and outcome against the linked official judgment.</p>
      <a class="text-link text-link--light" href="${root}cases/index.html">Search all court rulings ${icon("arrow")}</a>
    </div>
  </section>`;

  return shell({
    root,
    title: "EU workplace rights: research topics — EU JUST",
    description: "Explore workplace harassment, employment discrimination and psychosocial risks in collected EU court records.",
    active: "topics",
    page: "topics",
    body
  });
}

function topicPage(topic) {
  const root = "../../";
  const topicCases = topic.cases.map((id) => caseById[id]).filter(Boolean);
  const featured = topicCases.slice(0, 12);
  const cards = featured.map((entry) => caseCard(entry, root)).join("");
  const related = topic.related.map((item) => topicBySlug[item.slug]).filter(Boolean);

  const body = `${pageHero({
    root,
    index: "01",
    kicker: "Research topic",
    title: `${esc(topic.name)} <span class="marker">in EU case law.</span>`,
    lede: topic.lede,
    stats: [
      { label: "Linked rulings", value: topic.cases.length },
      { label: "Latest on file", value: topicCases[0]?.dateLabel || "—" },
      { label: "Access", value: "Official source" }
    ],
    bgword: topic.name.split(" ")[0].toUpperCase(),
    breadcrumb: [
      { label: "Home", href: "index.html" },
      { label: "Research topics", href: "topics/index.html" },
      { label: topic.name }
    ],
    aside: `<a class="btn btn--ink" href="${root}cases/index.html?topic=${attr(topic.slug)}">Search these rulings ${icon("search")}</a>`
  })}

  <section class="wrap page-section topic-page" aria-labelledby="topic-context-title">
    <div class="topic-context-panel">
      <div class="panel-heading"><p class="section-index"><span>01</span> Read it in context</p><span class="panel-rule"></span></div>
      <h2 class="section-title" id="topic-context-title">Context <span class="marker">matters.</span></h2>
      ${topic.context.slice(0, 2).map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}
      <div class="topic-context-panel__actions">
        <a class="text-link" href="${root}cases/index.html?topic=${attr(topic.slug)}">View the full collection ${icon("arrow")}</a>
        <a class="text-link" href="${root}rules/index.html">Institutional rules &amp; updates ${icon("arrow")}</a>
      </div>
    </div>

    <div class="section-top"><p class="section-index"><span>02</span> Collected court rulings</p><span class="section-top__note">${topic.cases.length} linked records</span></div>
    <div class="case-grid case-grid--topic">${cards}</div>
    ${topic.cases.length > featured.length ? `<div class="load-row"><a class="btn btn--blue" href="${root}cases/index.html?topic=${attr(topic.slug)}">View all ${topic.cases.length} records ${icon("arrow")}</a><p>Showing 12 of ${topic.cases.length} linked records.</p></div>` : ""}

    <div class="topic-search">
      <div>
        <p class="section-index"><span>03</span> Search terms</p>
        <h2>Try a more specific <span class="marker">search.</span></h2>
        <p>${esc(topic.context[2] || "These terms are suggestions for searching the collection; they are not findings about a case.")}</p>
      </div>
      <div class="topic-search__terms">
        ${topic.terms.map((term) => `<a class="topic-chip" href="${root}cases/index.html?topic=${attr(topic.slug)}&q=${encodeURIComponent(term)}">${esc(term)} ${icon("search")}</a>`).join("")}
      </div>
    </div>

    <div class="related-topics">
      <p class="section-index"><span>04</span> Related topics</p>
      <div class="related-grid">
        ${related.map((item) => `<a class="related-card" href="${root}topics/${item.slug}/index.html"><span>${item.name}</span><strong>${item.cases.length} records</strong>${icon("arrow")}</a>`).join("")}
      </div>
    </div>
  </section>`;

  return shell({
    root,
    title: `${topic.h1} — EU JUST`,
    description: topic.lede,
    active: "topics",
    page: "topic",
    body
  });
}

/* ============================================================
   RULES
   ============================================================ */

function rulesPage() {
  const root = "../";
  const total = site.rules.reduce((sum, group) => sum + group.records.length, 0);

  const tabs = site.rules
    .map((group, index) => `<button class="rules-tab${index === 0 ? " is-active" : ""}" type="button" role="tab" id="rules-tab-${index}" aria-controls="rules-panel-${index}" aria-selected="${index === 0 ? "true" : "false"}" tabindex="${index === 0 ? "0" : "-1"}">
      <span>${String(index + 1).padStart(2, "0")}</span>${esc(group.title)}<strong>${group.records.length}</strong>
    </button>`)
    .join("");

  const panels = site.rules
    .map((group, index) => `<div class="rules-panel${index === 0 ? " is-active" : ""}" id="rules-panel-${index}" role="tabpanel" aria-labelledby="rules-tab-${index}">
      <div class="rules-panel__head">
        <div><p class="section-index"><span>${String(index + 1).padStart(2, "0")}</span>${esc(group.title)}</p><p>${esc(group.intro)}</p></div>
        <span class="rules-panel__count">${group.records.length} records</span>
      </div>
      <div class="rules-list">
        ${group.records.map((record, recordIndex) => `<article class="rule-record" data-rule>
          <div class="rule-record__date"><time datetime="${attr(record.dateISO)}">${esc(record.dateLabel)}</time><span>${String(recordIndex + 1).padStart(2, "0")}</span></div>
          <div class="rule-record__body">
            <p class="rule-record__meta"><span>${esc(record.kind || "Record")}</span>${record.refs.map((ref) => `<span>${esc(ref)}</span>`).join("")}</p>
            <h3><a href="${attr(record.href)}" target="_blank" rel="noreferrer">${esc(record.title)} ${icon("arrow-ne")}</a></h3>
            ${record.summary ? `<p class="rule-record__summary">${esc(record.summary)}</p>` : ""}
            ${record.tags.length ? tagList(record.tags, root) : ""}
          </div>
          <a class="rule-record__go" href="${attr(record.href)}" target="_blank" rel="noreferrer" aria-label="Open official source in a new tab">${icon("arrow-ne")}</a>
        </article>`).join("")}
      </div>
    </div>`)
    .join("");

  const stats = [
    { label: "Source records", value: total },
    { label: "Source drawers", value: site.rules.length },
    { label: "Last checked", value: feedCheckedLabel }
  ];

  const body = `${pageHero({
    root,
    index: "02",
    kicker: "Rules & updates",
    title: `Rules &amp; <span class="marker">updates.</span>`,
    lede: "What the European Ombudsman and European Commission publish on harassment, dignity and mental health at work, followed by the standing references they work from.",
    stats,
    bgword: "RULES",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Rules & updates" }]
  })}

  <section class="wrap page-section rules-page" aria-labelledby="rules-title">
    <div class="section-top"><p class="section-index"><span>01</span> Source register</p><span class="section-top__note">Official links open in a new tab</span></div>
    <div class="rules-head">
      <h2 class="section-title" id="rules-title">The rulebook, <span class="marker">filed.</span></h2>
      <p>Decisions, recommendations, Commission documents and standing rules. The Ombudsman examines how institutions apply their rules — it does not write them.</p>
    </div>

    <div class="rules-shell">
      <div class="rules-tablist" role="tablist" aria-label="Rules source groups">${tabs}</div>
      ${panels}
    </div>

    <div class="coverage-note">
      <span class="coverage-note__icon">${icon("warning")}</span>
      <p><strong>Source note.</strong> Some entries are daily source checks; the standing rules are compiled by hand. A record’s presence here is not an assessment of its legal effect. Open the linked original.</p>
      <a class="text-link" href="${root}monitoring/index.html">See source monitoring ${icon("arrow")}</a>
    </div>
  </section>`;

  return shell({
    root,
    title: "EU staff rules, Ombudsman & Commission updates — EU JUST",
    description: "Ombudsman decisions, Commission updates and standing rules on harassment, dignity and mental health at work.",
    active: "rules",
    page: "rules",
    body
  });
}

/* ============================================================
   DECISIONS
   ============================================================ */

function decisionsPage() {
  const root = "../";
  const cards = site.decisions
    .map((record, index) => `<article class="decision-card${index === 0 ? " decision-card--blue" : index === 2 ? " decision-card--ink" : ""} tilt" data-tilt>
      <span class="tape tape--decision" aria-hidden="true"></span>
      <div class="decision-card__top"><span>Selected record / ${String(index + 1).padStart(2, "0")}</span><time datetime="${attr(record.dateISO)}">${esc(record.dateLabel)}</time></div>
      <p class="decision-card__kind">${esc(record.kind)}</p>
      <h2><a href="${attr(record.href)}" target="_blank" rel="noreferrer">${esc(record.title)} ${icon("arrow-ne")}</a></h2>
      <p class="decision-card__summary">${esc(record.summary)}</p>
      <div class="decision-card__tags">${tagList(record.tags, root)}</div>
      <div class="decision-card__foot">
        <span>${esc(record.ref)} · ${esc(record.source)}</span>
        ${sourceLink(record.href, "Read at source", { root })}
      </div>
      <span class="decision-card__ghost" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
    </article>`)
    .join("");

  const body = `${pageHero({
    root,
    index: "03",
    kicker: "Editorial selection",
    title: `Selected <span class="marker">records.</span>`,
    lede: "A hand-curated selection of recent official records relevant to staff safeguards and oversight. Each entry links to its publishing authority.",
    stats: [
      { label: "Selected records", value: site.decisions.length },
      { label: "Publishing bodies", value: "2" },
      { label: "Curation", value: "Hand-picked" }
    ],
    bgword: "SELECTED",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Selected records" }],
    aside: `<a class="text-link" href="${root}discharge/index.html">Budget discharge ${icon("arrow")}</a>`
  })}

  <section class="wrap page-section decisions-page" aria-labelledby="decisions-title">
    <div class="section-top"><p class="section-index"><span>01</span> The selection</p><span class="section-top__note">Hand-curated / source-linked</span></div>
    <div class="decisions-head">
      <h2 class="section-title" id="decisions-title">Four records, <span class="marker">read closely.</span></h2>
      <p>Selected because they illuminate how staff safeguards, oversight and transparency fit together. Each card is a doorway to the official document, not a substitute for it.</p>
    </div>
    <div class="decision-grid">${cards}</div>

    <div class="curation-note">
      <span class="curation-note__stamp">Curated<br>with care</span>
      <p><strong>Why these records?</strong> They are contextual to disciplinary transparency and staff safeguards — not findings of harassment. The summaries name the record’s role; the official document is always the authority.</p>
    </div>
  </section>`;

  return shell({
    root,
    title: "Selected EU judgments, Ombudsman decisions & OLAF reports — EU JUST",
    description: "A hand-curated selection of official records relevant to staff safeguards and oversight.",
    active: "decisions",
    page: "decisions",
    body
  });
}

/* ============================================================
   DISCHARGE
   ============================================================ */

function dischargePage() {
  const root = "../";
  const vote = { yes: 389, no: 255, abstain: 3, total: 647 };
  const yesPct = Math.round((vote.yes / vote.total) * 1000) / 10;
  const noPct = Math.round((vote.no / vote.total) * 1000) / 10;
  const abstainPct = Math.round((vote.abstain / vote.total) * 1000) / 10;

  const statuses = site.discharge.statuses
    .map((status) => `<article class="vote-card vote-card--${attr(status.tone)}">
      <p class="vote-card__body">${esc(status.body)}</p>
      <h3>${esc(status.status)}</h3>
      <p>${esc(status.text)}</p>
      ${status.tone === "positive" ? `<div class="vote-bar" aria-label="Vote result: ${vote.yes} for, ${vote.no} against, ${vote.abstain} abstentions"><span style="--w:${yesPct}%"></span><span style="--w:${noPct}%"></span><span style="--w:${abstainPct}%"></span></div>` : `<div class="vote-postponed"><span>${icon("clock")}</span> Awaiting cooperation</div>`}
      ${status.tone === "positive" ? `<dl class="vote-numbers"><div><dt>For</dt><dd>${vote.yes}</dd></div><div><dt>Against</dt><dd>${vote.no}</dd></div><div><dt>Abstain</dt><dd>${vote.abstain}</dd></div></dl>` : ""}
    </article>`)
    .join("");

  const docs = site.discharge.docs
    .map((doc) => `<li><span>${esc(doc.label)}</span><a href="${attr(doc.href)}" target="_blank" rel="noreferrer">${esc(doc.title)} ${icon("arrow-ne")}</a></li>`)
    .join("");

  const followUp = site.discharge.followUp
    .map((item) => `<article class="follow-card">
      <span class="follow-card__type">${esc(item.type)}</span>
      <h3><a href="${attr(item.href)}" target="_blank" rel="noreferrer">${esc(item.title)} ${icon("arrow-ne")}</a></h3>
      <p>${esc(item.text)}</p>
    </article>`)
    .join("");

  const steps = site.discharge.steps
    .map((step, index) => `<li><span>${String(index + 1).padStart(2, "0")}</span><div><strong>${esc(step.title)}</strong><p>${esc(step.text)}</p></div></li>`)
    .join("");

  const body = `${pageHero({
    root,
    index: "04",
    kicker: "Accountability file",
    title: `Budget discharge<br>&amp; <span class="marker">follow-up.</span>`,
    lede: site.discharge.intro,
    stats: [
      { label: "Latest cycle", value: "FY2024" },
      { label: "Decision", value: "29 Apr 2026" },
      { label: "Status", value: "Granted / postponed" }
    ],
    bgword: "BUDGET",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Budget discharge" }]
  })}

  <section class="wrap page-section discharge-page" aria-labelledby="discharge-title">
    <div class="section-top"><p class="section-index"><span>01</span> The vote</p><span class="section-top__note">Decision adopted 29 April 2026</span></div>
    <div class="discharge-head">
      <h2 class="section-title" id="discharge-title">The 2024 <span class="marker">discharge.</span></h2>
      <p>${esc(site.discharge.context)}</p>
    </div>
    <div class="vote-grid">${statuses}</div>

    <div class="paper-panel discharge-docs">
      <div class="panel-heading"><p class="section-index"><span>02</span> Official material</p><span class="panel-rule"></span></div>
      <h2>Open the <span class="marker">paper trail.</span></h2>
      <ul class="doc-list">${docs}</ul>
      <p><a class="text-link" href="${root}ai-news/index.html">Joint undertaking discharge texts and reviews ${icon("arrow")}</a></p>
    </div>

    <div class="section-top"><p class="section-index"><span>03</span> Follow-up</p><span class="section-top__note">Previous cycle · FY2023</span></div>
    <div class="follow-head">
      <h2 class="section-title">The reply <span class="marker">file.</span></h2>
      <p>These are published responses to Parliament’s FY2023 observations — earlier-cycle follow-up, not replies to the FY2024 decision above.</p>
    </div>
    <div class="follow-grid">${followUp}</div>

    <section class="explainer" aria-labelledby="explainer-title">
      <div class="explainer__copy">
        <p class="section-index"><span>04</span> Explainer</p>
        <h2 class="section-title" id="explainer-title">What discharge <span class="marker">means.</span></h2>
        ${site.discharge.explainerParagraphs.slice(0, 1).map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}
        <p>${esc(site.discharge.explainerParagraphs[2] || "")}</p>
        <div class="explainer__links">${site.discharge.explainerLinks.map((link) => `<a class="text-link" href="${attr(link.href)}" target="_blank" rel="noreferrer">${esc(link.title)} ${icon("arrow-ne")}</a>`).join("")}</div>
      </div>
      <ol class="steps-list">${steps}</ol>
    </section>

    <p class="notice-block">${icon("warning")} ${esc(site.discharge.timing)}</p>
    <p class="coverage-copy">${esc(site.discharge.coverage)}</p>
  </section>`;

  return shell({
    root,
    title: "EU budget discharge: Parliament decisions & follow-up — EU JUST",
    description: "A clear record of how Parliament scrutinises EU budget execution and what it decided for 2024.",
    active: "discharge",
    page: "discharge",
    body
  });
}

/* ============================================================
   MONITORING
   ============================================================ */

/* Rulings the daily check found by metadata but which have no described record yet. */
const inbox = (() => {
  try {
    return JSON.parse(fs.readFileSync("data/inbox.json", "utf8"));
  } catch {
    return { items: [] };
  }
})();

function monitoringView() {
  const base = site.monitoring;
  const runs = sourceRuns;
  if (!runs.length) return { ...base, live: false };

  const timezone = lastRunLog.schedule?.timezone || "Europe/Brussels";
  const stamp = (iso) => {
    const value = new Date(iso);
    const date = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "numeric", month: "short", year: "numeric" }).format(value);
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false }).format(value);
    return `${date}, ${time}`;
  };

  const rows = [];
  const latestBySource = new Map();
  for (const run of runs) {
    for (const source of run.sources || []) {
      const row = {
        date: stamp(run.startedAt),
        source: source.name,
        status: source.status,
        discovered: source.discovered,
        new: source.new,
        failed: source.failed,
        note: source.note || "",
      };
      rows.push(row);
      if (!latestBySource.has(source.key)) latestBySource.set(source.key, row);
    }
  }

  const latest = [...latestBySource.values()];
  const totals = latest.reduce(
    (acc, row) => ({ discovered: acc.discovered + row.discovered, new: acc.new + row.new, failed: acc.failed + row.failed }),
    { discovered: 0, new: 0, failed: 0 }
  );
  const clean = lastRunLog.runs?.find((run) => run.sources?.filter((source) => source.key !== BELGIAN_SOURCE.key)
    .every((source) => source.status === "Success"));

  return {
    ...base,
    live: true,
    schedule: lastRunLog.schedule || base.schedule,
    lastChecked: stamp(runs[0].startedAt),
    lastSuccess: clean ? stamp(clean.startedAt) : "Never",
    sources: latest,
    runs: rows,
    totals,
  };
}

function monitoringPage() {
  const root = "../";
  const data = monitoringView();
  const partials = data.sources.filter((source) => source.status === "Partial").length;
  const failures = data.sources.filter((source) => source.status === "Failed").length;
  const stats = [
    { label: "Discovered", value: data.totals.discovered },
    { label: "New", value: data.totals.new },
    { label: "Failed", value: data.totals.failed }
  ];

  const sourceCards = data.sources
    .map((source) => `<article class="source-health ${source.status === "Partial" ? "source-health--warn" : ""}">
      <div class="source-health__top"><span class="status-dot" aria-hidden="true"></span><span class="status-badge status-badge--${source.status.toLowerCase()}">${esc(source.status)}</span></div>
      <h3>${esc(source.source)}</h3>
      <p>${esc(source.date)}</p>
      <dl><div><dt>Discovered</dt><dd>${source.discovered}</dd></div><div><dt>New</dt><dd>${source.new}</dd></div><div><dt>Failed</dt><dd>${source.failed}</dd></div></dl>
      ${source.failed ? `<p class="source-health__failure">${esc(source.note.split("document")[0].trim())}</p>` : ""}
    </article>`)
    .join("");

  const rows = data.runs
    .map((run) => `<tr>
      <td>${esc(run.date)}</td>
      <td>${esc(run.source)}</td>
      <td><span class="status-badge status-badge--${run.status.toLowerCase()}">${esc(run.status)}</span></td>
      <td>${run.discovered}</td>
      <td>${run.new}</td>
      <td>${run.failed}</td>
      <td class="run-note">${esc(run.note || "—")}</td>
    </tr>`)
    .join("");

  const body = `${pageHero({
    root,
    index: "05",
    kicker: "Operations",
    title: `Source <span class="marker">monitoring.</span>`,
    lede: data.live
      ? "Scheduled checks record each attempt to read EUR-Lex and the Belgian Official Gazette, including failures."
      : "The collection worker checks official sources and records every attempt, including partial failures. This static edition replays the latest captured run.",
    stats,
    bgword: "MONITOR",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Monitoring" }]
  })}

  <section class="wrap page-section monitoring-page" aria-labelledby="monitor-title">
    <div class="section-top"><p class="section-index"><span>01</span> Control room</p><span class="section-top__note"><span class="live-dot"></span>${data.live ? "Last run" : "Last capture"} ${esc(data.lastChecked)}</span></div>
    <div class="monitor-console">
      <div class="monitor-console__top">
        <span>EU JUST / monitor</span>
        <span class="monitor-console__status">${icon("pulse")} ${data.sources.length} feeds${failures ? ` &middot; ${failures} failed` : ""}${partials ? ` &middot; ${partials} partial` : ""}${failures || partials ? "" : " &middot; all clear"}</span>
      </div>
      <div class="monitor-console__body">
        <div class="monitor-stats">
          ${stats.map((stat) => `<div class="monitor-stat"><span>${esc(stat.label)}</span><strong data-count="${stat.value}">${stat.value}</strong><small>latest per source</small></div>`).join("")}
        </div>
        <div class="monitor-sources">${sourceCards}</div>
        <p class="monitor-note"><a href="${root}belgian-law/index.html#belgian-new-laws">Belgian Official Gazette index coverage and updates</a></p>
        <p class="monitor-note" id="monitor-note">${icon("terminal")} ${data.live ? `EUR-Lex runs through GitHub Actions. The Gazette runs separately at 08:45 Brussels time.` : "Static replay. No live worker is attached to this edition."}</p>
      </div>
    </div>

    <div class="monitor-lower">
      <section class="paper-panel schedule-panel">
        <div class="panel-heading"><p class="section-index"><span>02</span> Schedule</p><span class="panel-rule"></span></div>
        <h2>Daily <span class="marker">check.</span></h2>
        <dl class="schedule-list">
          <div><dt>Time</dt><dd>${esc(data.schedule.time)}</dd></div>
          <div><dt>Timezone</dt><dd>${esc(data.schedule.timezone)}</dd></div>
          <div><dt>Cadence</dt><dd>${data.live ? "Daily, GitHub Actions" : "Daily while the worker runs"}</dd></div>
          <div><dt>Last checked</dt><dd>${esc(data.lastChecked)}</dd></div>
          <div><dt>Last successful EUR-Lex run</dt><dd>${esc(data.lastSuccess || "Never")}</dd></div>
        </dl>
        <p class="small-note">${data.live ? "Runs as a scheduled GitHub Actions workflow: node daily-check.mjs at about 06:30 Europe/Brussels, then the run log is committed and the site redeploys. A failed source is recorded, the run fails and a GitHub issue is opened. If no check has run for 36 hours, every page shows a warning." : "The schedule only runs while the worker process is running. This static edition does not schedule checks."}</p>
      </section>

      <section class="paper-panel failure-panel">
        <div class="panel-heading"><p class="section-index"><span>03</span> Failure note</p><span class="panel-rule"></span></div>
        <h2>What <span class="marker">partial</span> means.</h2>
        <p>Partial means some source metadata or document work completed while another part failed. It is not a complete successful check.</p>
        <p class="failure-panel__count">${data.sources.find((source) => source.failed)?.failed || 0} recorded failures</p>
        ${data.live ? "" : `<p class="small-note">Document retrieval × 30 · HTTP 404 × 34 · HTTP 500 × 1</p>`}
      </section>
    </div>

    <section class="run-history" aria-labelledby="run-history-title">
      <div class="section-top"><p class="section-index"><span>04</span> Run history</p><span class="section-top__note">${data.runs.length} recorded source checks</span></div>
      <div class="run-history__head">
        <h2 class="section-title" id="run-history-title">Every <span class="marker">attempt.</span></h2>
        <p>Checks are recorded even when they fail. Success, partial and failed are kept visible so the record can be audited.</p>
      </div>
      <div class="table-frame">
        <table>
          <caption class="sr-only">The 20 most recent source checks</caption>
          <thead><tr><th scope="col">Started</th><th scope="col">Source</th><th scope="col">Status</th><th scope="col">Discovered</th><th scope="col">New</th><th scope="col">Failed</th><th scope="col">Detail</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>

    ${(inbox.items || []).length ? `<section class="run-history" aria-labelledby="inbox-title">
      <div class="section-top"><p class="section-index"><span>05</span> Awaiting a record</p><span class="section-top__note">${inbox.items.length} new at source</span></div>
      <div class="run-history__head">
        <h2 class="section-title" id="inbox-title">Found, not yet <span class="marker">described.</span></h2>
        <p>A source check finds rulings from metadata alone. A case page still needs a title, a subject and topic tags, so these are linked for triage rather than added silently to the archive.</p>
      </div>
      <div class="table-frame">
        <table>
          <caption class="sr-only">Staff judgments and orders discovered but not yet described</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Case</th><th scope="col">Kind</th><th scope="col">Court</th><th scope="col">Source</th></tr></thead>
          <tbody>${inbox.items.map((item) => `<tr><td>${esc(item.dateISO)}</td><td>${esc(item.caseNo)}</td><td>${esc(item.kind)}</td><td>${esc(item.court)}</td><td><a class="text-link" href="${attr(item.url)}" target="_blank" rel="noreferrer">EUR-Lex ${icon("arrow-ne")}</a></td></tr>`).join("")}</tbody>
        </table>
      </div>
    </section>` : ""}
  </section>`;

  return shell({
    root,
    title: "Monitoring collection checks — EU JUST",
    description: "Source checks, daily schedule and run history for the EU JUST collection.",
    active: "monitoring",
    page: "monitoring",
    body
  });
}

function belgianLawPage() {
  const root = "../";
  const data = belgianData;
  const { run: lastAttempt, source } = latestSourceReports.get(BELGIAN_SOURCE.key) || {};
  const records = data.records.map((entry) => `<article class="paper-panel belgian-law__record" id="numac-${attr(entry.numac)}">
    <p><time datetime="${attr(entry.publicationDate)}">${esc(entry.publicationDate)}</time> · ${esc(entry.type)} · NUMAC ${esc(entry.numac)}</p>
    <h3><a href="${attr(entry.url)}">${esc(entry.title)} ${icon("arrow-ne")}</a></h3>
    ${tagList(entry.topics, root)}
  </article>`).join("");

  const body = `${pageHero({
    root,
    title: `Belgian <span class="marker">Law.</span>`,
    lede: "Follow Belgian legislation on staff wellbeing, psychosocial risks, workplace harassment and sexual misconduct.",
    breadcrumb: [{ label: "Home", href: "index.html" }, { label: "Belgian Law" }],
    aside: `<a class="text-link" href="${root}monitoring/index.html">Source monitoring ${icon("arrow")}</a>`
  })}

  <section class="wrap page-section belgian-law" aria-labelledby="belgian-framework">
    <h2 class="section-title" id="belgian-framework">Belgian legal framework</h2>
    <div class="belgian-law__framework">
      <article class="paper-panel">
        <h3>Harassment and sexual misconduct under the Criminal Code</h3>
        <p>Start with the new Belgian Criminal Code for criminal offences and the Justice Ministry’s reform overview for background. Check the article and commencement provisions that apply to the date of the conduct.</p>
        <a class="text-link" href="https://www.ejustice.just.fgov.be/eli/loi/2024/02/29/2024A02052/justel">Criminal Code on Justel ${icon("arrow-ne")}</a>
        <a class="text-link" href="https://justice.belgium.be/fr/themes/securite_et_criminalite/reforme_du_code_penal">Justice Ministry reform overview ${icon("arrow-ne")}</a>
      </article>
      <article class="paper-panel">
        <h3>Staff wellbeing and psychosocial risks at work</h3>
        <p>The Federal Public Service Employment points to the Act of 4 August 1996 and the Code on Wellbeing at Work. Its psychosocial risks guidance covers prevention, workplace violence, bullying and sexual harassment.</p>
        <a class="text-link" href="https://emploi.belgique.be/fr/themes/bien-etre-au-travail">Act and Code on wellbeing at work ${icon("arrow-ne")}</a>
        <a class="text-link" href="https://emploi.belgique.be/fr/themes/bien-etre-au-travail/risques-psychosociaux-au-travail">Psychosocial risks guidance ${icon("arrow-ne")}</a>
      </article>
    </div>
  </section>

  <section class="wrap page-section belgian-law" aria-labelledby="belgian-new-laws">
    <h2 class="section-title" id="belgian-new-laws">New laws and regulations</h2>
    <p>Each daily check reads the Belgian Official Gazette’s edition summaries for the past 14 calendar days and catches up on missed editions. Matches come from keywords in titles. The official text determines scope and when a measure applies.</p>
    <div class="coverage-note">
      ${data.checkedOn ? `<p>Last successful check <time datetime="${attr(data.checkedOn)}">${esc(data.checkedOn)}</time>. Index covers editions through <time datetime="${attr(data.through)}">${esc(data.through)}</time>.</p>` : "<p>The first scheduled check is pending.</p>"}
      ${source?.status === "Failed" ? `<p>The latest scheduled check failed on ${esc(lastAttempt.day)}. Any result below comes from an earlier successful check.</p>` : ""}
      <p><a href="https://www.ejustice.just.fgov.be/cgi/summary.pl?language=fr">Belgian Official Gazette summaries</a> · <a href="${root}monitoring/index.html">Daily run history</a></p>
    </div>
    <div class="belgian-law__updates">
      ${records || (data.checkedOn ? "<p>No matching titles have been collected yet.</p>" : "")}
    </div>
  </section>`;

  return shell({
    root, title: "Belgian Law — EU JUST", active: "belgian-law", page: "belgian-law",
    description: "Belgian legislation on wellbeing at work, harassment, psychosocial risks and sexual misconduct, with daily Gazette checks and official source links.",
    body,
  }).replace(/^[ \t]+$/gm, "");
}

/* ============================================================
   OUTPUT
   ============================================================ */

function aiNewsPage() {
  const root = "../";
  const articles = news
    .map((entry) => `<article class="paper-panel ai-news-article" id="${attr(entry.id)}">
      <p class="ai-news-meta"><time datetime="${attr(entry.adoptedOn)}">${esc(newsDate.format(new Date(entry.adoptedOn)))}</time> · ${esc(entry.id)} · ${esc(entry.procedure)}</p>
      <h2>${esc(entry.title)}</h2>
      <h3>What Parliament adopted</h3>
      <p>${esc(entry.summary)}</p>
      <p class="ai-news-source">${sourceLink(parliamentPdf(entry.id), "Official Parliament text (PDF)", { className: "text-link" })}<span>${esc(entry.references.join(" · "))}</span></p>
      <h3>Trade union perspective</h3>
      <p>${esc(entry.opinion)}</p>
    </article>`).join("\n");

  return shell({
    root, title: "AI News — EU JUST", active: "ai-news", page: "ai-news",
    description: "European Parliament documents on joint undertaking discharge, with AI-generated analysis from a trade union perspective.",
    body: `${pageHero({
      root, title: 'AI <span class="marker">News.</span>', bgword: "NEWS",
      lede: "Parliament’s budget discharge texts on EU joint undertakings, with AI-generated analysis from a trade union communications perspective.",
      breadcrumb: [{ label: "Home", href: "index.html" }, { label: "AI News" }]
    })}
    <section class="wrap page-section ai-news-feed" aria-label="Parliament documents and reviews">
      ${articles || "<p>No documents have been reviewed yet.</p>"}
    </section>`
  });
}

/** @type {string[]} */
const publishedPages = [];
/** @param {string} file @param {string} html */
function writePage(file, html) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  publishedPages.push(file);
}

/* Freshness data for freshness-banner.js. Generated, not committed: the banner judges age in the browser. */
const latestRun = lastRunLog.runs?.[0];
fs.writeFileSync(
  "freshness.js",
  `window.EUJUST_FRESHNESS = ${JSON.stringify({
    lastCheck: latestRun?.startedAt || null,
    timezone: lastRunLog.schedule?.timezone || "Europe/Brussels",
    failedSources: [...latestSourceReports.values()].filter(({ source }) => source.status === "Failed").map(({ source }) => source.name)
  })};\n`
);

function latestNewsItems() {
  const archived = new Set(cases.map((entry) => entry.celex));
  const sections = [
    ["Court rulings", [
      ...cases.map((entry) => ({
        title: entry.title, date: entry.dateISO, href: `cases/${entry.id}/index.html`,
        summary: entry.abstract || entry.subject
      })),
      ...inbox.items.filter((entry) => !archived.has(entry.celex)).map((entry) => ({
        title: `${entry.kind} in ${entry.caseNo}`, date: entry.dateISO, href: entry.url,
        summary: `${entry.court} ${entry.kind.toLowerCase()} indexed by EUR-Lex. Open the case record for the ruling and related documents.`
      }))
    ]],
    ["Pending cases", (pending.cases || []).map((entry) => ({
      title: entry.defendant ? `${entry.caseNo} · ${entry.defendant}` : entry.caseNo,
      date: entry.ojISO || entry.filedISO, href: `pending/index.html#pending-${entry.id}`,
      summary: `Application before the ${entry.court || "EU courts"}${entry.filedISO ? `, filed on ${shortDate(entry.filedISO)}` : ""}.`
        + (entry.topics?.length ? ` EU JUST tags this case under ${entry.topics.map((topic) => `“${topic}”`).join(", ")}.` : "")
    }))],
    ["Rules & updates", site.rules.flatMap((group) => group.records.map((entry) => ({
      title: entry.title, date: entry.dateISO, href: entry.href,
      summary: entry.summary || `${group.title}. ${entry.kind || "Official record"}${entry.refs.length ? ` · ${entry.refs[0]}` : ""}.`
    })))],
    ["Selected records", site.decisions.map((entry) => ({
      title: entry.title, date: entry.dateISO, href: entry.href, summary: entry.summary
    }))],
    ["Budget discharge", [{
      title: `${site.discharge.cycle} budget discharge`, date: site.discharge.decisionDateISO, href: "discharge/index.html#discharge-title",
      summary: site.discharge.context
    }]],
    ["Belgian Law", belgianData.records.map((entry) => ({
      title: entry.title, date: entry.publicationDate, href: `belgian-law/index.html#numac-${entry.numac}`,
      summary: site.gazetteNewsSummaries?.[entry.numac] ||
        `Official Gazette publication ${entry.numac}${entry.topics?.length ? `, filed under ${entry.topics.join(", ").toLowerCase()}` : ""}.`
    }))],
    ["AI News", news.map((entry) => ({
      title: entry.title, date: entry.adoptedOn, href: `ai-news/index.html#${entry.id}`, summary: entry.summary
    }))]
  ];
  const updates = sections.flatMap(([section, entries]) => entries.map((entry) => ({ ...entry, section })))
    .filter((entry) => /^\d{4}-\d{2}-\d{2}$/.test(entry.date))
    .sort((a, b) => b.date.localeCompare(a.date) || a.href.localeCompare(b.href));
  const seen = new Set();
  return updates.filter(({ href }) => {
    if (seen.has(href)) return false;
    seen.add(href);
    return true;
  }).slice(0, 4);
}

function newsSummary(text) {
  const summary = clean(text);
  if (summary.length <= 160) return summary;
  const excerpt = summary.slice(0, 159);
  const sentence = excerpt.lastIndexOf(". ");
  if (sentence >= 65) return excerpt.slice(0, sentence + 1);
  const space = excerpt.lastIndexOf(" ");
  return excerpt.slice(0, space > 0 ? space : excerpt.length) + "…";
}

function renderHome() {
  const recent = [...cases].sort((a, b) => b.dateISO.localeCompare(a.dateISO)).slice(0, 5);
  const newsCards = latestNewsItems().map((entry) => `<a class="research-card" href="${attr(entry.href)}">
            <div class="home-news__meta"><span>${esc(entry.section)}</span><time datetime="${attr(entry.date)}">${esc(newsDate.format(new Date(entry.date)))}</time></div>
            <h3>${esc(entry.title)}</h3>
            <p>${esc(newsSummary(entry.summary))}</p>
          </a>`).join("\n          ");
  const topicCounts = topics.map((topic) => [topic, topic.cases.length]);
  const peakCount = Math.max(1, ...topicCounts.map(([, count]) => count));
  const topicBars = topicCounts.map(([topic, count]) => `<li>
    <a href="topics/${attr(topic.slug)}/index.html">${esc(topic.name)}</a><strong>${count}</strong>
    <span class="archive-preview__bar" aria-hidden="true"><span style="width:${(count / peakCount * 100).toFixed(1)}%"></span></span>
  </li>`).join("");
  const chart = `<div class="archive-preview__heading">
    <h2>Court ruling archive</h2>
    <a href="case-insights/index.html" aria-label="Open court charts">${icon("arrow-ne")}</a>
  </div>
  <div class="archive-preview__stats">
    <div><strong>${caseCount}</strong><span>Rulings on record</span></div>
    <div><time datetime="${attr(feedCheckedISO)}">${esc(feedCheckedLabel)}</time><span>Last source check</span></div>
  </div>
  <h3>Rulings by matched topic</h3>
  <ul class="archive-preview__chart">${topicBars}</ul>`;
  const cards = recent.map((entry) => `<article class="ruling-card">
    <div class="ruling-card__meta"><span>${esc(entry.caseNo)}</span><time datetime="${attr(entry.dateISO)}">${esc(entry.dateLabel)}</time></div>
    <h3><a href="cases/${attr(entry.id)}/index.html">${esc(entry.title)}</a></h3>
    <p>${esc(entry.court)}</p>
    ${tagList(entry.tags, "", { className: "ruling-card__topics" })}
    <a class="ruling-card__source" href="${attr(entry.source)}">Official source ${icon("arrow-ne")}</a>
  </article>`).join("\n          ");
  const home = fs.readFileSync("index.html", "utf8")
    .replace(/(href|src)="(styles\.css|main\.js)(?:\?v=[a-f0-9]+)?"/g,
      (_, attribute, file) => `${attribute}="${assetUrl(file)}"`)
    .replace(/<header class="masthead">[\s\S]*?<\/header>/, () => header("", ""))
    .replace(/<!-- latest-news:start -->[\s\S]*?<!-- latest-news:end -->/, () => `<!-- latest-news:start -->\n          ${newsCards || "<p>No news has been published yet.</p>"}\n          <!-- latest-news:end -->`)
    .replace(/<!-- archive-preview:start -->[\s\S]*?<!-- archive-preview:end -->/, () => `<!-- archive-preview:start -->\n            ${chart}\n            <!-- archive-preview:end -->`)
    .replace(/<!-- latest-rulings:start -->[\s\S]*?<!-- latest-rulings:end -->/, () => `<!-- latest-rulings:start -->\n          ${cards || "<p>No court rulings are on record yet.</p>"}\n          <!-- latest-rulings:end -->`)
    .replace(/(Feed checked <time datetime=")[^"]+(">)[^<]+/, `$1${feedCheckedISO}$2${feedCheckedShort}`)
    .replace(/(<p class="colophon__status"><span class="live-dot"><\/span>Feed checked )[^<]+/, `$1${feedCheckedLabel}`);

  fs.writeFileSync("index.html", home);
}

renderHome();
writePage("cases/index.html", casesPage());
writePage("case-insights/index.html", caseInsightsPage());
writePage("pending/index.html", pendingPage());
for (const entry of cases) writePage(`cases/${entry.id}/index.html`, casePage(entry));
writePage("topics/index.html", topicsPage());
for (const topic of topics) writePage(`topics/${topic.slug}/index.html`, topicPage(topic));
writePage("rules/index.html", rulesPage());
writePage("decisions/index.html", decisionsPage());
writePage("discharge/index.html", dischargePage());
writePage("ai-news/index.html", aiNewsPage());
writePage("monitoring/index.html", monitoringPage());
writePage("belgian-law/index.html", belgianLawPage());
writePage("privacy/index.html", shell({
  root: "../", title: "Privacy policy — EU JUST", active: "privacy", page: "privacy",
  description: "How EU JUST handles personal data on EU JUST, including public records, cookies, hosting and external services.",
  body: fs.readFileSync("content/privacy-policy.html", "utf8")
}));

const sitemapUrls = [
  "",
  "cases/",
  "case-insights/",
  "pending/",
  "rules/",
  "decisions/",
  "discharge/",
  "ai-news/",
  "belgian-law/",
  "topics/",
  "monitoring/",
  "privacy/",
  ...topics.map((topic) => `topics/${topic.slug}/`),
  ...cases.map((entry) => `cases/${entry.id}/`)
];

fs.writeFileSync(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapUrls
    .map((url) => `<url><loc>https://www.eujust.online/${url}</loc></url>`)
    .join("")}</urlset>`
);

console.log("Built pages:", publishedPages.length + 1);
console.log("Case pages:", cases.length);
console.log("Topic pages:", topics.length);
assembleStaticSite(process.cwd(), [...publishedPages, "public/img/court-entrance-1200.webp"]);
