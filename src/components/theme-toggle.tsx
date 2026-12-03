"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { Segmented, cn } from "./ui";
import { useTheme, type ThemeChoice } from "@/lib/theme";

/** Botão rápido: alterna entre o tema escuro (preto) e o claro (branco). */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolved, setTheme } = useTheme();
  const next = resolved === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={next === "light" ? "Mudar para o tema claro" : "Mudar para o tema escuro"}
      title={next === "light" ? "Tema claro" : "Tema escuro"}
      className={cn("rounded-lg p-1.5 text-n-500 transition hover:bg-white/10 hover:text-n-950", className)}
    >
      {resolved === "dark" ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

/** Escolha completa (Definições): escuro, claro ou seguir o sistema operativo. */
export function ThemePicker() {
  const { choice, setTheme } = useTheme();
  return (
    <Segmented
      size="md"
      value={choice}
      onChange={(v: ThemeChoice) => setTheme(v)}
      options={[
        { value: "dark", label: <span className="inline-flex items-center gap-1.5"><Moon size={14} /> Escuro</span> },
        { value: "light", label: <span className="inline-flex items-center gap-1.5"><Sun size={14} /> Claro</span> },
        { value: "system", label: <span className="inline-flex items-center gap-1.5"><Monitor size={14} /> Sistema</span> },
      ]}
    />
  );
}
