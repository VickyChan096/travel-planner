import React, { lazy, Suspense, useState } from 'react';
import { ChevronDown, Edit3, Ellipsis, Eye, Layers, LayoutList, Plus, RefreshCw, RotateCcw, Trash2, UserPlus, X } from 'lucide-react';
import { Copied, Demo, Section } from './parts';
import { DATA } from './data';
import { ChecklistFormModal } from '../src/components/ChecklistFormModal';
import { ChecklistView } from '../src/components/ChecklistView';
import { ColorPicker } from '../src/components/ColorPicker';
import { DayPills } from '../src/components/DayPills';
import { ExpenseFormModal } from '../src/components/ExpenseFormModal';
import { ExpenseTracker } from '../src/components/ExpenseTracker';
import { GoogleIcon } from '../src/components/GoogleIcon';
import { GoogleMapsRouteMap } from '../src/components/GoogleMapsRouteMap';
import { Header } from '../src/components/Header';
import { ImageLightboxModal } from '../src/components/ImageLightboxModal';
import { CurrencySelect, DeleteModal, Field, FormActions, LeaveModal, Modal, Picker, SpotFormModal, ThemeFormModal, TicketFormModal, toOptions, TripFormModal } from '../src/components/Modals';
import { SectionHeading } from '../src/components/SectionHeading';
import { SpotBadge, SpotCard } from '../src/components/SpotCard';
import { SyncStatus } from '../src/components/SyncStatus';
import { TicketPanel, TicketStack } from '../src/components/TicketPanel';
import { useToast } from '../src/components/Toast';
import { TripCover, TripStamp } from '../src/components/TripCover';
import { buildDays } from '../src/data/tripView';
import { Button } from '../src/components/ui/button';
import { Checkbox } from '../src/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../src/components/ui/dropdown-menu';
import { Input } from '../src/components/ui/input';
import { Textarea } from '../src/components/ui/textarea';
import { NavigationTab } from '../src/types';
import './example.css';
import '../src/components/trip-desk.css';
import 'maplibre-gl/dist/maplibre-gl.css';

const TripFileModal = lazy(() => import('../src/components/TripFileModal'));

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 800));
const noop = () => {};
const days = buildDays(DATA);

const SECTIONS = [
  ['notes', '注意事項'], ['fonts', 'Fonts 字級'], ['colors', 'Colors 顏色'], ['buttons', 'Buttons 按鈕'], ['icon-buttons', 'Icon Button 圖示按鈕'],
  ['input', 'Input 輸入框'], ['select', 'Select 下拉選單'], ['textarea', 'Textarea 多行輸入'], ['date', 'DatePicker 日期時間'],
  ['checkbox', 'Checkbox 勾選'], ['chip', 'Chip 標籤選取'], ['color', 'ColorPicker 代表色'], ['tabs', 'Tab 分頁'], ['panel', 'Panel 收合區塊'],
  ['badge', 'Badge 編號與封面'], ['message', 'Message 訊息與讀取'], ['dialog', 'Dialog 彈出視窗'], ['blocks', '整塊的畫面元件'],
];

const COLORS = [
  ['page', '頁面底色'], ['surface', '視窗底色'], ['subtle', '滑過'], ['ink', '文字'], ['muted-foreground', '次要文字'],
  ['line', '分隔線'], ['line-strong', '粗線、輸入框底線'], ['invert', '主要按鈕'], ['invert-hover', '主要按鈕滑過'], ['disabled', '停用'],
  ['on-disabled', '停用文字'], ['trip', '旅行代表色'], ['accent-blue', '點綴藍，指定才用'], ['accent-yellow', '點綴黃，指定才用'], ['accent-red', '點綴紅，指定才用'],
];

const FONTS = [
  ['text-figure font-black', '12', '第幾天的大數字，手機 130px、其他 200px'],
  ['text-title font-black', '頁面大標', '手機 36px、其他 48px'],
  ['text-section font-black', '章節標題', '30px'],
  ['text-place font-black', '地點名稱', '26px'],
  ['text-note', '旅伴寫的話', '20px'],
  ['text-body', '內文、按鈕、輸入框', '16px'],
  ['text-small', '日期、欄位名稱、提示', '14px，全站最小'],
];


