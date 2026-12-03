import { test } from "node:test";
import assert from "node:assert/strict";
import { isTradeHeader, tableToTrades } from "../src/lib/statement.ts";

const MT5_HEADER = ["Time", "Position", "Symbol", "Type", "Volume", "Price", "S / L", "T / P", "Time", "Price", "Commission", "Swap", "Profit"];
const MT4_HEADER = ["Ticket", "Open Time", "Type", "Size", "Item", "Price", "S / L", "T / P", "Close Time", "Price", "Commission", "Taxes", "Swap", "Profit"];

test("deteta cabeçalhos de trades fechados (MT4 e MT5) e ignora ordens/negócios", () => {
  assert.ok(isTradeHeader(MT5_HEADER));
  assert.ok(isTradeHeader(MT4_HEADER));
  assert.ok(!isTradeHeader(["Time", "Deal", "Symbol", "Type", "Direction", "Volume", "Price", "Order", "Commission", "Fee", "Swap", "Profit", "Balance", "Comment"]));
  assert.ok(!isTradeHeader(["Open Time", "Order", "Symbol", "Type", "Volume", "Price", "S / L", "T / P", "Time", "State", "Comment"]));
});

test("relatório MT5: lê só a secção Positions, soma comissão e swap, risco pelo stop", () => {
  const r = tableToTrades(
    [
      ["Trade History Report"],
      ["Positions"],
      MT5_HEADER,
      ["2026.11.20 09:15:02", "101", "XAUUSD", "buy", "0.50", "2650.10", "2640.10", "2670.00", "2026.11.20 11:02:40", "2662.40", "-3.50", "0.00", "615.00"],
      ["2026.11.21 13:40:00", "102", "EURUSD", "sell", "1.00", "1.08520", "1.08710", "", "2026.11.21 14:05:00", "1.08710", "-7.00", "-1.20", "-190.00"],
      ["Orders"],
      ["Open Time", "Order", "Symbol", "Type", "Volume", "Price", "S / L", "T / P", "Time", "State", "Comment"],
      ["2026.11.22 10:00:00", "103", "GBPUSD", "buy limit", "1.00", "1.27", "", "", "2026.11.22 12:00:00", "canceled", ""],
      ["Deals"],
      ["Time", "Deal", "Symbol", "Type", "Direction", "Volume", "Price", "Order", "Commission", "Fee", "Swap", "Profit", "Balance", "Comment"],
      ["2026.11.20 09:15:02", "9001", "XAUUSD", "buy", "in", "0.50", "2650.10", "101", "-3.50", "0", "0", "0", "10000", ""],
    ],
    "acc",
  );
  assert.equal(r.tables, 1);
  assert.equal(r.trades.length, 2);
  const [gold, eur] = r.trades;
  assert.equal(gold.symbol, "XAUUSD");
  assert.equal(gold.pnl, 611.5);
  assert.equal(gold.stopLoss, 2640.1);
  assert.ok(Math.abs(gold.risk - 497.15) < 0.05, String(gold.risk));
  assert.equal(gold.closedAt, new Date("2026-11-20T11:02:40").toISOString());
  assert.equal(eur.direction, "sell");
  assert.equal(eur.pnl, -198.2);
});

test("relatório MT4: ignora saldo, ordens canceladas, totais e trades ainda abertos", () => {
  const r = tableToTrades(
    [
      ["Closed Transactions:"],
      MT4_HEADER,
      ["5001", "2026.11.18 08:00:00", "buy", "1.00", "gbpusd", "1.27100", "1.26900", "1.27500", "2026.11.18 10:00:00", "1.27500", "-7.00", "0.00", "0.00", "400.00"],
      ["5002", "2026.11.18 07:00:00", "balance", "", "Deposit", "", "", "", "", "", "", "", "", "10000.00"],
      ["5003", "2026.11.19 08:00:00", "buy limit", "1.00", "eurusd", "1.08000", "", "", "2026.11.19 09:00:00", "1.08000", "", "", "", "0.00"],
      ["", "", "", "", "", "", "", "", "", "Closed P/L:", "", "", "", "393.00"],
      ["Open Trades:"],
      MT4_HEADER,
      ["5004", "2026.11.20 08:00:00", "sell", "1.00", "usdjpy", "151.200", "151.800", "", "", "150.900", "0.00", "0.00", "0.00", "200.00"],
      ["Working Orders:"],
    ],
    "acc",
  );
  assert.equal(r.trades.length, 1, JSON.stringify(r.trades.map((t) => t.symbol)));
  assert.equal(r.trades[0].symbol, "GBPUSD");
  assert.equal(r.trades[0].pnl, 393);
  // o depósito (balance) nem chega a ser linha de trade: só tem uma data
  assert.ok(r.skipped.some((s) => /pendente/.test(s.reason)));
});

test("tabela sem cabeçalho de trades não importa nada", () => {
  const r = tableToTrades([["Resumo"], ["Saldo", "10 000"], ["Lucro", "500"]], "acc");
  assert.equal(r.tables, 0);
  assert.equal(r.trades.length, 0);
});
