import { drawQr, qrMatrix } from './qr';

/* Share cards: the picture people post to WhatsApp Status, Instagram Stories, TikTok and friends.
   Everything is drawn on a canvas in the browser, so nothing is uploaded and no server work is needed.

   Story format: 1080 x 1920 (9:16). Instagram, TikTok and WhatsApp cover roughly the top 220px and the
   bottom 300px with their own buttons, so all key content sits between y = 250 and y = 1600. */

export type ShareTheme = 'navy' | 'green' | 'light';
export type ShareFormat = 'story' | 'square';

export type ProductCardData = {
  kind: 'product';
  title: string;
  priceLabel: string;
  priceNote?: string;
  category?: string;
  campus?: string;
  photoUrl?: string | null;
  sellerName?: string;
  sellerType?: 'student' | 'vendor' | null;
  sellerVerified?: boolean;
  url: string;
};

export type StoreCardData = {
  kind: 'store';
  name: string;
  description?: string | null;
  campus?: string | null;
  logoUrl?: string | null;
  photos: { url: string; priceLabel?: string }[];
  listingCount: number;
  verified?: boolean;
  url: string;
};

export type ShareCardData = ProductCardData | StoreCardData;

type Palette = { bgFrom: string; bgTo: string; glow: string; text: string; muted: string; accent: string; chipBg: string; chipText: string; priceBg: string; priceText: string; panel: string; panelText: string; qrDark: string; dark: boolean };

export const SHARE_THEMES: Record<ShareTheme, Palette & { label: string; swatch: string }> = {
  navy: { label: 'Navy', swatch: '#0b2c4d', bgFrom: '#0e3a63', bgTo: '#06192e', glow: 'rgba(47, 175, 122, 0.38)', text: '#ffffff', muted: 'rgba(255,255,255,0.74)', accent: '#43d79a', chipBg: 'rgba(255,255,255,0.15)', chipText: '#ffffff', priceBg: '#2faf7a', priceText: '#ffffff', panel: '#ffffff', panelText: '#0b2c4d', qrDark: '#0b2c4d', dark: true },
  green: { label: 'Green', swatch: '#14966a', bgFrom: '#1bb784', bgTo: '#07583d', glow: 'rgba(255, 255, 255, 0.28)', text: '#ffffff', muted: 'rgba(255,255,255,0.82)', accent: '#e1fff0', chipBg: 'rgba(255,255,255,0.2)', chipText: '#ffffff', priceBg: '#0b2c4d', priceText: '#ffffff', panel: '#ffffff', panelText: '#0b2c4d', qrDark: '#0b3d2c', dark: true },
  light: { label: 'Light', swatch: '#eef3f8', bgFrom: '#fbfcfe', bgTo: '#dfe8f1', glow: 'rgba(47, 175, 122, 0.24)', text: '#0b2c4d', muted: '#53687e', accent: '#14966a', chipBg: 'rgba(11,44,77,0.08)', chipText: '#0b2c4d', priceBg: '#0b2c4d', priceText: '#ffffff', panel: '#ffffff', panelText: '#0b2c4d', qrDark: '#0b2c4d', dark: false },
};

const LOGO_URL = '/campusdrop-logo.png';
const LOGO_TRIM = { x: 56, y: 33, width: 937, height: 991, source: 1024 };
const WIDTH = 1080;

/* ------------------------------------------------------------------ helpers */

type Fonts = { display: string; body: string };

function readFonts(): Fonts {
  const style = getComputedStyle(document.documentElement);
  const display = style.getPropertyValue('--font-display').trim() || 'Arial, sans-serif';
  const body = style.getPropertyValue('--font-body').trim() || 'Arial, sans-serif';
  return { display, body };
}

async function loadBitmap(url?: string | null): Promise<ImageBitmap | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { mode: 'cors', cache: 'force-cache' });
    if (!response.ok) return null;
    return await createImageBitmap(await response.blob());
  } catch {
    return null;
  }
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

/** Draws the image to fill the box (like CSS object-fit: cover). */
function drawCover(context: CanvasRenderingContext2D, image: ImageBitmap, x: number, y: number, width: number, height: number) {
  const scale = Math.max(width / image.width, height / image.height);
  const w = image.width * scale, h = image.height * scale;
  context.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
}

