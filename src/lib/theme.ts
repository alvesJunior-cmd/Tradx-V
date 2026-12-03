"use client";
// Tema escuro (preto, padrão da marca) / claro (branco) / sistema. Aplicado como data-theme no <html>.
import { useSyncExternalStore } from "react";

import { THEME_KEY } from "./theme-boot";

export type ThemeChoice = "dark" | "light" | "system";
const EVENT = "tradx-theme-change";

const resolve = (c: ThemeChoice): "dark" | "light" =>
  c === "system" ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : c;

export function getThemeChoice(): ThemeChoice {
  if (typeof window === "undefined") return "dark";
  const v = localStorage.getItem(THEME_KEY);
  return v === "light" || v === "system" ? v : "dark";
}

function apply(c: ThemeChoice) {
  const t = resolve(c);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "light" ? "#f2f2f2" : "#000000");
}

export function setThemeChoice(c: ThemeChoice) {
  localStorage.setItem(THEME_KEY, c);
  apply(c);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  const onSystem = () => {
    if (getThemeChoice() === "system") apply("system");
    cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb); // outro separador mudou o tema
  mq.addEventListener("change", onSystem);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
    mq.removeEventListener("change", onSystem);
  };
}

/** Escolha atual e tema efetivo ("system" resolve para claro/escuro). */
export function useTheme() {
  const choice = useSyncExternalStore(subscribe, getThemeChoice, () => "dark" as ThemeChoice);
  const resolved = useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
    () => "dark" as const,
  );
  return { choice, resolved, setTheme: setThemeChoice };
}
