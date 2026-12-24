import React, { useState } from 'react';
import { ChecklistEntry, ChecklistInput, PACKING, TODO, TripData } from '../data/tripApi';
import { DayInfo, shortDate } from '../data/tripView';
import { ChecklistFormModal } from './ChecklistFormModal';
import { DayPills } from './DayPills';
import { DeleteModal } from './Modals';
import { SectionHeading } from './SectionHeading';
import { SyncStatus } from './SyncStatus';
import { useToast } from './Toast';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';

const SEARCH_MIN_ITEMS = 6; // 項目不多時不需要搜尋
const TODO_TAB = 'todo';

interface ChecklistViewProps {
  data: TripData;
  isLoading: boolean;
  savingCount: number; // 還在背景存檔的勾選數
  onReload: () => void;
  onToggle: (entry: ChecklistEntry) => void;
  onSave: (item: ChecklistInput, existing?: ChecklistEntry) => Promise<unknown>;
  onDelete: (entry: ChecklistEntry) => Promise<unknown>;
}

/** 正在編輯的項目；新增時先帶入類型和負責人。 */
type Editing = ChecklistEntry | Pick<ChecklistEntry, 'kind' | 'owner'>;

interface EntryRowProps {
  entry: ChecklistEntry;
  onToggle: (entry: ChecklistEntry) => void;
  onEdit: (entry: ChecklistEntry) => void;
  onDelete: (entry: ChecklistEntry) => void;
}

/** 帳本的一列：勾選和名稱，待辦多了類別、負責人、期限三欄（手機寫在名稱下面），最右邊是編輯和刪除 */
const EntryRow: React.FC<EntryRowProps> = ({ entry, onToggle, onEdit, onDelete }) => {
  const isTodo = entry.kind !== PACKING;
  const due = entry.dueDate && `${shortDate(entry.dueDate)} 前`;
  const muted = entry.done ? 'text-muted-foreground' : '';
  return (
    <tr className="border-b border-line align-top">
      <td className="py-3">
        <label className="flex items-start gap-3 cursor-pointer">
          <Checkbox checked={entry.done} onCheckedChange={() => onToggle(entry)} className="mt-1" />
          <span className="min-w-0">
            <span className={`block break-words ${entry.done ? 'text-muted-foreground line-through' : 'font-bold'}`}>
              {isTodo && entry.important && (
                <span
                  className="inline-flex w-[18px] h-[18px] mr-1.5 rounded-full bg-invert text-on-invert text-small font-bold leading-none items-center justify-center align-[-2px]"
                  title="重要"
                  role="img"
                  aria-label="重要"
                >
                  !
                </span>
              )}
              {entry.title}
            </span>
            {isTodo && (entry.category || entry.owner) && (
              <span className="tablet:hidden block text-small text-muted-foreground break-words">{[entry.category, entry.owner].filter(Boolean).join('・')}</span>
            )}
          </span>
        </label>
      </td>
      {isTodo && (
        <>
          <td className={`hidden tablet:table-cell py-3 pl-4 ${muted}`}>{entry.category}</td>
          <td className={`hidden tablet:table-cell py-3 pl-4 ${muted}`}>{entry.owner}</td>
          <td className={`py-3 pl-4 text-right whitespace-nowrap tabular-nums ${muted}`}>{due}</td>
        </>
      )}
      <td className="py-1.5 pl-2 tablet:pl-4">
        <span className="flex -mr-[12px] desktop:-mr-[8px]">
          <Button type="button" onClick={() => onEdit(entry)} variant="ghost" size="icon" title="編輯" aria-label={`編輯${entry.title}`}>
            <Edit3 />
          </Button>
          <Button type="button" onClick={() => onDelete(entry)} variant="ghost" size="icon" title="刪除" aria-label={`刪除${entry.title}`}>
            <Trash2 />
          </Button>
        </span>
      </td>
    </tr>
  );
};

const countOf = (entries: ChecklistEntry[]) => `${entries.filter((entry) => entry.done).length} / ${entries.length}`;

/** 未完成的排前面，期限近的優先；其他維持試算表裡的順序。 */
const byUrgency = (a: ChecklistEntry, b: ChecklistEntry) =>
  Number(a.done) - Number(b.done) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999');

