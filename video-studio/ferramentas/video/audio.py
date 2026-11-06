"""Gera a trilha completa de um reel a partir de roteiro.json.

Uso: python ferramentas/video/audio.py <pasta-do-reel>

Lê   <pasta>/roteiro.json
Gera <pasta>/audio/cena-NN.wav  (narração por cena)
     <pasta>/audio/mix.wav      (narração + trilha + efeitos, 48 kHz estéreo)
     <pasta>/timing.json e timing.js (tempos de cena e de cada palavra, para legenda e animação)

Narração: edge-tts (vozes neurais pt-BR). Trilha e efeitos: sintetizados aqui (sem licença de terceiros),
ou "musica": {"arquivo": "musica/faixa.mp3"} para usar uma faixa de banco com licença comercial.
"""
import asyncio
import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
import edge_tts

SR = 48000
rng = np.random.default_rng(7)


# ---------------------------------------------------------------- narração

async def narrar(texto, voz, velocidade, destino_mp3, tentativas=4):
    # o serviço do edge-tts às vezes não devolve áudio: tenta de novo antes de desistir
    for tentativa in range(tentativas):
        try:
            com = edge_tts.Communicate(texto, voz, rate=velocidade, boundary="WordBoundary")
            palavras = []
            with open(destino_mp3, "wb") as f:
                async for parte in com.stream():
                    if parte["type"] == "audio":
                        f.write(parte["data"])
                    elif parte["type"] == "WordBoundary":
                        palavras.append({"t": parte["offset"] / 1e7, "d": parte["duration"] / 1e7, "w": parte["text"]})
            return palavras
        except edge_tts.exceptions.NoAudioReceived:
            if tentativa == tentativas - 1:
                raise
            await asyncio.sleep(2 * (tentativa + 1))


def ler_wav_mono(caminho_mp3, caminho_wav):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(caminho_mp3), "-ac", "1", "-ar", str(SR), str(caminho_wav)], check=True)
    with wave.open(str(caminho_wav)) as w:
        dados = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    return dados


# ---------------------------------------------------------------- efeitos

def env(n, ataque=0.005, queda=None):
    t = np.arange(n) / SR
    a = np.clip(t / max(ataque, 1e-4), 0, 1)
    q = np.exp(-t / queda) if queda else 1
    return a * q


def passa_baixa(x, corte):
    """Filtro de 1 polo com corte variável (corte pode ser array)."""
    corte = np.broadcast_to(np.asarray(corte, dtype=np.float32), x.shape)
    a = (1 - np.exp(-2 * np.pi * corte / SR)).tolist()
    xs = x.tolist()
    y = [0.0] * len(xs)
    acc = 0.0
    for i, v in enumerate(xs):
        acc += a[i] * (v - acc)
        y[i] = acc
    return np.asarray(y, dtype=np.float32)


def som(nome):
    if nome == "pop":
        n = int(SR * 0.09)
        t = np.arange(n) / SR
        f = 900 * np.exp(-t * 30) + 180
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.03) * 0.7
    if nome == "click":
        n = int(SR * 0.03)
        t = np.arange(n) / SR
        return (np.sin(2 * np.pi * 3200 * t) * 0.4 + rng.normal(0, 0.3, n)) * env(n, 0.0005, 0.006) * 0.5
    if nome == "whoosh":
        n = int(SR * 0.55)
        x = rng.normal(0, 1, n).astype(np.float32)
        forma = np.sin(np.linspace(0, np.pi, n)) ** 2
        corte = 300 + 5000 * forma
        return passa_baixa(x, corte) * forma * 0.9
    if nome == "riser":
        n = int(SR * 1.2)
        t = np.arange(n) / SR
        f = 180 * (6 ** (t / t[-1]))
        tom = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.25
        ruido = passa_baixa(rng.normal(0, 1, n).astype(np.float32), 400 + 6000 * t / t[-1]) * 0.6
        return (tom + ruido) * (t / t[-1]) ** 2
    if nome in ("carimbo", "impacto"):
        n = int(SR * 0.6)
        t = np.arange(n) / SR
        grave = np.sin(2 * np.pi * (55 + 90 * np.exp(-t * 25)) * t) * env(n, 0.001, 0.18)
        batida = passa_baixa(rng.normal(0, 1, n).astype(np.float32), 1800) * env(n, 0.0005, 0.03) * 2.2
        return (grave + batida) * (0.8 if nome == "carimbo" else 1.0)
    if nome == "glitch":
        n = int(SR * 0.28)
        x = np.zeros(n, dtype=np.float32)
        i = 0
        while i < n:
            m = int(rng.integers(300, 2400))
            f = float(rng.choice([180, 420, 900, 1600, 3100]))
            t = np.arange(min(m, n - i)) / SR
            x[i:i + m] = np.sign(np.sin(2 * np.pi * f * t)) * rng.uniform(0.1, 0.35)
            i += m + int(rng.integers(0, 900))
        return x
    if nome == "tick":
        n = int(SR * 0.015)
        return rng.normal(0, 0.25, n) * env(n, 0.0003, 0.003)
    raise ValueError(f"som desconhecido: {nome}")


