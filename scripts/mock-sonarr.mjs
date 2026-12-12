// A tiny fake Sonarr for local development and screenshots.
// Usage: node scripts/mock-sonarr.mjs  (listens on :8989, API key "devkey", sign in as admin / secret)
import { createServer } from "node:http";

const API_KEY = process.env.MOCK_API_KEY ?? "devkey";
const MOCK_USER = process.env.MOCK_USER ?? "admin";
const MOCK_PASSWORD = process.env.MOCK_PASSWORD ?? "secret";
const PORT = Number(process.env.PORT ?? 8989);
const day = 86_400_000;
const now = Date.now();
const iso = (offsetDays) => new Date(now + offsetDays * day).toISOString();

const shows = [
  ["The Long Dark Road", "HBO", "continuing", 2019, 4, 8, ["Drama", "Thriller"], 3],
  ["Orbit Station", "Apple TV+", "continuing", 2021, 3, 10, ["Science Fiction", "Drama"], 1],
  ["Kitchen Confidential", "FX", "continuing", 2022, 3, 8, ["Comedy", "Drama"], 6],
  ["Midnight Harbor", "Netflix", "ended", 2016, 5, 10, ["Mystery", "Crime"], null],
  ["Paper Kingdoms", "AMC", "ended", 2013, 6, 13, ["Drama", "History"], null],
  ["Wild Frontier", "BBC One", "continuing", 2020, 2, 6, ["Documentary", "Nature"], 12],
  ["Quantum Leapers", "Hulu", "upcoming", 2027, 1, 8, ["Science Fiction"], 40],
  ["Café Society", "Max", "ended", 2018, 2, 8, ["Comedy"], null],
  ["Signal & Noise", "Showtime", "continuing", 2023, 2, 9, ["Thriller"], 0],
  ["Ásgard Rising", "Prime Video", "continuing", 2024, 2, 8, ["Fantasy", "Action"], 20],
];

// Pad the library out so the grid looks like a real one.
const extraNames = ["Northern Lights", "Glass Houses", "The Cartographers", "Low Tide", "Blue Hour", "Second Chances", "Iron & Silk", "The Night Shift", "Small Wonders", "Desert Bloom", "Red Line", "Golden State", "Parallel Lives", "The Understudy", "Static", "Hollow Creek", "Bright Young Things", "The Archive", "Overland", "Saltwater", "Fault Lines", "Lantern Bay", "Moonrise", "Last Call", "City of Echoes", "The Inheritance", "Neon Saints", "Wavelength", "Downriver", "Polar"];
const networks = ["HBO", "Netflix", "FX", "AMC", "BBC One", "Apple TV+", "Hulu", "Prime Video", "Max", "Showtime"];
extraNames.forEach((name, i) => {
  const status = i % 3 === 0 ? "ended" : "continuing";
  shows.push([name, networks[i % networks.length], status, 2008 + (i % 16), 1 + (i % 5), 6 + (i % 7), ["Drama"], status === "continuing" && i % 4 === 1 ? i % 9 : null]);
});

const palette = [["#0ea5e9", "#312e81"], ["#f97316", "#7c2d12"], ["#22c55e", "#14532d"], ["#a855f7", "#3b0764"], ["#eab308", "#713f12"], ["#ef4444", "#450a0a"]];

// Spread air times through the day; show 9 airs right now so "Airing now" can be seen.
const timeShift = (id) => (id === 9 ? -0.01 : ((id * 5) % 11) / 24 - 0.2);

