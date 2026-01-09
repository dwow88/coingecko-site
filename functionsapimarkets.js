/**
 * Cloudflare Pages Function: GET /api/markets
 *
 * Query params:
 *  - pages (1..25) default 6
 *  - order: volume_desc | market_cap_desc | market_cap_asc (default volume_desc)
 *  - vs_currency (default usd)
 */
export async function onRequestGet({ request }) {
  try {
    const reqUrl = new URL(request.url);

    const pages = clampInt(reqUrl.searchParams.get("pages"), 1, 25, 6);
    const order = (reqUrl.searchParams.get("order") || "volume_desc").toLowerCase();
    const vs = (reqUrl.searchParams.get("vs_currency") || "usd").toLowerCase();

    const allowedOrders = new Set(["volume_desc", "market_cap_desc", "market_cap_asc"]);
    const safeOrder = allowedOrders.has(order) ? order : "volume_desc";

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
          "user-agent": "cf-pages-coingecko-proxy"
        },
        cf: {
          cacheEverything: true,
          cacheTtl: 30
        }
      });

      if (!r.ok) {
        const text = await r.text();
        return json(
          { error: "CoinGecko error", status: r.status, body: text.slice(0, 300) },
          502
        );
      }

      const data = await r.json();
      if (Array.isArray(data)) all.push(...data);
    }

    return json(all, 200, {
      "cache-control": "public, max-age=20"
    });
  } catch (err) {
    return json({ error: "Proxy exception", message: String(err) }, 500);
  }
}

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function json(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...extraHeaders
    }
  });
}
