"use client";
import clsx from "clsx";
import { ChevronDown, X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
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

/** Escala 1-5 (emoção, foco, confiança). */
export function Scale5({ value, onChange, label, low = "Mau", high = "Excelente" }: { value: number; onChange: (n: number) => void; label: string; low?: string; high?: string }) {
  return (
    <div>
      <Label hint={low || high ? `${low} → ${high}` : undefined}>{label}</Label>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={cn(
              "tnum h-10 rounded-lg border text-sm font-medium transition",
              value === n ? "border-n-700 bg-n-800 text-black" : "border-n-300 bg-n-50 text-n-600 hover:border-n-500",
            )}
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
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-white/10 px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}
