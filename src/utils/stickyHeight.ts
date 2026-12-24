export const DAY_BAR_HEIGHT = 72; // 桌機當天標題縮小後的高度，含底線

/** 固定在上方的東西有多高：桌機是小標題列（有出現時）加天數那排，手機是頁首加天數那排 */
export function stickyHeight(hasDayBar = false): number {
  const read = (name: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
  const isDesktop = matchMedia('(min-width: 1100px)').matches;
  return read('--day-pills-h') + (isDesktop ? (hasDayBar ? DAY_BAR_HEIGHT : 0) : read('--app-header-h'));
}
