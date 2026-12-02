// Módulo neutro (sem "use client"): o layout do servidor importa este texto tal e qual.
export const THEME_KEY = "tradx-theme";

/** Corre no <head> antes da primeira pintura: aplica o tema guardado (padrão: escuro). */
export const THEME_BOOT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}")||"dark";var t=c==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):c;document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="light"?"#f2f2f2":"#000000");}catch(e){document.documentElement.dataset.theme="dark";}})();`;
