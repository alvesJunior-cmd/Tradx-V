"use client";
// Fundo decorativo de candlesticks "ao vivo" (branco = alta, cinza = baixa), discreto e sem números:
// é ambiente visual, não dados de mercado. A vela da direita forma-se em tempo real e o gráfico
// desliza devagar. Pausa fora do ecrã / com o separador escondido; estático com "reduzir movimento".
import { useEffect, useRef } from "react";
import { cn } from "./ui";

type Candle = { o: number; h: number; l: number; c: number };

const CANDLE_MS = 3600; // duração de cada vela
const TICK_MS = 140; // frequência dos "ticks" da vela em formação
const BODY = 7; // largura do corpo (px CSS)
const STEP = 12; // distância entre velas (px CSS)

/** Gerador determinístico (mulberry32) para o gráfico ser igual entre renders. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Passeio aleatório com tendências e volatilidade em grupos — parece um mercado real. */
function market(seed: number) {
  const r = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
  let price = 100;
  let vol = 0.18;
  let drift = 0;
  let regimeLeft = 0;
  return () => {
    if (regimeLeft-- <= 0) {
      regimeLeft = 120 + Math.floor(r() * 260);
      drift = (r() - 0.5) * 0.06;
    }
    vol = Math.min(0.42, Math.max(0.08, vol * Math.exp(0.06 * gauss())));
    price += drift + vol * gauss() + (100 - price) * 0.0015; // regressa devagar ao centro
    return price;
  };
}

export function LiveCandles({ className, seed = 7, opacity = 0.2 }: { className?: string; seed?: number; opacity?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const next = market(seed);
    // cor da "tinta" do tema (branco no escuro, preto no claro); atualiza quando o tema muda
    const readInk = () => (getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "255 255 255").split(/\s+/).join(",");
    let ink = readInk();
    const inkA = (a: number) => `rgba(${ink},${a})`;

    let w = 0;
    let h = 0;
    let candles: Candle[] = [];
    const ticksPerCandle = Math.round(CANDLE_MS / TICK_MS);
    const newCandle = (open: number): Candle => ({ o: open, h: open, l: open, c: open });
    const tick = (cd: Candle) => {
      const p = next();
      cd.c = p;
      cd.h = Math.max(cd.h, p);
      cd.l = Math.min(cd.l, p);
    };
    const seedHistory = (n: number) => {
      candles = [];
      let open = next();
      for (let i = 0; i < n; i++) {
        const cd = newCandle(open);
        for (let t = 0; t < ticksPerCandle; t++) tick(cd);
        candles.push(cd);
        open = cd.c;
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const need = Math.ceil(w / STEP) + 3;
      if (candles.length < need) seedHistory(need);
    };
    resize();

    let lo = Math.min(...candles.map((c) => c.l));
    let hi = Math.max(...candles.map((c) => c.h));
    let candleStart = performance.now();
    let lastTick = candleStart;

    const draw = (now: number) => {
      const progress = reduce ? 0 : Math.min(1, (now - candleStart) / CANDLE_MS);
      const offset = progress * STEP; // deslize contínuo para a esquerda
      const visible = candles.slice(-Math.ceil(w / STEP) - 2);
      // escala vertical suavizada (sem saltos quando aparece um novo máximo/mínimo)
      const tLo = Math.min(...visible.map((c) => c.l));
      const tHi = Math.max(...visible.map((c) => c.h));
      lo += (tLo - lo) * 0.06;
      hi += (tHi - hi) * 0.06;
      const pad = (hi - lo) * 0.12 || 1;
      const y = (v: number) => h - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * h;

      ctx.clearRect(0, 0, w, h);
      const right = w - STEP * 1.5;
      const xOf = (i: number) => right - (visible.length - 1 - i) * STEP - offset + STEP;

      // média móvel (EMA 12) fina
      ctx.beginPath();
      let ema = visible[0].c;
      visible.forEach((cd, i) => {
        ema += (cd.c - ema) * (2 / 13);
        const x = xOf(i);
        if (i === 0) ctx.moveTo(x, y(ema));
        else ctx.lineTo(x, y(ema));
      });
      ctx.strokeStyle = inkA(0.45);
      ctx.lineWidth = 1;
      ctx.stroke();

      // velas
      visible.forEach((cd, i) => {
        const x = xOf(i);
        if (x < -STEP || x > w + STEP) return;
        const up = cd.c >= cd.o;
        const live = i === visible.length - 1;
        const col = up ? inkA(0.95) : "rgba(130,130,130,0.9)";
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, y(cd.h));
        ctx.lineTo(Math.round(x) + 0.5, y(cd.l));
        ctx.stroke();
        const top = y(Math.max(cd.o, cd.c));
        const bh = Math.max(1, y(Math.min(cd.o, cd.c)) - top);
        if (live) {
          ctx.shadowColor = inkA(0.8);
          ctx.shadowBlur = 8;
        }
        ctx.fillRect(Math.round(x - BODY / 2), top, BODY, bh);
        ctx.shadowBlur = 0;
      });

      // linha do preço atual (tracejada) e ponto vivo na ponta
      const last = visible[visible.length - 1];
      const py = y(last.c);
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = inkA(0.35);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = inkA(0.95);
      ctx.beginPath();
      ctx.arc(w - 4, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    };

    let raf = 0;
    let running = false;
    let inView = true;
    const loop = (now: number) => {
      if (!running) return;
      // vela em formação recebe novos ticks; ao fim de CANDLE_MS fecha e abre outra
      while (now - lastTick >= TICK_MS) {
        lastTick += TICK_MS;
        tick(candles[candles.length - 1]);
      }
      if (now - candleStart >= CANDLE_MS) {
        candleStart = now;
        candles.push(newCandle(candles[candles.length - 1].c));
        if (candles.length > 400) candles = candles.slice(-200);
      }
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || reduce || document.hidden || !inView) return;
      running = true;
      const now = performance.now();
      candleStart = now;
      lastTick = now;
      raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    draw(performance.now());
    start();

    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      if (inView) start();
      else stop();
    });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    const themeObs = new MutationObserver(() => {
      ink = readInk();
      draw(performance.now());
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      themeObs.disconnect();
    };
  }, [seed]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn("pointer-events-none select-none", className)}
      style={{
        opacity,
        // profundidade: desvanece nas bordas para não competir com o conteúdo
        WebkitMaskImage:
          "linear-gradient(to right, transparent 0%, #000 22%, #000 88%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 22%, #000 70%, transparent 100%)",
        WebkitMaskComposite: "source-in",
        maskImage:
          "linear-gradient(to right, transparent 0%, #000 22%, #000 88%, transparent 100%), linear-gradient(to bottom, transparent 0%, #000 22%, #000 70%, transparent 100%)",
        maskComposite: "intersect",
      }}
    />
  );
}
