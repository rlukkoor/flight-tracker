import { onRequestGet as __api_flight_js_onRequestGet } from "/Users/rohithlukkoor/Projects/Miscellaneous/flight-tracker/functions/api/flight.js"
import { onRequestGet as __api_live_js_onRequestGet } from "/Users/rohithlukkoor/Projects/Miscellaneous/flight-tracker/functions/api/live.js"
import { onRequestGet as __api_lookup_js_onRequestGet } from "/Users/rohithlukkoor/Projects/Miscellaneous/flight-tracker/functions/api/lookup.js"

export const routes = [
    {
      routePath: "/api/flight",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_flight_js_onRequestGet],
    },
  {
      routePath: "/api/live",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_live_js_onRequestGet],
    },
  {
      routePath: "/api/lookup",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_lookup_js_onRequestGet],
    },
  ]