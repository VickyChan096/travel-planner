import React, { useState } from 'react';
import { ChecklistEntry, ChecklistInput, PACKING, TODO, TripData } from '../data/tripApi';
import { shortDate } from '../data/tripView';
import { ChecklistFormModal } from './ChecklistFormModal';
import { DeleteModal, FIELD_CLASS } from './Modals';
import { SyncStatus } from './SyncStatus';
import { useToast } from './Toast';
import { Check, ChevronDown, Edit3, Plus, Search, Trash2 } from 'lucide-react';

const SEARCH_MIN_ITEMS = 6; // 項目不多時不需要搜尋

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

const EntryRow: React.FC<EntryRowProps> = ({ entry, onToggle, onEdit, onDelete }) => {
  const isTodo = entry.kind !== PACKING;
  const details = isTodo ? [entry.category, entry.owner, entry.dueDate && `${shortDate(entry.dueDate)} 前`].filter(Boolean) : [];
  return (
    <div className="flex items-center">
      <button
        type="button"
        role="checkbox"
        aria-checked={entry.done}
        onClick={() => onToggle(entry)}
        className="flex-1 min-w-0 flex items-start gap-3 text-left py-3 pr-2 cursor-pointer"
      >
        <span
          className={`mt-1 w-5 h-5 rounded-box border border-line-strong flex items-center justify-center shrink-0 ${
            entry.done ? 'bg-invert text-on-invert' : ''
          }`}
        >
          {entry.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
        </span>
        <span className="min-w-0">
          <span className={`block text-body break-words ${entry.done ? 'text-muted-foreground line-through' : 'font-medium'}`}>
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
          {details.length > 0 && <span className="block text-small text-muted-foreground break-words">{details.join('・')}</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={() => onEdit(entry)}
        className="w-11 h-11 rounded-button flex items-center justify-center hover:bg-subtle cursor-pointer shrink-0"
        title="編輯"
        aria-label={`編輯${entry.title}`}
      >
        <Edit3 className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => onDelete(entry)}
        className="-mr-3 w-11 h-11 rounded-button flex items-center justify-center hover:bg-subtle cursor-pointer shrink-0"
        title="刪除"
        aria-label={`刪除${entry.title}`}
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
};

interface PanelProps {
  title: string;
  entries: ChecklistEntry[];
  isOpenAtStart?: boolean;
  addLabel: string;
  onAdd: () => void;
  children: React.ReactNode;
}

const Panel: React.FC<PanelProps> = ({ title, entries, isOpenAtStart = false, addLabel, onAdd, children }) => {
  const [isExpanded, setIsExpanded] = useState(isOpenAtStart);
  return (
    <section className="border-t-[3px] border-line-strong">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full min-h-[44px] py-4 flex items-baseline gap-3 text-left cursor-pointer"
      >
        <span className="font-display text-section font-black break-words min-w-0">{title}</span>
        <span className="text-body text-muted-foreground tabular-nums shrink-0">
          {entries.filter((entry) => entry.done).length} / {entries.length}
        </span>
        <ChevronDown className={`ml-auto w-5 h-5 self-center shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
      </button>
      {isExpanded && (
        <div className="pb-6 space-y-5">
          {children}
          <button
            type="button"
            onClick={onAdd}
            className="btn btn-primary"
          >
            <Plus className="w-5 h-5" />
            {addLabel}
          </button>
        </div>
      )}
    </section>
  );
};

const LIST_CLASS = 'border-y border-line divide-y divide-line';
const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="py-2 text-muted-foreground">{children}</p>
);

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
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<ChecklistEntry | null>(null);
  const [toast, showToast] = useToast();

  const packing = data.checklist.filter((entry) => entry.kind === PACKING);
  const todos = data.checklist.filter((entry) => entry.kind !== PACKING);
  const keyword = query.trim().toLowerCase();
  const visibleTodos = todos
    .filter((entry) => [entry.title, entry.category, entry.owner].some((text) => text.toLowerCase().includes(keyword)))
    .sort(byUrgency);

  // 每個人一份行李清單；沒填負責人的另外列出，避免看不到
  const owners = [...new Set([...data.trip.members, ...packing.map((entry) => entry.owner).filter(Boolean)])];
  const packingOwners = owners.length === 0 || packing.some((entry) => !entry.owner) ? [...owners, ''] : owners;

  const rowActions = { onToggle, onEdit: setEditing, onDelete: setDeleting };

  return (
    <div className="space-y-6">
      <Panel
        title="待辦事項"
        entries={todos}
        isOpenAtStart
        addLabel="新增待辦事項"
        onAdd={() => setEditing({ kind: TODO, owner: '' })}
      >
        {todos.length >= SEARCH_MIN_ITEMS && (
          <div className="relative">
            <Search className="w-4 h-4 absolute left-0 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="搜尋待辦事項"
              placeholder="搜尋待辦事項"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`${FIELD_CLASS} !pl-7`}
            />
          </div>
        )}
        {visibleTodos.length > 0 ? (
          <div className={LIST_CLASS}>
            {visibleTodos.map((entry) => (
              <EntryRow key={entry.id} entry={entry} {...rowActions} />
            ))}
          </div>
        ) : (
          <Empty>{todos.length ? '沒有符合的待辦事項' : '還沒有待辦事項'}</Empty>
        )}
      </Panel>

      {packingOwners.map((owner) => {
        const entries = packing.filter((entry) => entry.owner === owner);
        const categories = [...new Set(entries.map((entry) => entry.category))];
        return (
          <Panel
            key={owner}
            title={owner ? `${owner} 的行李` : owners.length ? '未指定的行李' : '行李清單'}
            entries={entries}
            addLabel="新增行李"
            onAdd={() => setEditing({ kind: PACKING, owner })}
          >
            {entries.length === 0 && <Empty>還沒有行李項目</Empty>}
            {categories.map((category) => (
              <div key={category}>
                <h3 className="mb-1.5 text-small font-bold">{category || '未分類'}</h3>
                <div className={LIST_CLASS}>
                  {entries
                    .filter((entry) => entry.category === category)
                    .map((entry) => (
                      <EntryRow key={entry.id} entry={entry} {...rowActions} />
                    ))}
                </div>
              </div>
            ))}
          </Panel>
        );
      })}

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
