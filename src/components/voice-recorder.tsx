"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, Mic, Sparkles, Square } from "lucide-react";
import { Button, Field, Input, Modal, Scale5, Select, Textarea, Toggle, cn } from "./ui";
import { useApp } from "@/lib/store";
import { errorMessage, fetchWithTimeout } from "@/lib/http";
import { cloud } from "@/lib/repo";
import { useBlobUrl } from "@/lib/shots";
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
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SRCtor = new () => SR;

type Step = "gravar" | "rever" | "confirmar";

/**
 * A transcrição é feita pelo reconhecimento de voz do browser (Web Speech API).
 * A API do Claude não aceita áudio, por isso não há transcrição no servidor.
 */
const getSR = (): SRCtor | undefined => {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
};
/** No Android, gravar (MediaRecorder) e transcrever ao mesmo tempo disputam o microfone: dá-se prioridade à transcrição. */
const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

const LANGS = [
  { value: "pt-PT", label: "Português (Portugal / Moçambique)" },
  { value: "pt-BR", label: "Português (Brasil)" },
  { value: "en-US", label: "English" },
];
const LANG_KEY = "tradx-voice-lang";
const MAX_SECONDS = 300;

/** Erros da transcrição que não se resolvem a reiniciar. */
const SR_ERRORS: Record<string, string> = {
  "not-allowed": "O browser bloqueou o microfone. Clica no cadeado da barra de endereço, permite o microfone e tenta de novo.",
  "service-not-allowed": "O serviço de transcrição do browser está desativado. Usa o Chrome, Edge ou Safari atualizados.",
  "audio-capture": "Não foi encontrado nenhum microfone, ou outra aplicação está a usá-lo.",
  network: "A transcrição do browser precisa de internet e não conseguiu ligar-se. O áudio continua a ser gravado: escreve a nota no fim.",
  "language-not-supported": "Este browser não transcreve este idioma. Escolhe outro idioma acima.",
};
const MIC_ERRORS: Record<string, string> = {
  NotAllowedError: SR_ERRORS["not-allowed"],
  SecurityError: SR_ERRORS["not-allowed"],
  NotFoundError: SR_ERRORS["audio-capture"],
  NotReadableError: "O microfone está ocupado por outra aplicação (Zoom, Teams, WhatsApp…). Fecha-a e tenta de novo.",
};

