"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useApp } from "@/lib/store";
import { cn } from "./ui";
import { NAV } from "./nav";
import { setThemeChoice } from "@/lib/theme";

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

/** Command palette (Ctrl/⌘ + K). */
export function CommandPalette() {
  const open = useApp((s) => s.paletteOpen);
  const setOpen = useApp((s) => s.setPaletteOpen);
  const setVoiceOpen = useApp((s) => s.setVoiceOpen);
  const openTradeForm = useApp((s) => s.openTradeForm);
  const trades = useApp((s) => s.trades);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useApp.getState().paletteOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      setQ("");
      setI(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const cmds: Cmd[] = useMemo(() => {
    const go = (href: string) => () => router.push(href);
    const base: Cmd[] = [
      { id: "voz", label: "Gravar nota de voz", hint: "Diário", run: () => setVoiceOpen(true) },
      { id: "trade", label: "Registar trade manual", hint: "Diário", run: () => openTradeForm(null) },
      { id: "csv", label: "Importar trades (CSV, HTML ou PDF)", hint: "Importação", run: go("/app/importar") },
      ...NAV.map((n) => ({ id: n.href, label: `Ir para ${n.label}`, hint: "Navegação", run: go(n.href) })),
      { id: "def", label: "Plano e subscrição", hint: "Definições", run: go("/app/definicoes") },
      { id: "tema-claro", label: "Tema claro (branco)", hint: "Aparência", run: () => setThemeChoice("light") },
      { id: "tema-escuro", label: "Tema escuro (preto)", hint: "Aparência", run: () => setThemeChoice("dark") },
    ];
    const symbols = [...new Set(trades.map((t) => t.symbol))].map((s) => ({
      id: "s" + s,
      label: `Análises de ${s}`,
      hint: "Ativo",
      run: go(`/app/analises?ativo=${s}`),
    }));
    const all = [...base, ...symbols];
    const n = q.trim().toLowerCase();
    return n ? all.filter((c) => (c.label + " " + c.hint).toLowerCase().includes(n)) : all;
  }, [q, router, setVoiceOpen, openTradeForm, trades]);

  if (!open) return null;
  const exec = (c?: Cmd) => {
    if (!c) return;
    setOpen(false);
    c.run();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Comandos">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="glass animate-fade-up relative w-full max-w-lg overflow-hidden rounded-[24px] p-0">
        <div className="flex items-center gap-3 border-b border-white/10 px-4">
          <Search size={16} className="text-n-500" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setI(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(cmds.length - 1, x + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              if (e.key === "Enter") exec(cmds[i]);
              if (e.key === "Escape") setOpen(false);
            }}
            placeholder="Procurar ação, página ou ativo…"
            className="h-12 flex-1 bg-transparent text-sm text-n-950 outline-none placeholder:text-n-500"
          />
          <kbd className="rounded border border-white/15 px-1.5 text-[10px] text-n-500">ESC</kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-1.5">
          {cmds.map((c, idx) => (
            <li key={c.id}>
              <button
                onMouseEnter={() => setI(idx)}
                onClick={() => exec(c)}
                className={cn("flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm", idx === i ? "bg-white/10 text-n-950" : "text-n-700")}
              >
                {c.label}
                {c.hint && <span className="text-xs text-n-500">{c.hint}</span>}
              </button>
            </li>
          ))}
          {!cmds.length && <li className="px-3 py-6 text-center text-sm text-n-500">Nada encontrado.</li>}
        </ul>
      </div>
    </div>
  );
}
