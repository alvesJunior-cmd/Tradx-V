"use client";
import clsx from "clsx";
import { ChevronDown, X } from "lucide-react";
import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import type { TradeStatus } from "@/lib/types";

export const cn = clsx;

// ───────── Superfícies ─────────

/** Cartão sólido (tabelas, gráficos, formulários — sem vidro, PRD §10). */
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("min-w-0 rounded-2xl border border-n-200 bg-n-50 p-5", className)} {...rest}>
      {children}
    </div>
  );
}

/** Superfície de vidro (Vaelor Score, modais, navegação, gravação por voz). */
export function Glass({ className, children, glow, ...rest }: React.HTMLAttributes<HTMLDivElement> & { glow?: boolean }) {
  return (
    <div className={cn("min-w-0", glow && "silver-glow")}>
      <div className={cn("glass rounded-[24px] p-5", className)} {...rest}>
        {children}
      </div>
    </div>
  );
}

export function CardHeader({ title, subtitle, action, icon }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <span className="text-n-600">{icon}</span>}
        <div className="min-w-0">
          <h3 className="truncate text-sm font-medium text-n-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-n-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

// ───────── Botões e campos ─────────

type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
export function Button({
  variant = "secondary",
  size = "md",
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded-xl font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-n-700 focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:pointer-events-none disabled:opacity-40",
        size === "sm" && "h-8 px-3 text-xs",
        size === "md" && "h-10 px-4 text-sm",
        size === "lg" && "h-12 px-6 text-[15px]",
        variant === "primary" && "btn-silver",
        variant === "secondary" && "border border-n-300 bg-n-100 text-n-900 hover:border-n-400 hover:bg-n-200",
        variant === "ghost" && "text-n-600 hover:bg-n-100 hover:text-n-900",
        variant === "danger" && "border border-n-300 bg-transparent text-loss hover:bg-loss/10",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Label({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-n-600">
      {children}
      {hint && <span className="font-normal text-n-500">{hint}</span>}
    </span>
  );
}

const fieldCls =
  "h-10 w-full rounded-xl border border-n-300 bg-n-50 px-3 text-sm text-n-900 placeholder:text-n-500 outline-none transition focus:border-n-600 focus:ring-2 focus:ring-n-700/20";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldCls, "tnum", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldCls, "h-auto min-h-24 py-2.5 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn("relative", className)}>
      <select className={cn(fieldCls, "appearance-none pr-9")} {...rest}>
        {children}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-n-500" />
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <Label hint={hint}>{label}</Label>
      {children}
    </label>
  );
}

/** Palavras de cada nível (1-5), para o trader perceber o que está a marcar. */
const SCALE_WORDS: Record<string, string[]> = {
  emoção: ["Muito tenso", "Tenso", "Neutro", "Calmo", "Excelente"],
  "estado emocional": ["Muito tenso", "Tenso", "Neutro", "Calmo", "Excelente"],
  foco: ["Disperso", "Distraído", "Normal", "Focado", "Foco total"],
  confiança: ["Nenhuma", "Baixa", "Média", "Boa", "Alta"],
};
/** "4 · Calmo" para um nível de emoção/foco/confiança. */
export const scaleWord = (label: string, v: number) => `${v} · ${(SCALE_WORDS[label.toLowerCase()] ?? [])[v - 1] ?? ""}`.trim();

/**
 * Escala 1-5 (emoção, foco, confiança) como controlo deslizante: trilho com preenchimento,
 * botão que desliza (clicar, arrastar ou setas) e a palavra do nível a mudar com o valor.
 */
