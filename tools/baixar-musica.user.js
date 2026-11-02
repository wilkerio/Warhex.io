// ==UserScript==
// @name         Baixar MP3 (Mureka)
// @match        https://www.mureka.ai/*
// @match        https://mureka.ai/*
// @grant        none
// @run-at       document-start
// ==/UserScript==
// Tambem funciona colado no console (F12) com a pagina das musicas aberta.
// Poe um botao "MP3" em cada musica da lista e um "Baixar todas" no canto da tela.
// Clicar = toca a faixa por um instante, pega o arquivo e salva com o nome da musica.
(() => {
  if (window.__baixarMp3) return;
  window.__baixarMp3 = true;

  // Guarda o endereco de qualquer audio que a pagina tocar (inclusive new Audio() fora da tela)
  const lastSrc = { url: null, el: null };
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    const u = this.currentSrc || this.src;
    if (u && !u.startsWith("blob:")) { lastSrc.url = u; lastSrc.el = this; }
    return origPlay.apply(this, args);
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (s) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || "musica";

  async function captureUrl(row) {
    lastSrc.url = null;
    const cover = row.querySelector(".audio-item-cover-op-box");
    if (!cover) throw new Error("capa nao encontrada");
    cover.click();
    for (let i = 0; i < 40 && !lastSrc.url; i++) {
      await sleep(150);
      const el = [...document.querySelectorAll("audio")].find((a) => (a.currentSrc || a.src) && !(a.currentSrc || a.src).startsWith("blob:"));
      if (el) lastSrc.url = el.currentSrc || el.src;
    }
    const url = lastSrc.url;
    try { lastSrc.el?.pause(); } catch (e) {}
    try { document.querySelectorAll("audio").forEach((a) => a.pause()); } catch (e) {}
    if (!url) throw new Error("nao achei o audio (de play manualmente e tente de novo)");
    return url;
  }

  async function saveRow(row, btn, index) {
    const title = row.querySelector(".audio-item-title")?.textContent || "musica";
    const time = (row.querySelector(".audio-item-decription-time")?.textContent || "").replace(":", "m");
    const old = btn.textContent;
    btn.textContent = "...";
    try {
      const url = await captureUrl(row);
      const ext = (url.split("?")[0].match(/\.(mp3|m4a|wav|ogg)$/i) || [, "mp3"])[1].toLowerCase();
      const fileName = `${clean(title)} ${time}${index != null ? ` ${index}` : ""}.${ext}`.replace(/\s+\./, ".");
      try {
        const blob = await (await fetch(url)).blob();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      } catch (e) {
        window.open(url, "_blank"); // sem CORS: abre o arquivo; salve com Ctrl+S
      }
      btn.textContent = "ok";
    } catch (e) {
      console.warn("[baixar-mp3]", e.message);
      btn.textContent = "erro";
    }
    setTimeout(() => (btn.textContent = old), 2500);
  }

  const BTN_CSS = "margin-left:8px;padding:3px 9px;border:0;border-radius:6px;background:#48e1eb;color:#000;font:600 11px sans-serif;cursor:pointer";

  function decorate() {
    document.querySelectorAll(".song-audio-item").forEach((row) => {
      if (row.querySelector(".baixar-mp3-row")) return;
      const holder = row.querySelector(".audio-item-title-version");
      if (!holder) return;
      const b = document.createElement("button");
      b.className = "baixar-mp3-row";
      b.textContent = "⬇ MP3";
      b.style.cssText = BTN_CSS;
      b.onclick = (ev) => { ev.stopPropagation(); saveRow(row, b); };
      holder.appendChild(b);
    });
  }

  function addAllButton() {
    if (document.getElementById("baixar-mp3-all")) return;
    const b = document.createElement("button");
    b.id = "baixar-mp3-all";
    b.textContent = "⬇ Baixar todas (MP3)";
    b.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:999999;padding:10px 16px;border:0;border-radius:10px;background:#48e1eb;color:#000;font:600 14px sans-serif;cursor:pointer;box-shadow:0 4px 16px #0008";
    b.onclick = async () => {
      const rows = [...document.querySelectorAll(".song-audio-item")];
      if (!rows.length) return alert("Nenhuma musica na tela.");
      for (let i = 0; i < rows.length; i++) {
        const rb = rows[i].querySelector(".baixar-mp3-row") || b;
        b.textContent = `Baixando ${i + 1}/${rows.length}...`;
        await saveRow(rows[i], rb, i + 1);
        await sleep(800);
      }
      b.textContent = "⬇ Baixar todas (MP3)";
    };
    document.body.appendChild(b);
  }

  const start = () => {
    addAllButton();
    decorate();
    new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
