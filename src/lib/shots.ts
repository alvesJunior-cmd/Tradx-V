"use client";
// Screenshots dos trades (antes e depois).
// Modo demo: blobs no IndexedDB do browser (o localStorage não aguenta imagens).
// Modo cloud: bucket privado trade-shots/{user_id}/{id}.jpg, lido com URLs assinados.
import { useEffect, useState } from "react";
import { getSupabase } from "./supabase/client";
import { uid } from "./format";
import type { TradeShots } from "./types";

const DB = "tradx-vaelor-shots";
const STORE = "shots";
const BUCKET = "trade-shots";
const MAX_SIDE = 1920;
const QUALITY = 0.86;

// ───────── IndexedDB mínimo ─────────

// uma única ligação reutilizada (abrir uma por leitura acumulava ligações na galeria)
let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => (dbPromise = null);
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

// ───────── Compressão ─────────

/** Reduz para no máx. 1920px no lado maior e converte para JPEG (gráficos continuam legíveis). */
export async function compressImage(file: Blob): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("O ficheiro não é uma imagem.");
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", QUALITY));
  if (!out) throw new Error("Não foi possível processar a imagem.");
  // se a original já era mais pequena (ex.: JPEG leve), fica a original
  return out.size < file.size || file.type !== "image/jpeg" ? out : file;
}

// ───────── Guardar / apagar ─────────

/** Guarda a imagem e devolve a referência a gravar no trade. */
export async function saveShot(blob: Blob, mode: "demo" | "cloud"): Promise<string> {
  const id = uid();
  if (mode === "cloud") {
    const sb = getSupabase();
    const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
    if (sb && data.user) {
      const path = `${data.user.id}/${id}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg" });
      if (error) throw new Error(`screenshot: ${error.message}`);
      return `sb:${path}`;
    }
  }
  await idb("readwrite", (s) => s.put(blob, id));
  return `idb:${id}`;
}

export async function deleteShot(ref: string | undefined) {
  if (!ref) return;
  urlCache.delete(ref);
  try {
    if (ref.startsWith("idb:")) await idb("readwrite", (s) => s.delete(ref.slice(4)));
    else if (ref.startsWith("sb:")) await getSupabase()?.storage.from(BUCKET).remove([ref.slice(3)]);
  } catch {
    // limpeza best-effort: um ficheiro órfão não deve bloquear a ação do utilizador
  }
}

export function dropShots(shots: TradeShots | undefined) {
  if (!shots) return;
  void deleteShot(shots.before);
  void deleteShot(shots.after);
}

/** Apaga todos os screenshots locais (reset / nova demo). */
export async function clearLocalShots() {
  try {
    await idb("readwrite", (s) => s.clear());
  } catch {
    // sem IndexedDB (modo privado antigo): nada a limpar
  }
}

// ───────── Leitura ─────────

const urlCache = new Map<string, { url: string; expires: number }>();
const inflight = new Map<string, Promise<string | null>>();

async function resolveUrl(ref: string): Promise<string | null> {
  const hit = urlCache.get(ref);
  if (hit && hit.expires > Date.now()) return hit.url;
  if (inflight.has(ref)) return inflight.get(ref)!;
  const p = (async () => {
    let url: string | null = null;
    let ttl = Infinity;
    if (ref.startsWith("idb:")) {
      const blob = await idb<Blob | undefined>("readonly", (s) => s.get(ref.slice(4)));
      if (blob) url = URL.createObjectURL(blob);
    } else if (ref.startsWith("sb:")) {
      const { data } = (await getSupabase()?.storage.from(BUCKET).createSignedUrl(ref.slice(3), 3600)) ?? { data: null };
      url = data?.signedUrl ?? null;
      ttl = Date.now() + 55 * 60_000;
    }
    if (url) urlCache.set(ref, { url, expires: ttl });
    return url;
  })().finally(() => inflight.delete(ref));
  inflight.set(ref, p);
  return p;
}

/** URL pronto a usar num <img>. undefined = a carregar; null = indisponível. */
export function useShotUrl(ref: string | undefined): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(() => (ref ? urlCache.get(ref)?.url : null));
  useEffect(() => {
    if (!ref) return setUrl(null);
    let alive = true;
    const cached = urlCache.get(ref);
    if (cached && cached.expires > Date.now()) setUrl(cached.url);
    else {
      setUrl(undefined);
      resolveUrl(ref)
        .then((u) => alive && setUrl(u))
        .catch(() => alive && setUrl(null));
    }
    return () => {
      alive = false;
    };
  }, [ref]);
  return url;
}

/** URL temporário de um blob ainda não guardado (pré-visualização no formulário). */
export function useBlobUrl(blob: Blob | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return setUrl(null);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export const hasShots = (s?: TradeShots) => Boolean(s?.before || s?.after);
