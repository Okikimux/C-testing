'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Loader2, MessageCircle, Send, Share2, X } from 'lucide-react';
import type { ShareFormat, ShareTheme } from '../lib/share-card';
import { SHARE_THEMES } from '../lib/share-card';
import type { ShareBundle } from '../lib/share-data';

const THEME_ORDER: ShareTheme[] = ['navy', 'green', 'light'];

/** Camera-style glyph for Instagram (lucide no longer ships brand icons). */
function InstagramGlyph({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" /></svg>;
}

/** Phones: the system share sheet understands image files (WhatsApp Status, Instagram Stories, TikTok...). */
function canShareFile(file: File): boolean {
  try { return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }); } catch { return false; }
}
const isMobileDevice = () => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

export function ShareSheet({ bundle, onClose }: { bundle: ShareBundle; onClose: () => void }) {
  const [format, setFormat] = useState<ShareFormat>('story');
  const [theme, setTheme] = useState<ShareTheme>('navy');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [rendering, setRendering] = useState(true);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [fileShare, setFileShare] = useState(false);
  const [mobile, setMobile] = useState(false);
  const requestId = useRef(0);
  const urlRef = useRef('');
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    setMobile(isMobileDevice());
    setFileShare(canShareFile(new File([new Blob(['x'], { type: 'image/png' })], 'test.png', { type: 'image/png' })));
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheetRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); };
  }, []);

  // Draw the card whenever the format or colour changes. Older drawings are ignored.
  useEffect(() => {
    const id = ++requestId.current;
    setRendering(true);
    setProblem('');
    (async () => {
      try {
        const { renderShareCard, canvasToPng } = await import('../lib/share-card');
        const canvas = await renderShareCard(bundle.data, { format, theme });
        const png = await canvasToPng(canvas);
        if (id !== requestId.current) return;
        setBlob(png);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = URL.createObjectURL(png);
        setPreviewUrl(urlRef.current);
        setRendering(false);
      } catch (error) {
        if (id !== requestId.current) return;
        setProblem(error instanceof Error ? error.message : 'The share image could not be created.');
        setRendering(false);
      }
    })();
  }, [bundle, format, theme]);

  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const fileName = `${bundle.filename}-${format}.png`;
  const makeFile = () => (blob ? new File([blob], fileName, { type: 'image/png' }) : null);
  const say = (message: string) => { setNotice(message); };

  const saveImage = useCallback(() => {
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  }, [blob, fileName]);

  async function copyLink() {
    try { await navigator.clipboard.writeText(bundle.link); say('Link copied. On Instagram, add it as a Link sticker.'); }
    catch { say(`Copy this link: ${bundle.link}`); }
  }

  async function shareToStory() {
    const file = makeFile();
    if (!file) return;
    setBusy('story');
    try {
      if (canShareFile(file)) {
        await navigator.share({ files: [file], title: bundle.title, text: bundle.caption });
        say('Shared. Add the link as a sticker so people can tap it.');
      } else {
        saveImage();
        say('Image saved. Open WhatsApp, Instagram or TikTok and add it to your story.');
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') { saveImage(); say('Sharing was not available, so the image was saved instead.'); }
    } finally { setBusy(''); }
  }

  function shareWhatsApp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(bundle.caption)}`, '_blank', 'noopener,noreferrer');
  }

  function openInstagram() {
    if (!saveImage()) return;
    say('Image saved. Opening Instagram: pick it from your gallery and add the link sticker.');
    setTimeout(() => { window.location.href = 'instagram://story-camera'; }, 700);
  }

  const ready = !!blob && !rendering;
  return createPortal(
    <div className="sheetOverlay shareOverlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={sheetRef} tabIndex={-1} className="sheet shareSheet" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <div className="sheetHead">
          <span className="sheetIcon"><Share2 size={22} /></span>
          <div className="sheetTitle"><h3 id="share-title">Share</h3><p>Post it to your story, or send the link.</p></div>
          <button type="button" className="iconBtn" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="shareBody">
          <div className="sharePreviewCol">
            <div className={`sharePreview ${format}`}>
              {previewUrl && <img src={previewUrl} alt="Preview of your share image" className={rendering ? 'busy' : ''} />}
              {rendering && <span className="sharePreviewLoading"><Loader2 size={26} className="spin" /> Designing your card...</span>}
              {problem && !rendering && <span className="sharePreviewLoading error">{problem}</span>}
            </div>
          </div>

          <div className="shareControls">
            <div className="shareOptions">
              <div className="shareOptionGroup">
                <span className="shareOptionLabel">Size</span>
                <div className="segmented" role="group" aria-label="Image size">
                  <button type="button" className={format === 'story' ? 'active' : ''} onClick={() => setFormat('story')}>Story</button>
                  <button type="button" className={format === 'square' ? 'active' : ''} onClick={() => setFormat('square')}>Square post</button>
                </div>
              </div>
              <div className="shareOptionGroup">
                <span className="shareOptionLabel">Colour</span>
                <div className="themeSwatches" role="radiogroup" aria-label="Card colour">
                  {THEME_ORDER.map(key => (
                    <button key={key} type="button" role="radio" aria-checked={theme === key} aria-label={SHARE_THEMES[key].label} className={`themeSwatch ${theme === key ? 'selected' : ''}`} onClick={() => setTheme(key)}>
                      <span style={{ background: key === 'light' ? 'linear-gradient(135deg,#fbfcfe,#dfe8f1)' : `linear-gradient(135deg, ${SHARE_THEMES[key].bgFrom}, ${SHARE_THEMES[key].bgTo})` }} />
                      {theme === key && <Check size={14} strokeWidth={3} />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button type="button" className="btn green full shareMain" onClick={shareToStory} disabled={!ready || busy === 'story'}>
              {busy === 'story' ? <Loader2 size={18} className="spin" /> : fileShare ? <Send size={18} /> : <Download size={18} />}
              {fileShare ? 'Share to story' : 'Save story image'}
            </button>
            <p className="shareHint">{fileShare ? 'Pick WhatsApp, Instagram or TikTok in the next screen, then choose Status or Story.' : 'Save the image, then add it to your WhatsApp Status, Instagram or TikTok story.'}</p>

            <div className="shareTiles">
              <button type="button" className="shareTile" onClick={shareWhatsApp}><span className="shareTileIcon whatsapp"><MessageCircle size={20} /></span>WhatsApp<small>Send link</small></button>
              {mobile && <button type="button" className="shareTile" onClick={openInstagram} disabled={!ready}><span className="shareTileIcon instagram"><InstagramGlyph size={20} /></span>Instagram<small>Save + open</small></button>}
              <button type="button" className="shareTile" onClick={copyLink}><span className="shareTileIcon"><Copy size={20} /></span>Copy link<small>For stickers</small></button>
              <button type="button" className="shareTile" onClick={() => { if (saveImage()) say('Image saved to your downloads.'); }} disabled={!ready}><span className="shareTileIcon"><Download size={20} /></span>Save image<small>PNG</small></button>
            </div>
            <p className="shareNotice" role="status" aria-live="polite">{notice}</p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A button that opens the share sheet. Pass `bundle` when the data is ready, or `load` to fetch it when tapped. */
export function ShareStoryButton({ bundle, load, className = 'toolBtn', children, onError }: { bundle?: ShareBundle | null; load?: () => Promise<ShareBundle>; className?: string; children: React.ReactNode; onError?: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<ShareBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const active = bundle || loaded;

  async function start() {
    if (bundle || loaded) { setOpen(true); return; }
    if (!load) return;
    setLoading(true);
    try { setLoaded(await load()); setOpen(true); }
    catch (error) { onError?.(error instanceof Error ? error.message : 'Sharing is not available right now.'); }
    finally { setLoading(false); }
  }
  const close = useCallback(() => setOpen(false), []);
  return <>
    <button type="button" className={className} onClick={start} disabled={loading} aria-haspopup="dialog">{loading ? <Loader2 size={18} className="spin" /> : children}</button>
    {open && active && <ShareSheet bundle={active} onClose={close} />}
  </>;
}
