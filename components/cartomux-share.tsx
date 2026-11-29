'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Image as ImageIcon, Share2, X } from 'lucide-react';

type ShareKind = 'product' | 'store';
type Props = {
  kind: ShareKind;
  title: string;
  description?: string | null;
  imageUrl?: string | null;
  url?: string;
  price?: string | null;
  category?: string | null;
  sellerName?: string | null;
  sellerVerified?: boolean;
  listingCount?: number;
};

async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / image.width, h / image.height);
  const sw = w / scale, sh = h / scale;
  const sx = (image.width - sw) / 2, sy = (image.height - sh) / 2;
  ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
}

function wrapText(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number) {
  const words = value.split(/\s+/);
  let line = '', lines = 0;
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = next;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

async function makeArtwork(props: Props, format: 'story' | 'square') {
  const width = 1080, height = format === 'story' ? 1920 : 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not prepare the share image.');

  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#071b30'); gradient.addColorStop(1, '#123e45');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(72, 210, 153, .15)';
  ctx.beginPath(); ctx.arc(920, 190, 310, 0, Math.PI * 2); ctx.fill();

  const margin = 76;
  ctx.fillStyle = '#a8f0cd'; ctx.font = '700 34px Arial, sans-serif';
  ctx.fillText('CARTOMUX', margin, 100);
  ctx.fillStyle = 'rgba(255,255,255,.68)'; ctx.font = '500 22px Arial, sans-serif';
  ctx.textAlign = 'right'; ctx.fillText(props.kind === 'product' ? 'CAMPUS MARKETPLACE' : 'OFFICIAL STOREFRONT', width - margin, 100); ctx.textAlign = 'left';

  const photoY = format === 'story' ? 210 : 150;
  const photoH = format === 'story' ? 900 : 360;
  const photoX = margin, photoW = width - margin * 2;
  if (props.imageUrl) {
    try {
      const image = await loadImage(props.imageUrl);
      ctx.save(); ctx.beginPath(); ctx.roundRect(photoX, photoY, photoW, photoH, 34); ctx.clip();
      drawCover(ctx, image, photoX, photoY, photoW, photoH); ctx.restore();
    } catch {
      ctx.fillStyle = 'rgba(255,255,255,.09)'; ctx.beginPath(); ctx.roundRect(photoX, photoY, photoW, photoH, 34); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.font = '600 26px Arial'; ctx.fillText('DISCOVER ON CARTOMUX', photoX + 34, photoY + photoH / 2);
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,.09)'; ctx.beginPath(); ctx.roundRect(photoX, photoY, photoW, photoH, 34); ctx.fill();
    ctx.fillStyle = '#a8f0cd'; ctx.font = '700 52px Arial'; ctx.fillText(props.kind === 'store' ? 'YOUR NEXT FAVOURITE STORE' : 'FIND IT ON CARTOMUX', photoX + 42, photoY + photoH / 2);
  }

  const textY = photoY + photoH + (format === 'story' ? 90 : 58);
  ctx.fillStyle = '#a8f0cd'; ctx.font = '700 24px Arial';
  ctx.fillText(props.kind === 'product' ? (props.category || 'FEATURED LISTING').toUpperCase() : 'SHOP THE COLLECTION', margin, textY);
  ctx.fillStyle = '#ffffff'; ctx.font = format === 'story' ? '700 58px Arial' : '700 42px Arial';
  wrapText(ctx, props.title, margin, textY + (format === 'story' ? 82 : 68), width - margin * 2, format === 'story' ? 68 : 48, 2);

  let detailY = textY + (format === 'story' ? 245 : 160);
  if (props.kind === 'product' && props.price) {
    ctx.fillStyle = '#ffffff'; ctx.font = format === 'story' ? '700 54px Arial' : '700 40px Arial'; ctx.fillText(props.price, margin, detailY);
    detailY += 70;
  } else if (props.kind === 'store' && typeof props.listingCount === 'number') {
    ctx.fillStyle = '#ffffff'; ctx.font = format === 'story' ? '600 32px Arial' : '600 26px Arial'; ctx.fillText(`${props.listingCount} active listing${props.listingCount === 1 ? '' : 's'}`, margin, detailY);
    detailY += format === 'story' ? 62 : 48;
  }
  if (props.sellerName) {
    ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.font = format === 'story' ? '500 28px Arial' : '500 22px Arial';
    ctx.fillText(props.kind === 'store' ? `By ${props.sellerName}` : `Seller: ${props.sellerName}`, margin, detailY);
    if (props.sellerVerified) {
      const badgeX = margin + ctx.measureText(props.kind === 'store' ? `By ${props.sellerName}` : `Seller: ${props.sellerName}`).width + 18;
      ctx.fillStyle = '#a8f0cd'; ctx.beginPath(); ctx.arc(badgeX + 13, detailY - 9, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#092238'; ctx.font = '700 18px Arial'; ctx.fillText('✓', badgeX + 7, detailY - 3);
    }
  }
  if (props.description) {
    ctx.fillStyle = 'rgba(255,255,255,.68)'; ctx.font = '400 25px Arial';
    wrapText(ctx, props.description.slice(0, 150), margin, detailY + (format === 'story' ? 58 : 45), width - margin * 2, format === 'story' ? 34 : 26, format === 'story' ? 2 : 1);
  }

  const footerY = height - (format === 'story' ? 92 : 55);
  ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(margin, footerY - (format === 'story' ? 38 : 25)); ctx.lineTo(width - margin, footerY - (format === 'story' ? 38 : 25)); ctx.stroke();
  ctx.fillStyle = '#a8f0cd'; ctx.font = format === 'story' ? '700 28px Arial' : '700 20px Arial'; ctx.fillText('LIST IT. FIND IT. GET IT.', margin, footerY);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = format === 'story' ? '500 23px Arial' : '500 18px Arial'; ctx.textAlign = 'right'; ctx.fillText('cartomux.com.ng', width - margin, footerY); ctx.textAlign = 'left';

  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not export the share image.')), 'image/png'));
  return new File([blob], `cartomux-${props.kind}-share.png`, { type: 'image/png' });
}

export default function CartomuxShare({ kind, title, description, imageUrl, url, price, category, sellerName, sellerVerified, listingCount }: Props) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<'story' | 'square'>('story');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const shareUrl = useMemo(() => url ? new URL(url, typeof window !== 'undefined' ? window.location.origin : 'https://cartomux.com.ng').toString() : (typeof window !== 'undefined' ? window.location.href : ''), [url, open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setBusy(true); setMessage(''); setFile(null);
    makeArtwork({ kind, title, description, imageUrl, url, price, category, sellerName, sellerVerified, listingCount }, format)
      .then(next => {
        if (!active) return;
        setFile(next); setPreview(URL.createObjectURL(next));
      })
      .catch(error => { if (active) setMessage(error instanceof Error ? error.message : 'Could not prepare the share image.'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [open, format, kind, title, description, imageUrl, price, category, sellerName, sellerVerified, listingCount, url]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function share() {
    if (!shareUrl) return;
    const text = kind === 'product' ? `${title} on CARTOMUX — ${shareUrl}` : `Explore ${title} on CARTOMUX — ${shareUrl}`;
    try {
      if (file && navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title, text, url: shareUrl, files: [file] });
        setOpen(false);
      } else if (navigator.share) {
        await navigator.share({ title, text, url: shareUrl });
        setOpen(false);
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setMessage('Link copied. Download the artwork to attach it to your post or status.');
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') setMessage('Sharing was not completed. You can download the artwork and copy the link instead.');
    }
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(shareUrl); setMessage('Link copied to clipboard.'); }
    catch { setMessage(shareUrl); }
  }

  function download() {
    if (!file) return;
    const href = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = href; anchor.download = file.name; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  return <>
    <button type="button" className="toolBtn" onClick={() => setOpen(true)}><Share2 size={19} /> Share</button>
    {open && <div className="sheetOverlay shareOverlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="sheet cartomuxShareSheet" role="dialog" aria-modal="true" aria-labelledby="cartomux-share-title">
        <div className="shareSheetHead">
          <div><span className="eyebrow">CARTOMUX SHARE</span><h2 id="cartomux-share-title">Make it worth sharing.</h2><p>Choose a format, preview your artwork, then share it anywhere.</p></div>
          <button type="button" className="shareClose" aria-label="Close share preview" onClick={() => setOpen(false)}><X size={20}/></button>
        </div>
        <div className="shareFormats" role="group" aria-label="Artwork format">
          <button type="button" className={format === 'story' ? 'active' : ''} onClick={() => setFormat('story')}><span className="formatStory"/>Story <small>9:16</small></button>
          <button type="button" className={format === 'square' ? 'active' : ''} onClick={() => setFormat('square')}><span className="formatSquare"/>Square <small>1:1</small></button>
        </div>
        <div className={`shareArtworkPreview ${format}`}>
          {busy ? <div className="shareLoading"><ImageIcon size={24}/> Preparing your artwork…</div> : preview ? <img src={preview} alt={`CARTOMUX ${kind} share artwork preview`}/> : <div className="shareLoading">{message || 'Artwork preview unavailable.'}</div>}
        </div>
        {message && <p className="shareFeedback" role="status">{message}</p>}
        <div className="shareActions">
          <button type="button" className="btn light" onClick={copyLink}><Copy size={17}/> Copy link</button>
          <button type="button" className="btn light" disabled={!file || busy} onClick={download}><Download size={17}/> Save image</button>
          <button type="button" className="btn green" disabled={busy || !file} onClick={share}><Share2 size={17}/> Share now</button>
        </div>
        <p className="shareHint"><Check size={14}/> Your artwork includes a CARTOMUX identity and destination link.</p>
      </section>
    </div>}
  </>;
}
