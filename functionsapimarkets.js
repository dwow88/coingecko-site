/**
 * Cloudflare Pages Function: /api/markets
 *
 * Browser calls this endpoint (same origin), and this function fetches from CoinGecko.
 * This avoids the "Failed to fetch" / CORS issues you were seeing from file://.
 *
 * Query params:
 *  - pages (1..25) default 6
 *  - order (volume_desc | market_cap_desc | market_cap_asc) default volume_desc
 *  - vs_currency default usd
 */
export async function onRequestGet({ request }) {
  const url = new URL(request.url);

  const pages = clampInt(url.searchParams.get("pages"), 1, 25, 6);
  const order = (url.searchParams.get("order") || "volume_desc").toLowerCase();
  const vs = (url.searchParams.get("vs_currency") || "usd").toLowerCase();

  const allowedOrders = new Set(["volume_desc", "market_cap_desc", "market_cap_asc"]);
  const safeOrder = allowedOrders.has(order) ? order : "volume_desc";

  // Fetch multiple pages (250 per page) and merge results
  const all = [];
  for (let page = 1; page <= pages; page++) {
    const cg = new URL("https://api.coingecko.com/api/v3/coins/markets");
    cg.searchParams.set("vs_currency", vs);
    cg.searchParams.set("order", safeOrder);
    cg.searchParams.set("per_page", "250");
    cg.searchParams.set("page", String(page));
    cg.searchParams.set("sparkline", "false");
    cg.searchParams.set("price_change_percentage", "24h");

    const r = await fetch(cg.toString(), {
      headers: {
        "accept": "application/json",
        // Identify your app; helps some providers.
        "user-agent": "cf-pages-coingecko-proxy"
      },
      cf: {
        // Cloudflare cache for a short time to reduce rate hits.
        cacheTtl: 30,
        cacheEverything: true
      }
    });

    if (!r.ok) {
      const text = await r.text();
      return new Response(
        JSON.stringify({ error: "CoinGecko error", status: r.status, body: text.slice(0, 300) }),
        { status: 502, headers: jsonHeaders() }
      );
    }

    const data = await r.json();
    if (Array.isArray(data)) all.push(...data);
  }

  return new Response(JSON.stringify(all), {
    status: 200,
    headers: {
      ...jsonHeaders(),
      // Let the browser cache briefly; change if you want always-live.
      "cache-control": "public, max-age=20"
    }
  });
}

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function jsonHeaders() {
  return {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*" // harmless, but since it's same-origin it isn't required
  };
}
