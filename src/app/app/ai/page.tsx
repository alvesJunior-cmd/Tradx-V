"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Loader2, Trash2 } from "lucide-react";
import { useApp, useScopedAccounts, useScopedTrades } from "@/lib/store";
import { errorMessage, fetchWithTimeout } from "@/lib/http";
import { buildSnapshot } from "@/lib/ai/context";
import { useAiStatus } from "@/components/ai-insight";
import { creditsFor } from "@/lib/plans";
import { Button, Glass, cn } from "@/components/ui";
import { Markdown } from "@/components/markdown";
import { PageTitle } from "@/components/app-shell";

const SUGGESTIONS = [
  "Porque é que perdi dinheiro esta semana?",
  "Qual é o meu padrão de erro mais caro?",
  "Em que sessão devia parar de operar?",
  "Como subo o meu Vaelor Score?",
  "Estou a fazer trading de vingança?",
  "Que estratégia (SMC, S&D, ICT) funciona melhor para mim?",
  "Explica-me o modelo ICT de Kill Zone",
];

export default function AiPage() {
  const messages = useApp((s) => s.aiMessages);
  const push = useApp((s) => s.pushAiMessage);
  const clear = useApp((s) => s.clearAi);
  const profile = useApp((s) => s.profile);
  const useAiCredit = useApp((s) => s.useAiCredit);
  const plan = useApp((s) => s.plan);
  const journal = useApp((s) => s.journal);
  const toast = useApp((s) => s.toast);
  const trades = useScopedTrades();
  const accounts = useScopedAccounts();
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const credits = creditsFor(profile.tier);
  const aiStatus = useAiStatus();

  // pergunta vinda do Mentor TRADX (/app/ai?q=…): envia uma vez e limpa o URL
  const askedRef = useRef(false);
  useEffect(() => {
    if (askedRef.current) return;
    const q = new URLSearchParams(window.location.search).get("q");
    if (!q) return;
    askedRef.current = true;
    window.history.replaceState(null, "", "/app/ai");
    void send(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // bloco explícito: scrollIntoView pode devolver uma Promise, que o React trataria como cleanup
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streaming]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || streaming !== null) return;
    if (profile.aiCreditsUsed >= credits) {
      toast({ tone: "aviso", title: "Sem créditos de IA este mês", body: "Faz upgrade do plano em Definições." });
      return;
    }
    setInput("");
    push({ role: "user", content: q });
    setStreaming("");
    const history = [...useApp.getState().aiMessages].slice(-20).map((m) => ({ role: m.role, content: m.content }));
    try {
      const res = await fetchWithTimeout("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, snapshot: buildSnapshot({ trades, accounts, plan, journal }) }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Erro na Vaelor AI." }));
        throw new Error(err.error);
      }
      if (res.headers.get("X-AI-Engine") === "claude") useAiCredit(1);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setStreaming(acc);
      }
      push({ role: "assistant", content: acc || "Sem resposta." });
    } catch (e) {
      push({ role: "assistant", content: `⚠️ ${errorMessage(e)}` });
    } finally {
      setStreaming(null);
    }
  };

  return (
    <div className="flex h-[calc(100dvh-9rem)] flex-col lg:h-[calc(100dvh-7rem)]">
      <PageTitle
        title="Vaelor AI"
        subtitle={`Coach de performance com base nos teus dados · ${Math.max(0, credits - profile.aiCreditsUsed)} créditos este mês`}
        action={messages.length > 0 && <Button variant="ghost" size="sm" onClick={clear}><Trash2 size={14} /> Limpar</Button>}
      />
      {aiStatus === false && (
        <p className="mt-3 rounded-xl border border-n-300 bg-n-50 px-3 py-2 text-xs text-n-600">
          <b className="text-n-900">Motor local ativo:</b> responde com os teus números e com a base de conhecimento SMC, Supply & Demand e ICT.
          Para a conversa completa com o Claude, falta configurar a chave da Anthropic (ANTHROPIC_API_KEY) no servidor.
        </p>
      )}
      <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
        {messages.length === 0 && streaming === null && (
          <Glass glow className="mx-auto mt-6 max-w-xl text-center">
            <Bot size={30} className="mx-auto text-n-700" />
            <p className="mt-3 text-sm text-n-800">Pergunta sobre o teu comportamento de trading. A Vaelor AI responde com os teus números e trades concretos — e diz a verdade, mesmo quando o resultado é mau.</p>
            <p className="mt-2 text-xs text-n-500">Não dá sinais nem recomendações de investimento.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-n-800 hover:bg-white/10">{s}</button>
              ))}
            </div>
          </Glass>
        )}
        {messages.map((m) => (
          <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed", m.role === "user" ? "bg-n-800 text-black" : "border border-n-200 bg-n-50 text-n-800")}>
              {m.role === "user" ? m.content : <Markdown text={m.content} />}
            </div>
          </div>
        ))}
        {streaming !== null && (
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl border border-n-200 bg-n-50 px-4 py-3 text-sm leading-relaxed text-n-800">
              {streaming ? <Markdown text={streaming} /> : <Loader2 size={16} className="animate-spin text-n-500" />}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="glass mt-3 flex items-end gap-2 rounded-[20px] p-2"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          placeholder="Pergunta à Vaelor AI…"
          className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-3 py-2.5 text-sm text-n-950 outline-none placeholder:text-n-500"
        />
        <Button type="submit" variant="primary" className="h-10 w-10 rounded-xl p-0" disabled={!input.trim() || streaming !== null} aria-label="Enviar">
          <ArrowUp size={18} />
        </Button>
      </form>
    </div>
  );
}