const series = [];
const episodes = [];
let epId = 1;
shows.forEach(([title, network, status, year, seasonCount, perSeason, genres, nextIn], idx) => {
  const id = idx + 1;
  const seasons = [];
  let have = 0, total = 0;
  for (let sn = 0; sn <= seasonCount; sn++) {
    const count = sn === 0 ? 2 : perSeason;
    let sHave = 0, sTotal = 0;
    for (let en = 1; en <= count; en++) {
      // Last season of continuing shows is still airing.
      const offset = status === "upcoming" ? 40 + en * 7
        : sn === seasonCount && status === "continuing" && nextIn !== null ? nextIn + (en - Math.ceil(count / 2)) * 7
        : -((seasonCount - sn + 1) * 365) + en * 7;
      const aired = offset < 0;
      const monitored = sn !== 0;
      // Episodes from the last few days may not have downloaded yet.
      const recent = offset > -3 && offset < 0;
      const hasFile = aired && monitored && !(id % 3 === 0 && en % 4 === 0) && !(recent && id % 2 === 0);
      if (monitored && aired) sTotal++;
      if (hasFile) sHave++;
      episodes.push({
        id: epId++, seriesId: id, seasonNumber: sn, episodeNumber: en,
        title: sn === 0 ? `Behind the Scenes ${en}` : ["Pilot", "The Arrival", "Crossroads", "Undertow", "Echoes", "Breaking Point", "Ghosts", "Homecoming", "Reckoning", "The Long Night", "Aftermath", "Revelations", "Finale"][(en - 1) % 13],
        airDateUtc: iso(offset + timeShift(id)), airDate: iso(offset + timeShift(id)).slice(0, 10),
        overview: en % 3 === 0 ? "" : "A tense standoff forces old allies to choose sides, while a long-buried secret threatens to unravel everything they've built.",
        hasFile, monitored, runtime: 52,
        ...(hasFile ? { episodeFileId: epId, episodeFile: { id: epId, size: 1.8e9, quality: { quality: { id: 3, name: ["WEBDL-1080p", "Bluray-1080p", "WEBDL-2160p", "HDTV-720p"][(id + sn) % 4] } } } } : {}),
        ...(en === count && sn > 0 && (aired || status === "continuing") ? { finaleType: sn === seasonCount && status === "ended" ? "series" : "season" } : {}),
      });
    }
    have += sHave; total += sTotal;
    seasons.push({ seasonNumber: sn, monitored: sn !== 0, statistics: { episodeFileCount: sHave, episodeCount: sTotal, totalEpisodeCount: count, sizeOnDisk: sHave * 1.8e9, percentOfEpisodes: sTotal ? (sHave / sTotal) * 100 : 0 } });
  }
  const next = nextIn === null ? undefined : iso(nextIn);
  series.push({
    id, tvdbId: 70000 + id, title, sortTitle: title.toLowerCase().replace(/^the /, ""), status, ended: status === "ended", year, network, genres,
    overview: `${title} follows a group of unlikely companions whose lives collide in unexpected ways. Over ${seasonCount} season${seasonCount > 1 ? "s" : ""}, alliances shift, secrets surface, and nothing is quite what it seems. Critics have called it one of the most gripping shows on television.`,
    runtime: 52, monitored: id % 7 !== 0, qualityProfileId: [4, 1, 6][id % 3], certification: "TV-MA", added: iso(-idx * 30), nextAiring: next,
    images: [
      { coverType: "poster", url: `/sonarr/MediaCover/${id}/poster.jpg?lastWrite=638000000000000000` },
      { coverType: "fanart", url: `/sonarr/MediaCover/${id}/fanart.jpg?lastWrite=638000000000000000` },
    ],
    seasons,
    statistics: { seasonCount, episodeFileCount: have, episodeCount: total, totalEpisodeCount: seasonCount * perSeason, sizeOnDisk: have * 1.8e9, percentOfEpisodes: total ? (have / total) * 100 : 0 },
  });
});

