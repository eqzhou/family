import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { apiClient, setLockedGateHandler } from "../services/apiClient";
import { useChildHeartbeat } from "../services/useChildHeartbeat";
import { stopSpeaking } from "../speech/speechBridge";
import type { HeartbeatSource } from "../types/api";

interface Props {
  childId: string;
  source: HeartbeatSource;
  onBack: () => void;
  children: ReactElement;
}

export function LearningTimeGuard({ childId, source, onBack, children }: Props): ReactElement {
  const { gate, locked, errorMessage, updateGate } = useChildHeartbeat(childId, source);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [unlockError, setUnlockError] = useState("");
  useEffect(() => {
    setLockedGateHandler(updateGate);
    return () => setLockedGateHandler(null);
  }, [updateGate]);
  useEffect(() => { if (locked) stopSpeaking(); }, [locked]);

  const unlock = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setUnlockError("");
    try {
      const result = await apiClient.unlockBonusTime(childId, pin);
      if (!result.unlocked) throw new Error("解锁未成功，请确认家长 PIN");
      updateGate(result.time_gate);
      setPin("");
    } catch (error: unknown) {
      setUnlockError(error instanceof Error ? error.message : "解锁失败，请稍后重试");
    } finally { setBusy(false); }
  };

  return <>
    {errorMessage && <p role="status" className="no-print mx-auto max-w-4xl px-4 py-2 text-sm text-[#B84A24]">学习计时暂未同步：{errorMessage}</p>}
    {locked ? <section role="dialog" aria-modal="true" aria-label="护眼休息" className="mx-auto my-12 flex max-w-md flex-col gap-4 rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-7">
      <h1 className="text-xl font-extrabold">🌿 让小眼睛休息一下吧</h1>
      <p>{gate?.message || "今日学习时间已到，看看远处，和家人一起休息一下。"}</p>
      <p className="text-sm text-[#68594B]">家长可以输入 PIN 增加 5 分钟，也可返回工坊休息。</p>
      <form onSubmit={(event) => void unlock(event)} className="flex flex-wrap gap-2">
        <input type="password" aria-label="家长解锁 PIN" autoComplete="off" required value={pin} onChange={(event) => setPin(event.target.value)} className="min-w-0 flex-1 rounded-xl border p-2" />
        <button disabled={busy} className="rounded-xl bg-[#388660] px-4 py-2 font-bold text-white">{busy ? "解锁中…" : "家长解锁"}</button>
      </form>
      {unlockError && <p role="alert" className="text-sm text-[#B84A24]">{unlockError}</p>}
      <button type="button" onClick={onBack} className="rounded-xl border p-2 font-bold">返回工坊休息</button>
    </section> : children}
  </>;
}
