// fetch com limite de tempo: um pedido pendurado nunca deixa a UI "a pensar…" para sempre.

export const AI_CLIENT_TIMEOUT_MS = 100_000; // > timeout do servidor (90 s), para o servidor responder primeiro

export function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, ms = AI_CLIENT_TIMEOUT_MS) {
  return fetch(input, { ...init, signal: AbortSignal.timeout(ms) });
}

/** Mensagem legível (PT-PT) para erros de rede/timeout. */
export function errorMessage(e: unknown): string {
  const err = e as Error;
  if (err?.name === "TimeoutError" || err?.name === "AbortError")
    return "A Vaelor AI demorou demasiado a responder. Tenta de novo daqui a pouco.";
  if (err instanceof TypeError) return "Sem ligação ao servidor. Verifica a internet e tenta de novo.";
  return err?.message || "Erro inesperado.";
}
