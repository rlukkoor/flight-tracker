// Cloudflare Pages Function: GET /api/lookup?cs=UAL123&hex=a1b2c3
// Looks up the flight route (by callsign) and aircraft details (by ICAO hex)
// from adsbdb.com, and caches the answer at the edge for 6 hours.
// Returns raw adsbdb responses: { route, aircraft }. The page normalizes them.
//
// GET /api/lookup?photo=a1b2c3&reg=N12345: a photo of that exact aircraft.
// Tries planespotters.net (by code, then registration), then airport-data.com.
// Returns { src, large, link, credit, site } or { src: null }. The page shows
// the photographer's name and links to the photo page, as both sites ask.

const ADSBDB = "https://api.adsbdb.com/v0/";

async function get(path) {
  try {
    const r = await fetch(ADSBDB + path, { headers: { accept: "application/json" } });
    return await r.json();
  } catch {
    return null;
  }
}

// GET /api/lookup?reg=9V-SMA  ->  { hex }  (aircraft registration to transponder code)
async function regToHex(reg) {
  let hex = null;
  const a = await get("aircraft/" + reg);
  const m = a?.response?.aircraft?.mode_s;
  if (m && /^[0-9a-f]{6}$/i.test(m)) hex = m.toLowerCase();
  if (!hex) {
    try {
      const r = await fetch(`https://hexdb.io/reg-hex?reg=${encodeURIComponent(reg)}`);
      const t = (await r.text()).trim();
      if (/^[0-9a-f]{6}$/i.test(t)) hex = t.toLowerCase();
    } catch {}
  }
  return new Response(JSON.stringify({ hex }), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=86400" },
  });
}

const UA = "flight-tracker (personal, non-commercial aircraft info site)";
async function getJson(url) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 6000);
  try {
    const r = await fetch(url, { headers: { accept: "application/json", "user-agent": UA }, signal: ac.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(to);
  }
}
async function photo(context, url, hex, reg) {
  let cache = null, key = null;
  try {
    cache = caches.default;
    key = new Request(new URL(`/__cache/photo?hex=${hex}&reg=${reg}`, url).toString());
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch {}
  let out = null;
  const fromPS = (j) => {
    const p = j?.photos?.[0];
    return p?.thumbnail_large?.src || p?.thumbnail?.src
      ? { src: p.thumbnail_large?.src || p.thumbnail.src, large: p.thumbnail_large?.src || null, link: p.link || null, credit: p.photographer || null, site: "Planespotters.net" }
      : null;
  };
  if (hex) out = fromPS(await getJson(`https://api.planespotters.net/pub/photos/hex/${hex}`));
  if (!out && reg) out = fromPS(await getJson(`https://api.planespotters.net/pub/photos/reg/${encodeURIComponent(reg)}`));
  if (!out && hex) {
    const j = await getJson(`https://airport-data.com/api/ac_thumb.json?m=${hex.toUpperCase()}&n=1${reg ? `&r=${encodeURIComponent(reg)}` : ""}`);
    const d = j?.data?.[0];
    if (d?.image) out = { src: d.image.replace(/^http:/, "https:"), large: null, link: d.link || null, credit: d.photographer || null, site: "Airport-Data.com" };
  }
  const res = new Response(JSON.stringify(out || { src: null }), {
    headers: { "content-type": "application/json", "cache-control": `public, max-age=${out ? 86400 : 21600}` },
  });
  if (cache) context.waitUntil(cache.put(key, res.clone()).catch(() => {}));
  return res;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const ph = (url.searchParams.get("photo") || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 6);
  if (url.searchParams.has("photo")) {
    const preg = (url.searchParams.get("reg") || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 10);
    return photo(context, url, ph, preg);
  }
  const cs = (url.searchParams.get("cs") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  const hex = (url.searchParams.get("hex") || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 6);
  const reg = (url.searchParams.get("reg") || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 10);
  if (reg && !cs && !hex) return regToHex(reg);
  if (!cs && !hex) {
    return new Response(JSON.stringify({ error: "cs or hex required" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  let cache = null;
  let key = null;
  try {
    cache = caches.default;
    key = new Request(new URL(`/__cache/lookup?cs=${cs}&hex=${hex}`, url).toString());
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch {}

  const [route, aircraft] = await Promise.all([
    cs ? get("callsign/" + cs) : null,
    hex ? get("aircraft/" + hex) : null,
  ]);
  const res = new Response(JSON.stringify({ route, aircraft }), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=21600" },
  });
  if (cache) context.waitUntil(cache.put(key, res.clone()).catch(() => {}));
  return res;
}
