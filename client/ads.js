/* Warhex.io ads (Google AdSense). Everything here is OFF until you turn it on:
 *   1. Once AdSense approves the site, create display ad units (Ads > By ad unit) and paste each data-ad-slot below.
 *   2. Set ENABLED to true.
 * Rules this file enforces: only adults who accepted the cookie banner (consent.js), never inside a game portal
 * (Poki / CrazyGames use their own SDK ads), never on localhost. A placeholder with no slot id stays empty and hidden. */
(function () {
    "use strict";

    var ENABLED = false;
    var CLIENT = "ca-pub-6027531833118718";
    var SLOTS = {
        guideTop: "6748037135",   // guide pages: below the hero, before the text
        guideEnd: "6748037135",   // guide pages: after the text, before "Pronto para jogar?"
        gameOver: "6748037135"    // game-over screen (outside the canvas)
    };

    // Empty placeholders stay invisible; a spot only takes space once an ad is actually requested there.
    var style = document.createElement("style");
    style.textContent = ".wx-ad{display:none}.wx-ad.wx-ad-on{display:block;margin:20px auto;max-width:728px;min-height:90px;text-align:center}";
    document.head.appendChild(style);

    function get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

    function allowed() {
        if (!ENABLED) return false;
        var host = location.hostname;
        if (host === "localhost" || host === "127.0.0.1") return false;
        if (window.__WARHEX_DISABLE_EXTERNAL_ADS__ || document.documentElement.classList.contains("portal-mode")) return false;
        return get("warhex_age") === "adult" && get("warhex_consent") === "granted";
    }

    var scriptLoaded = false;
    function loadScript() {
        if (scriptLoaded) return;
        scriptLoaded = true;
        var s = document.createElement("script");
        s.async = true;
        s.crossOrigin = "anonymous";
        s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + CLIENT;
        document.head.appendChild(s);
    }

    function render() {
        if (!allowed()) return;
        var spots = document.querySelectorAll(".wx-ad[data-ad]");
        for (var i = 0; i < spots.length; i++) {
            var spot = spots[i];
            var slot = SLOTS[spot.getAttribute("data-ad")];
            if (!slot || spot.getAttribute("data-wx-done")) continue;
            spot.setAttribute("data-wx-done", "1");
            var ins = document.createElement("ins");
            ins.className = "adsbygoogle";
            ins.style.display = "block";
            ins.setAttribute("data-ad-client", CLIENT);
            ins.setAttribute("data-ad-slot", slot);
            ins.setAttribute("data-ad-format", "auto");
            ins.setAttribute("data-full-width-responsive", "true");
            spot.appendChild(ins);
            spot.classList.add("wx-ad-on");
            loadScript();
            try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* ad blocked or script failed */ }
        }
    }

    // Run now and again when the visitor accepts the cookie banner (consent.js fires this event).
    document.addEventListener("warhex-consent", render);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render);
    else render();
    // The game-over screen is part of the page from the start but only shows after a match; render() is cheap, so retry on it.
    window.warhexRenderAds = render;
})();
