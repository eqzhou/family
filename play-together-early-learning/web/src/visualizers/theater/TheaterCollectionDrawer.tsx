import { Crown, Sparkles, X } from "lucide-react";
import type { ReactElement } from "react";
import type { TheaterCollectionDTO } from "../../types/theater";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  collection: TheaterCollectionDTO;
  onClose: () => void;
}

export function TheaterCollectionDrawer({ collection, onClose }: Props): ReactElement {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="剧场勋章与道具收藏柜"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B241E]/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="paper-card animate-pop flex max-h-[85vh] w-full max-w-2xl flex-col gap-5 overflow-y-auto rounded-[28px] border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="h-6 w-6 text-[#D89216]" />
            <h2 className="text-xl font-extrabold text-[#2B241E]">剧场勋章与道具收藏柜</h2>
          </div>
          <button
            type="button"
            aria-label="关闭收藏柜"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/20 bg-[#FAF6EE]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-[#FEF6E0] p-3">
            <p className="text-2xl font-extrabold text-[#7D520A]">{collection.unlocked_badges.length}</p>
            <p className="text-xs font-bold text-[#68594B]">已解锁勋章</p>
          </div>
          <div className="rounded-2xl bg-[#EBF7F0] p-3">
            <p className="text-2xl font-extrabold text-[#225C3E]">{collection.collected_props.length}</p>
            <p className="text-xs font-bold text-[#68594B]">收集舞台道具</p>
          </div>
          <div className="rounded-2xl bg-[#EEF2FF] p-3">
            <p className="text-2xl font-extrabold text-[#312E81]">{collection.total_plays}</p>
            <p className="text-xs font-bold text-[#68594B]">累计登台场次</p>
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-extrabold text-[#2B241E]">已获得的剧场勋章</h3>
          {collection.unlocked_badges.length === 0 ? (
            <p className="rounded-2xl bg-[#FAF6EE] p-4 text-center text-xs font-bold text-[#68594B]">
              演完任意一部 3 幕剧目，就能解锁第一枚专属勋章啦！
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {collection.unlocked_badges.map((b) => (
                <div
                  key={b.show_id}
                  className="flex flex-col items-center gap-1 rounded-2xl border border-[#D89216]/40 bg-[#FFF9EB] p-3 text-center"
                >
                  <TokenIllustration iconKey="trophy_crown" size={38} />
                  <span className="text-xs font-extrabold text-[#2B241E]">{b.badge_zh}</span>
                  <span className="text-[11px] font-bold text-[#7D520A]">演出 {b.play_count} 次</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {collection.collected_props.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-extrabold text-[#2B241E]">道具百宝箱</h3>
            <div className="flex flex-wrap gap-2">
              {collection.collected_props.map((icon) => (
                <div
                  key={icon}
                  className="flex h-13 w-13 items-center justify-center rounded-2xl border border-[#2B241E]/15 bg-[#FAF6EE]"
                >
                  <TokenIllustration iconKey={icon} size={38} />
                </div>
              ))}
            </div>
          </div>
        )}

        {collection.recent_playbills.length > 0 && (
          <div>
            <h3 className="mb-2 flex items-center gap-1 text-sm font-extrabold text-[#2B241E]">
              <Sparkles className="h-4 w-4 text-[#D96B43]" /> 最近演出纪念海报
            </h3>
            <div className="flex flex-col gap-2">
              {collection.recent_playbills.slice(0, 6).map((bill, idx) => (
                <div
                  key={`${bill.show_id}-${bill.played_at}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#2B241E]/12 bg-[#FAF6EE] px-4 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-extrabold text-[#2B241E]">《{bill.title_zh}》</span>
                    {bill.role_swap && (
                      <span className="ml-1.5 rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-extrabold text-[#312E81]">
                        反串小店长
                      </span>
                    )}
                    <p className="mt-0.5 font-semibold text-[#68594B]">{bill.badge_zh}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {bill.props.slice(0, 4).map((p, i) => (
                      <TokenIllustration key={`${p}-${i}`} iconKey={p} size={26} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
