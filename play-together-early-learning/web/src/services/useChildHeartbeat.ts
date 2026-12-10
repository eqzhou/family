import { useCallback, useEffect, useRef, useState } from "react";
import type { HeartbeatSource, TimeGateState } from "../types/api";
import { apiClient } from "./apiClient";
import { createChildHeartbeatRunner } from "./childHeartbeatRunner";

export const HEARTBEAT_INTERVAL_MS = 15_000;
export const HEARTBEAT_DELTA_SECONDS = 15;

export interface ChildHeartbeatStatus {
  gate: TimeGateState | null;
  locked: boolean;
  errorMessage: string;
  updateGate: (gate: TimeGateState) => void;
}

/** One visible-page timer per mounted learning view, including unlimited profiles. */
export function useChildHeartbeat(
  childId: string | null,
  source: HeartbeatSource = "general",
): ChildHeartbeatStatus {
  const [gate, setGate] = useState<TimeGateState | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const runnerRef = useRef<ReturnType<typeof createChildHeartbeatRunner> | null>(null);
  const updateGate = useCallback((next: TimeGateState) => runnerRef.current?.updateGate(next), []);

  useEffect(() => {
    setGate(null);
    setErrorMessage("");
    if (!childId) return;
    const runner = createChildHeartbeatRunner({
      send: () => apiClient.sendChildHeartbeat(childId, { deltaSeconds: HEARTBEAT_DELTA_SECONDS, source }),
      isVisible: () => document.visibilityState === "visible",
      onGate: setGate,
      onError: setErrorMessage,
    });
    runnerRef.current = runner;
    let timer = window.setInterval(() => void runner.tick(), HEARTBEAT_INTERVAL_MS);
    // A fresh full visible interval avoids charging for time spent in another tab.
    const resetVisibleInterval = () => {
      window.clearInterval(timer);
      timer = window.setInterval(() => void runner.tick(), HEARTBEAT_INTERVAL_MS);
    };
    document.addEventListener("visibilitychange", resetVisibleInterval);
    return () => {
      runner.dispose();
      if (runnerRef.current === runner) runnerRef.current = null;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resetVisibleInterval);
    };
  }, [childId, source]);

  return { gate, locked: gate?.locked === true, errorMessage, updateGate };
}