// Add New: shows Sonarr's lookup can find that aren't in the library yet.
const catalog = [
  ["The Long Dark Road: Origins", "HBO", "upcoming", 2027, 1, "Drama"],
  ["Harbor Lights", "Netflix", "continuing", 2022, 3, "Drama"],
  ["Harbor Patrol", "A&E", "ended", 2009, 5, "Reality"],
  ["Night Desk", "CNN", "continuing", 2015, 11, "News"],
  ["Blade Academy", "Crunchyroll", "continuing", 2020, 4, "Anime"],
  ["The Quiet Coast", "BBC Two", "ended", 2011, 2, "Mystery"],
  ["Orbit Station Kids", "Disney+", "continuing", 2024, 1, "Animation"],
].map(([title, network, status, year, seasonCount, genre], i) => ({
  tvdbId: 80000 + i, title, sortTitle: title.toLowerCase(), status, ended: status === "ended", year, network, genres: [genre],
  overview: i === 3 ? "" : `${title} is a ${genre.toLowerCase()} series from ${network}. ${"A new chapter begins as old rivals return and the stakes have never been higher. ".repeat(i % 3 + 1)}`.trim(),
  runtime: genre === "Anime" ? 24 : 45, certification: "TV-14", ratings: { votes: 120, value: 7.8 },
  seriesType: genre === "Anime" ? "anime" : genre === "News" ? "daily" : "standard",
  folder: `${title.replace(/[:]/g, "")} (${year})`, titleSlug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  images: i === 5 ? [] : [{ coverType: "poster", url: `/sonarr/MediaCover/${900 + i}/poster.jpg?lastWrite=1` }],
  seasons: Array.from({ length: seasonCount + 1 }, (_, sn) => ({ seasonNumber: sn, monitored: sn > 0 })),
  statistics: { seasonCount },
}));
const rootFolders = [
  { id: 1, path: "/data/media/tv", accessible: true, freeSpace: 3.2e12 },
  { id: 2, path: "/data/media/anime", accessible: true, freeSpace: 8.1e11 },
];
const qualityProfiles = [{ id: 1, name: "Any" }, { id: 4, name: "HD-1080p" }, { id: 6, name: "Ultra-HD" }];
const tags = [{ id: 1, label: "kids" }, { id: 2, label: "4k" }];
const readJson = (req, cb) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => cb(JSON.parse(raw || "{}")));
};

// Interactive search. Releases are made up per request; grabs only work for ones handed out recently.
// MOCK_SEARCH_DELAY_MS sets how long a search "waits on indexers"; MOCK_RELEASE_TTL_MS how long results can be grabbed.
const SEARCH_DELAY = Number(process.env.MOCK_SEARCH_DELAY_MS ?? 3000);
const RELEASE_TTL = Number(process.env.MOCK_RELEASE_TTL_MS ?? 30 * 60_000);
const releaseCache = new Map(); // guid -> { at, episodeIds, unmatched }
const grabbedEpisodes = new Set();
const indexers = [[1, "TorrentLeech"], [2, "IPTorrents"], [3, "BroadcasTheNet"], [4, "NZBgeek"]];
const qualities = [
  { id: 3, name: "WEBDL-1080p", source: "web", resolution: 1080, weight: 14, gb: 2.6 },
  { id: 15, name: "WEBRip-1080p", source: "webRip", resolution: 1080, weight: 13, gb: 2.2 },
  { id: 7, name: "Bluray-1080p", source: "bluray", resolution: 1080, weight: 16, gb: 6.4 },
  { id: 18, name: "WEBDL-2160p", source: "web", resolution: 2160, weight: 18, gb: 9.8 },
  { id: 5, name: "WEBDL-720p", source: "web", resolution: 720, weight: 10, gb: 1.1 },
  { id: 4, name: "HDTV-720p", source: "television", resolution: 720, weight: 6, gb: 0.9 },
];
const groups = ["NTb", "FLUX", "EDITH", "SuccessfulCrab", "playWEB", "MeGusta", "CMRG", "NOGRP"];
const rejectionPool = [
  ["Not an upgrade for existing episode file(s)"],
  ["Custom Formats x265 have score -10000 below Series's minimum 0"],
  ["Release is a Season Pack but only one episode was requested"],
  ["Not enough seeders: 0. Minimum seeders: 1"],
  ["Size 48.3 GiB is larger than maximum allowed 15.0 GiB"],
];
const slug = (t) => t.replace(/[^A-Za-z0-9]+/g, ".").replace(/^\.|\.$/g, "");

