/* "Analyze this page" — the code inside the bookmark.
   Runs only when you click the bookmark, on the OLX or Allegro Lokalnie page you have open.
   It reads what that page already shows (no requests to the marketplace) and opens your dashboard,
   which encrypts the listings and hands them to your bot. Kept readable on purpose: the dashboard
   turns this exact function into the bookmark. */
function dealBotGrab(DASH, KEY) {
  "use strict";
  const host = location.hostname;
  const SITES = [["olx", /(^|\.)olx\.pl$/], ["al", /(^|\.)allegrolokalnie\.pl$/]];
  const site = (SITES.find(([, re]) => re.test(host)) || [])[0];
  if (!site) { alert("Open a search or a listing on OLX or Allegro Lokalnie first, then click the bookmark again."); return; }
  const txt = el => (el && el.innerText || "").replace(/ /g, " ").trim();
  const lines = el => txt(el).split("\n").map(s => s.trim()).filter(Boolean);
  const abs = u => { try { return new URL(u, location.href).href.split("#")[0]; } catch (e) { return ""; } };
  const pics = (root, re, n) => [...root.querySelectorAll("img")].map(i => i.currentSrc || i.src || "")
    .filter(s => re.test(s)).map(s => s.replace(/\/s\d+x\d+\//, "/s720x720/"))   // Allegro thumbnails → bigger
    .filter((s, i, a) => a.indexOf(s) === i).slice(0, n);
  const COND = /^(używane|nowe|uszkodzone)$/i;
  // the price actually asked = the last "… zł" in the block (a crossed-out old price comes first)
  const lastPrice = t => { const all = [...t.matchAll(/(\d[\d ]*)\s*(?:,\s*(\d{2}))?\s*zł/g)]; const m = all[all.length - 1];
    return m ? m[1].replace(/\s/g, "") + (m[2] ? "," + m[2] : "") + " zł" : ""; };
  let items = [], query = "";

  if (site === "olx") {
    const tid = (s, r) => (r || document).querySelector('[data-testid="' + s + '"]');
    const img = /^https:\/\/[^/]*olxcdn\.com\//;
    if (tid("offer_title")) {                                   // a single listing
      const id = (txt(tid("ad-footer-bar-section")).match(/ID:\s*(\d{5,})/) || document.body.innerText.match(/ID:\s*(\d{5,})/) || [])[1];
      const prices = txt(tid("prices-wrapper")) || txt(tid("ad-price-container"));
      const params = txt(tid("ad-parameters-container"));
      const loc = lines(tid("map-aside-section")).filter(l => !/^lokalizacja$/i.test(l));
      items.push({
        id, url: abs(location.pathname), title: txt(tid("offer_title")),
        price: txt(tid("ad-price-container")) || prices, negotiable: /do negocjacji/i.test(prices),
        condition: (params.match(/Stan:\s*([^\n]+)/i) || [])[1] || "", params: params.replace(/\n+/g, "; "),
        delivery: /Pakietem Ochronnym/i.test(prices) || !!tid("ad-price-with-delivery-container"),
        desc: txt(tid("ad_description")).replace(/^Opis\s*/i, ""),
        location: loc[0] || "", region: loc[1] || "", posted: txt(tid("ad-posted-at")),
        seller: /firma|biznes/i.test(txt(tid("trader-title"))) ? "business" : "private",
        seller_since: txt(tid("member-since")), rating: txt(tid("user-score-widget")) || txt(tid("score-widget-empty")),
        last_seen: txt(tid("lastSeenBox")),
        photos: pics(tid("image-galery-container") || document, img, 4),
      });
    } else {                                                  // search results
      const inp = tid("search-input");
      query = (inp && inp.value) || decodeURIComponent((location.pathname.match(/\/q-([^/]+)/) || [])[1] || "").replace(/-/g, " ");
      for (const c of document.querySelectorAll('[data-cy="l-card"]')) {
        const a = c.querySelector("a[href]");
        if (!a || !/^\d+$/.test(c.id || "")) continue;
        const ls = lines(c), ld = txt(tid("location-date", c));
        items.push({
          id: c.id, url: abs(a.getAttribute("href")),
          title: txt(tid("card-title-link", c)) || txt(c.querySelector("h4,h6")) || ls[0] || "",
          price: txt(tid("ad-price", c)), negotiable: /do negocjacji/i.test(txt(tid("ad-price", c))),
          condition: ls.find(l => COND.test(l)) || "",
          delivery: !!tid("btr-label-text", c) || !!tid("card-delivery-badge", c),
          location: ld.split(" - ")[0] || "", posted: ld.split(" - ").slice(1).join(" - "),
          promoted: /wyróżnione/i.test(txt(c)), photos: pics(c, img, 1),
        });
      }
    }
  } else if (site === "al") {
    const img = /^https:\/\/[^/]*allegroimg\.com\//;
    const h1 = document.querySelector("h1");
    if (/^\/oferta\//.test(location.pathname) && h1) {           // a single listing
      const main = document.querySelector("main") || document.body;
      const all = txt(main), title = txt(h1);
      let afterTitle = all.slice(Math.max(0, all.indexOf(title)), all.indexOf(title) + 900);
      const cut = afterTitle.search(/SPRZEDAJĄCY|Dostawa/i);
      if (cut > 0) afterTitle = afterTitle.slice(0, cut);
      const di = all.search(/O przedmiocie/i);
      const head = all.slice(0, di > 0 ? di : 1500);
      items.push({
        url: abs(location.pathname), title,
        price: lastPrice(afterTitle),
        negotiable: /do negocjacji/i.test(afterTitle), auction: /licytacj/i.test(afterTitle),
        condition: (head.match(/Stan:\s*([^\n]+)/i) || [])[1] || "",
        params: (head.match(/^[A-ZŁŚŻŹĆŃÓ][^:\n]{1,30}:\s*[^\n]+$/gm) || []).filter(l => !/sprzedający|cena dostawy/i.test(l)).slice(0, 12).join("; "),
        delivery: /Cena dostawy/i.test(head),
        desc: di > 0 ? all.slice(di).replace(/^O przedmiocie\s*/i, "").split(/\n(?:Zwroty|Mogą Cię zainteresować|NAPISZ NA CZACIE)\n/)[0].slice(0, 3800) : "",
        location: (document.title.split("|")[1] || "").trim(),
        seller: /SPRZEDAJĄCY:\s*FIRMA/i.test(head) ? "business" : "private",
        photos: pics(main, img, 4),
      });
    } else {                                                  // search results
      query = decodeURIComponent((location.pathname.match(/\/oferty\/q\/([^/?]+)/) || [])[1] || "");
      const seen = new Set();
      for (const c of document.querySelectorAll("article")) {
        const a = c.querySelector('a[href*="/oferta/"]');
        if (!a) continue;
        const url = abs(a.getAttribute("href")).split("?")[0];
        if (seen.has(url)) continue;
        seen.add(url);
        const ls = lines(c).filter(l => !/^(promowane|obserwuj)$/i.test(l));
        const t = txt(c);
        items.push({
          url, title: txt(c.querySelector("h2,h3")) || txt(a) || ls[0] || "",
          price: lastPrice(t),
          negotiable: /do negocjacji/i.test(t), auction: /licytacj/i.test(t),
          condition: (t.match(/Stan:\s*([^\n]+)/i) || [])[1] || "",
          params: ls.filter(l => /^[^:]{2,30}:\s/.test(l) && !/sprzedający/i.test(l)).slice(0, 6).join("; "),
          seller: /SPRZEDAJĄCY:\s*FIRMA/i.test(t) ? "business" : "private",
          location: ls[ls.length - 1] || "", photos: pics(c, img, 1),
        });
      }
    }
  }
  items = items.filter(i => i.url && i.title).slice(0, 80);
  if (!items.length) { alert("No listings found on this page. Open a search result list or a single listing and try again."); return; }
  const payload = {v: 1, k: KEY, site, query, page_url: location.href.split("#")[0].slice(0, 300), items};
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const w = window.open(DASH + "#import=" + b64, "dealbot");
  if (!w) location.href = DASH + "#import=" + b64;
}