const PickerDemo: React.FC<{ options: string[]; className?: string }> = ({ options, className }) => {
  const [value, setValue] = useState(options[0]);
  return <Picker value={value} onChange={setValue} options={toOptions(options)} className={className} />;
};

type Dialog = 'modal' | 'delete' | 'deleteName' | 'leave' | 'trip' | 'spot' | 'theme' | 'ticket' | 'expense' | 'todo' | 'file' | 'lightbox';
const DIALOGS: [Dialog, string][] = [
  ['modal', 'Modal 空白視窗'], ['delete', 'DeleteModal 刪除'], ['deleteName', 'DeleteModal 要輸入名稱'], ['leave', 'LeaveModal 離開'],
  ['trip', 'TripFormModal 旅行'], ['spot', 'SpotFormModal 行程'], ['theme', 'ThemeFormModal 每日主題'], ['ticket', 'TicketFormModal 交通票券'], ['expense', 'ExpenseFormModal 支出'], ['todo', 'ChecklistFormModal 待辦'],
  ['file', 'TripFileModal 匯入'], ['lightbox', 'ImageLightboxModal 看照片'],
];

const CheckLine: React.FC<{ label: string; checked: boolean; onChange: (checked: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2.5 min-h-[44px] cursor-pointer">
    <Checkbox checked={checked} onCheckedChange={onChange} />
    {label}
  </label>
);

function CurrencyDemo() {
  const [value, setValue] = useState('JPY');
  return <CurrencySelect value={value} onChange={setValue} />;
}

function ChipDemo() {
  const [selected, setSelected] = useState(['小美']);
  return ['小美', '阿德', '小華'].map((name) => {
    const isSelected = selected.includes(name);
    return (
      <button
        key={name}
        type="button"
        aria-pressed={isSelected}
        onClick={() => setSelected(isSelected ? selected.filter((item) => item !== name) : [...selected, name])}
        className={`min-h-[44px] px-4 rounded-button border cursor-pointer ${
          isSelected ? 'border-invert bg-invert text-on-invert font-bold' : 'border-line hover:bg-subtle'
        }`}
      >
        {name}
      </button>
    );
  });
}

export function Example() {
  const [isNight, setIsNight] = useState(false);
  const [hasOutline, setHasOutline] = useState(false);
  const [isImportant, setIsImportant] = useState(true);
  const [color, setColor] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [dayKey, setDayKey] = useState<string | null>(days[0].key);
  const [tab, setTab] = useState<NavigationTab>('itinerary');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [checklist, setChecklist] = useState(DATA.checklist);
  const [toast, showToast] = useToast();
  const data = { ...DATA, checklist };

  const close = () => setDialog(null);
  const save = async () => {
    await wait();
    close();
    showToast('示範完成，沒有寫入資料');
  };
  const reload = () => {
    setIsLoading(true);
    wait().then(() => setIsLoading(false));
  };
  const toggleNight = (next: boolean) => {
    setIsNight(next);
    if (next) document.documentElement.dataset.theme = 'night';
    else delete document.documentElement.dataset.theme;
  };

  return (
    <div
      className={`min-h-screen bg-page text-ink font-body text-body ${hasOutline ? 'show-outline' : ''}`}
      style={color ? ({ '--trip': color } as React.CSSProperties) : undefined}
    >
      <div className="max-w-[1320px] mx-auto px-5 desktop:px-10 desktop:grid desktop:grid-cols-[200px_minmax(0,1fr)] desktop:gap-14">
        <nav aria-label="元件目錄" className="pt-10 desktop:sticky desktop:top-0 desktop:h-screen desktop:overflow-y-auto desktop:pb-10">
          <p className="text-place font-black">Example</p>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 desktop:block">
            {SECTIONS.map(([id, title]) => (
              <li key={id}>
                <a href={`#${id}`} className="block py-1 text-small text-muted-foreground hover:text-ink hover:underline underline-offset-4">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <main className="pt-10 pb-40 min-w-0">
          <Section id="notes" title="注意事項">
            <ol className="list-decimal pl-5 space-y-1">
              <li>這一頁只在本機開發時看得到，不會發佈到網站。</li>
              <li>
                版面：手機（不加前綴）、平板 <code>tablet:</code> 640px 起、桌機 <code>desktop:</code> 1100px 起。有些頁面還在用{' '}
                <code>sm: md: lg:</code>。
              </li>
              <li>字最小 14px；輸入框固定 16px，避免 iPhone 自動放大畫面。</li>
              <li>介面只用黑灰白，不用陰影；方框是直角，按鈕是全圓，彈出視窗是 6px 圓角。</li>
              <li>
                標示 <Copied /> 的樣式是直接寫在各頁面裡，還不是共用元件。這裡是照抄的，原本的地方改了，這裡不會跟著變。
              </li>
              <li>其他項目就是 App 正在用的元件，改了 src 裡的檔案，這裡會一起變。</li>
            </ol>
            <div className="mt-5 flex flex-wrap gap-x-8">
              <CheckLine label="夜間配色" checked={isNight} onChange={toggleNight} />
              <CheckLine label="顯示元件外框" checked={hasOutline} onChange={setHasOutline} />
            </div>
            <p className="text-small text-muted-foreground">夜間配色目前只有登入和選旅行的畫面會用到，進入旅行後都是白天。</p>
          </Section>

          <Section id="fonts" title="Fonts 字級">
            <div className="divide-y divide-line border-y border-line">
              {FONTS.map(([className, text, note]) => (
                <div key={className} className="py-4 tablet:grid tablet:grid-cols-[240px_1fr] items-center gap-6">
                  <p className="text-small text-muted-foreground">
                    <code className="block text-ink">{className.split(' ')[0]}</code>
                    {note}
                  </p>
                  <p className={`${className} py-2`}>{text}</p>
                </div>
              ))}
              <div className="py-4 tablet:grid tablet:grid-cols-[240px_1fr] items-center gap-6">
                <p className="text-small text-muted-foreground">
                  <code className="block text-ink">--type-masthead</code>
                  Bodoni Moda，只給開場標題
                </p>
                <p className="text-title" style={{ fontFamily: 'var(--type-masthead)' }}>
                  Travel <span style={{ fontWeight: 800 }}>Planner</span>
                </p>
              </div>
            </div>
          </Section>

          <Section id="colors" title="Colors 顏色">
            <div className="grid grid-cols-2 tablet:grid-cols-3 desktop:grid-cols-5 gap-x-4 gap-y-6">
              {COLORS.map(([name, note]) => (
                <div key={name}>
                  <div className="h-16 border border-line" style={{ backgroundColor: `var(--${name})` }} />
                  <p className="mt-1.5 text-small font-bold">--{name}</p>
                  <p className="text-small text-muted-foreground">{note}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="buttons" title="Buttons 按鈕" note="手機和平板高 44px，桌機 32px。">
            {([['default', '主要動作'], ['outline', '次要動作'], ['ghost', '最不重要的動作']] as const).map(([variant, note]) => (
              <Demo key={variant} name={variant} note={note}>
                <Button variant={variant}>一般</Button>
                <Button variant={variant}><Plus />有圖示</Button>
                <Button variant={variant} disabled><RefreshCw className="animate-spin" />儲存中…</Button>
                <Button variant={variant} disabled>停用</Button>
              </Demo>
            ))}
            <Demo name='size="lg"' note="登入用，桌機也是大顆"><Button size="lg">開始使用</Button></Demo>
          </Section>

          <Section id="icon-buttons" title="Icon Button 圖示按鈕">
            <Demo name='size="icon"' note="編輯、刪除、關閉、重新載入、頁首">
              <Button variant="ghost" size="icon" aria-label="編輯"><Edit3 /></Button>
              <Button variant="ghost" size="icon" aria-label="刪除"><Trash2 /></Button>
              <Button variant="ghost" size="icon" aria-label="關閉"><X /></Button>
              <Button variant="ghost" size="icon" aria-label="Google Maps"><GoogleIcon /></Button>
              <Button variant="outline" size="icon" aria-label="更多"><LayoutList /></Button>
            </Demo>
            <Demo name='size="icon-lg"' note="行程頁右下角的浮動按鈕">
              <Button variant="outline" size="icon-lg" aria-label="回到圖台"><Layers /></Button>
              <Button size="icon-lg" aria-label="回到上方"><ChevronDown className="rotate-180" /></Button>
            </Demo>
            <Demo name="地圖控制 36px" note="還沒換，選取時反白" isCopied>
              <div className="flex flex-col bg-surface border border-line-strong divide-y divide-line">
                <button type="button" aria-label="放大" className="w-9 h-9 flex items-center justify-center hover:bg-subtle cursor-pointer"><Plus className="w-4 h-4" /></button>
                <button type="button" aria-label="圖層" className="w-9 h-9 flex items-center justify-center bg-invert text-on-invert cursor-pointer"><Layers className="w-4 h-4" /></button>
              </div>
            </Demo>
            <Demo name="看照片的工具列" note="同一個按鈕，白色圖示">
              <div className="flex gap-1.5 p-2 bg-black">
                <Button variant="ghost" size="icon" aria-label="還原" className="text-white hover:bg-white/20"><RotateCcw /></Button>
                <Button variant="ghost" size="icon" aria-label="關閉照片" className="text-white hover:bg-white/20"><X /></Button>
              </div>
            </Demo>
          </Section>

          <Section id="input" title="Input 輸入框" note="shadcn/ui 的 Input，外觀是底線，輸入中時變粗。">
            <div className="demo grid tablet:grid-cols-2 gap-x-10 gap-y-6">
              <Field label="一般"><Input defaultValue="東京" /></Field>
              <Field label="必填" required><Input placeholder="如：桃園兩日遊" /></Field>
              <Field label="數字"><Input type="number" placeholder="0" /></Field>
              <Field label="網址"><Input type="url" placeholder="https://" /></Field>
              <Field label="可以選，也可以自己輸入">
                <Input list="example-list" placeholder="證件" />
                <datalist id="example-list">
                  <option value="證件" />
                  <option value="電器" />
                </datalist>
              </Field>
              <Field label="停用"><Input disabled defaultValue="不能改" /></Field>
            </div>
            <Demo name="密碼和顯示按鈕" note="登入畫面" isCopied>
              <div className="relative w-full max-w-[400px]">
                <Field label="通行碼">
                  <Input type="password" autoComplete="off" defaultValue="example" className="pr-11" />
                </Field>
                <Button variant="ghost" size="icon" aria-label="顯示通行碼" className="absolute right-0 bottom-0"><Eye /></Button>
              </div>
            </Demo>
          </Section>

          <Section id="select" title="Select 下拉選單" note="shadcn/ui 的 Select，平常和輸入框一樣是底線，展開是黑框線的清單。">
            <div className="demo grid tablet:grid-cols-2 gap-x-10 gap-y-6">
              <Field label="表單裡的選單">
                <PickerDemo options={['景點', '餐廳', '購物', '住宿']} />
              </Field>
              <Field label="CurrencySelect 幣別"><CurrencyDemo /></Field>
            </div>
            <Demo name="DropdownMenu" note="選旅行清單的「⋯」，收納其他操作">
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="其他操作" />}><Ellipsis /></DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem><UserPlus />複製邀請</DropdownMenuItem>
                  <DropdownMenuItem><Edit3 />編輯</DropdownMenuItem>
                  <DropdownMenuItem><Trash2 />刪除</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </Demo>
            <Demo name="篩選用的小選單" note="記帳頁的類別">
              <PickerDemo options={['全類別', '餐飲', '交通']} className="w-auto" />
            </Demo>
          </Section>

          <Section id="textarea" title="Textarea 多行輸入">
            <Field label="說明"><Textarea rows={3} placeholder="想記下來的事" /></Field>
          </Section>

          <Section id="date" title="DatePicker 日期時間" note="外觀和 Input 相同，選擇器是瀏覽器原生的，手機會跳出系統自己的畫面。">
            <div className="demo grid tablet:grid-cols-2 gap-x-10 gap-y-6">
              <Field label="日期"><Input type="date" defaultValue="2027-04-03" /></Field>
              <Field label="時間"><Input type="time" defaultValue="09:30" /></Field>
            </div>
          </Section>

          <Section id="checkbox" title="Checkbox 勾選" note="shadcn/ui 的 Checkbox，表單和事項清單共用。">
            <Demo name="Checkbox" note="點文字也可以勾選">
              <CheckLine label="標記為重要" checked={isImportant} onChange={setIsImportant} />
              <Checkbox disabled aria-label="停用" />
            </Demo>
          </Section>

          <Section id="chip" title="Chip 標籤選取">
            <Demo name="Chips" note="記帳的付款人和分攤的人" isCopied><ChipDemo /></Demo>
          </Section>

          <Section id="color" title="ColorPicker 代表色" note="選了之後，這一頁用到代表色的地方會一起換。">
            <ColorPicker value={color} onChange={setColor} />
          </Section>

          <Section id="tabs" title="Tab 分頁">
            <Demo name="DayPills" note="選第幾天，底線用代表色"><DayPills days={days} activeKey={dayKey} onSelect={setDayKey} /></Demo>
            <Demo name="Header" note="頁首和主要分頁" isWide>
              <Header currentTab={tab} onSelectTab={setTab} data={DATA} isOwner onLeave={noop} />
            </Demo>
          </Section>

          <Section id="heading" title="SectionHeading 區塊標題">
            <Demo name="hasLine" note="上面有粗線，用來分開區塊" isWide><SectionHeading title="行程細節" hasLine /></Demo>
            <Demo name="action" note="右邊可以放按鈕或選單" isWide><SectionHeading title="全部明細" action={<Button type="button"><Plus />新增</Button>} /></Demo>
            <Demo name="isActionNear" note="圖示按鈕緊跟在標題後面" isWide><SectionHeading title="行程清單" isActionNear action={<Button type="button" variant="ghost" size="icon" aria-label="新增"><Plus className="size-6" /></Button>} /></Demo>
          </Section>

          <Section id="panel" title="Panel 收合區塊" note="事項頁的收合區塊是另一種寫法，請看最下面的「事項頁」。">
            <Demo name="TicketPanel" note="交通票券，點開看內容" isWide><TicketPanel tickets={DATA.tickets} onEdit={noop} onDelete={noop} /></Demo>
            <Demo name="TicketStack" note="桌機當天票券，兩張以上在右邊露出後面那張的一點點，點開看全部">
              <TicketStack tickets={DATA.tickets.slice(0, 1)} dayLabel="第一天" onEdit={noop} onDelete={noop} />
              <TicketStack tickets={DATA.tickets} dayLabel="第三天" onEdit={noop} onDelete={noop} />
            </Demo>
          </Section>

          <Section id="badge" title="Badge 編號與封面">
            <Demo name="SpotBadge" note="行程編號，沒有編號的是備案"><SpotBadge label="1" /><SpotBadge label="12" /><SpotBadge /></Demo>
            <Demo name="TripStamp" note="選旅行清單的小郵票，有封面就放照片"><TripStamp trip={{ ...DATA.trip, cover: DATA.spots[0].image }} /><TripStamp trip={DATA.trip} /></Demo>
            <Demo name="TripCover" note="頁首的旅行封面，有兩種大小，沒有圖就顯示第一個字"><TripCover trip={DATA.trip} /><TripCover trip={DATA.trip} isSmall /></Demo>
          </Section>

          <Section id="message" title="Message 訊息與讀取">
            <Demo name="alert-text" note="錯誤訊息"><p className="alert-text">儲存失敗，請稍後再試</p></Demo>
            <Demo name="Toast" note="完成後從上方出現"><Button variant="outline" onClick={() => showToast('已複製邀請')}>顯示 Toast</Button></Demo>
            <Demo name="SyncStatus" note="資料更新狀態，按圖示看讀取中的樣子"><SyncStatus isLoading={isLoading} onReload={reload} /></Demo>
            <Demo name="沒有資料" isCopied><p className="py-2 text-muted-foreground">還沒有支出，點上面的按鈕開始記帳</p></Demo>
            <Demo name="讀取中" isCopied><RefreshCw className="w-6 h-6 animate-spin" />正在讀取行程…</Demo>
          </Section>

          <Section id="dialog" title="Dialog 彈出視窗" note="shadcn/ui 的 Dialog，按 Esc 或點旁邊也能關閉。按儲存或刪除都只是示範，不會動到資料。">
            <div className="flex flex-wrap gap-3">
              {DIALOGS.map(([id, label]) => (
                <Button key={id} variant="outline" onClick={() => setDialog(id)}>{label}</Button>
              ))}
            </div>
          </Section>

          <Section id="blocks" title="整塊的畫面元件" note="登入、選旅行和地球是占滿整個畫面的元件，請直接看首頁。">
            <Demo name="SpotCard" note="行程卡片" isWide>
              {DATA.spots.map((spot, i) => (
                <SpotCard
                  key={spot.id}
                  spot={spot}
                  number={spot.status === '備案' ? undefined : i + 1}
                  onFocusOnMap={noop}
                  onOpenImage={() => setDialog('lightbox')}
                  onEdit={() => setDialog('spot')}
                  onDelete={() => setDialog('delete')}
                />
              ))}
            </Demo>
            <Demo name="GoogleMapsRouteMap" note="行程清單和地圖" isWide><GoogleMapsRouteMap day={days[0]} allSpots={DATA.spots} onSelectSpot={noop} /></Demo>
            <Demo name="ExpenseTracker" note="記帳頁" isWide>
              <ExpenseTracker data={data} isLoading={isLoading} onReload={reload} onSave={wait} onDelete={wait} />
            </Demo>
            <Demo name="ChecklistView" note="事項頁" isWide>
              <ChecklistView
                data={data}
                isLoading={isLoading}
                savingCount={0}
                onReload={reload}
                onToggle={(entry) => setChecklist((prev) => prev.map((item) => (item.id === entry.id ? { ...item, done: !item.done } : item)))}
                onSave={wait}
                onDelete={wait}
              />
            </Demo>
          </Section>
        </main>
      </div>

      {dialog === 'modal' && (
        <Modal title="標題" maxWidth="max-w-lg" isBusy={false} onClose={close} footer={<FormActions formId="example-form" isBusy={false} error="錯誤訊息會顯示在這裡" onClose={close} />}>
          <form id="example-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); close(); }}>
            <Field label="欄位"><Input /></Field>
          </form>
        </Modal>
      )}
      {(dialog === 'delete' || dialog === 'deleteName') && (
        <DeleteModal title="確定要刪除嗎？" name="淺草寺" warning="試算表裡的資料也會一起刪除。" mustTypeName={dialog === 'deleteName'} onClose={close} onDelete={save} />
      )}
      {dialog === 'leave' && <LeaveModal onClose={close} onLeave={close} />}
      {dialog === 'trip' && <TripFormModal trip={DATA.trip} canSetPlace onClose={close} onSave={save} />}
      {dialog === 'spot' && <SpotFormModal hasLinksColumn spot={DATA.spots[0]} days={days} defaultDate={days[0].key} onLocate={async () => ({ lat: 35.7156, lng: 139.7745, address: '東京都台東区上野公園', name: '上野公園', isExact: true })} onClose={close} onSave={save} />}
      {dialog === 'theme' && <ThemeFormModal day={days[0]} onClose={close} onSave={save} />}
      {dialog === 'ticket' && <TicketFormModal ticket={DATA.tickets[0]} days={days} defaultDate={days[0].key} onClose={close} onSave={save} />}
      {dialog === 'expense' && <ExpenseFormModal data={DATA} expense={DATA.expenses[0]} days={days} defaultDate={days[0].key} onClose={close} onSave={save} />}
      {dialog === 'todo' && <ChecklistFormModal data={DATA} start={DATA.checklist[0]} onClose={close} onSave={save} />}
      {dialog === 'file' && (
        <Suspense fallback={null}>
          <TripFileModal data={DATA} canEditTrip onClose={close} onImport={save} />
        </Suspense>
      )}
      {dialog === 'lightbox' && <ImageLightboxModal isOpen imageUrl={DATA.spots[0].image} title="範例照片" onClose={close} />}
      {toast}
    </div>
  );
}

