import { Info, Ruler } from "lucide-react";
import type { ReactElement } from "react";
import type { BodyGrowthPoint, BodyGrowthSnapshot } from "../../types/companion";

interface Props {
  snapshot: BodyGrowthSnapshot;
  childName: string;
}

interface SeriesPoint {
  date: string;
  age: string;
  value: number;
  delta: number | null;
}

function buildPoints(history: BodyGrowthPoint[], metric: "height" | "weight"): SeriesPoint[] {
  const result: SeriesPoint[] = [];
  for (const pt of history) {
    const val = metric === "height" ? pt.height_cm : pt.weight_kg;
    if (val === null || !Number.isFinite(val)) continue;
    result.push({
      date: pt.recorded_date,
      age: pt.age_label_zh,
      value: val,
      delta: metric === "height" ? pt.height_delta_cm : pt.weight_delta_kg,
    });
  }
  return result;
}

function MetricLineChart({
  title,
  unit,
  stroke,
  fill,
  points,
}: {
  title: string;
  unit: string;
  stroke: string;
  fill: string;
  points: SeriesPoint[];
}): ReactElement {
  if (points.length === 0) {
    return (
      <div className="rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE] p-4 text-xs font-semibold text-[#68594B]">
        暂无{title}记录，记一条「身高体重」里程碑即可绘出宝贝的个人成长趋势曲线。
      </div>
    );
  }

  const width = 360;
  const height = 148;
  const padX = 34;
  const padY = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const vals = points.map((p) => p.value);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(1, rawMax - rawMin);
  const minVal = Math.max(0, rawMin - span * 0.2);
  const maxVal = rawMax + span * 0.2;

  const coords = points.map((p, idx) => {
    const x = points.length === 1 ? width / 2 : padX + (idx / (points.length - 1)) * innerW;
    const y = padY + (1 - (p.value - minVal) / Math.max(0.1, maxVal - minVal)) * innerH;
    return { ...p, x, y };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  const latest = points[points.length - 1];
  const first = points[0];
  const totalDelta = points.length >= 2 ? Number((latest.value - first.value).toFixed(1)) : null;

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-[#2B241E]/12 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-extrabold text-[#2B241E]">{title}个人趋势</span>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
          <span className="rounded-full bg-[#FAF6EE] px-2.5 py-0.5 text-[#2B241E]">
            最新 {latest.value} {unit}
          </span>
          {latest.delta !== null && (
            <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: fill, color: stroke }}>
              较上次 {latest.delta >= 0 ? "+" : ""}{latest.delta} {unit}
            </span>
          )}
          {totalDelta !== null && points.length > 2 && (
            <span className="rounded-full bg-[#F3EAD8] px-2 py-0.5 text-[#5C4E41]">
              累计 {totalDelta >= 0 ? "+" : ""}{totalDelta} {unit}
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title}个人成长趋势折线图`}
        className="w-full max-w-md"
      >
        {[0, 0.5, 1].map((ratio) => {
          const gy = padY + ratio * innerH;
          const labelVal = (maxVal - ratio * (maxVal - minVal)).toFixed(1);
          return (
            <g key={ratio}>
              <line x1={padX} x2={width - padX} y1={gy} y2={gy} stroke="#E9E0D1" strokeDasharray="3 3" />
              <text x={padX - 6} y={gy + 3} textAnchor="end" fontSize="9" fill="#7A6B5C">
                {labelVal}
              </text>
            </g>
          );
        })}
        {coords.length >= 2 && (
          <path d={linePath} fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        )}
        {coords.map((c) => (
          <g key={`${c.date}-${c.value}`}>
            <circle cx={c.x} cy={c.y} r="4.5" fill={fill} stroke={stroke} strokeWidth="2" />
            <text x={c.x} y={c.y - 8} textAnchor="middle" fontSize="9" fontWeight="700" fill="#2B241E">
              {c.value}
            </text>
            <text x={c.x} y={height - 6} textAnchor="middle" fontSize="8.5" fill="#7A6B5C">
              {c.date.slice(5)}
            </text>
          </g>
        ))}
      </svg>

      {coords.length >= 1 && (
        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#68594B]">
          {coords.slice(-4).map((c) => (
            <span key={`tag-${c.date}-${c.value}`} className="rounded-lg bg-[#FAF6EE] px-2 py-0.5">
              {c.date}{c.age ? `（${c.age}）` : ""}：{c.value} {unit}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function BodyGrowthChart({ snapshot, childName }: Props): ReactElement {
  const history = snapshot.history ?? [];
  const heightPoints = buildPoints(history, "height");
  const weightPoints = buildPoints(history, "weight");
  const disclaimer =
    snapshot.reference_band_note_zh ||
    "当前未内置本地权威儿保医学参考带，以下仅展示宝贝个人历史身高/体重变化趋势与环比增幅。如需百分位评估，请结合线下儿保医生或国家卫健委/WHO 官方曲线手册。";

  return (
    <section className="paper-card flex flex-col gap-3 rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-1.5 text-base font-extrabold text-[#2B241E]">
          <Ruler className="h-4 w-4 text-[#388660]" />
          {childName}的身高体重个人成长曲线
        </h2>
        {snapshot.recorded_date && (
          <span className="text-xs font-bold text-[#68594B]">最近测量：{snapshot.recorded_date}</span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <MetricLineChart
          title="身高"
          unit="cm"
          stroke="#225C3E"
          fill="#DDF2E5"
          points={heightPoints}
        />
        <MetricLineChart
          title="体重"
          unit="kg"
          stroke="#9C441F"
          fill="#FDE6D4"
          points={weightPoints}
        />
      </div>

      <p className="flex items-start gap-1.5 rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE] px-3 py-2 text-[11px] font-semibold leading-relaxed text-[#68594B]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7D520A]" />
        <span>{disclaimer}</span>
      </p>
    </section>
  );
}
