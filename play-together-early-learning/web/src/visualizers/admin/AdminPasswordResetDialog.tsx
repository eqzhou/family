import { type FormEvent, type ReactElement, useEffect, useRef } from "react";

interface Props {
  name: string;
  isSelf: boolean;
  password: string;
  busy: boolean;
  error: string;
  onChange: (password: string) => void;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}

export function AdminPasswordResetDialog(props: Props): ReactElement {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={dialogRef} aria-label={`重置 ${props.name} 的密码`}
    onCancel={(event) => { event.preventDefault(); if (!props.busy) props.onClose(); }}
    className="m-auto w-[min(90vw,32rem)] rounded-2xl border-2 border-[#2B241E]/25 bg-white p-6 text-[#2B241E] shadow-xl backdrop:bg-black/40">
    <form onSubmit={props.onSubmit} className="flex flex-col gap-4">
      <h3 className="text-lg font-extrabold">重置 {props.name} 的密码</h3>
      <p className="text-sm font-bold text-[#B84A24]">将强制下线该用户全部设备{props.isSelf ? "（包含当前设备，须重新登录）" : ""}。</p>
      <label className="flex flex-col gap-2 text-sm font-bold">新密码（8–128 位）
        <input type="password" autoFocus autoComplete="new-password" minLength={8} maxLength={128} required
          disabled={props.busy} value={props.password} onChange={(event) => props.onChange(event.target.value)}
          className="rounded-xl border border-[#2B241E]/25 p-2" />
      </label>
      {props.error && <p role="alert" className="text-sm font-bold text-[#B84A24]">{props.error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={props.busy} className="rounded-xl bg-[#D96B43] px-4 py-2 font-bold text-white disabled:opacity-50">{props.busy ? "重置中…" : "确认重置并下线全部设备"}</button>
        <button type="button" disabled={props.busy} onClick={props.onClose} className="rounded-xl border px-4 py-2 font-bold">取消</button>
      </div>
    </form>
  </dialog>;
}
