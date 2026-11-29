/* "Analyze this page" — the code inside the bookmark.
   Runs only when you click the bookmark, on the marketplace page you have open (OLX, Allegro Lokalnie,
   Vinted, Facebook Marketplace / groups, Sprzedajemy, Allegro).
   It reads what that page already shows (no requests to the marketplace) and opens your dashboard,
   which encrypts the listings and hands them to your bot. Kept readable on purpose: the dashboard
   turns this exact function into the bookmark. */
function dealBotGrab(DASH, KEY) {
  "use strict";
  const host = location.hostname;
  const SITES = [["olx", /(^|\.)olx\.pl$/], ["al", /(^|\.)allegrolokalnie\.pl$/], ["vt", /(^|\.)vinted\.pl$/],
    ["fb", /(^|\.)facebook\.com$/], ["sp", /(^|\.)sprzedajemy\.pl$/], ["ap", /(^|\.)allegro\.pl$/]];
  const site = (SITES.find(([, re]) => re.test(host)) || [])[0];
  if (!site) { alert("Open a search or a listing on OLX, Allegro Lokalnie, Vinted, Facebook Marketplace, Sprzedajemy or Allegro first, then click the bookmark again."); return; }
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
  const ldProduct = () => { for (const sc of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { const j = JSON.parse(sc.textContent); for (const o of [].concat(j)) if (o && o["@type"] === "Product") return o; } catch (e) {} }
    return null; };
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
  } else if (site === "vt") {                                 // Vinted
    const img = /^https:\/\/[^/]*vinted\.net\//;
    const q = s => document.querySelector('[data-testid="' + s + '"]');
    if (/^\/items\/\d+/.test(location.pathname) && document.querySelector("h1")) {
      const ld = ldProduct();
      items.push({
        url: abs(location.pathname), title: txt(document.querySelector("h1")),
        price: txt(q("total-combined-price")) || txt(q("item-price")), delivery: true,
        condition: txt(q("item-attributes-status")).replace(/^Stan\s*/i, ""), posted: txt(q("item-attributes-upload_date")),
        params: [q("item-attributes-video_game_platform"), q("item-shipping-banner-price")].map(txt).filter(Boolean).join("; ").replace(/\n/g, " "),
        desc: ((ld && ld.description) || "").slice(0, 3800), last_seen: txt(q("seller-last-logged-in")),
        rating: txt(q("user-info-details")).slice(0, 120), photos: pics(document, img, 4),
      });
    } else {
      query = new URLSearchParams(location.search).get("search_text") || "";
      const seen = new Set();
      for (const link of document.querySelectorAll('a[data-testid$="--overlay-link"]')) {
        const id = (link.dataset.testid.match(/product-item-id-(\d+)/) || [])[1];
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const q2 = s => document.querySelector('[data-testid="product-item-id-' + id + '--' + s + '"]');
        const alt = (q2("image--img") || {}).alt || "";
        const box = link.closest("[class*=feed-grid__item], [class*=grid-item]") || link.parentElement.parentElement;
        items.push({
          url: abs(link.getAttribute("href")), title: alt.split(", Marka:")[0] || txt(q2("description-title")),
          price: txt(box && box.querySelector('[data-testid="total-combined-price"]')) || txt(q2("price-text")),
          condition: txt(q2("description-subtitle")), delivery: true, photos: pics(box || document, img, 1).slice(0, 1),
        });
      }
    }
  } else if (site === "fb") {                                 // Facebook Marketplace or a sale group
    const img = /^https:\/\/[^/]*fbcdn\.net\//;
    const plnLine = l => /\d.*\s*zł/i.test(l) || /^darmowe|^za darmo/i.test(l);
    if (/\/marketplace\/item\/\d+/.test(location.pathname)) {
      const main = document.querySelector('[role="main"]') || document.body;
      const all = txt(main), title = txt(main.querySelector("h1")) || txt(document.querySelector("h1"));
      const at = all.indexOf(title);
      items.push({
        url: abs(location.pathname), title, price: lastPrice(all.slice(Math.max(0, at), at + 300).split(/\n/).slice(0, 4).join(" ")),
        desc: all.slice(Math.max(0, at)).slice(0, 3800), delivery: /wysyłk|dostaw/i.test(all.slice(0, 2500)),
        photos: pics(main, img, 4),
      });
    } else if (/\/marketplace\//.test(location.pathname)) {
      query = new URLSearchParams(location.search).get("query") || "";
      const seen = new Set();
      for (const a of document.querySelectorAll('a[href*="/marketplace/item/"]')) {
        const id = (a.getAttribute("href").match(/\/item\/(\d+)/) || [])[1];
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const ls = lines(a).filter(l => !/^(zamieszczone|posted|wyświetlono)/i.test(l));
        const pi = ls.findIndex(plnLine);
        if (pi < 0) continue;                                   // other currencies are not for us
        const rest = ls.slice(pi + 1).filter(l => !plnLine(l));
        items.push({url: "https://www.facebook.com/marketplace/item/" + id + "/", title: rest[0] || "",
          price: ls[pi], location: rest.length > 1 ? rest[rest.length - 1] : "", photos: pics(a, img, 1)});
      }
    } else {                                                    // a group feed: posts with a price in zł
      const seen = new Set();
      for (const art of document.querySelectorAll('[role="article"]')) {
        if (art.parentElement && art.parentElement.closest('[role="article"]')) continue;   // a comment
        const t = txt(art);
        if (!/\d[\d ]*\s*zł/i.test(t)) continue;
        const link = [...art.querySelectorAll("a[href]")].map(x => x.getAttribute("href"))
          .find(h => /\/(posts|permalink)\/|multi_permalinks|story_fbid/.test(h));
        if (!link) continue;
        const url = abs(link).split("?")[0];
        if (seen.has(url)) continue;
        seen.add(url);
        const ls = t.split("\n").map(x => x.trim()).filter(x => x.length > 3 && !/^(lubię to|komentarz|udostępnij|like|comment|share)/i.test(x));
        items.push({url, title: (ls.find(l => /[a-ząćęłńóśźż]{4}/i.test(l) && !plnLine(l) && l.length > 12) || ls[0] || "").slice(0, 140),
          price: lastPrice((t.match(/\d[\d ]*(?:,\d{2})?\s*zł/i) || [""])[0]), desc: t.slice(0, 3000), photos: pics(art, img, 3)});
      }
    }
  } else if (site === "sp") {                                 // Sprzedajemy.pl
    const img = /^https:\/\//;
    const h1 = document.querySelector("h1");
    if (/-nr\d+/.test(location.pathname) && h1) {
      const ld = ldProduct(), all = txt(document.querySelector("main") || document.body);
      items.push({
        url: abs(location.pathname), title: txt(h1),
        price: ld && ld.offers && ld.offers.price ? ld.offers.price + " zł" : lastPrice(all.slice(all.indexOf(txt(h1)), all.indexOf(txt(h1)) + 400)),
        negotiable: /do negocjacji/i.test(all), desc: ((ld && ld.description) || "").slice(0, 3800),
        seller: /firma/i.test(all.slice(0, 3000)) && !/osoba prywatna/i.test(all.slice(0, 3000)) ? "business" : "private",
        photos: ld && ld.image ? [].concat(ld.image).slice(0, 4) : [],
      });
    } else {
      query = new URLSearchParams(location.search).get("inp_text[v]") || "";
      for (const art of document.querySelectorAll("article.element")) {
        const a = [...art.querySelectorAll("a[href]")].find(x => /-nr\d+/.test(x.getAttribute("href")));
        if (!a) continue;
        const ls = lines(art);
        items.push({url: abs(a.getAttribute("href")).split("?")[0], title: txt(art.querySelector("h2, h3")) || ls[0] || "",
          price: lastPrice(ls.filter(l => /zł/.test(l)).join(" ")), negotiable: /do negocjacji/i.test(txt(art)),
          seller: /firma/i.test(txt(art)) ? "business" : "private", location: ls[ls.length - 1] || "",
          posted: ls.find(l => /dzisiaj|wczoraj|\d{1,2}\s+\p{L}{3}/iu.test(l)) || "", photos: pics(art, img, 1)});
      }
    }
  } else if (site === "ap") {                                 // Allegro (main site — mostly shops)
    const img = /^https:\/\/[^/]*allegroimg\.com\//;
    const h1 = document.querySelector("h1");
    if (/^\/oferta\//.test(location.pathname) && h1) {
      const ld = ldProduct(), all = txt(document.querySelector("main") || document.body);
      const off = ld && [].concat(ld.offers || [])[0];
      items.push({
        url: abs(location.pathname), title: txt(h1), price: off && off.price ? off.price + " zł" : lastPrice(all.slice(0, 1500)),
        condition: (all.match(/Stan\s*\n?\s*(Nowy|Używany|Uszkodzony|Po zwrocie)/i) || [])[1] || "", delivery: true,
        desc: ((ld && ld.description) || all.slice(all.search(/Opis/i))).slice(0, 3800),
        seller: /Prywatny sprzedawca/i.test(all) ? "private" : "business", photos: pics(document, img, 4),
      });
    } else {
      query = new URLSearchParams(location.search).get("string") || "";
      for (const art of document.querySelectorAll("article")) {
        const href = [...art.querySelectorAll("a[href]")].map(x => x.getAttribute("href")).find(h => /offerId=|\/oferta\//.test(h));
        if (!href) continue;
        let url;
        try { const u = new URL(href, location.href); const id = u.searchParams.get("offerId"); url = id ? "https://allegro.pl/oferta/" + id : (u.origin + u.pathname); } catch (e) { continue; }
        const ls = lines(art), t = txt(art);
        const priceLine = ls.find(l => /^\d[\d\s]*,\d{2}\s*zł$/.test(l)) || "";
        items.push({url, title: txt(art.querySelector("h2")) || ls[0] || "", price: priceLine,
          condition: (t.match(/Stan\s+(Nowy|Używany|Uszkodzony|Po zwrocie)/i) || [])[1] || "",
          delivery: true, seller: /Prywatny sprzedawca/i.test(t) ? "private" : "business", photos: pics(art, img, 1)});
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
