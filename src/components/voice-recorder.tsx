"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Sparkles, Square, Check } from "lucide-react";
import { Button, Field, Input, Modal, Scale5, Select, Textarea, Toggle, cn } from "./ui";
import { useApp } from "@/lib/store";
import { errorMessage, fetchWithTimeout } from "@/lib/http";
import { cloud } from "@/lib/repo";
import { dateTime, money, uid } from "@/lib/format";
import { statusOf } from "@/lib/metrics";
import type { Extraction } from "@/lib/ai/local";

// Tipos mínimos da Web Speech API (não estão no lib.dom em todos os browsers)
type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type Step = "gravar" | "rever" | "confirmar";

/** Diário por voz: grava, transcreve (pt-PT), a IA extrai e o trader confirma antes de guardar. */
export function VoiceRecorder() {
  const open = useApp((s) => s.voiceOpen);
  const setOpen = useApp((s) => s.setVoiceOpen);
  const trades = useApp((s) => s.trades);
  const journal = useApp((s) => s.journal);
  const accounts = useApp((s) => s.accounts);
  const mode = useApp((s) => s.mode);
  const upsertJournal = useApp((s) => s.upsertJournal);
  const updateTrade = useApp((s) => s.updateTrade);
  const useAiCredit = useApp((s) => s.useAiCredit);
  const toast = useApp((s) => s.toast);

  const [step, setStep] = useState<Step>("gravar");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [supported, setSupported] = useState(true);
  const [busy, setBusy] = useState(false);
  const [engine, setEngine] = useState<string>("");
  const [ex, setEx] = useState<Extraction | null>(null);
  const [tradeId, setTradeId] = useState<string>("");
  const [applyToTrade, setApplyToTrade] = useState(true);
  const recRef = useRef<SR | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<Blob | null>(null);
  const finalRef = useRef("");

  // trades recentes sem nota de diário primeiro
  const journaled = new Set(journal.map((j) => j.tradeId));
  const candidates = [...trades].sort((a, b) => b.closedAt.localeCompare(a.closedAt)).slice(0, 15);

  useEffect(() => {
    if (!open) return;
    setStep("gravar");
    setTranscript("");
    setInterim("");
    setEx(null);
    setSeconds(0);
    finalRef.current = "";
    audioRef.current = null;
    const first = candidates.find((t) => !journaled.has(t.id)) ?? candidates[0];
    setTradeId(first?.id ?? "");
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  const start = async () => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
      mr.onstop = () => {
        audioRef.current = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
        stream.getTracks().forEach((tr) => tr.stop());
      };
      mr.start();
      mediaRef.current = mr;
    } catch {
      toast({ tone: "aviso", title: "Microfone indisponível", body: "Podes escrever a nota manualmente." });
      return;
    }
    if (Ctor) {
      const rec = new Ctor();
      rec.lang = "pt-PT";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        let inter = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalRef.current += r[0].transcript + " ";
          else inter += r[0].transcript;
        }
        setTranscript(finalRef.current.trim());
        setInterim(inter);
      };
      rec.onerror = (e) => e.error !== "no-speech" && e.error !== "aborted" && toast({ tone: "aviso", title: "Transcrição interrompida", body: e.error });
      rec.onend = () => setInterim("");
      rec.start();
      recRef.current = rec;
    }
    setSeconds(0);
    setRecording(true);
  };

  const stop = () => {
    recRef.current?.stop();
    mediaRef.current?.state === "recording" && mediaRef.current.stop();
    setRecording(false);
  };

  const analyse = async () => {
    const text = (transcript + " " + interim).trim();
    if (text.length < 3) return;
    setTranscript(text);
    setBusy(true);
    try {
      const res = await fetchWithTimeout("/api/ai/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transcript: text }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (data.engine === "claude") useAiCredit(1);
      setEngine(data.engine);
      const e: Extraction = data.extraction;
      setEx(e);
      if (e.symbol) {
        const match = candidates.find((t) => t.symbol === e.symbol);
        if (match) setTradeId(match.id);
      }
      setStep("rever");
    } catch (err) {
      toast({ tone: "erro", title: "Não foi possível analisar", body: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!ex) return;
    const id = uid();
    let audioPath: string | undefined;
    if (mode === "cloud" && audioRef.current) {
      try {
        audioPath = await cloud.uploadAudio(id, audioRef.current);
      } catch (e) {
        toast({ tone: "aviso", title: "Áudio não guardado", body: (e as Error).message });
      }
    }
    upsertJournal({
      id,
      tradeId: tradeId || undefined,
      createdAt: new Date().toISOString(),
      transcript,
      mistake: ex.mistake,
      emotion: ex.emotion,
      emotionLabel: ex.emotionLabel,
      checklistFollowed: ex.checklistFollowed,
      tags: ex.tags,
      lesson: ex.lesson,
      confirmed: true,
      audioPath,
    });
    const tr = trades.find((t) => t.id === tradeId);
    if (tr && applyToTrade) {
      updateTrade({
        ...tr,
        tags: [...new Set([...tr.tags, ...ex.tags])],
        state: {
          emotion: ex.emotion ?? tr.state?.emotion ?? 3,
          focus: tr.state?.focus ?? 3,
          confidence: tr.state?.confidence ?? 3,
          checklistDone: ex.checklistFollowed ?? tr.state?.checklistDone ?? false,
        },
      });
    }
    toast({ tone: "sucesso", title: "Nota guardada no diário", body: ex.lesson ?? undefined });
    setOpen(false);
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <Modal
      open={open}
      onClose={() => {
        stop();
        setOpen(false);
      }}
      title="Diário por voz"
      size="md"
      footer={
        step === "gravar" ? (
          <Button variant="primary" onClick={analyse} disabled={busy || recording || (transcript + interim).trim().length < 3}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Analisar com Vaelor AI
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={() => setStep("gravar")}>Voltar</Button>
            <Button variant="primary" onClick={confirm}><Check size={16} /> Confirmar e guardar</Button>
          </>
        )
      }
    >
      {step === "gravar" && (
        <div className="space-y-5">
          <div className="silver-glow flex flex-col items-center py-4">
            <button
              onClick={recording ? stop : start}
              className={cn("relative flex h-24 w-24 items-center justify-center rounded-full transition", recording ? "bg-n-950 text-black" : "btn-silver")}
              aria-label={recording ? "Parar gravação" : "Começar gravação"}
            >
              {recording && <span className="animate-pulse-ring absolute inset-0 rounded-full border-2 border-n-800" />}
              {recording ? <Square size={28} fill="currentColor" /> : <Mic size={34} />}
            </button>
            <p className="tnum mt-4 text-2xl font-semibold text-n-950">{mm}:{ss}</p>
            <p className="mt-1 text-center text-sm text-n-600">
              {recording ? "A ouvir… descreve o trade, o que sentiste e o que farias diferente." : "Toca para gravar uma nota de poucos segundos depois do trade."}
            </p>
            {!supported && <p className="mt-2 text-center text-xs text-warn">Este browser não transcreve voz. Grava o áudio e escreve a nota abaixo, ou usa Chrome/Edge.</p>}
          </div>
          <Field label="Transcrição" hint="Podes corrigir antes de analisar">
            <Textarea
              value={transcript + (interim ? (transcript ? " " : "") + interim : "")}
              onChange={(e) => {
                finalRef.current = e.target.value;
                setTranscript(e.target.value);
                setInterim("");
              }}
              rows={4}
              placeholder="Ex.: Entrei no ouro cedo demais antes da confirmação, estava ansioso depois da perda anterior…"
            />
          </Field>
        </div>
      )}

      {step === "rever" && ex && (
        <div className="space-y-4">
          <p className="rounded-xl border border-white/10 bg-black/30 p-3 text-sm italic leading-relaxed text-n-700">“{transcript}”</p>
          <p className="text-xs text-n-500">
            Extraído por {engine === "claude" ? "Vaelor AI (Claude)" : "motor local"} — confirma ou corrige antes de guardar.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Erro principal" className="sm:col-span-2"><Input value={ex.mistake ?? ""} onChange={(e) => setEx({ ...ex, mistake: e.target.value || null })} placeholder="Sem erro" /></Field>
            <Field label="Emoção"><Input value={ex.emotionLabel ?? ""} onChange={(e) => setEx({ ...ex, emotionLabel: e.target.value || null })} /></Field>
            <Field label="Tags"><Input value={ex.tags.join(", ")} onChange={(e) => setEx({ ...ex, tags: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} /></Field>
            <div className="sm:col-span-2"><Scale5 label="Estado emocional" value={ex.emotion ?? 3} onChange={(v) => setEx({ ...ex, emotion: v })} /></div>
            <div className="sm:col-span-2">
              <Toggle checked={ex.checklistFollowed === true} onChange={(v) => setEx({ ...ex, checklistFollowed: v })} label="Cumpri a checklist pré-trade" />
            </div>
            <Field label="Lição" className="sm:col-span-2"><Textarea rows={2} value={ex.lesson ?? ""} onChange={(e) => setEx({ ...ex, lesson: e.target.value || null })} /></Field>
            <Field label="Associar ao trade" className="sm:col-span-2">
              <Select value={tradeId} onChange={(e) => setTradeId(e.target.value)}>
                <option value="">Sem trade associado</option>
                {candidates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {dateTime(t.closedAt)} · {t.symbol} · {statusOf(t.pnl)} {money(t.pnl, accounts.find((a) => a.id === t.accountId)?.currency, { sign: true })}
                    {journaled.has(t.id) ? " · já tem nota" : ""}
                  </option>
                ))}
              </Select>
            </Field>
            {tradeId && (
              <div className="sm:col-span-2">
                <Toggle checked={applyToTrade} onChange={setApplyToTrade} label="Atualizar emoção, checklist e tags do trade" />
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
