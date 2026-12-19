import { Mic, Sparkles, Volume2 } from "lucide-react";
import type { ReactElement } from "react";
import type { ListenRound, PictureItem } from "../../data/toddlerEnglishData";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  round: ListenRound;
  roundStep: number;
  roundSize: number;
  solved: boolean;
  missed: string[];
  audioHint: string;
  imitated: boolean;
  recordingImitate: boolean;
  onReplayCue: () => void;
  onTapPicture: (pic: PictureItem) => void;
  onImitate: () => void;
  onNext: () => void;
}

export function ToddlerListenCard({
  round,
  roundStep,
  roundSize,
  solved,
  missed,
  audioHint,
  imitated,
  recordingImitate,
  onReplayCue,
  onTapPicture,
  onImitate,
  onNext,
}: Props): ReactElement {
  return (
    <section className="paper-card flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl p-4 sm:p-6">
      <div className="flex items-center gap-2" aria-label={`回合进度 ${roundStep + 1}/${roundSize}`}>
        {Array.from({ length: roundSize }, (_, idx) => (
          <span
            key={idx}
            className={`h-2.5 w-8 rounded-full transition ${
              idx < roundStep ? "bg-[#388660]" : idx === roundStep ? "bg-[#D96B43]" : "bg-[#2B241E]/15"
            }`}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={onReplayCue}
        className="inline-flex items-center gap-3 rounded-full border-2 border-[#2B241E] bg-[#F6D58E] px-7 py-3.5 text-lg font-extrabold text-[#2B241E] shadow-sm transition hover:scale-105 active:scale-95"
      >
        <Volume2 className="h-6 w-6" /> 听一听，找一找
      </button>

      <p role="status" className="min-h-6 text-center text-sm font-extrabold text-[#225C3E]">
        {audioHint}
      </p>

      <div className={`grid w-full max-w-xl gap-3 ${round.choices.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
        {round.choices.map((pic) => {
          const isRight = solved && pic.id === round.target.id;
          const isWrong = missed.includes(pic.id);
          const hintBounce = !solved && missed.length > 0 && pic.id === round.target.id;
          return (
            <button
              key={pic.id}
              type="button"
              aria-label={solved || isWrong ? pic.word : `图画选项 ${pic.id}`}
              disabled={solved || isWrong}
              onClick={() => onTapPicture(pic)}
              className={`relative flex h-36 min-w-0 flex-col items-center justify-center gap-2 rounded-3xl border-2 p-2 transition active:scale-95 sm:h-48 [&>img]:max-w-full ${
                isRight
                  ? "scale-105 border-[#388660] bg-[#EBF7F0] ring-4 ring-[#388660]/25"
                  : isWrong
                    ? "border-[#D6C9B5] bg-[#FAF6EE] opacity-40"
                    : hintBounce
                      ? "animate-bounce border-[#D89216] bg-[#FFFBEB] ring-4 ring-[#D89216]/30"
                      : "border-[#2B241E] bg-[#FAF6EE] hover:-translate-y-1 hover:bg-[#FFF9EB]"
              }`}
            >
              <TokenIllustration iconKey={pic.iconKey} size={112} />
              {pic.badgeEmoji && (
                <span className="absolute bottom-2 right-2 text-2xl" aria-hidden="true">
                  {pic.badgeEmoji}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {solved && (
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={recordingImitate}
            onClick={onImitate}
            className={`inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] px-5 py-2 text-sm font-extrabold ${
              imitated ? "bg-[#EBF7F0] text-[#225C3E]" : "bg-[#EFF6FF] text-[#1D4E7A]"
            }`}
          >
            <Mic className="h-4 w-4" />
            {imitated
              ? `太可爱啦！${round.target.imitateEn}`
              : recordingImitate
                ? "正在听宝宝学声音…"
                : round.target.imitatePromptZh}
          </button>
          <button
            type="button"
            onClick={onNext}
            className="animate-pop inline-flex items-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-9 py-3.5 text-base font-extrabold text-white shadow-sm active:scale-95"
          >
            <Sparkles className="h-5 w-5" />
            {roundStep + 1 >= roundSize ? "领取本回合小徽章 →" : "找下一个好朋友 →"}
          </button>
        </div>
      )}
    </section>
  );
}
