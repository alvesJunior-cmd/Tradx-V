import { test } from "node:test";
import assert from "node:assert/strict";
import { localExtract } from "../src/lib/ai/local.ts";

test("extração local: negação da checklist", () => {
  const e = localExtract("Entrei no ouro cedo demais, estava ansioso e levei stop. Não segui a checklist.");
  assert.equal(e.checklistFollowed, false);
  assert.equal(e.symbol, "XAUUSD");
  assert.equal(e.result, "Loss Trade");
  assert.equal(e.emotionLabel, "Ansiedade");
  assert.equal(e.mistake, "Entrada antecipada sem confirmação");
});

test("extração local: trade dentro do plano", () => {
  const e = localExtract("Segui a checklist toda no EURUSD, fiquei calmo e bateu no alvo.");
  assert.equal(e.checklistFollowed, true);
  assert.equal(e.result, "Take Profit");
  assert.equal(e.mistake, null);
});
