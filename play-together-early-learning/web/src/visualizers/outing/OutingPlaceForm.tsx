import { Plus, Save, X } from "lucide-react";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import type { CreateOutingPlaceReq, OutingPlace, OutingSettingType } from "../../types/outing";

interface Props {
  editing: OutingPlace | null;
  busy: boolean;
  onSave: (req: CreateOutingPlaceReq, placeId?: string) => Promise<boolean>;
  onCancel?: () => void;
}

export function OutingPlaceForm({ editing, busy, onSave, onCancel }: Props): ReactElement {
  const [nameZh, setNameZh] = useState("");
  const [settingType, setSettingType] = useState<OutingSettingType>("outdoor");
  const [rainFriendly, setRainFriendly] = useState(false);
  const [driveMinutes, setDriveMinutes] = useState(25);
  const [strollerFriendly, setStrollerFriendly] = useState(true);
  const [nursingRoom, setNursingRoom] = useState(false);
  const [minAge, setMinAge] = useState(2);
  const [maxAge, setMaxAge] = useState(8);
  const [reservationTip, setReservationTip] = useState("");
  const [pitfallNotes, setPitfallNotes] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (editing) {
      setNameZh(editing.name_zh);
      setSettingType(editing.setting_type);
      setRainFriendly(editing.rain_friendly);
      setDriveMinutes(editing.drive_minutes);
      setStrollerFriendly(editing.stroller_friendly);
      setNursingRoom(editing.nursing_room);
      setMinAge(editing.min_age);
      setMaxAge(editing.max_age);
      setReservationTip(editing.reservation_tip_zh);
      setPitfallNotes(editing.pitfall_notes_zh);
      setTagsText(editing.tags.join(" "));
      setErrorMsg("");
    } else {
      setNameZh("");
      setSettingType("outdoor");
      setRainFriendly(false);
      setDriveMinutes(25);
      setStrollerFriendly(true);
      setNursingRoom(false);
      setMinAge(2);
      setMaxAge(8);
      setReservationTip("");
      setPitfallNotes("");
      setTagsText("");
      setErrorMsg("");
    }
  }, [editing]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanName = nameZh.trim();
    if (!cleanName) {
      setErrorMsg("请填写宝藏去处名称");
      return;
    }
    if (maxAge < minAge) {
      setErrorMsg("最大适龄不能小于最小适龄");
      return;
    }
    setErrorMsg("");
    const tags = tagsText
      .split(/[\s,，]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    const ok = await onSave(
      {
        name_zh: cleanName,
        setting_type: settingType,
        rain_friendly: rainFriendly,
        drive_minutes: Math.max(0, Math.min(480, Number(driveMinutes) || 0)),
        stroller_friendly: strollerFriendly,
        nursing_room: nursingRoom,
        min_age: minAge,
        max_age: maxAge,
        reservation_tip_zh: reservationTip.trim(),
        pitfall_notes_zh: pitfallNotes.trim(),
        tags,
      },
      editing?.id,
    );
    if (ok && !editing) {
      setNameZh("");
      setReservationTip("");
      setPitfallNotes("");
      setTagsText("");
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="paper-card flex flex-col gap-3 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#2B241E]">
          {editing ? `编辑去处：${editing.name_zh}` : "收藏私家宝藏去处"}
        </h2>
        {editing && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2B241E]/20 px-2.5 py-1 text-xs font-bold text-[#68594B]"
          >
            <X className="h-3.5 w-3.5" /> 取消编辑
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
        <input
          type="text"
          maxLength={60}
          value={nameZh}
          onChange={(e) => setNameZh(e.target.value)}
          placeholder="名称，如：森林湿地公园"
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-sm font-semibold sm:col-span-2"
        />
        <select
          aria-label="场地类型"
          value={settingType}
          onChange={(e) => setSettingType(e.target.value as OutingSettingType)}
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-sm font-semibold"
        >
          <option value="outdoor">户外场地</option>
          <option value="indoor">室内场地</option>
          <option value="mixed">室内外兼备</option>
        </select>
        <label className="flex items-center gap-1.5 rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-xs font-bold">
          车程
          <input
            type="number"
            min={0}
            max={480}
            value={driveMinutes}
            onChange={(e) => setDriveMinutes(Number(e.target.value))}
            className="w-16 rounded-lg bg-white px-2 py-0.5 text-center font-extrabold"
          />
          分钟
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-[#2B241E]">
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={rainFriendly} onChange={(e) => setRainFriendly(e.target.checked)} />
          雨天可用
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={strollerFriendly}
            onChange={(e) => setStrollerFriendly(e.target.checked)}
          />
          推车友好
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={nursingRoom} onChange={(e) => setNursingRoom(e.target.checked)} />
          有母婴室
        </label>
        <span className="inline-flex items-center gap-1">
          适龄
          <input
            type="number"
            step="0.5"
            min={0}
            max={15}
            value={minAge}
            onChange={(e) => setMinAge(Number(e.target.value))}
            aria-label="最小适龄"
            className="w-14 rounded-lg border border-[#2B241E]/25 bg-white px-1.5 py-0.5 text-center"
          />
          –
          <input
            type="number"
            step="0.5"
            min={0}
            max={18}
            value={maxAge}
            onChange={(e) => setMaxAge(Number(e.target.value))}
            aria-label="最大适龄"
            className="w-14 rounded-lg border border-[#2B241E]/25 bg-white px-1.5 py-0.5 text-center"
          />
          岁
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <input
          type="text"
          maxLength={200}
          value={reservationTip}
          onChange={(e) => setReservationTip(e.target.value)}
          placeholder="预约提示（可选，如：提前 3 天公众号预约）"
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-xs font-semibold"
        />
        <input
          type="text"
          maxLength={120}
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder="标签空格分隔（可选，如：沙坑 戏水 遮阴）"
          className="rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-xs font-semibold"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          maxLength={300}
          value={pitfallNotes}
          onChange={(e) => setPitfallNotes(e.target.value)}
          placeholder="避坑笔记（可选，如：周末 10 点后停车紧张，自带野餐垫）"
          className="min-w-[200px] flex-1 rounded-xl border border-[#2B241E]/25 bg-[#FAF5EB] px-3 py-2 text-xs font-semibold"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#388660] px-5 py-2 text-xs font-extrabold text-white disabled:opacity-50"
        >
          {editing ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {busy ? "保存中..." : editing ? "保存修改" : "加入宝藏库"}
        </button>
      </div>
      {errorMsg && <p className="text-xs font-extrabold text-[#D96B43]">{errorMsg}</p>}
    </form>
  );
}
