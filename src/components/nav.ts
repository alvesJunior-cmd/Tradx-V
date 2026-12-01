import { BarChart3, BookOpen, Bot, CalendarDays, ClipboardCheck, GraduationCap, Images, LayoutDashboard, Wallet, type LucideIcon } from "lucide-react";

// Módulos da barra lateral (PRD §5) + galeria de screenshots.
export const NAV: { href: string; label: string; short: string; icon: LucideIcon }[] = [
  { href: "/app", label: "Dashboard", short: "Início", icon: LayoutDashboard },
  { href: "/app/diario", label: "Diário", short: "Diário", icon: BookOpen },
  { href: "/app/galeria", label: "Galeria", short: "Galeria", icon: Images },
  { href: "/app/analises", label: "Análises", short: "Análises", icon: BarChart3 },
  { href: "/app/mentor", label: "Mentor TRADX", short: "Mentor", icon: GraduationCap },
  { href: "/app/calendario", label: "Calendário", short: "Calendário", icon: CalendarDays },
  { href: "/app/plano", label: "Plano e checklists", short: "Plano", icon: ClipboardCheck },
  { href: "/app/contas", label: "Contas e prop rules", short: "Contas", icon: Wallet },
  { href: "/app/ai", label: "Vaelor AI", short: "IA", icon: Bot },
];
