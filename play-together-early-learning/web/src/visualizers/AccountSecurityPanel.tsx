import { ShieldCheck } from "lucide-react";
import { type ReactElement, useState } from "react";
import type { ParentPinStatus } from "../types/api";
import { AccountProfileCard } from "./AccountProfileCard";
import { HouseholdExportCard } from "./HouseholdExportCard";
import { ParentPinSettingsCard } from "./ParentPinSettingsCard";
import { SessionDevicesPanel } from "./SessionDevicesPanel";

export function AccountSecurityPanel({
  onPinStatusChanged,
}: {
  onPinStatusChanged?: (next: ParentPinStatus, verifiedPin?: string) => void;
} = {}): ReactElement {
  const [sessionRefreshKey, setSessionRefreshKey] = useState(0);

  return (
    <section className="flex flex-col gap-6 rounded-3xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] p-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-[#388660]" />
        <h2 className="text-lg font-extrabold text-[#2B241E]">账号与设备安全</h2>
        <span className="rounded-full bg-[#E6F5EC] px-2.5 py-0.5 text-xs font-bold text-[#2E6B4E]">
          所有登录用户可见
        </span>
      </div>
      <ParentPinSettingsCard onPinStatusChanged={onPinStatusChanged} />
      <HouseholdExportCard />
      <AccountProfileCard onPasswordChanged={() => setSessionRefreshKey((n) => n + 1)} />
      <SessionDevicesPanel refreshKey={sessionRefreshKey} />
    </section>
  );
}
