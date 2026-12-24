import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

// 參考 wedding.s-tmro.com 的動態：桌機滑順的慣性捲動、捲到才淡入的內容

const prefersMotion = () => matchMedia('(prefers-reduced-motion: no-preference)').matches;

let lenis: Lenis | null = null;

/** 桌機用滑鼠滾輪時，捲動帶一點慣性、慢慢停下。觸控和要求減少動態時維持原本的捲動 */
export function startSmoothScroll(): () => void {
  if (!prefersMotion() || !matchMedia('(pointer: fine)').matches) return () => {};
  lenis = new Lenis({
    autoRaf: true,
    lerp: 0.1,
    allowNestedScroll: true, // 左欄、彈出視窗裡自己能捲的地方照常捲
    prevent: (node) => Boolean(node.closest('.maplibregl-map, [data-lenis-prevent]')), // 地圖的滾輪是縮放
    virtualScroll: () => !document.querySelector('[role="dialog"], [role="alertdialog"]'), // 彈出視窗開著時，後面的頁面不要動
  });
  return () => {
    lenis?.destroy();
    lenis = null;
  };
}

/** 捲到頁面的某個高度。慣性捲動開著時交給它，才不會和還在滑的慣性互相拉扯 */
export function scrollPage(top: number, isSmooth = true) {
  const target = Math.max(0, Math.round(top)); // 停在整數像素，框線和字才不會落在半格上變糊
  if (lenis) lenis.scrollTo(target, { immediate: !isSmooth, force: true });
  else window.scrollTo({ top: target, behavior: isSmooth ? 'smooth' : 'instant' });
}

/** 捲到才淡入：加上 data-reveal 的元素第一次進入畫面時由下往上淡入，只播一次 */
export function startReveal(root: HTMLElement): () => void {
  if (!prefersMotion()) return () => {};
  root.setAttribute('data-reveal-ready', '');
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-revealed', '');
        io.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px' }
  );
  const watch = () => root.querySelectorAll('[data-reveal]:not([data-revealed])').forEach((el) => io.observe(el));
  watch();
  const mo = new MutationObserver(watch); // 換天、新增項目時會有新的元素
  mo.observe(root, { childList: true, subtree: true });
  return () => {
    io.disconnect();
    mo.disconnect();
    root.removeAttribute('data-reveal-ready');
  };
}