/** Wraps text to the width. Long words are broken, and the last line gets an ellipsis if the text does not fit. */
function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  const fits = (value: string) => context.measureText(value).width <= maxWidth;
  const pushWord = (word: string) => {
    let rest = word;
    while (!fits(rest) && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && !fits(rest.slice(0, cut))) cut--;
      if (line) { lines.push(line); line = ''; }
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    const candidate = line ? `${line} ${rest}` : rest;
    if (fits(candidate)) line = candidate;
    else { if (line) lines.push(line); line = rest; }
  };
  words.forEach(pushWord);
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  // The rest of the text goes after the last visible line, so cut at a word boundary where possible.
  let last = lines.slice(maxLines - 1).join(' ');
  const trimWord = () => { const cut = last.lastIndexOf(' '); last = cut > 8 ? last.slice(0, cut) : last.slice(0, -1); };
  while (last.length > 1 && !fits(`${last}…`)) trimWord();
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

function setFont(context: CanvasRenderingContext2D, weight: number, size: number, family: string) {
  context.font = `${weight} ${size}px ${family}`;
}

function singleLine(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let value = text;
  while (value.length > 1 && context.measureText(`${value}…`).width > maxWidth) value = value.slice(0, -1);
  return `${value.trimEnd()}…`;
}

function withShadow(context: CanvasRenderingContext2D, color: string, blur: number, offsetY: number, draw: () => void) {
  context.save();
  context.shadowColor = color;
  context.shadowBlur = blur;
  context.shadowOffsetY = offsetY;
  draw();
  context.restore();
}

/** A rounded label. Returns its width so labels can be laid out in a row. */
function pill(context: CanvasRenderingContext2D, text: string, x: number, y: number, options: { font: string; height: number; padX: number; background: string; color: string; icon?: 'check' | 'dot'; iconColor?: string }): number {
  context.font = options.font;
  const iconSpace = options.icon ? options.height * 0.5 + 12 : 0;
  const width = context.measureText(text).width + options.padX * 2 + iconSpace;
  context.fillStyle = options.background;
  roundedRect(context, x, y, width, options.height, options.height / 2);
  context.fill();
  let textX = x + options.padX;
  if (options.icon) {
    const radius = options.height * 0.25;
    const cx = x + options.padX + radius, cy = y + options.height / 2;
    context.fillStyle = options.iconColor || options.color;
    context.beginPath(); context.arc(cx, cy, radius, 0, Math.PI * 2); context.fill();
    if (options.icon === 'check') {
      context.strokeStyle = options.background; context.lineWidth = radius * 0.3; context.lineCap = 'round'; context.lineJoin = 'round';
      context.beginPath(); context.moveTo(cx - radius * 0.45, cy + radius * 0.02); context.lineTo(cx - radius * 0.1, cy + radius * 0.38); context.lineTo(cx + radius * 0.5, cy - radius * 0.34); context.stroke();
    }
    textX += iconSpace;
  }
  context.fillStyle = options.color;
  context.textBaseline = 'middle';
  context.textAlign = 'left';
  context.fillText(text, textX, y + options.height / 2 + 1);
  return width;
}

/** Green verified tick, drawn as a small badge. */
function verifiedTick(context: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const r = size / 2;
  context.fillStyle = '#2faf7a';
  context.beginPath(); context.arc(x + r, y + r, r, 0, Math.PI * 2); context.fill();
  context.strokeStyle = '#ffffff'; context.lineWidth = size * 0.13; context.lineCap = 'round'; context.lineJoin = 'round';
  context.beginPath(); context.moveTo(x + r * 0.52, y + r * 1.04); context.lineTo(x + r * 0.9, y + r * 1.42); context.lineTo(x + r * 1.5, y + r * 0.66); context.stroke();
}

