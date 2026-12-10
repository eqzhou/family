import assert from "node:assert/strict";
import { test } from "node:test";
import { createChildHeartbeatRunner } from "../src/services/childHeartbeatRunner.ts";
import { LockedGateError } from "../src/services/httpCore.ts";

const free = { locked: false, elapsed_seconds: 15, effective_limit_seconds: 0, remaining_seconds: 0, message: "自由探索模式（不限时）" };
const locked = { ...free, locked: true, effective_limit_seconds: 900, message: "护眼休息" };
function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test("hidden pages send nothing and overlapping visible ticks never double count", async () => {
  let visible = false;
  let calls = 0;
  const pending = deferred();
  const gates = [];
  const runner = createChildHeartbeatRunner({
    send: () => { calls += 1; return pending.promise; }, isVisible: () => visible,
    onGate: (gate) => gates.push(gate), onError: () => {},
  });
  await runner.tick();
  assert.equal(calls, 0);
  visible = true;
  const first = runner.tick();
  await runner.tick();
  assert.equal(calls, 1);
  pending.resolve({ time_gate: free });
  await first;
  assert.deepEqual(gates, [free]);
});

test("locked heartbeats pause counting until a parent unlock and unlimited profiles remain unlocked", async () => {
  let calls = 0;
  let response = locked;
  const runner = createChildHeartbeatRunner({
    send: async () => { calls += 1; return { time_gate: response }; }, isVisible: () => true,
    onGate: () => {}, onError: () => {},
  });
  await runner.tick();
  await runner.tick();
  assert.equal(calls, 1);
  runner.updateGate(free);
  response = free;
  await runner.tick();
  await runner.tick();
  assert.equal(calls, 3);
});

test("a late unlocked response cannot undo a 423 lock and disposed views discard responses", async () => {
  const pending = deferred();
  const gates = [];
  const runner = createChildHeartbeatRunner({
    send: () => pending.promise, isVisible: () => true,
    onGate: (gate) => gates.push(gate), onError: () => {},
  });
  const first = runner.tick();
  runner.updateGate(locked);
  pending.resolve({ time_gate: free });
  await first;
  assert.deepEqual(gates, [locked]);
  runner.updateGate(free);
  const last = runner.tick();
  runner.dispose();
  await last;
  assert.deepEqual(gates, [locked, free]);
});

test("423 enters the rest gate while transient failures surface and retry on the next tick", async () => {
  let error = new Error("网络中断");
  const messages = [];
  const gates = [];
  const runner = createChildHeartbeatRunner({
    send: async () => { if (error) throw error; return { time_gate: free }; },
    isVisible: () => true, onGate: (gate) => gates.push(gate), onError: (message) => messages.push(message),
  });
  await runner.tick();
  assert.deepEqual(messages, ["网络中断"]);
  error = null;
  await runner.tick();
  assert.equal(messages.at(-1), "");
  error = new LockedGateError(locked);
  await runner.tick();
  assert.deepEqual(gates, [free, locked]);
});
