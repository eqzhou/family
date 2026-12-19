/**
 * Crisp vector coloring-book outlines drawn onto the top protected line-art layer.
 * Uses solid closed dark strokes (#332A22) so online flood-fill cleanly stays inside the lines.
 */

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function ellipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.stroke();
}

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.stroke();
}

function poly(ctx: CanvasRenderingContext2D, pts: ReadonlyArray<[number, number]>, close = true): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
  ctx.stroke();
}

export function drawColoringTemplate(ctx: CanvasRenderingContext2D, kind: string): void {
  ctx.save();
  ctx.strokeStyle = "#332A22";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([]);

  switch (kind) {
    case "duck":
      circle(ctx, 525, 115, 46);
      ellipse(ctx, 320, 505, 245, 62);
      for (const [cx, dir] of [[220, 1], [420, -1]] as const) {
        circle(ctx, cx, 308, 42);
        poly(ctx, [[cx + dir * 36, 298], [cx + dir * 70, 312], [cx + dir * 36, 326]]);
        ellipse(ctx, cx - dir * 18, 412, 72, 48);
        ellipse(ctx, cx - dir * 20, 410, 34, 20);
        circle(ctx, cx + dir * 14, 298, 5);
      }
      break;
    case "rabbit":
      ellipse(ctx, 272, 175, 28, 86, -0.14);
      ellipse(ctx, 368, 175, 28, 86, 0.14);
      circle(ctx, 320, 312, 78);
      circle(ctx, 290, 298, 7);
      circle(ctx, 350, 298, 7);
      ellipse(ctx, 320, 330, 14, 10);
      ellipse(ctx, 320, 470, 92, 92);
      ellipse(ctx, 320, 475, 50, 58);
      circle(ctx, 424, 505, 28);
      poly(ctx, [[60, 560], [580, 560]], false);
      break;
    case "rainbow":
      for (const r of [255, 212, 170, 128, 88]) {
        ctx.beginPath();
        ctx.arc(320, 450, r, Math.PI, 0);
        ctx.stroke();
      }
      poly(ctx, [[65, 450], [575, 450]], false);
      for (const bx of [130, 510]) {
        circle(ctx, bx - 38, 460, 36);
        circle(ctx, bx, 440, 44);
        circle(ctx, bx + 40, 460, 36);
      }
      circle(ctx, 515, 110, 40);
      break;
    case "dinosaur":
      ellipse(ctx, 290, 395, 128, 92);
      ellipse(ctx, 430, 250, 54, 48);
      poly(ctx, [[365, 330], [400, 265], [440, 285], [395, 365]]);
      poly(ctx, [[170, 385], [82, 435], [178, 445]]);
      rect(ctx, 222, 468, 46, 86);
      rect(ctx, 318, 468, 46, 86);
      for (const sx of [200, 248, 296, 344]) {
        poly(ctx, [[sx, 312], [sx + 18, 272], [sx + 36, 312]]);
      }
      circle(ctx, 448, 238, 6);
      poly(ctx, [[55, 554], [585, 554]], false);
      circle(ctx, 118, 120, 42);
      break;
    case "rocket":
      poly(ctx, [[320, 82], [238, 230], [402, 230]]);
      rect(ctx, 238, 230, 164, 210);
      circle(ctx, 320, 325, 44);
      poly(ctx, [[238, 350], [160, 445], [238, 440]]);
      poly(ctx, [[402, 350], [480, 445], [402, 440]]);
      poly(ctx, [[270, 440], [320, 556], [370, 440]]);
      circle(ctx, 126, 150, 28);
      circle(ctx, 512, 175, 34);
      circle(ctx, 520, 370, 22);
      break;
    case "castle":
      rect(ctx, 185, 290, 270, 260);
      rect(ctx, 108, 220, 77, 330);
      rect(ctx, 455, 220, 77, 330);
      poly(ctx, [[96, 220], [146, 118], [198, 220]]);
      poly(ctx, [[442, 220], [493, 118], [544, 220]]);
      rect(ctx, 278, 185, 84, 105);
      poly(ctx, [[262, 185], [320, 82], [378, 185]]);
      ctx.beginPath();
      ctx.arc(320, 550, 58, Math.PI, 0);
      ctx.stroke();
      rect(ctx, 222, 338, 44, 58);
      rect(ctx, 374, 338, 44, 58);
      poly(ctx, [[320, 82], [320, 40], [368, 56], [320, 72]]);
      break;
    case "whale":
      ellipse(ctx, 310, 365, 195, 118);
      poly(ctx, [[488, 365], [568, 298], [552, 365], [568, 432]]);
      ellipse(ctx, 250, 430, 85, 38);
      circle(ctx, 192, 345, 9);
      poly(ctx, [[270, 248], [225, 152], [290, 188]]);
      poly(ctx, [[292, 248], [338, 152], [274, 188]]);
      ellipse(ctx, 185, 178, 24, 24);
      poly(ctx, [[60, 515], [170, 495], [290, 520], [420, 495], [580, 520]], false);
      break;
    case "butterfly":
      ellipse(ctx, 320, 330, 26, 128);
      circle(ctx, 320, 186, 30);
      ellipse(ctx, 198, 262, 112, 82, -0.35);
      ellipse(ctx, 442, 262, 112, 82, 0.35);
      ellipse(ctx, 212, 402, 88, 66, 0.35);
      ellipse(ctx, 428, 402, 88, 66, -0.35);
      circle(ctx, 190, 255, 32);
      circle(ctx, 450, 255, 32);
      circle(ctx, 212, 402, 24);
      circle(ctx, 428, 402, 24);
      poly(ctx, [[305, 158], [272, 108]], false);
      poly(ctx, [[335, 158], [368, 108]], false);
      break;
    case "train":
      rect(ctx, 120, 270, 245, 175);
      rect(ctx, 365, 180, 145, 265);
      rect(ctx, 155, 175, 58, 95);
      rect(ctx, 395, 216, 86, 78);
      poly(ctx, [[120, 390], [68, 445], [120, 445]]);
      for (const wx of [185, 300, 435]) {
        circle(ctx, wx, 468, 52);
        circle(ctx, wx, 468, 20);
      }
      circle(ctx, 165, 128, 30);
      circle(ctx, 222, 108, 38);
      circle(ctx, 286, 94, 32);
      poly(ctx, [[55, 524], [585, 524]], false);
      break;
    case "unicorn":
      ellipse(ctx, 305, 415, 130, 78);
      rect(ctx, 208, 465, 36, 90);
      rect(ctx, 355, 465, 36, 90);
      poly(ctx, [[378, 368], [418, 232], [462, 256], [420, 390]]);
      ellipse(ctx, 448, 235, 62, 46);
      poly(ctx, [[455, 192], [496, 82], [486, 200]]);
      circle(ctx, 462, 224, 6);
      ellipse(ctx, 142, 405, 44, 62, -0.5);
      poly(ctx, [[55, 556], [585, 556]], false);
      break;
    case "garden":
      circle(ctx, 515, 110, 48);
      poly(ctx, [[50, 520], [590, 520]], false);
      for (const [fx, fy] of [[165, 315], [320, 260], [475, 330]] as const) {
        rect(ctx, fx - 10, fy + 48, 20, 520 - (fy + 48));
        for (let a = 0; a < 6; a += 1) {
          const ang = (a * Math.PI) / 3;
          circle(ctx, fx + Math.cos(ang) * 44, fy + Math.sin(ang) * 44, 24);
        }
        circle(ctx, fx, fy, 30);
      }
      break;
    case "submarine":
      ellipse(ctx, 320, 355, 198, 108);
      rect(ctx, 265, 185, 110, 74);
      rect(ctx, 304, 128, 32, 57);
      poly(ctx, [[336, 128], [385, 128], [385, 152], [336, 152]]);
      for (const px of [215, 320, 425]) circle(ctx, px, 355, 36);
      poly(ctx, [[518, 355], [568, 305], [568, 405]]);
      circle(ctx, 118, 180, 24);
      circle(ctx, 165, 125, 18);
      circle(ctx, 490, 185, 22);
      break;
    case "panda":
      circle(ctx, 215, 180, 42);
      circle(ctx, 425, 180, 42);
      circle(ctx, 320, 275, 108);
      ellipse(ctx, 270, 260, 28, 22, -0.2);
      ellipse(ctx, 370, 260, 28, 22, 0.2);
      circle(ctx, 272, 260, 8);
      circle(ctx, 368, 260, 8);
      ellipse(ctx, 320, 305, 18, 12);
      ellipse(ctx, 320, 468, 118, 98);
      ellipse(ctx, 212, 435, 38, 62, 0.4);
      ellipse(ctx, 428, 435, 38, 62, -0.4);
      rect(ctx, 515, 100, 24, 455);
      ellipse(ctx, 480, 200, 36, 14, -0.4);
      break;
    case "cake":
      rect(ctx, 130, 380, 380, 165);
      rect(ctx, 185, 245, 270, 135);
      for (const cx of [245, 320, 395]) {
        rect(ctx, cx - 12, 160, 24, 85);
        ellipse(ctx, cx, 132, 14, 24);
      }
      circle(ctx, 220, 460, 24);
      circle(ctx, 320, 460, 24);
      circle(ctx, 420, 460, 24);
      ellipse(ctx, 320, 548, 232, 22);
      break;
    case "tent":
    default:
      poly(ctx, [[120, 520], [320, 185], [520, 520]]);
      poly(ctx, [[262, 520], [320, 345], [378, 520]]);
      rect(ctx, 68, 390, 44, 130);
      poly(ctx, [[30, 390], [90, 235], [150, 390]]);
      rect(ctx, 528, 390, 44, 130);
      poly(ctx, [[490, 390], [550, 235], [610, 390]]);
      circle(ctx, 470, 118, 42);
      circle(ctx, 180, 130, 18);
      circle(ctx, 270, 96, 14);
      poly(ctx, [[30, 520], [610, 520]], false);
      break;
  }
  ctx.restore();
}