/** Diário por voz: grava, transcreve, a IA extrai e o trader confirma antes de guardar. */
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
  const [transcribing, setTranscribing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [supported, setSupported] = useState(true);
  const [secure, setSecure] = useState(true);
  const [srError, setSrError] = useState<string | null>(null);
  const [lang, setLang] = useState("pt-PT");
  const [levels, setLevels] = useState<number[]>(() => Array(28).fill(0));
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [engine, setEngine] = useState<string>("");
  const [ex, setEx] = useState<Extraction | null>(null);
  const [tradeId, setTradeId] = useState<string>("");
  const [applyToTrade, setApplyToTrade] = useState(true);

  const recRef = useRef<SR | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<Blob | null>(null);
  const finalRef = useRef("");
  const interimRef = useRef("");
  const wantRef = useRef(false); // o utilizador quer continuar a gravar
  const srFailedRef = useRef(false);
  const restartsRef = useRef(0);
  const netErrorsRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const audioUrl = useBlobUrl(audioBlob);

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
    setSrError(null);
    setAudioBlob(null);
    finalRef.current = "";
    interimRef.current = "";
    audioRef.current = null;
    const first = candidates.find((t) => !journaled.has(t.id)) ?? candidates[0];
    setTradeId(first?.id ?? "");
    setSupported(Boolean(getSR()));
    setSecure(window.isSecureContext);
    const saved = localStorage.getItem(LANG_KEY);
    setLang(saved && LANGS.some((l) => l.value === saved) ? saved : navigator.language === "pt-BR" ? "pt-BR" : "pt-PT");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  // parar automaticamente no limite
  useEffect(() => {
    if (recording && seconds >= MAX_SECONDS) {
      stop();
      toast({ tone: "info", title: "Gravação parada aos 5 minutos", body: "Notas curtas são mais fáceis de rever." });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, recording]);

  // ao fechar o modal ou desmontar, liberta o microfone
  useEffect(() => {
    if (!open) stop();
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** Medidor de volume ao vivo (prova visual de que o microfone está a captar). */
  const startMeter = (stream: MediaStream) => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      audioCtxRef.current = ctx;
      const buf = new Uint8Array(analyser.fftSize);
      let last = 0;
      const tick = (now: number) => {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const rms = Math.min(1, Math.sqrt(sum / buf.length) * 4);
        if (now - last > 70) {
          last = now;
          setLevels((l) => [...l.slice(1), rms]);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // sem Web Audio: só não há medidor
    }
  };

  const stopMeter = () => {
    cancelAnimationFrame(rafRef.current);
    audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;
    setLevels(Array(28).fill(0));
  };

  /** Inicia (ou reinicia) o reconhecimento. O Chrome termina-o sozinho após silêncio: reinicia-se enquanto se grava. */
  const startRecognition = () => {
    const Ctor = getSR();
    if (!Ctor || srFailedRef.current) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onstart = () => setTranscribing(true);
    rec.onresult = (e) => {
      restartsRef.current = 0;
      netErrorsRef.current = 0;
      let inter = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript.trim() + " ";
        else inter += r[0].transcript;
      }
      interimRef.current = inter;
      setTranscript(finalRef.current.trim());
      setInterim(inter);
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return; // silêncio: o onend reinicia
      if (e.error === "network" && ++netErrorsRef.current <= 2) return; // falha de rede pontual: tenta de novo
      srFailedRef.current = true;
      setSrError(SR_ERRORS[e.error] ?? `A transcrição parou (${e.error}). O áudio continua a ser gravado.`);
    };
    rec.onend = () => {
      // o que estava a ser reconhecido não se perde quando a sessão termina
      if (interimRef.current.trim()) {
        finalRef.current += interimRef.current.trim() + " ";
        interimRef.current = "";
        setTranscript(finalRef.current.trim());
      }
      setInterim("");
      setTranscribing(false);
      if (wantRef.current && !srFailedRef.current && restartsRef.current++ < 60)
        setTimeout(() => wantRef.current && startRecognition(), 250);
    };
    try {
      rec.start();
      recRef.current = rec;
    } catch (err) {
      setSrError(`Não foi possível iniciar a transcrição: ${(err as Error).message}`);
    }
  };

  const start = async () => {
    if (!window.isSecureContext) {
      setSrError("O microfone só funciona em páginas seguras (https:// ou localhost). Abre o TRADX pelo endereço https.");
      return;
    }
    setSrError(null);
    srFailedRef.current = false;
    restartsRef.current = 0;
    netErrorsRef.current = 0;
    interimRef.current = "";
    finalRef.current = transcript ? transcript + " " : "";
    setAudioBlob(null);
    audioRef.current = null;
    const hasSR = Boolean(getSR());
    const useRecorder = !(hasSR && isAndroid());

    if (useRecorder) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        streamRef.current = stream;
        const mr = new MediaRecorder(stream);
        chunksRef.current = [];
        mr.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
        mr.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
          audioRef.current = blob;
          setAudioBlob(blob.size ? blob : null);
          stream.getTracks().forEach((tr) => tr.stop());
        };
        mr.start(1000);
        mediaRef.current = mr;
        startMeter(stream);
      } catch (err) {
        const name = (err as DOMException).name;
        setSrError(MIC_ERRORS[name] ?? `Microfone indisponível (${name || "erro desconhecido"}). Podes escrever a nota manualmente.`);
        return;
      }
    }
    wantRef.current = true;
    startRecognition();
    setSeconds(0);
    setRecording(true);
  };

  function stop() {
    wantRef.current = false;
    try {
      recRef.current?.stop();
    } catch {
      // já parado
    }
    recRef.current = null;
    if (mediaRef.current?.state === "recording") mediaRef.current.stop();
    else streamRef.current?.getTracks().forEach((t) => t.stop());
    mediaRef.current = null;
    streamRef.current = null;
    stopMeter();
    setTranscribing(false);
    setRecording(false);
  }

  const changeLang = (v: string) => {
    setLang(v);
    localStorage.setItem(LANG_KEY, v);
    if (srError === SR_ERRORS["language-not-supported"]) {
      srFailedRef.current = false;
      setSrError(null);
    }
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
  const statusText = !recording
    ? "Toca para gravar uma nota de poucos segundos depois do trade."
    : transcribing
      ? "A ouvir e a transcrever… descreve o trade, o que sentiste e o que farias diferente."
      : supported && !srFailedRef.current
        ? "A ligar a transcrição…"
        : "A gravar só o áudio (sem transcrição). Escreve a nota no fim.";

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
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-n-500">Idioma da transcrição</span>
            <Select value={lang} onChange={(e) => changeLang(e.target.value)} disabled={recording} className="w-64" aria-label="Idioma da transcrição">
              {LANGS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </Select>
          </div>

          <div className="silver-glow flex flex-col items-center py-2">
            <button
              onClick={recording ? stop : start}
              className={cn("relative flex h-24 w-24 items-center justify-center rounded-full transition", recording ? "bg-n-950 text-black" : "btn-silver")}
              aria-label={recording ? "Parar gravação" : "Começar gravação"}
            >
              {recording && <span className="animate-pulse-ring absolute inset-0 rounded-full border-2 border-n-800" />}
              {recording ? <Square size={28} fill="currentColor" /> : <Mic size={34} />}
            </button>
            <p className="tnum mt-4 text-2xl font-semibold text-n-950">{mm}:{ss}</p>

            {/* medidor de volume: mostra que o microfone está mesmo a captar */}
            <div className="mt-3 flex h-8 items-center gap-[3px]" aria-hidden>
              {levels.map((v, i) => (
                <span key={i} className="w-1 rounded-full bg-n-800 transition-[height] duration-75" style={{ height: `${Math.max(3, v * 32)}px`, opacity: recording ? 0.35 + v * 0.65 : 0.2 }} />
              ))}
            </div>

            {recording && (
              <span className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px]", transcribing ? "border-n-600 text-n-950" : "border-n-300 text-n-600")}>
                <span className={cn("h-1.5 w-1.5 rounded-full", transcribing ? "animate-pulse bg-n-950" : "bg-n-500")} />
                {transcribing ? "A transcrever" : "Só a gravar áudio"}
              </span>
            )}
            <p className="mt-2 text-center text-sm text-n-600" role="status">{statusText}</p>
            {!supported && (
              <p className="mt-2 text-center text-xs text-warn">
                Este browser não transcreve voz (ex.: Firefox). O áudio é gravado e podes escrever a nota abaixo — para transcrever usa Chrome, Edge ou Safari.
              </p>
            )}
            {!secure && <p className="mt-2 text-center text-xs text-warn">Página sem HTTPS: o browser não deixa usar o microfone aqui.</p>}
          </div>

          {srError && (
            <p className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/[0.06] px-3 py-2 text-xs text-n-800" role="alert">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warn" /> {srError}
            </p>
          )}

          {audioUrl && !recording && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-n-600">Ouvir a gravação</p>
              <audio controls src={audioUrl} className="w-full" />
            </div>
          )}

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
