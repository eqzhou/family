import { Save, Sparkles, Wand2 } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";
import type { DrawingStyleKey } from "../data/drawingCatalog";
import { apiClient } from "../services/apiClient";
import { useChildStars } from "../services/useChildStars";
import { useStudioResumeTab } from "../services/useStudioResumeTab";
import { recordAndTranscribe, speakText, stopSpeaking } from "../speech/speechBridge";
import { playSuccessChime } from "../speech/soundEffects";
import type { ChildProfile, ChildStarSummary, EarnedSticker, ResumeCursor } from "../types/api";
import { CelebrationBurst } from "../visualizers/CelebrationBurst";
import { DrawingCanvas, type DrawingCanvasHandle } from "../visualizers/DrawingCanvas";
import { DrawingGalleryGrid } from "../visualizers/DrawingGalleryGrid";
import { DrawingHeader, DrawingLineartBar } from "../visualizers/DrawingHeader";
import { DrawingIdeaComposer } from "../visualizers/DrawingIdeaComposer";
import { DrawingLightboxModal } from "../visualizers/DrawingLightboxModal";
import { InlineRetryCard } from "../visualizers/InlineRetryCard";

interface Props {
  child: ChildProfile;
  initialCursor?: ResumeCursor;
  starSummary?: ChildStarSummary | null;
  onBack: () => void;
  onCreateStorybook?: (idea: string) => void;
}