/** Brand lockup: the logo plus the wordmark. White on dark themes, full colour on the light theme. */
async function drawBrand(context: CanvasRenderingContext2D, x: number, y: number, height: number, palette: Palette, fonts: Fonts, align: 'left' | 'center' = 'left') {
  const logo = await loadBitmap(LOGO_URL);
  const logoWidth = logo ? Math.round((height * LOGO_TRIM.width) / LOGO_TRIM.height) : 0;
  const fontSize = Math.round(height * 0.74);
  setFont(context, 800, fontSize, fonts.display);
  const wordWidth = context.measureText('CARTOMUX').width;
  const gap = logo ? height * 0.24 : 0;
  const total = logoWidth + gap + wordWidth;
  const startX = align === 'center' ? x - total / 2 : x;
  if (logo) {
    const unit = logo.width / LOGO_TRIM.source;
    const piece = document.createElement('canvas');
    piece.width = logoWidth * 2; piece.height = height * 2;
    const pieceContext = piece.getContext('2d');
    if (pieceContext) {
      pieceContext.drawImage(logo, LOGO_TRIM.x * unit, LOGO_TRIM.y * unit, LOGO_TRIM.width * unit, LOGO_TRIM.height * unit, 0, 0, piece.width, piece.height);
      if (palette.dark) { pieceContext.globalCompositeOperation = 'source-in'; pieceContext.fillStyle = '#ffffff'; pieceContext.fillRect(0, 0, piece.width, piece.height); }
      context.drawImage(piece, startX, y, logoWidth, height);
    }
    logo.close();
  }
  context.fillStyle = palette.text;
  context.textBaseline = 'middle';
  context.textAlign = 'left';
  setFont(context, 800, fontSize, fonts.display);
  context.fillText('CARTOMUX', startX + logoWidth + gap, y + height / 2 + 2);
}

