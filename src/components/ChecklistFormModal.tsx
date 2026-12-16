import React, { useState } from 'react';
import { ChecklistEntry, ChecklistInput, PACKING, TripData } from '../data/tripApi';
import { Field, FIELD_CLASS, FormActions, Modal, useSubmit } from './Modals';

// 只是建議，使用者可以自己輸入其他分類
const TODO_CATEGORIES = ['出發必辦', '預約訂位', '購物清單', '其他'];
const PACKING_CATEGORIES = ['隨身手提包', '託運行李箱', '3C 與電器', '日常備用'];

const EVERYONE = '*';

interface ChecklistFormModalProps {
  data: TripData;
  start: ChecklistEntry | Pick<ChecklistEntry, 'kind' | 'owner'>; // 有 id 代表編輯
  onClose: () => void;
  onSave: (items: ChecklistInput[]) => Promise<void>; // 選「全部」時，每位成員各一筆
}

export const ChecklistFormModal: React.FC<ChecklistFormModalProps> = ({ data, start, onClose, onSave }) => {
  const { isBusy, error, submit } = useSubmit();
  const isEdit = 'id' in start;
  const isPacking = start.kind === PACKING;
  const [title, setTitle] = useState(isEdit ? start.title : '');
  const [category, setCategory] = useState(isEdit ? start.category : '');
  const [owner, setOwner] = useState(start.owner);
  const [dueDate, setDueDate] = useState(isEdit ? start.dueDate : '');
  const [important, setImportant] = useState(isEdit && start.important);

  const owners = [...new Set([...data.trip.members, ...data.checklist.map((entry) => entry.owner)])].filter(Boolean);
  const canPickEveryone = isPacking && !isEdit && owners.length > 1;
  const canLeaveBlank = !isPacking || !owners.length || !start.owner;
  const categories = [
    ...new Set([
      ...(isPacking ? PACKING_CATEGORIES : TODO_CATEGORIES),
      ...data.checklist.filter((entry) => (entry.kind === PACKING) === isPacking).map((entry) => entry.category),
    ]),
  ].filter(Boolean);

  return (
    <Modal
      title={`${isEdit ? '編輯' : '新增'}${isPacking ? '行李' : '待辦事項'}`}
      maxWidth="max-w-md"
      isBusy={isBusy}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const item = { kind: start.kind, title: title.trim(), category: category.trim(), dueDate, important };
          submit(() => onSave((owner === EVERYONE ? owners : [owner]).map((name) => ({ ...item, owner: name }))));
        }}
        className="space-y-4"
      >
        <Field label="項目" required>
          <input
            type="text"
            required
            autoFocus={!isEdit}
            pattern=".*\S.*"
            placeholder={isPacking ? '如：充電器' : '如：訂飯店'}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={FIELD_CLASS}
          />
        </Field>
        <Field label="分類（可以自己輸入）">
          <input
            type="text"
            list="checklist-categories"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={FIELD_CLASS}
          />
          <datalist id="checklist-categories">
            {categories.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <Field label={isPacking ? '誰的行李' : '負責人'}>
          <select value={owner} onChange={(e) => setOwner(e.target.value)} className={FIELD_CLASS}>
            {canPickEveryone && <option value={EVERYONE}>全部（每人各一份）</option>}
            {canLeaveBlank && <option value="">不指定</option>}
            {owners.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </Field>
        {!isPacking && (
          <>
            <Field label="期限">
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={FIELD_CLASS} />
            </Field>
            <label className="flex items-center gap-2.5 py-1 text-sm font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={important}
                onChange={(e) => setImportant(e.target.checked)}
                className="w-5 h-5 accent-[#1f7766]"
              />
              標記為重要
            </label>
          </>
        )}
        <FormActions isBusy={isBusy} error={error} onClose={onClose} />
      </form>
    </Modal>
  );
};