export function MagicDrawingBookView({
  child,
  initialCursor,
  starSummary,
  onBack,
  onCreateStorybook,
}: Props): ReactElement {
  const canvasRef = useRef<DrawingCanvasHandle | null>(null);
  const starState = useChildStars(child.id, starSummary);
  const [studioMode, setStudioMode] = useStudioResumeTab<"sketch" | "prompt">({
    childId: child.id,
    studio: "drawing_book",
    titleZh: "神笔涂色板",
    validTabs: ["sketch", "prompt"] as const,
    defaultTab: "sketch",
    initialCursor,
    formatSubtitle: (mode) => (mode === "sketch" ? "分层油漆桶涂鸦变绘本" : "英文词块魔法作画"),
  });
  const [numWord, setNumWord] = useState("two");
  const [colorWord, setColorWord] = useState("yellow");
  const [nounWord, setNounWord] = useState("duck");
  const [scenePhrase, setScenePhrase] = useState("by a sunny pond");
  const [customIdea, setCustomIdea] = useState("");
  const [artStyle, setArtStyle] = useState<DrawingStyleKey>("watercolor");
  const [lineartIdea, setLineartIdea] = useState("");
  const [generatingLineart, setGeneratingLineart] = useState(false);
  const [savingRaw, setSavingRaw] = useState(false);
  const [gallery, setGallery] = useState<EarnedSticker[]>([]);
  const [showSketchMap, setShowSketchMap] = useState<Record<string, boolean>>({});
  const [lightboxId, setLightboxId] = useState<string | null>(null);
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
    return () => { mountedRef.current = false; recordAbortRef.current?.abort(); stopSpeaking(); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setGalleryError("");
    apiClient.listChildStickers(child.id)
      .then((list) => { if (!cancelled) setGallery(list); })
      .catch((err: unknown) => {
        if (!cancelled) setGalleryError(err instanceof Error ? err.message : "画册加载失败，请重试");
      });
    return () => { cancelled = true; };
  }, [child.id, reloadSeq]);

  const blockSentence = `${numWord} ${colorWord} ${numWord === "one" ? nounWord : `${nounWord}s`} ${scenePhrase}`;
  const activeSentence = customIdea.trim() || blockSentence;
  const lightboxArt = gallery.find((item) => item.id === lightboxId) ?? null;

  const handleVoiceDescribe = async () => {
    if (recording || painting) return;
    const controller = new AbortController();
    recordAbortRef.current = controller;
    setRecording(true);
    setErrorMsg("");
    setStatusMsg("正在听你描述画面（中文或英文都可以）...");
    try {
      const transcript = await recordAndTranscribe(3500, { language: null, signal: controller.signal });
      if (!mountedRef.current || controller.signal.aborted) return;
      if (transcript) {
        setCustomIdea(transcript);
        setStatusMsg(`已记录你的画面灵感：“${transcript}”`);
      } else {
        setStatusMsg("没听清声音，也可以直接输入想法或点选英文词块哦！");
      }
    } finally {
      if (recordAbortRef.current === controller) recordAbortRef.current = null;
      if (mountedRef.current) setRecording(false);
    }
  };

  const handleGenerateLineart = async () => {
    if (generatingLineart) return;
    const idea = lineartIdea.trim() || customIdea.trim();
    if (!idea) {
      setErrorMsg("请先输入一句话线稿主题（例如：戴宇航头盔的小猫）");
      return;
    }
    setGeneratingLineart(true);
    setErrorMsg("");
    setStatusMsg("正在为你生成专属黑白涂色线稿...");
    try {
      const res = await apiClient.generateColoringLineart(child.id, idea);
      if (!mountedRef.current) return;
      if (res.image_url) {
        canvasRef.current?.loadAiLineartUrl(res.image_url);
        setStudioMode("sketch");
        setCustomIdea(res.idea_en || idea);
        setStatusMsg("专属黑白涂色线稿已铺上顶层！可以用油漆桶填色，也可以点「A4 打印线稿」～");
      } else {
        setStatusMsg("当前处于离线演示模式，可先使用内置 15 张矢量线稿填色。");
      }
    } catch (err: unknown) {
      if (mountedRef.current) setErrorMsg(err instanceof Error ? err.message : "线稿生成失败，请重试");
    } finally {
      if (mountedRef.current) setGeneratingLineart(false);
    }
  };

  const handleSaveRawSketch = async () => {
    if (savingRaw || painting) return;
    setErrorMsg("");
    const sketchDataUrl = canvasRef.current?.exportPngDataUrl();
    if (!sketchDataUrl) {
      setErrorMsg("画纸还是空的呢，先涂几笔或选张线稿填色吧！");
      return;
    }
    setSavingRaw(true);
    try {
      const res = await apiClient.saveRawSketch(child.id, {
        sketchDataUrl,
        caption: customIdea.trim() || blockSentence,
      });
      if (!mountedRef.current) return;
      playSuccessChime();
      if (res.stars_earned > 0) starState.applyServerEarned(res.stars_earned);
      setGallery((prev) => [res.sticker, ...prev]);
      setStatusMsg(
        res.stars_earned > 0
          ? `已珍藏你的手绘作品（免费不耗 AI，+${res.stars_earned} ⭐）！`
          : "已珍藏你的手绘作品（免费不耗 AI）！",
      );
    } catch (err: unknown) {
      if (mountedRef.current) setErrorMsg(err instanceof Error ? err.message : "保存手绘失败，请重试");
    } finally {
      if (mountedRef.current) setSavingRaw(false);
    }
  };

  const handleCreateArtwork = async () => {
    if (painting || savingRaw) return;
    setErrorMsg("");
    const sketchDataUrl =
      studioMode === "sketch" ? canvasRef.current?.exportPngDataUrl() : undefined;
    if (studioMode === "sketch" && !sketchDataUrl) {
      setErrorMsg("请先在画纸上随手涂几笔，或选一张底稿填色再施展神笔魔法哦！");
      return;
    }
    setPainting(true);
    setStatusMsg("正在施展 AI 画风魔法绘制绘本原画（约 10–25 秒）...");
    try {
      const created = await apiClient.mintMagicSticker(child.id, {
        numberWord: numWord,
        colorWord: colorWord,
        nounWord: nounWord,
        prepPhrase: scenePhrase,
        customIdea: customIdea.trim(),
        sketchDataUrl,
        style: artStyle,
      });
      if (!mountedRef.current) return;
      playSuccessChime();
      starState.applyServerEarned(2);
      setGallery((prev) => [created, ...prev]);
      setStatusMsg(`✨ 新画作完成（+2 ⭐）！来听听英文：“${created.english_phrase}”`);
      void speakText(created.english_phrase, "en-US");
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : "绘本生图请求超时，请再点一次重试");
      setStatusMsg("");
    } finally {
      if (mountedRef.current) setPainting(false);
    }
  };

  const handleRestyle = async (stickerId: string, style: DrawingStyleKey) => {
    const restyled = await apiClient.restyleSticker(child.id, stickerId, style);
    playSuccessChime();
    setGallery((prev) => [restyled, ...prev]);
    setStatusMsg(`已用新画风重绘完成：“${restyled.english_phrase}”`);
  };

  const handleAudioUpdated = async (stickerId: string, mediaId: string | null) => {
    const updated = await apiClient.updateStickerAudio(child.id, stickerId, mediaId);
    setGallery((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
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
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 px-4 pb-10 pt-3 sm:px-8 sm:pt-5">
      <CelebrationBurst burstKey={starState.burstKey} />
      <DrawingHeader
        studioMode={studioMode}
        availableStars={starState.availableStars}
        burstKey={starState.burstKey}
        onBack={onBack}
        onSelectMode={setStudioMode}
      />

      <section className="flex flex-col gap-4 rounded-3xl border-2 border-[#2B241E] bg-[#FFFDF8] p-5 shadow-[0_8px_24px_rgba(43,36,30,0.08)] sm:p-6">
        <div className={studioMode === "sketch" ? "space-y-3" : "hidden"}>
          <h1 className="text-xl font-extrabold text-[#2B241E] sm:text-2xl">
            第 1 步：分层画板涂鸦填色（线稿层受保护不涂坏）
          </h1>
          <DrawingLineartBar
            value={lineartIdea}
            busy={generatingLineart}
            onChange={setLineartIdea}
            onGenerate={() => void handleGenerateLineart()}
          />
          <DrawingCanvas
            childId={child.id}
            canvasRef={canvasRef}
            onTemplatePicked={(idea) => setCustomIdea(idea)}
          />
        </div>

        <DrawingIdeaComposer
          studioMode={studioMode}
          numWord={numWord}
          colorWord={colorWord}
          nounWord={nounWord}
          scenePhrase={scenePhrase}
          customIdea={customIdea}
          artStyle={artStyle}
          blockSentence={blockSentence}
          activeSentence={activeSentence}
          recording={recording}
          painting={painting}
          onChangeNum={setNumWord}
          onChangeColor={setColorWord}
          onChangeNoun={setNounWord}
          onChangeScene={setScenePhrase}
          onChangeCustomIdea={setCustomIdea}
          onChangeArtStyle={setArtStyle}
          onVoiceDescribe={() => void handleVoiceDescribe()}
        />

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

        <div className="flex flex-wrap items-center justify-center gap-3">
          {studioMode === "sketch" && (
            <button
              type="button"
              disabled={savingRaw || painting}
              onClick={() => void handleSaveRawSketch()}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2B241E] bg-[#FFFDF8] px-5 py-3 text-sm font-extrabold text-[#2B241E] hover:bg-[#FAF6EE] disabled:opacity-55"
            >
              <Save className="h-4 w-4 text-[#388660]" />
              {savingRaw ? "保存中…" : "保存我的手绘（免费不耗 AI）"}
            </button>
          )}
          <button
            type="button"
            disabled={painting || savingRaw}
            onClick={() => void handleCreateArtwork()}
            className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#2B241E] bg-[#D96B43] px-7 py-3 text-sm font-extrabold text-white shadow-[0_4px_14px_rgba(217,107,67,0.3)] transition hover:scale-[1.03] disabled:opacity-60 sm:text-base"
          >
            <Wand2 className="h-5 w-5" />
            {painting ? "AI 画师绘制中（约 10–25 秒）..." : "施展魔法变身绘本画（+2 ⭐）！"}
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#D89216]" />
          <h2 className="text-xl font-extrabold text-[#2B241E]">
            我的双语绘本画册（共 {gallery.length} 幅作品，点击大图对比/录解说）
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
            onOpenLightbox={(art) => setLightboxId(art.id)}
            onDelete={(stickerId) => void handleDelete(stickerId)}
          />
        )}
      </section>

      {lightboxArt && (
        <DrawingLightboxModal
          childId={child.id}
          art={lightboxArt}
          onClose={() => setLightboxId(null)}
          onRestyle={handleRestyle}
          onAudioUpdated={handleAudioUpdated}
          onCreateStorybook={onCreateStorybook}
        />
      )}
    </div>
  );
}
