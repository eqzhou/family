/** Render a Sight-Words free-built English sentence onto a downloadable PNG postcard. */

export function downloadSentencePostcard(sentence: string): void {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#FFF9EB";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#2B241E";
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.fillStyle = "#D89216";
  ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("My Sight Word Sentence Postcard", canvas.width / 2, 110);
  ctx.fillStyle = "#2B241E";
  ctx.font = "800 54px system-ui, -apple-system, sans-serif";
  ctx.fillText(sentence, canvas.width / 2, 290, canvas.width - 120);
  ctx.fillStyle = "#68594B";
  ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(new Date().toLocaleDateString("zh-CN"), canvas.width / 2, 430);
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "sight-word-postcard.png";
  a.click();
}
