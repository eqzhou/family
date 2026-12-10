import type { ChildHeartbeatResponse, TimeGateState } from "../types/api";
import { LockedGateError } from "./httpCore.ts";

interface Dependencies {
  send: () => Promise<ChildHeartbeatResponse>;
  isVisible: () => boolean;
  onGate: (gate: TimeGateState) => void;
  onError: (message: string) => void;
}

/** Serializes ticks and discards obsolete responses after unlock, lock or unmount. */
export function createChildHeartbeatRunner(deps: Dependencies) {
  let disposed = false;
  let locked = false;
  let inFlight = false;
  let revision = 0;
  const updateGate = (gate: TimeGateState) => {
    if (disposed) return;
    revision += 1;
    locked = gate.locked;
    deps.onGate(gate);
    deps.onError("");
  };
  const tick = async () => {
    if (disposed || locked || inFlight || !deps.isVisible()) return;
    inFlight = true;
    const before = revision;
    try {
      const result = await deps.send();
      if (!disposed && before === revision) updateGate(result.time_gate);
    } catch (error: unknown) {
      if (disposed || before !== revision) return;
      if (error instanceof LockedGateError) updateGate(error.gate);
      else deps.onError(error instanceof Error ? error.message : "学习计时同步失败，正在等待下次重试");
    } finally { inFlight = false; }
  };
  return { tick, updateGate, dispose: () => { disposed = true; revision += 1; } };
}