function makeReleases(show, list, seasonNumber) {
  const out = [];
  const base = show.id * 97 + (list[0]?.id ?? 0);
  const variants = list.length === 1 ? 22 : 10;
  const make = (eps, full, i) => {
    const q = qualities[(base + i) % qualities.length];
    const [indexerId, indexer] = indexers[(base + i * 3) % indexers.length];
    const usenet = indexerId === 4;
    const group = groups[(base + i) % groups.length];
    const code = full ? `S${String(seasonNumber).padStart(2, "0")}` : eps.map((e) => `S${String(e.seasonNumber).padStart(2, "0")}E${String(e.episodeNumber).padStart(2, "0")}`).join("");
    const x265 = (base + i) % 7 === 0;
    const title = `${slug(show.title)}.${code}.${q.resolution}p.${q.source === "bluray" ? "BluRay" : q.source === "television" ? "HDTV" : "AMZN.WEB-DL"}.DDP5.1.${x265 ? "x265" : "H.264"}${(base + i) % 5 === 0 ? ".GERMAN" : ""}-${group}`;
    // Some releases Sonarr can't map to the show (odd naming): it can only grab them when told which episode/season was searched.
    const unmatched = !x265 && (base + i) % 9 === 4;
    const rejected = unmatched ? ["Unknown Series"] : x265 || (base + i) % 6 === 2 ? rejectionPool[x265 ? 1 : (base + i) % rejectionPool.length] : [];
    const delayed = !rejected.length && (base + i) % 11 === 5;
    const ageHours = ((base * 13 + i * 37) % 900) + 1;
    const guid = `mock-${show.id}-${code}-${i}-${Date.now().toString(36)}${i === 3 ? "-fail" : ""}`;
    releaseCache.set(guid, { at: Date.now(), episodeIds: eps.map((e) => e.id), unmatched });
    const seeders = usenet ? null : (base + i * 7) % 9 === 0 ? 0 : ((base + i * 7) % 180) + 1;
    out.push({
      guid, indexerId, indexer, title, releaseGroup: group,
      quality: { quality: { id: q.id, name: q.name, source: q.source, resolution: q.resolution }, revision: { version: 1 } },
      qualityWeight: q.weight * 100, releaseWeight: 0,
      size: Math.round((full ? eps.length : eps.length) * q.gb * 1e9 * (0.85 + ((base + i) % 5) * 0.08)),
      age: Math.floor(ageHours / 24), ageHours, ageMinutes: ageHours * 60,
      publishDate: new Date(now - ageHours * 3_600_000).toISOString(),
      seeders, leechers: usenet ? null : (base + i) % 40, protocol: usenet ? "usenet" : "torrent",
      approved: !rejected.length && !delayed, temporarilyRejected: delayed, rejected: rejected.length > 0,
      rejections: delayed ? ["Waiting for better quality release (delay profile: 120 minutes)"] : rejected,
      customFormats: [{ id: 1, name: "AMZN" }, ...(x265 ? [{ id: 2, name: "x265" }] : []), ...((base + i) % 3 === 0 ? [{ id: 3, name: "Repack" }] : [])],
      customFormatScore: x265 ? -10000 : ((base + i) % 4) * 25,
      languages: [{ id: (base + i) % 5 === 0 ? 4 : 1, name: (base + i) % 5 === 0 ? "German" : "English" }],
      indexerFlags: indexerId === 1 && i % 2 === 0 ? 1 : indexerId === 3 ? 32 : 0,
      infoUrl: `https://example.com/torrent/${guid}`,
      fullSeason: full, seasonNumber, mappedSeasonNumber: seasonNumber, mappedEpisodeNumbers: eps.map((e) => e.episodeNumber),
      episodeRequested: true, downloadAllowed: true,
    });
  };
  if (list.length > 1) for (let i = 0; i < 5; i++) make(list, true, i);
  for (const ep of list) for (let i = 0; i < (list.length > 1 ? 2 : variants); i++) make([ep], false, i + 10);
  // Mimic Sonarr's ranking: approved first, then quality, then score.
  out.sort((a, b) => Number(b.approved) - Number(a.approved) || b.qualityWeight - a.qualityWeight || b.customFormatScore - a.customFormatScore);
  out.forEach((r, i) => (r.releaseWeight = i + 1));
  return out;
}

