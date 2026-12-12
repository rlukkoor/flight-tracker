// Cloudflare Pages Function: live aircraft from the volunteer ADS-B networks.
//   GET /api/live?lat=32.73&lon=-117.19&r=60   aircraft within r nm of a point (5 to 250)
//   GET /api/live?cs=UAL123                   aircraft using a callsign
//   GET /api/live?hex=a1b2c3                  aircraft with a transponder code
//   GET /api/live?reg=N12345                  aircraft with a registration
// Tries adsb.fi, then airplanes.live, then adsb.lol, and returns
// { now, ac, src } with ADSBexchange v2 style records. Answers are cached for a
// few seconds so several viewers share one upstream request (adsb.fi allows
// about one request per second).

const SOURCES = {
  point: [
    ["adsb.fi", (la, lo, r) => `https://opendata.adsb.fi/api/v3/lat/${la}/lon/${lo}/dist/${r}`],
    ["airplanes.live", (la, lo, r) => `https://api.airplanes.live/v2/point/${la}/${lo}/${r}`],
    ["adsb.lol", (la, lo, r) => `https://api.adsb.lol/v2/point/${la}/${lo}/${r}`],
  ],
  cs: [
    ["adsb.fi", (v) => `https://opendata.adsb.fi/api/v2/callsign/${v}`],
    ["airplanes.live", (v) => `https://api.airplanes.live/v2/callsign/${v}`],
    ["adsb.lol", (v) => `https://api.adsb.lol/v2/callsign/${v}`],
  ],
  hex: [
    ["adsb.fi", (v) => `https://opendata.adsb.fi/api/v2/hex/${v}`],
    ["airplanes.live", (v) => `https://api.airplanes.live/v2/hex/${v}`],
    ["adsb.lol", (v) => `https://api.adsb.lol/v2/hex/${v}`],
  ],
  reg: [
    ["adsb.fi", (v) => `https://opendata.adsb.fi/api/v2/registration/${v}`],
    ["airplanes.live", (v) => `https://api.airplanes.live/v2/reg/${v}`],
    ["adsb.lol", (v) => `https://api.adsb.lol/v2/reg/${v}`],
  ],
};

const json = (obj, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store" },
  });

export async function onRequestGet(context) {
  const u = new URL(context.request.url);
  const p = u.searchParams;
  let kind, args, key;
  if (p.get("cs")) {
    const v = p.get("cs").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    kind = "cs"; args = [v]; key = `cs=${v}`;
  } else if (p.get("hex")) {
    const v = p.get("hex").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 6);
    kind = "hex"; args = [v]; key = `hex=${v}`;
  } else if (p.get("reg")) {
    const v = p.get("reg").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 10);
    kind = "reg"; args = [v]; key = `reg=${v}`;
  } else {
    const la = Number(p.get("lat")), lo = Number(p.get("lon"));
    const r = Math.max(5, Math.min(250, Math.round(Number(p.get("r")) || 60)));
    if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return json({ error: "bad position" }, 400);
    // Round so nearby viewers share a cached answer.
    const LA = la.toFixed(2), LO = lo.toFixed(2);
    kind = "point"; args = [LA, LO, r]; key = `pt=${LA},${LO},${r}`;
  }
  if (!args[0]) return json({ error: "nothing to look up" }, 400);

  let cache = null, ck = null;
  try {
    cache = caches.default;
    ck = new Request(new URL(`/__cache/live?${key}`, u).toString());
    const hit = await cache.match(ck);
    if (hit) return hit;
  } catch {}

  const errors = [];
  for (const [name, url] of SOURCES[kind]) {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 6000);
    try {
      const res = await fetch(url(...args), { headers: { accept: "application/json" }, signal: ac.signal });
      if (!res.ok) { errors.push(`${name} ${res.status}`); continue; }
      const d = await res.json();
      const out = json({ now: d.now || Date.now(), ac: d.ac || d.aircraft || [], src: name }, 200, 4);
      if (cache) context.waitUntil(cache.put(ck, out.clone()).catch(() => {}));
      return out;
    } catch (e) {
      errors.push(`${name} ${e.name === "AbortError" ? "timeout" : "error"}`);
    } finally {
      clearTimeout(to);
    }
  }
  return json({ error: errors.join(", ") }, 502);
}
