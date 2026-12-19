import { Eye, EyeOff, RefreshCw, Star, Volume2 } from "lucide-react";
import { type ReactElement, useCallback, useEffect, useState } from "react";
import { apiClient } from "../../services/apiClient";
import { playSuccessChime, playTapPop } from "../../speech/soundEffects";
import { speakText } from "../../speech/speechBridge";
import type { ChildProfile, CoPlayAnswerResult, CoPlayKind, CoPlayRoundDTO } from "../../types/api";
import { TokenIllustration } from "../SvgIcons";

interface Props {
  teacher: ChildProfile;
  learner: ChildProfile;
  onStarsUpdated?: () => void;
}

export function CoPlayQuizPanel({
  teacher,
  learner,
  onStarsUpdated,
}: Props): ReactElement {
  const [kind, setKind] = useState<CoPlayKind>("vocab");
  const [round, setRound] = useState<CoPlayRoundDTO | null>(null);
  const [showHint, setShowHint] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [result, setResult] = useState<CoPlayAnswerResult | null>(null);
  const [errMsg, setErrMsg] = useState("");
  const [wrongChoiceId, setWrongChoiceId] = useState<string | null>(null);

  const loadRound = useCallback(
    async (nextKind: CoPlayKind, excludeId = "") => {
      setLoading(true);
      setErrMsg("");
      setFeedback("");
      setResult(null);
      setWrongChoiceId(null);
      try {
        const data = await apiClient.createCoPlayRound({
          teacherId: teacher.id,
          learnerId: learner.id,
          kind: nextKind,
          excludeId,
        });
        setRound(data);
      } catch (err: unknown) {
        setErrMsg(err instanceof Error ? err.message : "题目加载失败，请重试");
      } finally {
        setLoading(false);
      }
    },
    [teacher.id, learner.id],
  );

  useEffect(() => {
    void loadRound(kind);
  }, [kind, loadRound]);

  const handleAnswer = async (choiceId: string) => {
    if (!round || submitting || result?.correct) return;
    playTapPop();
    setSubmitting(true);
    setErrMsg("");
    try {
      const res = await apiClient.answerCoPlayRound(round.round_id, choiceId);
      if (res.correct) {
        setResult(res);
        setWrongChoiceId(null);
        playSuccessChime();
        const tText = res.teacher_delta > 0 ? `${teacher.display_name} +${res.teacher_delta}⭐` : `${teacher.display_name} 今日已满`;
        const lText = res.learner_delta > 0 ? `${learner.display_name} +${res.learner_delta}⭐` : `${learner.display_name} 今日已满`;
        setFeedback(
          res.duplicate
            ? "这一轮星星已经收好啦，点下一题继续玩吧！"
            : `答对啦！${tText} · ${lText}`,
        );
        onStarsUpdated?.();
      } else {
        setWrongChoiceId(choiceId);
        setFeedback("差一点点！请小老师再给一个小小提示吧～");
      }
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "提交失败，请重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSpeakTeacher = () => {
    if (!round) return;
    playTapPop();
    if (round.kind === "vocab") {
      void speakText(round.teacher_card.english_word, "en-US", { style: "word_en" });
    } else {
      void speakText(round.teacher_card.phonics_sound, "zh-CN", { style: "story_zh" });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setKind("vocab")}
            className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
              kind === "vocab"
                ? "border-2 border-[#2B241E] bg-[#FCE8B2] text-[#7D520A]"
                : "border border-[#2B241E]/18 bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            英语词卡版
          </button>
          <button
            type="button"
            onClick={() => setKind("number")}
            className={`rounded-full px-4 py-1.5 text-xs font-extrabold transition ${
              kind === "number"
                ? "border-2 border-[#2B241E] bg-[#DDF2E5] text-[#225C3E]"
                : "border border-[#2B241E]/18 bg-[#FFFDF8] text-[#68594B]"
            }`}
          >
            数感手势版
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadRound(kind, round?.challenge_key ?? "")}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2B241E]/20 bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#2B241E] hover:bg-[#F3EAD8] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> 换一题
        </button>
      </div>

      {errMsg && (
        <div role="alert" className="rounded-2xl border border-[#D96B43] bg-[#FFF5EE] px-4 py-2.5 text-sm font-bold text-[#D96B43]">
          {errMsg}
        </div>
      )}

      {loading && !round ? (
        <div className="paper-card rounded-3xl p-8 text-center text-sm font-bold text-[#68594B]">
          正在准备双人挑战卡...
        </div>
      ) : round ? (
        <>
          {/* Teacher peek card */}
          <section className="paper-card rounded-3xl border-2 border-[#D89216]/40 bg-gradient-to-br from-[#FFF9EA] to-[#FFFDF8] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE8B2] px-3 py-1 text-xs font-extrabold text-[#7D520A]">
                {teacher.avatar_emoji || "🌟"} 小老师：{teacher.display_name}（只看提示不出答案）
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSpeakTeacher}
                  aria-label="播放提示读音"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#2B241E]/20 bg-white text-[#2B241E]"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#2B241E]/18 bg-white px-3 py-1 text-xs font-bold text-[#68594B]"
                >
                  {showHint ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showHint ? "遮住提示" : "偷看提示"}
                </button>
              </div>
            </div>
            <p className="mt-2.5 text-sm font-bold text-[#2B241E]">{round.teacher_card.prompt_zh}</p>
            {showHint && (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-white/90 px-4 py-3 ring-1 ring-[#D89216]/25">
                <span className="text-2xl font-extrabold text-[#B74D29]">
                  {round.teacher_card.english_word}
                </span>
                <span className="text-xs font-bold text-[#68594B]">
                  {round.teacher_card.phonics_sound} · {round.teacher_card.hint_zh}
                </span>
              </div>
            )}
          </section>

          {/* Learner choices */}
          <section className="paper-card rounded-3xl border-2 border-[#388660]/35 bg-gradient-to-br from-[#F4FBF6] to-[#FFFDF8] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DDF2E5] px-3 py-1 text-xs font-extrabold text-[#225C3E]">
                {learner.avatar_emoji || "🌟"} 小达人：{learner.display_name}（听完拍大图！）
              </span>
              {feedback && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                    result?.correct ? "bg-[#FEF6E0] text-[#7D520A]" : "bg-[#FFF5EE] text-[#D96B43]"
                  }`}
                >
                  {result?.correct && <Star className="mr-1 inline h-3.5 w-3.5 fill-[#D89216] text-[#D89216]" />}
                  {feedback}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {round.choices.map((ch) => {
                const isWinner = result?.correct && ch.id === round.challenge_key;
                const isWrong = wrongChoiceId === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    disabled={submitting || Boolean(result?.correct)}
                    onClick={() => void handleAnswer(ch.id)}
                    className={`flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-3xl border-2 p-4 transition ${
                      isWinner
                        ? "border-[#388660] bg-[#EDF9F2] scale-102"
                        : isWrong
                          ? "border-[#D96B43]/60 bg-[#FFF5EE]"
                          : "border-[#2B241E]/14 bg-white hover:border-[#388660] hover:bg-[#F9FEFA]"
                    }`}
                  >
                    {round.kind === "vocab" ? (
                      <>
                        <TokenIllustration iconKey={ch.icon_key} size={74} />
                        {ch.badge_emoji && <span className="text-base">{ch.badge_emoji}</span>}
                      </>
                    ) : (
                      <>
                        <div className="flex flex-wrap justify-center gap-1">
                          {Array.from({ length: ch.count }, (_, idx) => (
                            <TokenIllustration key={idx} iconKey={ch.icon_key} size={28} />
                          ))}
                        </div>
                        <span className="text-xl font-extrabold text-[#2B241E]">{ch.label}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {result?.correct && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => void loadRound(kind, round.challenge_key)}
                  className="tactile-btn rounded-full border-[#225C3E] bg-[#388660] px-6 py-2.5 text-sm font-extrabold text-white"
                >
                  再来一轮双人挑战 →
                </button>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
