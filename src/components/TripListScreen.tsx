import React, { lazy, Suspense, useState } from 'react';
import { inviteLink, Trip, TripImport, TripInput } from '../data/tripApi';
import { tripDateRange } from '../data/tripView';
import { DeleteModal, TripFormModal } from './Modals';
import { TripStamp } from './TripCover';
import { useToast } from './Toast';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Edit3, Ellipsis, FileText, LogOut, Plus, RefreshCw, Trash2, UserPlus } from 'lucide-react';

const TripFileModal = lazy(() => import('./TripFileModal'));

interface TripListScreenProps {
  trips: Trip[];
  scriptUrl: string;
  canSetPlace: boolean;
  isLoading: boolean;
  error: string;
  onOpen: (tripId: string) => void;
  onReload: () => void;
  onSave: (item: TripInput, existing?: Trip) => Promise<void>;
  onDelete: (trip: Trip) => Promise<void>;
  onImport: (content: TripImport) => Promise<void>;
  onDisconnect: () => void;
}

/** 開場面板的第二步：選一趟旅行出發。 */
export const TripListScreen: React.FC<TripListScreenProps> = ({
  trips,
  scriptUrl,
  canSetPlace,
  isLoading,
  error,
  onOpen,
  onReload,
  onSave,
  onDelete,
  onImport,
  onDisconnect,
}) => {
  const [toast, showToast] = useToast();
  const [deleting, setDeleting] = useState<Trip | null>(null);
  const [editing, setEditing] = useState<Trip | 'new' | null>(null);
  const [isFileOpen, setIsFileOpen] = useState(false);
  const visibleTrips = trips.filter((trip) => !trip.archived);

  const copyInvite = async (trip: Trip) => {
    const code = trip.inviteCode || '';
    const link = inviteLink({ url: scriptUrl, code });
    await navigator.clipboard.writeText(`一起規劃「${trip.name}」，打開連結就可以加入：\n${link}\n如果需要邀請碼：${code}`);
    showToast('已複製邀請，貼給旅伴吧');
  };

  return (
    <>
      <h1 className="start-title">
        <span>Travel</span> <span>Planner</span>
      </h1>
      <p className="text-small tablet:text-body leading-normal text-balance">
        <span className="inline-block">選一趟旅行出發，</span>
        <span className="inline-block">這次你想翻開哪一頁？</span>
      </p>

      {error && (
        <p role="alert" className="alert-text mt-3">
          {error}
        </p>
      )}

      <ul className="start-list divide-y divide-line">
        {visibleTrips.map((trip) => (
          <li key={trip.id} className="flex items-center gap-2">
            <button type="button" onClick={() => onOpen(trip.id)} className="group flex-1 min-w-0 flex items-center gap-4 py-3 text-left cursor-pointer">
              <TripStamp trip={trip} />
              <span className="min-w-0">
                <span className="trip-name block truncate group-hover:underline underline-offset-4 decoration-1">{trip.name}</span>
                <span className="block truncate text-muted-foreground">
                  <span className="trip-dates">{tripDateRange(trip)}</span>
                  {trip.members.length > 0 && <span className="text-small">・{trip.members.join('、')}</span>}
                </span>
              </span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="-mr-3 desktop:-mr-2" aria-label={`${trip.name}的其他操作`} />}>
                <Ellipsis />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => copyInvite(trip)}>
                  <UserPlus />
                  複製邀請
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setEditing(trip)}>
                  <Edit3 />
                  編輯
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDeleting(trip)}>
                  <Trash2 />
                  刪除
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>

      {visibleTrips.length === 0 && <p className="py-4 text-muted-foreground">{isLoading ? '讀取中…' : '還沒有旅行，先新增一趟吧'}</p>}

      <div className="start-actions flex items-center gap-2">
        <div className="-ml-3 mr-auto flex">
          <Button
            type="button"
            onClick={onReload}
            disabled={isLoading}
            variant="ghost"
            size="icon"
            title="重新載入"
            aria-label="重新載入"
          >
            <RefreshCw className={isLoading ? 'animate-spin' : ''} />
          </Button>
          <Button
            type="button"
            onClick={onDisconnect}
            variant="ghost"
            size="icon"
            title="中斷連接"
            aria-label="中斷連接"
          >
            <LogOut />
          </Button>
        </div>
        <Button type="button" onClick={() => setEditing('new')} className="px-3 text-[14px] max-[380px]:[&_svg]:hidden">
          <Plus />
          新增旅行
        </Button>
        <Button type="button" onClick={() => setIsFileOpen(true)} variant="outline" className="px-3 text-[14px] max-[380px]:[&_svg]:hidden">
          <FileText />
          匯入行程
        </Button>
      </div>

      {toast}

      {editing && (
        <TripFormModal
          trip={editing === 'new' ? undefined : editing}
          canSetPlace={canSetPlace}
          onClose={() => setEditing(null)}
          onSave={async (item) => {
            await onSave(item, editing === 'new' ? undefined : editing);
            setEditing(null);
          }}
        />
      )}

      {isFileOpen && (
        <Suspense fallback={null}>
          <TripFileModal
            canEditTrip
            onClose={() => setIsFileOpen(false)}
            onImport={async (content) => {
              await onImport(content);
              setIsFileOpen(false);
            }}
          />
        </Suspense>
      )}

      {deleting && (
        <DeleteModal
          title="確定要刪除這趟旅行嗎？"
          name={deleting.name}
          warning="它的行程、記帳、清單等所有分頁都會從試算表刪除，旅伴也會打不開。"
          mustTypeName
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            await onDelete(deleting);
            setDeleting(null);
          }}
        />
      )}
    </>
  );
};
