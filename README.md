# Flight Tracker

An airport board and flight detail site, no map. It opens on SAN and shows what's on the ground (parked, taxiing, on the runway), arrivals, departures, landings and takeoffs as they happen, and the fleet by airline and type. Tap any aircraft for its photo, route, times, gates, live altitude and speed, and aircraft details.

Everything is fetched on demand when someone has the page open. There's no scheduled job, no storage bucket and nothing running in the background.

## Files

```
index.html            the whole site
airports.json         airport codes, names, cities, coordinates (OurAirports)
airlines.json         airline ICAO codes to IATA codes and names
favicon.svg
apple-touch-icon.png
functions/api/live.js     live aircraft near an airport, or by flight number, transponder code or tail number
functions/api/lookup.js   aircraft details, usual route (adsbdb) and aircraft photos
functions/api/flight.js   FlightAware AeroAPI times and gates, capped
```

## Data sources

* Live positions: adsb.fi, then airplanes.live, then adsb.lol as backups. Free, non commercial use. Cached 4 seconds at the edge so many viewers share one request.
* Routes: overhead-routes (ODbL) via jsDelivr, and adsbdb.
* Photos: Planespotters.net, then Airport-Data.com. Always shown with the photographer's name and a link back. When there's no photo, the page draws a plain side view of the aircraft type instead.
* Times and gates: FlightAware AeroAPI (Personal tier, personal and non commercial use only). One lookup is used when you open an airline flight, remembered for 15 minutes.

## Settings in Cloudflare Pages

* `AEROAPI_KEY` (secret) your FlightAware key. Without it the site still works, just without scheduled times and gates.
* `AEROAPI_MONTHLY_LIMIT` (default 900) and `AEROAPI_DAILY_LIMIT` (default 30) caps, counted in UTC.
* KV binding `FLIGHTS_KV` holds the FlightAware usage counter.

## Deploy

```
npx wrangler pages deploy . --project-name flight-tracker
```

## Limits

* Ground coverage depends on a volunteer receiver being near the airport. Big airports like SAN, LAX and SFO are well covered.
* Landed and departed lists build up while the page is open; there's no history from before you opened it.
* The altitude chart covers the time a flight has been open on your screen.
