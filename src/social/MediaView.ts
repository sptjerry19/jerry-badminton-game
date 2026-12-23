import { button, h } from './dom';
import { errorText } from './JbamClient';
import { safeMediaUrl } from './links';
import type { Media, SocialApi } from './SocialApi';

/** Picture or video of a message. Signed addresses run out, so a failed load asks once for a new one. */
export function mediaView(api: SocialApi, first: Media, loaded: () => void): HTMLElement {
  const node = h('div', 'jb-media');
  let position = 0;
  const problem = (text: string) => node.replaceChildren(h('p', '', text), button('Thử lại', () => void refresh(true)));
  const refresh = async (automatic: boolean) => {
    try { show(await api.media(first.id), automatic); } catch (error) { problem(errorText(error)); }
  };
  const show = (media: Media, mayRefresh: boolean) => {
    const url = safeMediaUrl(media.url, location.origin);
    if (media.status !== 'ready') { problem(media.status === 'processing' ? 'Video đang được xử lý…' : 'Không xử lý được tệp này.'); return; }
    const failed = () => { if (mayRefresh) void refresh(false); else problem('Không tải được ảnh hoặc video.'); };
    if (!url) { failed(); return; }
    if (media.kind === 'video') {
      const video = h('video');
      video.controls = true; video.playsInline = true; video.preload = 'metadata'; video.ariaLabel = 'Video trong tin nhắn';
      video.poster = safeMediaUrl(media.poster, location.origin) ?? '';
      video.onloadedmetadata = () => { if (position) video.currentTime = position; loaded(); };
      video.ontimeupdate = () => { position = video.currentTime; };
      video.onerror = failed; video.src = url;
      node.replaceChildren(video);
      return;
    }
    const image = h('img');
    image.alt = 'Ảnh trong tin nhắn'; image.onload = loaded; image.onerror = failed; image.src = url;
    const open = button('', () => enlarge(node, image.src));
    open.ariaLabel = 'Xem ảnh lớn'; open.append(image);
    node.replaceChildren(open);
  };
  show(first, true);
  return node;
}
/** Show an already loaded picture over the whole screen. */
function enlarge(node: HTMLElement, url: string): void {
  const dialog = h('dialog', 'jb-media-large'), image = h('img'), opener = document.activeElement;
  image.src = url; image.alt = 'Ảnh trong tin nhắn';
  const close = button('Đóng', () => dialog.close());
  // Escape closes the picture and leaves the drawer open.
  dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); dialog.close(); } });
  dialog.onclick = event => { if (event.target === dialog || event.target === image) dialog.close(); };
  dialog.onclose = () => { dialog.remove(); if (opener instanceof HTMLElement) opener.focus({ preventScroll: true }); };
  dialog.append(image, close);
  node.append(dialog);
  dialog.showModal();
}