export function Scale5({
  value,
  onChange,
  label,
  words,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  /** compatibilidade com a versão em blocos (ignorados: as palavras por nível substituem-nos) */
  low?: string;
  high?: string;
  words?: string[];
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const w = words ?? SCALE_WORDS[label.toLowerCase()] ?? ["Muito baixo", "Baixo", "Médio", "Alto", "Muito alto"];
  const v = Math.min(5, Math.max(1, Math.round(value)));
  const pctPos = ((v - 1) / 4) * 100;

  const fromPointer = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r) return;
    const n = Math.min(5, Math.max(1, Math.round(((clientX - r.left) / r.width) * 4) + 1));
    if (n !== v) onChange(n);
  };

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-xs">
        <span className="font-medium text-n-600">{label}</span>
        {/* a palavra anima a cada mudança: confirmação visual de que o valor mudou */}
        <span key={v} className="animate-scale-pop tnum font-medium text-n-950">
          {v} · {w[v - 1]}
        </span>
      </div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={5}
        aria-valuenow={v}
        aria-valuetext={`${v} — ${w[v - 1]}`}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") (e.preventDefault(), v < 5 && onChange(v + 1));
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") (e.preventDefault(), v > 1 && onChange(v - 1));
          if (e.key === "Home") (e.preventDefault(), onChange(1));
          if (e.key === "End") (e.preventDefault(), onChange(5));
        }}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        className="group relative mx-2.5 h-9 cursor-pointer touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-n-700 focus-visible:ring-offset-4 focus-visible:ring-offset-black"
      >
        {/* trilho */}
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/10" />
        {/* preenchimento: fica mais claro quanto mais alto o nível */}
        <div
          className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full transition-[width,background] duration-300 ease-out"
          style={{ width: `${pctPos}%`, background: `linear-gradient(90deg, #525252, ${["#737373", "#8a8a8a", "#b5b5b5", "#e5e5e5", "#ffffff"][v - 1]})` }}
        />
        {/* marcas dos 5 níveis */}
        {[1, 2, 3, 4, 5].map((n) => (
          <span
            key={n}
            className={cn(
              "absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-300",
              n <= v ? "bg-n-800" : "bg-n-300",
            )}
            style={{ left: `${((n - 1) / 4) * 100}%` }}
          />
        ))}
        {/* botão que desliza */}
        <span
          className="absolute top-1/2 h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-b from-white to-n-700 shadow-[0_0_0_4px_rgba(255,255,255,0.08),0_4px_14px_rgba(0,0,0,0.6)] transition-[left] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)] group-active:scale-110"
          style={{ left: `${pctPos}%` }}
        >
          <span key={v} className="animate-ring-out absolute inset-0 rounded-full border border-white/60" />
        </span>
      </div>
      <div className="relative mx-2.5 h-4 text-[10px] text-n-500">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            tabIndex={-1}
            onClick={() => onChange(n)}
            className={cn("tnum absolute w-5 -translate-x-1/2 text-center transition-colors", n === v ? "font-semibold text-n-950" : "hover:text-n-800")}
            style={{ left: `${((n - 1) / 4) * 100}%` }}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 text-left text-sm text-n-800">
      <span>{label}</span>
      <span className={cn("relative h-6 w-11 shrink-0 rounded-full border transition", checked ? "border-n-700 bg-n-800" : "border-n-300 bg-n-100")}>
        <span className={cn("absolute top-0.5 h-[18px] w-[18px] rounded-full transition-all", checked ? "left-[22px] bg-black" : "left-0.5 bg-n-500")} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = "sm" }: { value: T; options: readonly T[] | { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: "sm" | "md" }) {
  const opts = (options as (T | { value: T; label: ReactNode })[]).map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <div className="inline-flex rounded-xl border border-n-200 bg-n-50 p-0.5">
      {opts.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-[10px] font-medium transition",
            size === "sm" ? "px-2.5 py-1 text-xs" : "px-3.5 py-1.5 text-sm",
            value === o.value ? "bg-n-200 text-n-950" : "text-n-500 hover:text-n-800",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ───────── Dados ─────────

/** Status da operação: só texto colorido, sem borda, fundo nem ícone (PRD §7). */
export function StatusText({ status, className }: { status: TradeStatus; className?: string }) {
  return <span className={cn("text-sm font-medium", status === "Take Profit" ? "text-tp" : "text-loss", className)}>{status}</span>;
}

export function Money({ value, children, className }: { value: number; children: ReactNode; className?: string }) {
  return <span className={cn("tnum", value > 0 ? "text-tp" : value < 0 ? "text-loss" : "text-n-700", className)}>{children}</span>;
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: "tp" | "loss" | "warn" }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-n-500">{label}</p>
      <p className={cn("tnum mt-1.5 text-2xl font-semibold tracking-tight", tone === "tp" && "text-tp", tone === "loss" && "text-loss", tone === "warn" && "text-warn", !tone && "text-n-950")}>
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-n-500">{sub}</p>}
    </Card>
  );
}

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full border border-n-300 px-2 py-0.5 text-[11px] text-n-600", className)}>{children}</span>;
}

export function Progress({ value, tone = "silver", className }: { value: number; tone?: "silver" | "warn" | "loss" | "tp"; className?: string }) {
  const w = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-n-200", className)}>
      <div
        className={cn("h-full rounded-full transition-all", tone === "silver" && "bg-gradient-to-r from-n-600 to-n-900", tone === "warn" && "bg-warn", tone === "loss" && "bg-loss", tone === "tp" && "bg-tp")}
        style={{ width: `${w}%` }}
      />
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-n-300 px-6 py-12 text-center">
      {icon && <div className="mb-3 text-n-500">{icon}</div>}
      <p className="text-sm font-medium text-n-900">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-n-500">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ───────── Modal (vidro) ─────────

export function Modal({ open, onClose, title, children, size = "md", footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; size?: "sm" | "md" | "lg" | "xl"; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cn(
          "glass animate-fade-up relative flex max-h-[92dvh] w-full flex-col rounded-t-[28px] sm:rounded-[28px]",
          size === "sm" && "sm:max-w-md",
          size === "md" && "sm:max-w-xl",
          size === "lg" && "sm:max-w-3xl",
          size === "xl" && "sm:max-w-6xl",
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="text-base font-semibold text-n-950">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-n-600 hover:bg-white/10 hover:text-n-950" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        {/* overflow-x-hidden: brilhos decorativos (silver-glow) não podem criar scroll horizontal */}
        <div className="overflow-y-auto overflow-x-hidden px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-white/10 px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}