# ---------------------------------------------------------------- trilha

NOTAS = {"A2": 110.0, "C3": 130.81, "D3": 146.83, "E3": 164.81, "F2": 87.31, "G2": 98.0, "A3": 220.0, "C4": 261.63, "E4": 329.63, "F3": 174.61, "G3": 196.0, "B3": 246.94, "D4": 293.66}
ACORDES = {
    "Am": ["A2", "C4", "E4", "A3"],
    "F": ["F2", "A3", "C4", "F3"],
    "C": ["C3", "E4", "G3", "C4"],
    "G": ["G2", "B3", "D4", "G3"],
    "Dm": ["D3", "F3", "A3", "D4"],
}


def trilha(total, bpm, virada):
    """Pad + pulso. Antes da `virada`: tenso e abafado. Depois: aberto, com hi-hat."""
    n = int(total * SR)
    t = np.arange(n) / SR
    bat = 60 / bpm
    compasso = bat * 4
    saida = np.zeros(n, dtype=np.float32)

    seq_a = ["Am", "F", "Am", "Dm"]
    seq_b = ["C", "G", "Am", "F"]
    i = 0
    tc = 0.0
    while tc < total:
        seq = seq_a if tc < virada else seq_b
        acorde = ACORDES[seq[i % 4]]
        a, b = int(tc * SR), min(n, int((tc + compasso) * SR))
        tt = np.arange(b - a) / SR
        bloco = np.zeros(b - a, dtype=np.float32)
        for nota in acorde:
            f = NOTAS[nota]
            for desv in (-0.12, 0.12):
                bloco += np.sin(2 * np.pi * f * (1 + desv / 100) * tt) * 0.06
        fade = np.minimum(1, np.minimum(tt / 0.25, (tt[-1] - tt + 1e-3) / 0.25))
        saida[a:b] += bloco * fade
        tc += compasso
        i += 1

    # brilho do pad abre depois da virada
    corte = np.where(t < virada, 700, 2600).astype(np.float32)
    saida = passa_baixa(saida, corte)

    # pulso grave em toda batida
    for k in np.arange(0, total, bat):
        a = int(k * SR)
        m = min(int(0.25 * SR), n - a)
        tt = np.arange(m) / SR
        saida[a:a + m] += np.sin(2 * np.pi * (48 + 60 * np.exp(-tt * 30)) * tt) * np.exp(-tt * 14) * 0.35
    # hi-hat no contratempo depois da virada
    for k in np.arange(virada + bat / 2, total, bat):
        a = int(k * SR)
        m = min(int(0.04 * SR), n - a)
        ruido = rng.normal(0, 1, m).astype(np.float32)
        ruido = ruido - passa_baixa(ruido, 6000)
        saida[a:a + m] += ruido * env(m, 0.0005, 0.01) * 0.12
    return saida


# ---------------------------------------------------------------- montagem

