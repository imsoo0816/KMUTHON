import { useCallback, useEffect, useRef, useState } from 'react';
import { imageUrl } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { Photo } from '../lib/types';
import { SheetPortal } from './SheetPortal';

type Shared = { file: File; url: string };

/** Photo id → a File of the original image, loaded ahead so share() runs straight from the tap
 *  (iOS Safari refuses navigator.share once an await has used up the user gesture). */
function useOriginal(photo: Photo | undefined) {
  const [shared, setShared] = useState<Shared | null>(null);
  useEffect(() => {
    if (!photo) return;
    let active = true; let url = '';
    setShared(null);
    fetch(imageUrl(photo.imageUrl)).then(r => { if (!r.ok) throw new Error(); return r.blob(); }).then(blob => {
      if (!active) return;
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      const stamp = (photo.capturedAt || photo.uploadedAt).slice(0, 10).replaceAll('-', '');
      url = URL.createObjectURL(blob);
      setShared({ file: new File([blob], `catchup_${stamp}_${photo.id.slice(0, 6)}.${ext}`, { type: blob.type || 'image/jpeg' }), url });
    }).catch(() => { /* the buttons report it when tapped */ });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [photo]);
  return shared;
}

const touchDevice = () => matchMedia('(pointer: coarse)').matches;
const canShareFile = (file: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
function saveFile(shared: Shared) {
  const a = document.createElement('a'); a.href = shared.url; a.download = shared.file.name;
  document.body.append(a); a.click(); a.remove();
}

function ShareIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 15V3.5" /><path d="m7.5 8 4.5-4.5L16.5 8" /><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16" />
  </svg>;
}
function DownloadIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3.5V15" /><path d="m7.5 10.5 4.5 4.5 4.5-4.5" /><path d="M5 17v1.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V17" />
  </svg>;
}
function Arrow({ dir }: { dir: 'prev' | 'next' }) {
  return <svg width="15" height="26" viewBox="0 0 15 26" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {dir === 'prev' ? <path d="M12.5 2 2.5 13l10 11" /> : <path d="m2.5 2 10 11-10 11" />}
  </svg>;
}

/** Full-frame photo viewer: the photo large in the middle, ‹ › to move through the list, and round share and save
 *  buttons below it. Tapping the dimmed background closes it. */
export function PhotoViewer({ photos, index, onIndex, onClose, caption }: {
  photos: Photo[]; index: number; onIndex: (i: number) => void; onClose: () => void; caption?: (p: Photo) => string;
}) {
  const { notify } = useApp();
  const photo = photos[index];
  const shared = useOriginal(photo);
  const [menu, setMenu] = useState(false);
  const touch = useRef<number | null>(null);
  const hasPrev = index > 0; const hasNext = index < photos.length - 1;
  const move = useCallback((step: number) => {
    const next = index + step;
    if (next >= 0 && next < photos.length) { setMenu(false); onIndex(next); }
  }, [index, photos.length, onIndex]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (menu) setMenu(false); else onClose(); }
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === 'ArrowRight') move(1);
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [menu, move, onClose]);
  if (!photo) return null;

  function share(target: 'chatgpt' | 'kakao') {
    setMenu(false);
    if (!shared) { notify('사진을 불러오는 중이에요. 잠시 후 다시 눌러 주세요.'); return; }
    const app = target === 'chatgpt' ? 'ChatGPT' : '카카오톡';
    if (canShareFile(shared.file)) {
      // The system share sheet is the only way a web page can hand an image to another app.
      navigator.share({ files: [shared.file], title: '수업 판서 사진' })
        .catch((e: unknown) => { if ((e as Error)?.name !== 'AbortError') notify(`${app}에 공유하지 못했어요.`); });
      return;
    }
    if (target === 'chatgpt') {
      saveFile(shared); window.open('https://chatgpt.com/', '_blank', 'noopener');
      notify('사진을 저장했어요. ChatGPT 대화창에 첨부해 주세요.');
    } else notify('카카오톡 공유는 휴대폰에서 할 수 있어요.');
  }
  function download() {
    setMenu(false);
    if (!shared) { notify('사진을 불러오는 중이에요. 잠시 후 다시 눌러 주세요.'); return; }
    // On iPhone a page can only reach the photo library through the share sheet ("이미지 저장").
    if (touchDevice() && canShareFile(shared.file)) {
      navigator.share({ files: [shared.file] }).catch((e: unknown) => { if ((e as Error)?.name !== 'AbortError') notify('사진을 저장하지 못했어요.'); });
      return;
    }
    saveFile(shared); notify('사진을 저장했어요.');
  }

  return <SheetPortal>
    <div className="viewer" role="dialog" aria-modal="true" aria-label="사진 크게 보기" onClick={() => { if (menu) setMenu(false); else onClose(); }}>
      <div className="viewer-stage">
        <button type="button" className="viewer-nav viewer-nav--prev" aria-label="이전 사진" disabled={!hasPrev} onClick={e => { e.stopPropagation(); move(-1); }}><Arrow dir="prev" /></button>
        <figure className="viewer-photo" onClick={e => e.stopPropagation()}
          onTouchStart={e => { touch.current = e.touches[0].clientX; }}
          onTouchEnd={e => { if (touch.current === null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1); }}>
          <img key={photo.id} src={imageUrl(photo.imageUrl)} alt={caption?.(photo) || '판서 사진'} draggable={false} />
        </figure>
        <button type="button" className="viewer-nav viewer-nav--next" aria-label="다음 사진" disabled={!hasNext} onClick={e => { e.stopPropagation(); move(1); }}><Arrow dir="next" /></button>
      </div>
      <p className="viewer-caption" aria-live="polite">{caption?.(photo)}<span>{index + 1} / {photos.length}</span></p>
      <div className="viewer-actions" onClick={e => e.stopPropagation()}>
        <div className="viewer-share">
          <button type="button" className="viewer-action" aria-label="공유" aria-expanded={menu} onClick={() => setMenu(m => !m)}><ShareIcon /></button>
          {menu && <div className="viewer-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => share('chatgpt')}><span className="viewer-menu-icon viewer-menu-icon--gpt" aria-hidden="true">AI</span>ChatGPT에게 공유</button>
            <button type="button" role="menuitem" onClick={() => share('kakao')}><span className="viewer-menu-icon viewer-menu-icon--kakao" aria-hidden="true">TALK</span>카카오톡에 공유</button>
          </div>}
        </div>
        <button type="button" className="viewer-action" aria-label="사진첩에 저장" onClick={download}><DownloadIcon /></button>
      </div>
    </div>
  </SheetPortal>;
}