export const ChecklistView: React.FC<ChecklistViewProps> = ({
  data,
  isLoading,
  savingCount,
  onReload,
  onToggle,
  onSave,
  onDelete,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState(TODO_TAB);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<ChecklistEntry | null>(null);
  const [toast, showToast] = useToast();

  const packing = data.checklist.filter((entry) => entry.kind === PACKING);
  const todos = data.checklist.filter((entry) => entry.kind !== PACKING);

  // 每個人一份行李清單；沒填負責人的另外列出，避免看不到
  const owners = [...new Set([...data.trip.members, ...packing.map((entry) => entry.owner).filter(Boolean)])];
  const packingOwners = owners.length === 0 || packing.some((entry) => !entry.owner) ? [...owners, ''] : owners;
  const packingName = (owner: string) => (owner ? `${owner}的行李` : owners.length ? '未指定的行李' : '行李清單');
  const packingOf = (owner: string) => packing.filter((entry) => entry.owner === owner);

  // 切換的那一排：待辦，加上每個人的行李。第二行是完成幾項
  const tabs: DayInfo[] = [
    { key: TODO_TAB, number: null, label: '待辦事項', dateStr: countOf(todos) },
    ...packingOwners.map((owner) => ({ key: `p:${owner}`, number: null, label: packingName(owner), dateStr: countOf(packingOf(owner)) })),
  ];
  const activeTab = tabs.some((item) => item.key === tab) ? tab : TODO_TAB; // 人被移除時回到待辦
  const isTodoTab = activeTab === TODO_TAB;
  const owner = activeTab.slice(2);

  const keyword = query.trim().toLowerCase();
  const visibleTodos = todos
    .filter((entry) => [entry.title, entry.category, entry.owner].some((text) => text.toLowerCase().includes(keyword)))
    .sort(byUrgency);
  const entries = isTodoTab ? visibleTodos : packingOf(owner);
  // 待辦分成還沒做和做完了；行李照類別分段
  const groups = isTodoTab
    ? [
        { name: '還沒做', items: entries.filter((entry) => !entry.done) },
        { name: '做完了', items: entries.filter((entry) => entry.done) },
      ].filter(({ items }) => items.length > 0)
    : [...new Set(entries.map((entry) => entry.category))].map((category) => ({
        name: category || '未分類',
        items: entries.filter((entry) => entry.category === category),
      }));
  const hasGroupNames = !isTodoTab || groups.length > 1;

  const left = data.checklist.filter((entry) => !entry.done);
  const nextDue = todos.filter((entry) => !entry.done && entry.dueDate).sort(byUrgency)[0];
  const addLabel = isTodoTab ? '新增待辦事項' : '新增行李';
  const rowActions = { onToggle, onEdit: setEditing, onDelete: setDeleting };

  return (
    <div className="space-y-8">
      {/* 帳本的封面：還有幾項沒完成，旁邊是每個人的行李收到哪裡 */}
      <header data-reveal className="grid gap-6 tablet:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] tablet:items-start">
        <div>
          <h2 className="text-small text-muted-foreground">還沒完成</h2>
          <p className="font-display text-title font-black tabular-nums">{left.length} 項</p>
          <p className="mt-1 text-small text-muted-foreground break-words">
            {left.length === 0
              ? '全部準備好了'
              : `待辦 ${left.filter((entry) => entry.kind !== PACKING).length} 項、行李 ${left.filter((entry) => entry.kind === PACKING).length} 項`}
            {nextDue && `，最近要在 ${shortDate(nextDue.dueDate)} 前「${nextDue.title}」`}
          </p>
        </div>

        <section className="pt-4 border-t border-line tablet:pt-0 tablet:pl-6 tablet:border-t-0 tablet:border-l">
          <h3 className="text-small text-muted-foreground">行李準備</h3>
          <ul className="mt-1 divide-y divide-line">
            {packingOwners.map((name) => {
              const items = packingOf(name);
              const ratio = items.length ? items.filter((entry) => entry.done).length / items.length : 0;
              return (
                <li key={name}>
                  <button type="button" onClick={() => setTab(`p:${name}`)} className="group w-full py-2 flex items-center gap-3 text-left cursor-pointer">
                    <span className="font-bold break-all group-hover:underline underline-offset-4">{name || packingName(name)}</span>
                    <span className="flex-1 h-[3px] bg-line" aria-hidden="true">
                      <span className="block h-full bg-ink" style={{ width: `${ratio * 100}%` }} />
                    </span>
                    <span className="font-bold tabular-nums shrink-0">{countOf(items)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </header>

      <section>
        <SectionHeading
          title={tabs.find((item) => item.key === activeTab)!.label}
          hasLine
          isActionNear
          className="mb-4"
          action={
            <>
              <Button
                type="button"
                onClick={() => setEditing({ kind: isTodoTab ? TODO : PACKING, owner: isTodoTab ? '' : owner })}
                variant="ghost"
                size="icon"
                title={addLabel}
                aria-label={addLabel}
                className="shrink-0 text-ink"
              >
                <Plus className="size-6" />
              </Button>
              {isTodoTab && todos.length >= SEARCH_MIN_ITEMS && (
                <span className="relative ml-auto w-40 shrink-0">
                  <Search className="w-4 h-4 absolute left-0 top-1/2 -translate-y-1/2" />
                  <Input type="search" aria-label="搜尋待辦事項" placeholder="搜尋" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-6" />
                </span>
              )}
            </>
          }
        />

        <DayPills days={tabs} activeKey={activeTab} onSelect={setTab} />

        {entries.length === 0 ? (
          <p className="mt-4 py-8 border-y border-line text-muted-foreground">
            {isTodoTab && todos.length ? '沒有符合的待辦事項' : '還沒有項目，點標題旁的 + 新增'}
          </p>
        ) : (
          <table className="mt-4 w-full border-collapse">
            <thead className="text-small text-muted-foreground">
              <tr className="border-b border-line-strong">
                <th scope="col" className="py-2 text-left font-normal">項目</th>
                {isTodoTab && (
                  <>
                    <th scope="col" className="hidden tablet:table-cell py-2 pl-4 text-left font-normal w-24">類別</th>
                    <th scope="col" className="hidden tablet:table-cell py-2 pl-4 text-left font-normal w-24">負責</th>
                    <th scope="col" className="py-2 pl-4 text-right font-normal">期限</th>
                  </>
                )}
                <th scope="col" className="w-0 py-2"><span className="sr-only">編輯或刪除</span></th>
              </tr>
            </thead>
            {groups.map(({ name, items }) => (
              <tbody key={name} data-reveal>
                {hasGroupNames && (
                  <tr className="border-b border-line">
                    <th scope="colgroup" colSpan={5} className="pt-5 pb-2 text-left font-bold">
                      {name}
                      <span className="ml-2 text-small font-normal text-muted-foreground tabular-nums">{items.length} 項</span>
                    </th>
                  </tr>
                )}
                {items.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} {...rowActions} />
                ))}
              </tbody>
            ))}
            <tfoot>
              <tr className="border-t-[3px] border-double border-line-strong font-bold">
                <td colSpan={5} className="py-3 text-right tabular-nums">
                  {keyword && isTodoTab ? '符合的' : ''}完成 {countOf(entries)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      {savingCount > 0 ? (
        <p role="status" className="h-9 flex items-center justify-center text-small text-muted-foreground">
          正在存到試算表，還有 {savingCount} 項…
        </p>
      ) : (
        <SyncStatus isLoading={isLoading} onReload={onReload} />
      )}

      {editing && (
        <ChecklistFormModal
          data={data}
          start={editing}
          onClose={() => setEditing(null)}
          onSave={async (items) => {
            if ('id' in editing) {
              await onSave(items[0], editing);
            } else {
              for (const item of items) {
                // 一次加給多人時，略過已經有的人；中途失敗再按一次儲存也不會重複
                const isDuplicate = packing.some((entry) => entry.owner === item.owner && entry.title === item.title);
                if (items.length === 1 || !isDuplicate) await onSave(item);
              }
            }
            setEditing(null);
            showToast('id' in editing ? '已儲存修改' : `已新增「${items[0].title}」`);
          }}
        />
      )}
      {deleting && (
        <DeleteModal
          title="確定要刪除這個項目嗎？"
          name={deleting.title}
          warning="試算表裡的資料也會一起刪除。"
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            await onDelete(deleting);
            setDeleting(null);
            showToast(`已刪除「${deleting.title}」`);
          }}
        />
      )}
      {toast}
    </div>
  );
};
