import type { ReactElement } from "react";
import type { PrintableSpatialItem } from "../../types/api";
import { ClockFaceSvg } from "../spatial/ClockFaceSvg";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  items: PrintableSpatialItem[];
}

function asStr(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNum(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asStrList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function asGrid(value: unknown): number[][] {
  if (!Array.isArray(value)) return [];
  return value.filter(Array.isArray).map((row) => row.map((cell) => (cell ? 1 : 0)));
}

export function PrintableSpatialSheet({ items }: Props): ReactElement {
  const cvcItems = items.filter((item) => item.kind === "cvc_initial");
  const clockItems = items.filter((item) => item.kind === "clock_draw");
  const mirrorItems = items.filter((item) => item.kind === "mirror_grid");

  return (
    <div className="flex flex-col gap-6">
      {cvcItems.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-extrabold">CVC 拼读 · 看图填首音</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {cvcItems.map((item, idx) => {
              const p = item.payload;
              const rime = asStr(p.rime);
              const options = asStrList(p.options);
              const iconKey = asStr(p.icon_key, "star");
              return (
                <div
                  key={`cvc-${idx}`}
                  className="worksheet-question flex items-center justify-between gap-3 rounded-xl border border-[#2B241E]/45 p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <TokenIllustration iconKey={iconKey} size={52} />
                    <div>
                      <div className="flex items-end gap-1.5 text-2xl font-extrabold tracking-widest">
                        <span className="inline-block h-9 w-9 rounded border-2 border-[#2B241E] bg-white" />
                        <span>{rime}</span>
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-[#68594B]">
                        候选：{options.join(" / ")}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {clockItems.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-extrabold">小闹钟 · 画出时针与分针</h2>
          <div className="grid grid-cols-2 gap-4">
            {clockItems.map((item, idx) => {
              const label = asStr(item.payload.time_label, `${asNum(item.payload.hour, 3)}:00`);
              return (
                <div
                  key={`clk-${idx}`}
                  className="worksheet-question flex flex-col items-center gap-2 rounded-xl border border-[#2B241E]/45 p-3.5 text-center"
                >
                  <p className="text-sm font-extrabold">{label}</p>
                  <ClockFaceSvg
                    hour={12}
                    minute={0}
                    highlightHour={false}
                    showHands={false}
                    className="h-36 w-36 select-none"
                  />
                  <p className="text-[11px] font-semibold text-[#68594B]">
                    短针指小时 · 长针指分钟
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {mirrorItems.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-extrabold">镜像对称补画</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {mirrorItems.map((item, idx) => {
              const title = asStr(item.payload.title, "对称图案");
              const leftGrid = asGrid(item.payload.left_grid);
              const halfCols = asNum(item.payload.half_cols, leftGrid[0]?.length ?? 3);
              return (
                <div
                  key={`mir-${idx}`}
                  className="worksheet-question flex flex-col items-center gap-2 rounded-xl border border-[#2B241E]/45 p-3.5"
                >
                  <p className="text-sm font-extrabold">{title}</p>
                  <div className="inline-flex items-stretch">
                    <div
                      className="grid border-2 border-r-0 border-[#2B241E]"
                      style={{ gridTemplateColumns: `repeat(${halfCols}, 1.5rem)` }}
                    >
                      {leftGrid.flatMap((row, rIdx) =>
                        row.map((filled, cIdx) => (
                          <div
                            key={`l-${rIdx}-${cIdx}`}
                            className={`h-6 w-6 border border-[#2B241E]/30 ${
                              filled ? "bg-[#2B241E]" : "bg-white"
                            }`}
                          />
                        )),
                      )}
                    </div>
                    <div className="w-0 border-l-2 border-dashed border-[#D96B43]" aria-hidden="true" />
                    <div
                      className="grid border-2 border-l-0 border-[#2B241E]"
                      style={{ gridTemplateColumns: `repeat(${halfCols}, 1.5rem)` }}
                    >
                      {leftGrid.flatMap((row, rIdx) =>
                        row.map((_, cIdx) => (
                          <div
                            key={`r-${rIdx}-${cIdx}`}
                            className="h-6 w-6 border border-[#2B241E]/30 bg-white"
                          />
                        )),
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
