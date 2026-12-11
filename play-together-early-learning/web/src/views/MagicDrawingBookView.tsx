import { ArrowLeft, Brush, Mic, Sparkles, Volume2, Wand2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { apiClient } from "../services/apiClient";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import { canUseMicrophone, recordAndTranscribe, speakText } from "../speech/speechBridge";
import type { ChildProfile, EarnedSticker, ResumeCursor } from "../types/api";
import { DrawingCanvas, type DrawingCanvasHandle } from "../visualizers/DrawingCanvas";
import { DrawingGalleryGrid } from "../visualizers/DrawingGalleryGrid";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  onBack: () => void;
}

const NUMBERS = ["one", "two", "three", "four"] as const;
const COLORS = ["yellow", "red", "blue", "green", "pink", "purple"] as const;
const NOUNS = ["duck", "rabbit", "cat", "bear", "dog", "frog", "star"] as const;
const SCENES = ["by a sunny pond", "in a flower garden", "under a rainbow", "on a soft cloud"] as const;

export function MagicDrawingBookView({ child, initialCursor, onBack }: Props): ReactElement {
  const canvasRef = useRef<DrawingCanvasHandle | null>(null);
  const [studioMode, setStudioMode] = useStudioResumeTab<"sketch" | "prompt">({
    childId: child.id,
    studio: "drawing_book",
    titleZh: "神笔涂色板",
    validTabs: ["sketch", "prompt"] as const,
    defaultTab: "sketch",
    initialCursor,
    formatSubtitle: (mode) => (mode === "sketch" ? "手指涂鸦变水彩画" : "英文词块魔法作画"),
  });
  const [numWord, setNumWord] = useState<string>("two");
  const [colorWord, setColorWord] = useState<string>("yellow");
  const [nounWord, setNounWord] = useState<string>("duck");
  const [scenePhrase, setScenePhrase] = useState<string>("by a sunny pond");
  const [customIdea, setCustomIdea] = useState<string>("");
  const [gallery, setGallery] = useState<EarnedSticker[]>([]);
  const [showSketchMap, setShowSketchMap] = useState<Record<string, boolean>>({});
  const [painting, setPainting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [galleryError, setGalleryError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);
  const mountedRef = useRef(true);
  const recordAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setGalleryError("");
    apiClient
      .listChildStickers(child.id)
      .then((list) => {
        if (!cancelled) setGallery(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setGalleryError(err instanceof Error ? err.message : "画册加载失败，请重试");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [child.id, reloadSeq]);

  const blockSentence = `${numWord} ${colorWord} ${numWord === "one" ? nounWord : `${nounWord}s`} ${scenePhrase}`;
  const activeSentence = customIdea.trim() || blockSentence;

  const handleVoiceDescribe = async () => {
    if (recording || painting) return;
    const controller = new AbortController();
    recordAbortRef.current = controller;
    setRecording(true);
    setErrorMsg("");
    setStatusMsg("正在听你描述画面（中文或英文都可以）...");
    try {
      const transcript = await recordAndTranscribe(3500, {
        language: null,
        signal: controller.signal,
      });
      if (!mountedRef.current || controller.signal.aborted) return;
      if (transcript) {
        setCustomIdea(transcript);
        setStatusMsg(`已记录你的画面灵感：“${transcript}”`);
      } else {
        setStatusMsg("没听清声音，也可以直接在下方输入框写一句想法或用英文词块哦！");
      }
    } finally {
      if (recordAbortRef.current === controller) {
        recordAbortRef.current = null;
      }
      if (mountedRef.current) {
        setRecording(false);
      }
    }
  };

  const handleCreateArtwork = async () => {
    if (painting) return;
    setErrorMsg("");
    const sketchDataUrl =
      studioMode === "sketch" ? canvasRef.current?.exportPngDataUrl() : undefined;

    if (studioMode === "sketch" && !sketchDataUrl) {
      setErrorMsg("请先在画纸上随手涂几笔（或点上方的‘两只小鸭底稿’涂个色）再施展神笔魔法哦！");
      return;
    }

    setPainting(true);
    setStatusMsg(
      studioMode === "sketch"
        ? "正在把你的手绘变成水彩绘本原画（约 10–25 秒）..."
        : "正在绘制水彩绘本跨页插画（约 10–25 秒）...",
    );
    try {
      const created = await apiClient.mintMagicSticker(child.id, {
        numberWord: numWord,
        colorWord: colorWord,
        nounWord: nounWord,
        prepPhrase: scenePhrase,
        customIdea: customIdea.trim(),
        sketchDataUrl,
      });
      if (!mountedRef.current) return;
      setGallery((prev) => [created, ...prev]);
      setStatusMsg(`绘本画作完成！来听听这句英文：“${created.english_phrase}”`);
      void speakText(created.english_phrase, "en-US");
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : "绘本生图请求超时，请再点一次重试");
      setStatusMsg("");
    } finally {
      if (mountedRef.current) {
        setPainting(false);
      }
    }
  };

  const handleDelete = async (stickerId: string) => {
    try {
      await apiClient.deleteChildSticker(child.id, stickerId);
      setGallery((prev) => prev.filter((item) => item.id !== stickerId));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "删除画作失败，请重试");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-4 py-6 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E]/20 bg-[#FFFDF8] px-4 py-2 text-sm font-bold text-[#2B241E] hover:bg-[#F3EAD8]"
        >
          <ArrowLeft className="h-4 w-4" /> 返回分科工坊
        </button>
        <div className="flex rounded-2xl border-2 border-[#2B241E] bg-[#FAF6EE] p-1 text-xs font-extrabold sm:text-sm">
          <button
            type="button"
            onClick={() => setStudioMode("sketch")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 transition ${
              studioMode === "sketch" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <Brush className="h-4 w-4" /> 神笔手绘变绘本
          </button>
          <button
            type="button"
            onClick={() => setStudioMode("prompt")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 transition ${
              studioMode === "prompt" ? "bg-[#F6D58E] text-[#2B241E]" : "text-[#68594B]"
            }`}
          >
            <Wand2 className="h-4 w-4" /> 英文咒语直接画
          </button>
        </div>
      </header>

      <section className="flex flex-col gap-5 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 sm:p-6 shadow-[0_8px_24px_rgba(43,36,30,0.08)]">
        <div className={studioMode === "sketch" ? "" : "hidden"}>
          <h1 className="mb-2 text-xl font-extrabold text-[#2B241E] sm:text-2xl">
            第 1 步：用手指或画笔自由涂鸦（保留宝贝构图变水彩绘本）
          </h1>
          <DrawingCanvas
            canvasRef={canvasRef}
            onTemplatePicked={(idea) => setCustomIdea(idea)}
          />
        </div>

        <div className="space-y-3 rounded-2xl bg-[#FAF6EE] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-[#2B241E]">
              {studioMode === "sketch" ? "第 2 步：给你的画配一句英文或中文奇思妙想" : "点选英文词块或输入任意画面想法"}
            </span>
            <button
              type="button"
              onClick={() =>
                void speakText(
                  activeSentence,
                  /[\u4e00-\u9fff]/.test(activeSentence) ? "zh-CN" : "en-US",
                )
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2B241E] bg-[#F6D58E] px-3.5 py-1 text-xs font-extrabold"
            >
              <Volume2 className="h-4 w-4" /> 朗读想法
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                [NUMBERS, numWord, setNumWord],
                [COLORS, colorWord, setColorWord],
                [NOUNS, nounWord, setNounWord],
                [SCENES, scenePhrase, setScenePhrase],
              ] as const
            ).map(([options, current, setter]) =>
              options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setCustomIdea("");
                    setter(opt);
                    void speakText(opt, "en-US");
                  }}
                  className={`rounded-lg border border-[#2B241E] px-2.5 py-1 text-xs font-extrabold ${
                    !customIdea && current === opt ? "bg-[#F6D58E]" : "bg-white"
                  }`}
                >
                  {opt}
                </button>
              )),
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <input
              type="text"
              value={customIdea}
              onChange={(e) => setCustomIdea(e.target.value)}
              placeholder={`也可自由输入中/英文想法（默认：${blockSentence}）`}
              className="min-w-[220px] flex-1 rounded-xl border-2 border-[#2B241E]/30 bg-white px-3.5 py-2 text-sm font-semibold"
            />
            {canUseMicrophone() && (
              <button
                type="button"
                disabled={recording || painting}
                onClick={() => void handleVoiceDescribe()}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2B241E] bg-[#EBF3FA] px-3.5 py-2 text-xs font-extrabold"
              >
                <Mic className="h-4 w-4 text-[#2F72B0]" />
                {recording ? "聆听中..." : "语音说想法"}
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl border-2 border-[#D96B43] bg-[#FFF5EE] px-4 py-3 text-sm font-bold text-[#D96B43]">
            {errorMsg}
          </div>
        )}
        {statusMsg && !errorMsg && (
          <div className="rounded-2xl bg-[#F4FBF7] px-4 py-3 text-center text-sm font-bold text-[#388660]">
            {statusMsg}
          </div>
        )}

        <button
          type="button"
          disabled={painting}
          onClick={() => void handleCreateArtwork()}
          className="inline-flex items-center justify-center gap-2 self-center rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-8 py-3.5 text-base font-extrabold text-white shadow-[0_4px_14px_rgba(217,107,67,0.3)] transition hover:scale-105 disabled:opacity-60"
        >
          <Wand2 className="h-5 w-5" />
          {painting
            ? "水彩绘本画师绘制中（约 10–25 秒）..."
            : studioMode === "sketch"
              ? "把我的涂鸦变成水彩绘本画！"
              : "施展魔法绘制水彩绘本画！"}
        </button>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#D89216]" />
          <h2 className="text-xl font-extrabold text-[#2B241E]">
            我的双语绘本画册（共 {gallery.length} 幅作品，点卡片朗读英文）
          </h2>
        </div>

        {galleryError ? (
          <InlineRetryCard
            message={galleryError}
            onRetry={() => setReloadSeq((n) => n + 1)}
            retryLabel="重新加载画册"
          />
        ) : (
          <DrawingGalleryGrid
            gallery={gallery}
            showSketchMap={showSketchMap}
            onToggleSketch={(stickerId) =>
              setShowSketchMap((m) => ({ ...m, [stickerId]: !m[stickerId] }))
            }
            onDelete={(stickerId) => void handleDelete(stickerId)}
          />
        )}
      </section>
    </div>
  );
}