def main(pasta):
    pasta = Path(pasta)
    roteiro = json.loads((pasta / "roteiro.json").read_text(encoding="utf-8"))
    (pasta / "audio").mkdir(exist_ok=True)
    voz = roteiro.get("voz", "pt-BR-AntonioNeural")
    vel = roteiro.get("velocidade", "+0%")
    folga = roteiro.get("folga", 0.25)
    inicio_fala = roteiro.get("respiro_inicial", 0.15)

    cenas, falas, cursor = [], [], 0.0
    for i, cena in enumerate(roteiro["cenas"], 1):
        mp3 = pasta / "audio" / f"cena-{i:02d}.mp3"
        palavras = asyncio.run(narrar(cena["fala"], voz, vel, mp3))
        voz_wav = ler_wav_mono(mp3, pasta / "audio" / f"cena-{i:02d}.wav")
        mp3.unlink()
        dur = inicio_fala + len(voz_wav) / SR + cena.get("folga", folga)
        dur = max(dur, cena.get("minimo", 0))
        ini = cursor
        cenas.append({
            "id": cena["id"], "inicio": round(ini, 3), "fim": round(ini + dur, 3),
            "palavras": [{"t": round(ini + inicio_fala + p["t"], 3), "d": round(p["d"], 3), "w": p["w"]} for p in palavras],
        })
        falas.append((ini + inicio_fala, voz_wav))
        cursor += dur

    total = cursor + roteiro.get("final", 0.6)
    n = int(total * SR) + SR
    voz_trilha = np.zeros(n, dtype=np.float32)
    for ini, w in falas:
        a = int(ini * SR)
        voz_trilha[a:a + len(w)] += w

    def tempo_de(cena, ref):
        if "em" in ref:
            return cena["inicio"] + ref["em"]
        alvo = ref["na_palavra"].lower()
        for p in cena["palavras"]:
            if alvo in p["w"].lower():
                return p["t"] + ref.get("desloc", 0)
        return cena["inicio"]

    sfx = np.zeros(n, dtype=np.float32)
    for cena_r, cena in zip(roteiro["cenas"], cenas):
        for ref in cena_r.get("sfx", []):
            s = som(ref["som"]) * ref.get("vol", 1.0)
            a = int(tempo_de(cena, ref) * SR)
            sfx[a:a + len(s)] += s[: max(0, n - a)]

    musica = np.zeros(n, dtype=np.float32)
    arquivo = roteiro.get("musica", {}).get("arquivo")
    if arquivo:
        # música de banco (licença comercial): repete até cobrir o vídeo
        caminho = Path(arquivo) if Path(arquivo).is_absolute() else pasta / arquivo
        m = ler_wav_mono(caminho, pasta / "audio" / "musica.wav")
        m = m / max(1e-6, np.abs(m).max()) * 0.6
        m = np.tile(m, int(np.ceil(n / len(m))))[:n]
    else:
        virada_id = roteiro.get("musica", {}).get("virada_na_cena")
        virada = next((c["inicio"] for c in cenas if c["id"] == virada_id), total / 2)
        m = trilha(total, roteiro.get("musica", {}).get("bpm", 100), virada)
    musica[: len(m)] = m

    # ducking: música abaixa quando há voz
    nivel = np.abs(voz_trilha)
    nivel = passa_baixa(np.minimum(nivel * 8, 1), 6)
    musica *= 0.55 - 0.35 * np.clip(nivel * 3, 0, 1)
    fade = np.ones(n, dtype=np.float32)
    k = int(1.2 * SR)
    fade[-k:] = np.linspace(1, 0, k)
    mix = voz_trilha * 1.0 + musica * roteiro.get("musica", {}).get("volume", 1.0) + sfx * 0.55
    mix *= fade
    mix /= max(1e-6, np.abs(mix).max() / 0.95)
    estereo = np.stack([mix, mix], axis=1)
    with wave.open(str(pasta / "audio" / "mix.wav"), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((estereo * 32767).astype(np.int16).tobytes())

    timing = {"total": round(total, 3), "cenas": cenas}
    (pasta / "timing.json").write_text(json.dumps(timing, ensure_ascii=False, indent=1), encoding="utf-8")
    (pasta / "timing.js").write_text("window.TIMING = " + json.dumps(timing, ensure_ascii=False) + ";", encoding="utf-8")
    print(f"ok: {len(cenas)} cenas, {total:.1f}s -> {pasta / 'audio' / 'mix.wav'}")


if __name__ == "__main__":
    main(sys.argv[1])
