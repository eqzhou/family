import { Archive, Download } from "lucide-react";
import { type ReactElement, useState } from "react";
import { exportHouseholdArchive } from "../services/exportApi";
import { AccountMessage } from "./AccountMessage";

export function HouseholdExportCard(): ReactElement {
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setMessage("");
    setError("");
    let objectUrl = "";
    try {
      const { blob, filename } = await exportHouseholdArchive();
      objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setMessage(`已开始下载归档文件 ${filename}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "导出家庭数据失败，请稍后重试");
    } finally {
      if (objectUrl) {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#2B241E]/15 bg-[#FAF5EB] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Archive className="h-4 w-4 text-[#388660]" />
          <h3 className="text-sm font-extrabold text-[#2B241E]">家庭数据归档备份</h3>
        </div>
        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExport()}
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#F6D58E] px-4 py-2 text-sm font-extrabold text-[#2B241E] disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {exporting ? "正在打包导出..." : "导出家庭数据（ZIP）"}
        </button>
      </div>
      <p className="text-xs leading-relaxed text-[#68594B]">
        仅导出当前家庭账号的成长记录、绘本、私有媒体与画作（含校验清单
        manifest.json），不包含登录密码、PIN 哈希与会话令牌。
      </p>
      {message && <AccountMessage tone="ok">{message}</AccountMessage>}
      {error && <AccountMessage tone="error">{error}</AccountMessage>}
    </div>
  );
}
