import type { ReactElement } from "react";

export function AccountMessage({
  tone,
  children,
}: {
  tone: "ok" | "error";
  children: string;
}): ReactElement {
  return (
    <p
      className={`rounded-xl px-3 py-2 text-sm font-bold ${
        tone === "ok" ? "bg-[#E6F5EC] text-[#2E6B4E]" : "bg-[#FFF5EE] text-[#D96B43]"
      }`}
    >
      {children}
    </p>
  );
}