function image(id, kind) {
  const s = series.find((x) => x.id === id) ?? (id >= 900 ? catalog[id - 900] : undefined);
  if (!s || id === 8) return null; // show 8 has no art, to test the fallback
  const [a, b] = palette[id % palette.length];
  const [w, h] = kind === "poster" ? [500, 750] : [1280, 720];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w * 0.7}" cy="${h * 0.3}" r="${w * 0.25}" fill="white" opacity="0.12"/>${kind === "poster" ? `<text x="40" y="${h - 60}" font-family="Helvetica, Arial" font-weight="700" font-size="44" fill="white">${s.title.replace(/&/g, "&amp;")}</text>` : ""}</svg>`;
}

createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const send = (code, body, type = "application/json") => {
    res.writeHead(code, { "Content-Type": type });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const p = url.pathname.replace(/^\/sonarr/, "");
  let m;
  // Like real Sonarr with authentication on: the web UI's /MediaCover path redirects to the login page.
  if (p.startsWith("/MediaCover/")) {
    res.writeHead(302, { Location: "/sonarr/login" });
    return res.end();
  }
  // Forms sign-in, like Sonarr's: username "admin", password "secret" (or MOCK_USER / MOCK_PASSWORD).
  if (p === "/login" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const form = new URLSearchParams(body);
      const ok = form.get("username") === MOCK_USER && form.get("password") === MOCK_PASSWORD;
      res.writeHead(302, ok
        ? { Location: "/sonarr/", "Set-Cookie": "SonarrAuth=mock-session; path=/; httponly" }
        : { Location: "/sonarr/login?returnUrl=&loginFailed=true" });
      res.end();
    });
    return;
  }
  if (p === "/login") return send(200, "<html><body>Login</body></html>", "text/html");
  if (p === "/initialize.json") {
    if (!/SonarrAuth=mock-session/.test(req.headers.cookie ?? "")) {
      res.writeHead(302, { Location: "/sonarr/login" });
      return res.end();
    }
    return send(200, { apiRoot: "/sonarr/api/v3", apiKey: API_KEY, urlBase: "/sonarr" });
  }
  const key = req.headers["x-api-key"] ?? url.searchParams.get("apikey");
  if (key !== API_KEY) return send(401, { message: "Unauthorized" });
  if (p === "/api/v3/system/status") return send(200, { appName: "Sonarr", version: "4.0.15.2941" });
  if (p === "/api/v3/series/lookup") {
    const term = (url.searchParams.get("term") ?? "").trim().toLowerCase();
    const tvdb = term.match(/^tvdb:(\d+)$/);
    const all = [...series, ...catalog.filter((c) => !series.some((s) => s.tvdbId === c.tvdbId))];
    const found = tvdb ? all.filter((s) => s.tvdbId === Number(tvdb[1])) : all.filter((s) => s.title.toLowerCase().includes(term));
    // "error" fails, to test that state.
    const timer = setTimeout(() => (term === "error" ? send(503, { message: "Search for 'error' failed. Unable to communicate with SkyHook." }) : send(200, found.slice(0, 20))), 700);
    req.on("close", () => !res.writableEnded && clearTimeout(timer));
    return;
  }
  if (p === "/api/v3/rootfolder") return send(200, rootFolders);
  if (p === "/api/v3/qualityprofile") return send(200, qualityProfiles);
  if (p === "/api/v3/tag" && req.method === "POST") {
    return readJson(req, ({ label }) => {
      const tag = { id: Math.max(0, ...tags.map((t) => t.id)) + 1, label: String(label).toLowerCase() };
      tags.push(tag);
      send(201, tag);
    });
  }
  if (p === "/api/v3/tag") return send(200, tags);
  if (p === "/api/v3/series" && req.method === "POST") {
    return readJson(req, (body) => {
      console.log("[mock] add series", JSON.stringify({ title: body.title, tvdbId: body.tvdbId, rootFolderPath: body.rootFolderPath, qualityProfileId: body.qualityProfileId, seriesType: body.seriesType, seasonFolder: body.seasonFolder, monitorNewItems: body.monitorNewItems, tags: body.tags, addOptions: body.addOptions }));
      if (series.some((s) => s.tvdbId === body.tvdbId)) return send(400, [{ propertyName: "TvdbId", errorMessage: "This series has already been added" }]);
      if (!rootFolders.some((f) => f.path === body.rootFolderPath)) return send(400, [{ propertyName: "RootFolderPath", errorMessage: "Root folder does not exist" }]);
      const id = Math.max(...series.map((s) => s.id)) + 1;
      const c = catalog.find((x) => x.tvdbId === body.tvdbId);
      const show = {
        ...body, id, added: new Date().toISOString(), monitored: body.addOptions?.monitor !== "none",
        images: c?.images.length ? [{ coverType: "poster", url: `/sonarr/MediaCover/${id}/poster.jpg?lastWrite=1` }] : [],
        seasons: (body.seasons ?? []).map((x) => ({ ...x, statistics: { episodeFileCount: 0, episodeCount: 0, totalEpisodeCount: 0, sizeOnDisk: 0, percentOfEpisodes: 0 } })),
        statistics: { seasonCount: body.statistics?.seasonCount ?? 0, episodeFileCount: 0, episodeCount: 0, totalEpisodeCount: 0, sizeOnDisk: 0, percentOfEpisodes: 0 },
        path: `${body.rootFolderPath}/${body.folder ?? body.title}`,
      };
      delete show.addOptions;
      series.push(show);
      setTimeout(() => send(201, show), 500);
    });
  }
  if (p === "/api/v3/series") return send(200, series);
  if (p === "/api/v3/series/editor" && req.method === "PUT") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      const { seriesIds = [], monitored, qualityProfileId } = body;
      console.log("[mock] series editor", JSON.stringify(body));
      if (qualityProfileId !== undefined && !qualityProfiles.some((q) => q.id === qualityProfileId)) {
        return send(400, [{ propertyName: "QualityProfileId", errorMessage: "Quality Profile does not exist" }]);
      }
      if (typeof monitored === "boolean") series.forEach((s) => seriesIds.includes(s.id) && (s.monitored = monitored));
      if (typeof qualityProfileId === "number") series.forEach((s) => seriesIds.includes(s.id) && (s.qualityProfileId = qualityProfileId));
      send(202, series.filter((s) => seriesIds.includes(s.id)));
    });
    return;
  }
  if ((m = p.match(/^\/api\/v3\/series\/(\d+)$/)) && req.method === "DELETE") {
    const i = series.findIndex((x) => x.id === Number(m[1]));
    console.log("[mock] delete series", m[1], url.searchParams.toString());
    if (i < 0) return send(404, { message: "NotFound" });
    series.splice(i, 1);
    return send(200, {});
  }
  if ((m = p.match(/^\/api\/v3\/series\/(\d+)$/))) {
    const s = series.find((x) => x.id === Number(m[1]));
    return s ? send(200, s) : send(404, { message: "NotFound" });
  }
  if (p === "/api/v3/episode") return send(200, episodes.filter((e) => e.seriesId === Number(url.searchParams.get("seriesId"))));
  if (p === "/api/v3/calendar") {
    const start = Date.parse(url.searchParams.get("start") ?? "") || now;
    const end = Date.parse(url.searchParams.get("end") ?? "") || now + 2 * day;
    const unmonitored = url.searchParams.get("unmonitored") === "true";
    const withSeries = url.searchParams.get("includeSeries") === "true";
    const list = episodes
      .filter((e) => {
        const t = Date.parse(e.airDateUtc);
        return t >= start && t <= end && (unmonitored || e.monitored);
      })
      .map((e) => (withSeries ? { ...e, series: series.find((s) => s.id === e.seriesId) } : e));
    return send(200, list);
  }
  if (p === "/api/v3/release" && req.method === "GET") {
    const epId = Number(url.searchParams.get("episodeId"));
    const sId = Number(url.searchParams.get("seriesId"));
    const sn = Number(url.searchParams.get("seasonNumber"));
    let list = [];
    let show;
    if (epId) {
      const ep = episodes.find((e) => e.id === epId);
      if (!ep) return send(404, { message: "Episode not found" });
      list = [ep];
      show = series.find((s) => s.id === ep.seriesId);
    } else if (sId && url.searchParams.has("seasonNumber")) {
      show = series.find((s) => s.id === sId);
      list = episodes.filter((e) => e.seriesId === sId && e.seasonNumber === sn);
    } else return send(400, { message: "episodeId or seriesId and seasonNumber required" });
    // Show 5 never finds anything, show 6 always fails, to test those states.
    const result = show?.id === 5 ? [] : makeReleases(show, list, list[0]?.seasonNumber ?? sn);
    const timer = setTimeout(() => (show?.id === 6 ? send(500, { message: "All indexers are unavailable due to failures" }) : send(200, result)), SEARCH_DELAY);
    req.on("close", () => !res.writableEnded && clearTimeout(timer));
    return;
  }
  if (p === "/api/v3/release" && req.method === "POST") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const { guid, episodeId, seriesId } = JSON.parse(raw || "{}");
      const hit = releaseCache.get(guid);
      if (!hit || Date.now() - hit.at > RELEASE_TTL) return send(404, { message: "Couldn't find requested release in cache, try searching again" });
      // Like Sonarr, an unmatched release 404s unless the grab names the searched episode or series.
      if (hit.unmatched && !episodeId && !seriesId) return send(404, { message: "Unable to find matching series and episodes, will need to be manually provided" });
      if (guid.endsWith("-fail")) return send(409, { message: "Download client qBittorrent is unavailable" });
      hit.episodeIds.forEach((id) => grabbedEpisodes.add(id));
      setTimeout(() => send(200, { guid }), 700);
    });
    return;
  }
  if (p === "/api/v3/queue/details") {
    // Recently aired, still-missing episodes of every 4th show are downloading.
    const queued = episodes.filter((e) => !e.hasFile && (grabbedEpisodes.has(e.id) || (e.monitored && e.seriesId % 4 === 0 && Date.parse(e.airDateUtc) < now && Date.parse(e.airDateUtc) > now - 3 * day)));
    return send(200, queued.map((e, i) => ({ id: 1000 + i, seriesId: e.seriesId, episodeId: e.id, size: 2e9, sizeleft: 2e9 * (0.25 + 0.3 * (i % 2)), status: "downloading", trackedDownloadState: "downloading" })));
  }
  if ((m = p.match(/^\/api\/v3\/mediacover\/(\d+)\/(poster|fanart)(-\d+)?\.jpg$/))) {
    const svg = image(Number(m[1]), m[2]);
    return svg ? send(200, svg, "image/svg+xml") : send(404, "");
  }
  send(404, { message: "NotFound" });
}).listen(PORT, () => console.log(`Mock Sonarr on http://localhost:${PORT}/sonarr (API key: ${API_KEY})`));
