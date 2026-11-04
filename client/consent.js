/* Warhex.io age gate + cookie consent (LGPD / ECA Digital).
 * - Asks the age bracket once. Under 13: game is blocked. 13-17: analytics and ads stay off, no banner.
 * - 18+: Google Analytics loads only after the visitor accepts; reject is as easy as accept.
 * - Skipped on localhost and inside CrazyGames (which has its own flow).
 * Choices live in localStorage (warhex_age, warhex_consent). */
(function () {
    "use strict";
    var GA_ID = "G-LSJ1RTH753";
    var host = location.hostname;
    var isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || /\.(localhost|test)$/.test(host);
    // ?agegate=1 forces the flow on localhost (and asks the age again) so it can be tested.
    var forced = /[?&]agegate=1/.test(location.search);
    if (forced) { try { localStorage.removeItem("warhex_age"); localStorage.removeItem("warhex_consent"); } catch (e) { /* storage blocked */ } }
    if ((isLocal && !forced) || window.__WARHEX_CRAZYGAMES_ENV__ || window.__WARHEX_POKI_ENV__ || window.__WARHEX_GD_ENV__) return;

    var lang = (localStorage.getItem("warhex_language") || navigator.language || "en").slice(0, 2).toLowerCase();
    if (lang !== "pt" && lang !== "es") lang = "en";
    var T = {
        pt: {
            ageTitle: "Quantos anos você tem?",
            ageText: "Precisamos saber para proteger menores. Sua resposta fica só neste navegador.",
            u13: "Menos de 13", teen: "13 a 17", adult: "18 ou mais",
            blockedTitle: "Warhex.io não é para menores de 13 anos",
            blockedText: "Peça a um responsável. Quando você tiver 13 anos, será bem-vindo(a).",
            teenNote: "Menores de 18: análises e anúncios ficam desligados. Jogue com o conhecimento de um responsável.",
            cookieTitle: "Cookies e privacidade",
            cookieText: "Usamos cookies essenciais para o jogo funcionar. Com o seu aceite, também usamos o Google Analytics para medir o uso do site. Você pode mudar isso quando quiser.",
            accept: "Aceitar", reject: "Recusar", policy: "Política de privacidade", ok: "Entendi"
        },
        en: {
            ageTitle: "How old are you?",
            ageText: "We ask to protect minors. Your answer stays in this browser only.",
            u13: "Under 13", teen: "13 to 17", adult: "18 or older",
            blockedTitle: "Warhex.io is not for children under 13",
            blockedText: "Ask a parent or guardian. When you turn 13 you are welcome.",
            teenNote: "Under 18: analytics and ads stay off. Play with a parent or guardian's knowledge.",
            cookieTitle: "Cookies and privacy",
            cookieText: "We use essential cookies so the game works. With your consent we also use Google Analytics to measure site usage. You can change this any time.",
            accept: "Accept", reject: "Reject", policy: "Privacy policy", ok: "Got it"
        },
        es: {
            ageTitle: "¿Cuántos años tienes?",
            ageText: "Lo preguntamos para proteger a los menores. Tu respuesta queda solo en este navegador.",
            u13: "Menos de 13", teen: "13 a 17", adult: "18 o más",
            blockedTitle: "Warhex.io no es para menores de 13 años",
            blockedText: "Pide ayuda a un responsable. Cuando cumplas 13 serás bienvenido(a).",
            teenNote: "Menores de 18: el análisis y los anuncios quedan desactivados. Juega con conocimiento de un responsable.",
            cookieTitle: "Cookies y privacidad",
            cookieText: "Usamos cookies esenciales para que el juego funcione. Con tu consentimiento también usamos Google Analytics para medir el uso del sitio. Puedes cambiarlo cuando quieras.",
            accept: "Aceptar", reject: "Rechazar", policy: "Política de privacidad", ok: "Entendido"
        }
    }[lang];

    function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }

    var css = document.createElement("style");
    css.textContent =
        "#wx-consent-layer{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(7,3,18,.82);backdrop-filter:blur(6px);font-family:'Ubuntu',Arial,sans-serif;color:#f1ecff}" +
        "#wx-consent-layer .wx-card{width:min(92vw,440px);padding:24px;border-radius:18px;background:rgba(22,10,52,.96);border:1px solid rgba(143,107,255,.55);box-shadow:0 0 40px rgba(143,107,255,.35)}" +
        "#wx-consent-layer h2{margin:0 0 8px;font-size:20px;font-weight:900}#wx-consent-layer p{margin:0 0 16px;font-size:14px;line-height:1.5;color:#d8ccff}" +
        "#wx-consent-layer .wx-row{display:flex;gap:10px;flex-wrap:wrap}#wx-consent-layer button{flex:1;min-width:110px;padding:11px 14px;border-radius:12px;border:1px solid rgba(143,107,255,.6);background:rgba(143,107,255,.18);color:#fff;font:800 14px 'Ubuntu',Arial,sans-serif;cursor:pointer}" +
        "#wx-consent-layer button:hover,#wx-consent-layer button:focus-visible{background:linear-gradient(90deg,#8f6bff,#60eaff);color:#0d0620;outline:none}" +
        "#wx-consent-layer a{color:#60eaff}" +
        "#wx-cookie-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147482999;width:min(94vw,640px);padding:16px 18px;border-radius:16px;background:rgba(22,10,52,.97);border:1px solid rgba(143,107,255,.55);box-shadow:0 0 30px rgba(143,107,255,.3);font-family:'Ubuntu',Arial,sans-serif;color:#f1ecff}" +
        "#wx-cookie-bar h2{margin:0 0 6px;font-size:16px;font-weight:900}#wx-cookie-bar p{margin:0 0 12px;font-size:13px;line-height:1.5;color:#d8ccff}#wx-cookie-bar a{color:#60eaff}" +
        "#wx-cookie-bar .wx-row{display:flex;gap:10px}#wx-cookie-bar button{flex:1;padding:10px 12px;border-radius:12px;border:1px solid rgba(143,107,255,.6);background:rgba(143,107,255,.18);color:#fff;font:800 13px 'Ubuntu',Arial,sans-serif;cursor:pointer}" +
        "#wx-cookie-bar button:hover,#wx-cookie-bar button:focus-visible{background:linear-gradient(90deg,#8f6bff,#60eaff);color:#0d0620;outline:none}";
    document.head.appendChild(css);

    function loadAnalytics() {
        // Tell ads.js (and anything else) that an adult accepted; fired on every page load with consent too.
        try { document.dispatchEvent(new Event("warhex-consent")); } catch (e) { /* old browser */ }
        if (window.__wxGaLoaded) return;
        window.__wxGaLoaded = true;
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        var s = document.createElement("script");
        s.async = true;
        s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
        document.head.appendChild(s);
        window.gtag("js", new Date());
        window.gtag("config", GA_ID, { anonymize_ip: true });
    }

    function remove(id) { var el = document.getElementById(id); if (el) el.remove(); }

    function layer(html) {
        remove("wx-consent-layer");
        var d = document.createElement("div");
        d.id = "wx-consent-layer";
        d.setAttribute("role", "dialog");
        d.setAttribute("aria-modal", "true");
        d.innerHTML = '<div class="wx-card">' + html + "</div>";
        document.body.appendChild(d);
        return d;
    }

    function blocked() {
        layer("<h2>" + T.blockedTitle + "</h2><p>" + T.blockedText + "</p>");
        window.__WARHEX_BLOCKED__ = true;
    }

    function cookieBar() {
        remove("wx-cookie-bar");
        var d = document.createElement("div");
        d.id = "wx-cookie-bar";
        d.setAttribute("role", "dialog");
        d.setAttribute("aria-label", T.cookieTitle);
        d.innerHTML = "<h2>" + T.cookieTitle + "</h2><p>" + T.cookieText + ' <a href="/privacy/#' + lang + '">' + T.policy + '</a></p>' +
            '<div class="wx-row"><button type="button" data-v="denied">' + T.reject + '</button><button type="button" data-v="granted">' + T.accept + "</button></div>";
        d.addEventListener("click", function (e) {
            var v = e.target && e.target.getAttribute && e.target.getAttribute("data-v");
            if (!v) return;
            set("warhex_consent", v);
            remove("wx-cookie-bar");
            if (v === "granted") loadAnalytics();
        });
        document.body.appendChild(d);
    }

    function teenNotice() {
        var d = layer("<h2>" + T.ageTitle.replace("?", "") + "</h2><p>" + T.teenNote + ' <a href="/privacy/#' + lang + '">' + T.policy + '</a></p><div class="wx-row"><button type="button" id="wx-ok">' + T.ok + "</button></div>");
        d.querySelector("#wx-ok").addEventListener("click", function () { remove("wx-consent-layer"); });
    }

    function askAge() {
        var d = layer("<h2>" + T.ageTitle + "</h2><p>" + T.ageText + '</p><div class="wx-row"><button type="button" data-a="u13">' + T.u13 + '</button><button type="button" data-a="teen">' + T.teen + '</button><button type="button" data-a="adult">' + T.adult + "</button></div>");
        d.addEventListener("click", function (e) {
            var a = e.target && e.target.getAttribute && e.target.getAttribute("data-a");
            if (!a) return;
            set("warhex_age", a);
            apply(a, true);
        });
    }

    function apply(age, justAnswered) {
        if (age === "u13") { blocked(); return; }
        if (age === "teen") {
            set("warhex_consent", "denied"); // never track minors
            remove("wx-consent-layer");
            if (justAnswered) teenNotice();
            return;
        }
        remove("wx-consent-layer");
        var c = get("warhex_consent");
        if (c === "granted") loadAnalytics();
        else if (c !== "denied") cookieBar();
    }

    // Lets the privacy page reopen the choice.
    window.warhexCookieSettings = function () {
        var age = get("warhex_age");
        if (age === "adult") cookieBar();
        else if (age === "teen") teenNotice();
        else askAge();
    };

    function start() {
        var age = get("warhex_age");
        if (age === "u13" || age === "teen" || age === "adult") apply(age, false);
        else askAge();
    }
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
