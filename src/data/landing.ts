/**
 * 從開場畫面進入行程頁的交接：
 * 地球停在目的地，畫面縮進行程頁的地圖框；行程頁的地圖先擺成和地球一樣的鏡頭，
 * 等開場畫面淡掉，再轉正、拉遠到第一天的範圍。
 */
export interface Camera {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

const PLACED = 'trip-landing-placed';
const LANDED = 'trip-landed';
let isPending = false;
let camera: Camera | null = null;

export const landing = {
  /** 開場畫面要交接給行程頁的地圖：地圖先等著 */
  start: () => {
    isPending = true;
    camera = null;
  },
  isPending: () => isPending,
  /** 行程頁的地圖要先擺成的鏡頭 */
  camera: () => camera,
  place: (next: Camera) => {
    camera = next;
    window.dispatchEvent(new Event(PLACED));
  },
  onPlace: (run: () => void) => {
    window.addEventListener(PLACED, run);
    return () => window.removeEventListener(PLACED, run);
  },
  /** 交接完成，行程頁的地圖可以出發了 */
  finish: () => {
    if (!isPending) return;
    isPending = false;
    window.dispatchEvent(new Event(LANDED));
  },
  onFinish: (run: () => void) => {
    window.addEventListener(LANDED, run);
    return () => window.removeEventListener(LANDED, run);
  },
};
