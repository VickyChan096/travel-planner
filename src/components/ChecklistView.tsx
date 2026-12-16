import React, { useState } from 'react';
import { ChecklistEntry, ChecklistInput, PACKING, TODO, TripData } from '../data/tripApi';
import { shortDate } from '../data/tripView';
import { ChecklistFormModal } from './ChecklistFormModal';
import { DeleteModal } from './Modals';
import { SyncStatus } from './SyncStatus';
import { useToast } from './Toast';
import { Check, CheckSquare, ChevronDown, Edit3, Luggage, Plus, Search, Trash2 } from 'lucide-react';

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
    <div className={`pl-1 pr-2 flex items-center ${entry.done ? 'bg-slate-50/60' : ''}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={entry.done}
        onClick={() => onToggle(entry)}
        className="flex-1 min-w-0 flex items-start gap-3 text-left p-3 cursor-pointer"
      >
        <span
          className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
            entry.done ? 'border-[#1f7766] bg-[#1f7766] text-white' : 'border-slate-300 bg-white'
          }`}
        >
          {entry.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
        </span>
        <span className="min-w-0">
          <span className={`block text-base break-words ${entry.done ? 'text-slate-400 line-through' : 'text-slate-900 font-medium'}`}>
            {isTodo && entry.important && (
              <span className="inline-block w-2 h-2 mr-1.5 mb-0.5 rounded-full bg-red-500 ring-2 ring-red-100" title="重要" aria-label="重要" />
            )}
            {entry.title}
          </span>
          {details.length > 0 && <span className="block text-sm text-slate-500 break-words">{details.join('・')}</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={() => onEdit(entry)}
        className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
        title="編輯"
        aria-label={`編輯${entry.title}`}
      >
        <Edit3 className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => onDelete(entry)}
        className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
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
  icon: React.ReactNode;
  entries: ChecklistEntry[];
  isOpenAtStart?: boolean;
  addLabel: string;
  onAdd: () => void;
  children: React.ReactNode;
}

const Panel: React.FC<PanelProps> = ({ title, icon, entries, isOpenAtStart = false, addLabel, onAdd, children }) => {
  const [isExpanded, setIsExpanded] = useState(isOpenAtStart);
  return (
    <section className="bg-white rounded-lg border border-slate-200">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-5 sm:p-6 flex items-center gap-2.5 text-left cursor-pointer"
      >
        <span className="w-9 h-9 rounded-lg bg-[#1f7766]/10 text-[#1f7766] flex items-center justify-center shrink-0">{icon}</span>
        <span className="text-base font-bold text-slate-900 truncate">{title}</span>
        <span className="text-sm font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 shrink-0">
          {entries.filter((entry) => entry.done).length} / {entries.length}
        </span>
        <ChevronDown className={`ml-auto w-4 h-4 text-slate-400 shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
      </button>
      {isExpanded && (
        <div className="px-5 pb-5 sm:px-6 sm:pb-6 space-y-4">
          {children}
          <button
            type="button"
            onClick={onAdd}
            className="w-full flex items-center justify-center py-3 px-4 rounded-lg bg-[#1f7766] hover:bg-[#175d50] text-white text-base font-bold transition cursor-pointer"
          >
            <Plus className="w-5 h-5 mr-1.5" />
            {addLabel}
          </button>
        </div>
      )}
    </section>
  );
};

const LIST_CLASS = 'border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100';
const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="py-4 text-center text-sm text-slate-400">{children}</p>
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
        icon={<CheckSquare className="w-5 h-5" />}
        entries={todos}
        isOpenAtStart
        addLabel="新增待辦事項"
        onAdd={() => setEditing({ kind: TODO, owner: '' })}
      >
        {todos.length >= SEARCH_MIN_ITEMS && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="搜尋待辦事項"
              placeholder="搜尋待辦事項"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-[#1f7766]"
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
            icon={<Luggage className="w-5 h-5" />}
            entries={entries}
            addLabel="新增行李"
            onAdd={() => setEditing({ kind: PACKING, owner })}
          >
            {entries.length === 0 && <Empty>還沒有行李項目</Empty>}
            {categories.map((category) => (
              <div key={category}>
                <h3 className="mb-1.5 text-sm font-bold text-slate-600">{category || '未分類'}</h3>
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
        <p role="status" className="h-9 flex items-center justify-center text-sm text-slate-400">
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