function drawBackground(context: CanvasRenderingContext2D, width: number, height: number, palette: Palette, backdrop: ImageBitmap | null) {
  const gradient = context.createLinearGradient(0, 0, width * 0.35, height);
  gradient.addColorStop(0, palette.bgFrom);
  gradient.addColorStop(1, palette.bgTo);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  if (backdrop && palette.dark) {
    // A soft, colour-washed copy of the photo behind everything (cheap blur: shrink, then stretch).
    const tiny = document.createElement('canvas');
    tiny.width = 54; tiny.height = Math.max(54, Math.round((54 * height) / width));
    const tinyContext = tiny.getContext('2d');
    if (tinyContext) {
      drawCover(tinyContext, backdrop, 0, 0, tiny.width, tiny.height);
      context.save();
      context.globalAlpha = 0.5;
      context.imageSmoothingQuality = 'high';
      context.drawImage(tiny, 0, 0, width, height);
      context.restore();
      const wash = context.createLinearGradient(0, 0, 0, height);
      wash.addColorStop(0, palette.bgFrom + 'cc');
      wash.addColorStop(1, palette.bgTo + 'f2');
      context.fillStyle = wash;
      context.fillRect(0, 0, width, height);
    }
  }

  const glow = context.createRadialGradient(width * 0.9, height * 0.08, 0, width * 0.9, height * 0.08, width * 0.85);
  glow.addColorStop(0, palette.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
  const glow2 = context.createRadialGradient(width * 0.05, height * 0.95, 0, width * 0.05, height * 0.95, width * 0.7);
  glow2.addColorStop(0, palette.dark ? 'rgba(255,255,255,0.08)' : 'rgba(11,44,77,0.07)');
  glow2.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = glow2;
  context.fillRect(0, 0, width, height);
}

/** White panel with the QR code and a "Scan to open" caption. */
function qrPanel(context: CanvasRenderingContext2D, url: string, x: number, y: number, size: number, palette: Palette, fonts: Fonts, caption = 'Scan to open') {
  const captionHeight = Math.round(size * 0.2);
  withShadow(context, 'rgba(0,0,0,0.28)', 40, 14, () => {
    context.fillStyle = palette.panel;
    roundedRect(context, x, y, size, size + captionHeight, size * 0.1);
    context.fill();
  });
  try {
    // The lowest error level gives the fewest, largest squares, which is what a camera needs to read a screen.
    const matrix = qrMatrix(url, 'L');
    const inner = size - size * 0.14;
    drawQr(context, matrix, x + (size - inner) / 2, y + size * 0.07, inner, { dark: palette.qrDark, light: null, quiet: 1 });
  } catch {
    // Link too long for a QR code: leave the panel with just its caption.
  }
  setFont(context, 700, Math.round(captionHeight * 0.42), fonts.body);
  context.fillStyle = palette.panelText;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(caption, x + size / 2, y + size + captionHeight * 0.46);
  context.textAlign = 'left';
}

function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'C';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

function photoPlaceholder(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number, palette: Palette, label: string, fonts: Fonts) {
  const gradient = context.createLinearGradient(x, y, x + width, y + height);
  gradient.addColorStop(0, palette.dark ? '#2a6a9c' : '#cfdbe8');
  gradient.addColorStop(1, palette.dark ? '#143f66' : '#e9eff6');
  context.fillStyle = gradient;
  roundedRect(context, x, y, width, height, radius);
  context.fill();
  setFont(context, 800, Math.round(Math.min(width, height) * 0.3), fonts.display);
  context.fillStyle = palette.dark ? 'rgba(255,255,255,0.88)' : palette.text;
  context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText(label, x + width / 2, y + height / 2);
  context.textAlign = 'left';
}

/** Draws story content twice: once to measure it, then centred between the top and bottom app buttons. */
async function centeredInSafeZone(context: CanvasRenderingContext2D, draw: (target: CanvasRenderingContext2D) => Promise<number>, top = 340, bottom = 1610) {
  const scratch = document.createElement('canvas');
  scratch.width = context.canvas.width;
  scratch.height = context.canvas.height;
  const scratchContext = scratch.getContext('2d');
  if (!scratchContext) return;
  const end = await draw(scratchContext);
  const shift = Math.max(0, Math.round((bottom - top - (end - top)) / 2));
  context.save();
  context.translate(0, shift);
  await draw(context);
  context.restore();
}

/* ------------------------------------------------------------------ layouts */

async function drawProductStory(context: CanvasRenderingContext2D, data: ProductCardData, palette: Palette, fonts: Fonts, photo: ImageBitmap | null): Promise<number> {
  const margin = 110;

  // photo
  const photoSize = 660, photoX = (WIDTH - photoSize) / 2, photoY = 352;
  if (photo) withShadow(context, 'rgba(0,0,0,0.38)', 70, 28, () => { context.fillStyle = '#ffffff'; roundedRect(context, photoX, photoY, photoSize, photoSize, 64); context.fill(); });
  context.save();
  roundedRect(context, photoX, photoY, photoSize, photoSize, 64);
  context.clip();
  if (photo) drawCover(context, photo, photoX, photoY, photoSize, photoSize);
  else photoPlaceholder(context, photoX, photoY, photoSize, photoSize, 0, palette, initialsOf(data.title), fonts);
  context.restore();

  // price badge sitting on the photo's lower edge (any note, such as "initial", lives inside it)
  const priceFont = `800 60px ${fonts.display}`, noteFont = `700 30px ${fonts.body}`;
  const priceHeight = 112;
  context.font = priceFont;
  const priceTextWidth = context.measureText(data.priceLabel).width;
  context.font = noteFont;
  const noteWidth = data.priceNote ? context.measureText(data.priceNote).width + 16 : 0;
  const priceWidth = priceTextWidth + noteWidth + 84;
  const priceX = photoX + 36, priceY = photoY + photoSize - priceHeight / 2;
  withShadow(context, 'rgba(0,0,0,0.35)', 36, 14, () => { context.fillStyle = palette.priceBg; roundedRect(context, priceX, priceY, priceWidth, priceHeight, priceHeight / 2); context.fill(); });
  context.textBaseline = 'middle'; context.textAlign = 'left';
  context.font = priceFont; context.fillStyle = palette.priceText;
  context.fillText(data.priceLabel, priceX + 42, priceY + priceHeight / 2 + 3);
  if (data.priceNote) { context.font = noteFont; context.fillStyle = 'rgba(255,255,255,0.8)'; context.fillText(data.priceNote, priceX + 42 + priceTextWidth + 16, priceY + priceHeight / 2 + 5); }

  // chip + title across the full width
  let y = photoY + photoSize + 84;
  if (data.category) { pill(context, data.category, margin, y, { font: `700 30px ${fonts.body}`, height: 56, padX: 26, background: palette.chipBg, color: palette.chipText }); y += 56 + 20; }
  setFont(context, 800, 66, fonts.display);
  context.fillStyle = palette.text; context.textBaseline = 'alphabetic'; context.textAlign = 'left';
  const lines = wrapText(context, data.title, WIDTH - margin * 2, 2);
  lines.forEach((line, index) => context.fillText(line, margin, y + 56 + index * 76));
  y += 56 + (lines.length - 1) * 76 + 40;

  // details (left) and QR (right), kept above the bottom 300px that apps cover
  const qrSize = 236, qrCaption = Math.round(qrSize * 0.2);
  const rowTop = Math.min(y, 1612 - qrSize - qrCaption);
  const qrX = WIDTH - margin - qrSize + 6;
  const textWidth = qrX - margin - 40;
  let textY = rowTop + 30;
  if (data.campus) { setFont(context, 600, 32, fonts.body); context.fillStyle = palette.muted; context.fillText(singleLine(context, data.campus, textWidth), margin, textY); textY += 54; }
  if (data.sellerName) {
    setFont(context, 700, 34, fonts.body); context.fillStyle = palette.text;
    const name = singleLine(context, `by ${data.sellerName}`, textWidth - (data.sellerVerified ? 56 : 0));
    context.fillText(name, margin, textY);
    let cursor = margin + context.measureText(name).width + 14;
    if (data.sellerVerified) { verifiedTick(context, cursor, textY - 32, 40); cursor += 52; }
    if (data.sellerType === 'vendor' && cursor + 130 + 28 < qrX) pill(context, 'Vendor', cursor, textY - 36, { font: `700 26px ${fonts.body}`, height: 46, padX: 20, background: palette.chipBg, color: palette.chipText });
    textY += 54;
  }
  setFont(context, 600, 28, fonts.body); context.fillStyle = palette.muted;
  context.fillText(singleLine(context, shortUrl(data.url), textWidth), margin, textY + 6);

  qrPanel(context, data.url, qrX, rowTop, qrSize, palette, fonts);
  return Math.max(rowTop + qrSize + qrCaption, textY + 30);
}

async function drawProductSquare(context: CanvasRenderingContext2D, data: ProductCardData, palette: Palette, fonts: Fonts, photo: ImageBitmap | null) {
  const margin = 64;
  await drawBrand(context, margin, 58, 52, palette, fonts);

  const photoSize = 520, photoX = margin, photoY = 170;
  if (photo) withShadow(context, 'rgba(0,0,0,0.35)', 50, 20, () => { context.fillStyle = '#ffffff'; roundedRect(context, photoX, photoY, photoSize, photoSize, 48); context.fill(); });
  context.save(); roundedRect(context, photoX, photoY, photoSize, photoSize, 48); context.clip();
  if (photo) drawCover(context, photo, photoX, photoY, photoSize, photoSize); else photoPlaceholder(context, photoX, photoY, photoSize, photoSize, 0, palette, initialsOf(data.title), fonts);
  context.restore();

  const colX = photoX + photoSize + 56, colWidth = WIDTH - colX - margin;
  let y = photoY + 6;
  if (data.category) { pill(context, data.category, colX, y, { font: `700 26px ${fonts.body}`, height: 48, padX: 22, background: palette.chipBg, color: palette.chipText }); y += 48 + 24; }
  setFont(context, 800, 50, fonts.display); context.fillStyle = palette.text; context.textBaseline = 'alphabetic'; context.textAlign = 'left';
  const lines = wrapText(context, data.title, colWidth, 4);
  lines.forEach((line, index) => context.fillText(line, colX, y + 44 + index * 58));
  y += 44 + (lines.length - 1) * 58 + 40;
  const priceHeight = 92; context.font = `800 48px ${fonts.display}`;
  const priceWidth = context.measureText(data.priceLabel).width + 64;
  withShadow(context, 'rgba(0,0,0,0.28)', 28, 10, () => { context.fillStyle = palette.priceBg; roundedRect(context, colX, y, priceWidth, priceHeight, priceHeight / 2); context.fill(); });
  context.fillStyle = palette.priceText; context.textBaseline = 'middle'; context.fillText(data.priceLabel, colX + 32, y + priceHeight / 2 + 3);
  y += priceHeight + 40;
  if (data.campus) { setFont(context, 600, 28, fonts.body); context.fillStyle = palette.muted; context.textBaseline = 'alphabetic'; context.fillText(singleLine(context, data.campus, colWidth), colX, y); y += 44; }
  if (data.sellerName) {
    setFont(context, 700, 30, fonts.body); context.fillStyle = palette.text; context.textBaseline = 'alphabetic';
    const name = singleLine(context, `by ${data.sellerName}`, colWidth - (data.sellerVerified ? 50 : 0));
    context.fillText(name, colX, y);
    if (data.sellerVerified) verifiedTick(context, colX + context.measureText(name).width + 12, y - 30, 36);
  }

  const qrSize = 220, qrX = WIDTH - margin - qrSize, qrY = 752;
  qrPanel(context, data.url, qrX, qrY, qrSize, palette, fonts);
  setFont(context, 700, 34, fonts.display); context.fillStyle = palette.text; context.textBaseline = 'alphabetic'; context.textAlign = 'left';
  context.fillText('Find it on CARTOMUX', margin, 826);
  setFont(context, 600, 28, fonts.body); context.fillStyle = palette.muted;
  context.fillText(singleLine(context, shortUrl(data.url), qrX - margin - 30), margin, 872);
}

async function drawStoreStory(context: CanvasRenderingContext2D, data: StoreCardData, palette: Palette, fonts: Fonts, logo: ImageBitmap | null, photos: (ImageBitmap | null)[]): Promise<number> {
  const centerX = WIDTH / 2;

  // avatar
  const avatar = 230, avatarY = 340;
  withShadow(context, 'rgba(0,0,0,0.35)', 56, 22, () => { context.fillStyle = '#ffffff'; context.beginPath(); context.arc(centerX, avatarY + avatar / 2, avatar / 2 + 8, 0, Math.PI * 2); context.fill(); });
  context.save(); context.beginPath(); context.arc(centerX, avatarY + avatar / 2, avatar / 2, 0, Math.PI * 2); context.clip();
  if (logo) drawCover(context, logo, centerX - avatar / 2, avatarY, avatar, avatar);
  else { context.fillStyle = palette.priceBg; context.fillRect(centerX - avatar / 2, avatarY, avatar, avatar); setFont(context, 800, 104, fonts.display); context.fillStyle = palette.priceText; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(initialsOf(data.name), centerX, avatarY + avatar / 2 + 6); }
  context.restore(); context.textAlign = 'left';

  // name + description
  let y = avatarY + avatar + 86;
  setFont(context, 800, 76, fonts.display); context.fillStyle = palette.text; context.textAlign = 'center'; context.textBaseline = 'alphabetic';
  const nameLines = wrapText(context, data.name, 880, 2);
  nameLines.forEach((line, index) => context.fillText(line, centerX, y + index * 86));
  y += (nameLines.length - 1) * 86 + 62;
  if (data.description) {
    setFont(context, 500, 36, fonts.body); context.fillStyle = palette.muted;
    const lines = wrapText(context, data.description, 820, 2);
    lines.forEach((line, index) => context.fillText(line, centerX, y + index * 50));
    y += (lines.length - 1) * 50 + 52;
  }
  context.textAlign = 'left';

  // chips, centred as a row
  const chips: { text: string; icon?: 'check' }[] = [];
  if (data.verified) chips.push({ text: 'Verified', icon: 'check' });
  if (data.campus) chips.push({ text: data.campus });
  chips.push({ text: `${data.listingCount} listing${data.listingCount === 1 ? '' : 's'}` });
  const chipFont = `700 30px ${fonts.body}`;
  context.font = chipFont;
  const chipWidth = (chip: { text: string; icon?: 'check' }) => context.measureText(singleLine(context, chip.text, 420)).width + 56 + (chip.icon ? 36 : 0);
  const total = chips.reduce((sum, chip) => sum + chipWidth(chip), 0) + (chips.length - 1) * 16;
  let chipX = centerX - total / 2;
  chips.forEach(chip => {
    context.font = chipFont;
    const text = singleLine(context, chip.text, 420);
    chipX += pill(context, text, chipX, y, { font: chipFont, height: 60, padX: 28, background: chip.icon ? '#2faf7a' : palette.chipBg, color: chip.icon ? '#ffffff' : palette.chipText, icon: chip.icon, iconColor: '#ffffff' }) + 16;
  });
  y += 60 + 48;

  // product tiles
  const tiles = photos.slice(0, 3);
  if (data.photos.length > 0) {
    const count = Math.min(3, data.photos.length), gap = 26, tile = count === 3 ? 262 : 300;
    const rowWidth = tile * count + gap * (count - 1);
    let x = centerX - rowWidth / 2;
    for (let i = 0; i < count; i++) {
      withShadow(context, 'rgba(0,0,0,0.3)', 34, 14, () => { context.fillStyle = '#ffffff'; roundedRect(context, x, y, tile, tile, 36); context.fill(); });
      context.save(); roundedRect(context, x, y, tile, tile, 36); context.clip();
      if (tiles[i]) drawCover(context, tiles[i] as ImageBitmap, x, y, tile, tile); else photoPlaceholder(context, x, y, tile, tile, 0, palette, initialsOf(data.name), fonts);
      context.restore();
      const label = data.photos[i].priceLabel;
      if (label) pill(context, label, x + 14, y + tile - 14 - 48, { font: `800 26px ${fonts.display}`, height: 48, padX: 18, background: palette.priceBg, color: palette.priceText });
      x += tile + gap;
    }
    y += tile + 54;
  }

  // call to action + QR
  const qrSize = 240;
  const qrX = WIDTH - 110 - qrSize + 6, qrY = y;
  qrPanel(context, data.url, qrX, qrY, qrSize, palette, fonts);
  setFont(context, 800, 52, fonts.display); context.fillStyle = palette.text; context.textBaseline = 'alphabetic'; context.textAlign = 'left';
  context.fillText('Shop my store', 110, qrY + 70);
  setFont(context, 600, 32, fonts.body); context.fillStyle = palette.muted;
  context.fillText('on CARTOMUX', 110, qrY + 122);
  setFont(context, 600, 28, fonts.body);
  context.fillText(singleLine(context, shortUrl(data.url), qrX - 110 - 24), 110, qrY + 176);
  return qrY + qrSize + Math.round(qrSize * 0.2);
}

async function drawStoreSquare(context: CanvasRenderingContext2D, data: StoreCardData, palette: Palette, fonts: Fonts, logo: ImageBitmap | null, photos: (ImageBitmap | null)[]) {
  const margin = 64;
  await drawBrand(context, margin, 58, 52, palette, fonts);

  const avatar = 150, avatarX = margin, avatarY = 168;
  withShadow(context, 'rgba(0,0,0,0.3)', 36, 14, () => { context.fillStyle = '#ffffff'; context.beginPath(); context.arc(avatarX + avatar / 2, avatarY + avatar / 2, avatar / 2 + 6, 0, Math.PI * 2); context.fill(); });
  context.save(); context.beginPath(); context.arc(avatarX + avatar / 2, avatarY + avatar / 2, avatar / 2, 0, Math.PI * 2); context.clip();
  if (logo) drawCover(context, logo, avatarX, avatarY, avatar, avatar);
  else { context.fillStyle = palette.priceBg; context.fillRect(avatarX, avatarY, avatar, avatar); setFont(context, 800, 64, fonts.display); context.fillStyle = palette.priceText; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(initialsOf(data.name), avatarX + avatar / 2, avatarY + avatar / 2 + 4); }
  context.restore(); context.textAlign = 'left';

  const textX = avatarX + avatar + 40, textWidth = WIDTH - textX - margin;
  setFont(context, 800, 56, fonts.display); context.fillStyle = palette.text; context.textBaseline = 'alphabetic';
  const nameLines = wrapText(context, data.name, textWidth, 2);
  nameLines.forEach((line, index) => context.fillText(line, textX, avatarY + 58 + index * 64));
  const chipY = avatarY + 58 + (nameLines.length - 1) * 64 + 28;
  let chipX = textX;
  const chipFont = `700 26px ${fonts.body}`;
  if (data.verified) chipX += pill(context, 'Verified', chipX, chipY, { font: chipFont, height: 50, padX: 22, background: '#2faf7a', color: '#ffffff', icon: 'check', iconColor: '#ffffff' }) + 12;
  pill(context, `${data.listingCount} listing${data.listingCount === 1 ? '' : 's'}`, chipX, chipY, { font: chipFont, height: 50, padX: 22, background: palette.chipBg, color: palette.chipText });

  const count = Math.min(3, data.photos.length);
  const tileY = 400, gap = 28;
  if (count) {
    const tile = Math.floor((WIDTH - margin * 2 - gap * 2) / 3);
    for (let i = 0; i < count; i++) {
      const x = margin + i * (tile + gap);
      withShadow(context, 'rgba(0,0,0,0.3)', 30, 12, () => { context.fillStyle = '#ffffff'; roundedRect(context, x, tileY, tile, tile, 34); context.fill(); });
      context.save(); roundedRect(context, x, tileY, tile, tile, 34); context.clip();
      if (photos[i]) drawCover(context, photos[i] as ImageBitmap, x, tileY, tile, tile); else photoPlaceholder(context, x, tileY, tile, tile, 0, palette, initialsOf(data.name), fonts);
      context.restore();
      const label = data.photos[i].priceLabel;
      if (label) pill(context, label, x + 12, tileY + tile - 12 - 44, { font: `800 24px ${fonts.display}`, height: 44, padX: 16, background: palette.priceBg, color: palette.priceText });
    }
  }
  const qrSize = 210, qrX = WIDTH - margin - qrSize, qrY = 766;
  qrPanel(context, data.url, qrX, qrY, qrSize, palette, fonts);
  setFont(context, 800, 38, fonts.display); context.fillStyle = palette.text; context.textBaseline = 'alphabetic';
  context.fillText('Shop my store', margin, 836);
  setFont(context, 600, 28, fonts.body); context.fillStyle = palette.muted;
  context.fillText(singleLine(context, shortUrl(data.url), qrX - margin - 30), margin, 884);
}

/* ------------------------------------------------------------------ public API */

export async function renderShareCard(data: ShareCardData, options: { format: ShareFormat; theme: ShareTheme }): Promise<HTMLCanvasElement> {
  const palette = SHARE_THEMES[options.theme];
  const fonts = readFonts();
  const height = options.format === 'story' ? 1920 : 1080;
  await Promise.all([
    document.fonts.load(`800 60px ${fonts.display}`),
    document.fonts.load(`700 30px ${fonts.body}`),
    document.fonts.load(`500 30px ${fonts.body}`),
  ]).catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not create the share image.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  if (data.kind === 'product') {
    const photo = await loadBitmap(data.photoUrl);
    drawBackground(context, WIDTH, height, palette, photo);
    if (options.format === 'story') { await drawBrand(context, 110, 232, 70, palette, fonts); await centeredInSafeZone(context, target => drawProductStory(target, data, palette, fonts, photo)); }
    else await drawProductSquare(context, data, palette, fonts, photo);
    photo?.close();
  } else {
    const [logo, ...photos] = await Promise.all([loadBitmap(data.logoUrl), ...data.photos.slice(0, 3).map(photo => loadBitmap(photo.url))]);
    drawBackground(context, WIDTH, height, palette, photos[0] || null);
    if (options.format === 'story') { await drawBrand(context, WIDTH / 2, 232, 70, palette, fonts, 'center'); await centeredInSafeZone(context, target => drawStoreStory(target, data, palette, fonts, logo, photos)); }
    else await drawStoreSquare(context, data, palette, fonts, logo, photos);
    logo?.close();
    photos.forEach(photo => photo?.close());
  }
  return canvas;
}

/** PNG keeps the text crisp, which matters more here than file size. */
export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('The share image could not be created.'))), 'image/png'));
}
