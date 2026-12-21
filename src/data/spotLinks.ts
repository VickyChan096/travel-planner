import { Spot } from './tripApi';

export interface SpotLink {
  name: string;
  url: string;
}

export const MAX_LINKS = 3;
export const URL_PATTERN = /(https?:\/\/[^\s，。、；）」]+)/;

/** 整行就是一個連結：「名稱：網址」或只有網址 */
function readLink(line: string): SpotLink | null {
  const match = line.match(/^\s*[•*-]?\s*(?:(.*\S)\s*[：:]\s*)?(https?:\/\/\S+)\s*$/);
  return match && !URL_PATTERN.test(match[1] || '') ? { name: match[1] || '', url: match[2] } : null;
}

const writeLink = ({ name, url }: SpotLink) => (name ? `${name}：${url}` : url);

/** 沒填名稱時顯示網站 */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** 連結和說明分開。以前的連結是寫在說明裡，也一起拿出來；超過三個的留在說明裡 */
export function readNotes(spot: Pick<Spot, 'description' | 'links'>): { text: string; links: SpotLink[] } {
  const links = (spot.links || '').split('\n').map(readLink).filter((link) => link !== null).slice(0, MAX_LINKS);
  const lines = spot.description.split('\n').filter((line) => {
    const link = links.length < MAX_LINKS && readLink(line);
    if (link) links.push(link);
    return !link;
  });
  return { text: lines.join('\n').trim(), links };
}

/** 存檔用。舊版腳本沒有「相關連結」欄位，送過去會不見，所以改寫在說明裡 */
export function writeNotes(text: string, links: SpotLink[], hasLinksColumn: boolean): Pick<Spot, 'description' | 'links'> {
  const lines = links.map(({ name, url }) => writeLink({ name: name.trim(), url: url.trim() })).filter(Boolean);
  return hasLinksColumn ? { description: text, links: lines.join('\n') } : { description: [text, ...lines].filter(Boolean).join('\n') };
}
