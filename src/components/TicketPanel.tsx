import React, { useState } from 'react';
import { Modal } from './Modals';
import { Button } from '@/components/ui/button';
import { Ticket } from '../data/tripApi';
import { shortDate, sortTickets, ticketDuration } from '../data/tripView';
import { Bus, Car, ChevronDown, Edit3, LucideIcon, Plane, Ship, Ticket as TicketIcon, TrainFront, Trash2 } from 'lucide-react';

const TICKET_ICONS: Record<string, LucideIcon> = { 高鐵: TrainFront, 台鐵: TrainFront, 客運: Bus, 飛機: Plane, 出租車: Car, 船: Ship };

/** 票券左邊的照片（來自 Unsplash），不在清單裡的交通工具都用「其他」 */
const PHOTOS = import.meta.glob<string>('../assets/ticket-*.webp', { eager: true, import: 'default' });
const PHOTO_NAMES: Record<string, string> = { 飛機: 'plane', 客運: 'bus', 高鐵: 'train', 台鐵: 'train', 出租車: 'car', 船: 'ship' };

interface TicketActions {
  onEdit: (ticket: Ticket) => void;
  onDelete: (ticket: Ticket) => void;
}

const TicketButtons: React.FC<TicketActions & { ticket: Ticket; className: string }> = ({ ticket, className, onEdit, onDelete }) => (
  <span className={`flex gap-1 ${className}`}>
    <Button type="button" onClick={() => onEdit(ticket)} variant="ghost" size="icon" title="編輯" aria-label={`編輯${ticket.from}到${ticket.to}的票券`}>
      <Edit3 />
    </Button>
    <Button type="button" onClick={() => onDelete(ticket)} variant="ghost" size="icon" title="刪除" aria-label={`刪除${ticket.from}到${ticket.to}的票券`}>
      <Trash2 />
    </Button>
  </span>
);

export const TicketPanel: React.FC<TicketActions & { tickets: Ticket[] }> = ({ tickets, onEdit, onDelete }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <section className="border-y border-line">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full min-h-[52px] flex items-center justify-between text-left cursor-pointer hover:underline underline-offset-4"
      >
        <span className="text-body font-bold">
          交通票券 <span className="ml-1 text-small font-normal text-muted-foreground">{tickets.length} 張</span>
        </span>
        <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
      </button>

      {isExpanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10">
          {sortTickets(tickets).map((ticket) => {
            const Icon = TICKET_ICONS[ticket.type] || TicketIcon;
            return (
              <div key={ticket.id} className="py-5 border-t border-line">
                <p className="flex justify-between text-small">
                  <span className="font-bold">{[ticket.kind, ticket.type].filter(Boolean).join('・')}</span>
                  <span className="text-muted-foreground">{ticket.date && shortDate(ticket.date)}</span>
                </p>

                <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-place font-black">{ticket.departure || '--:--'}</p>
                    <p className="text-small break-words">{ticket.from}</p>
                  </div>

                  <div className="text-center text-small text-muted-foreground">
                    <p>{ticketDuration(ticket)}</p>
                    <p className="flex items-center justify-center gap-1.5 my-1 text-ink">
                      <span className="w-5 border-t border-line-strong" />
                      <Icon className={`w-4 h-4 ${ticket.type === '飛機' ? 'rotate-90' : ''}`} />
                      <span className="w-5 border-t border-line-strong" />
                    </p>
                    <p className="text-ink font-medium">{ticket.number}</p>
                    <p>{ticket.company}</p>
                  </div>

                  <div className="min-w-0 text-right">
                    <p className="font-display text-place font-black">{ticket.arrival || '--:--'}</p>
                    <p className="text-small break-words">{ticket.to}</p>
                  </div>
                </div>
                <TicketButtons ticket={ticket} onEdit={onEdit} onDelete={onDelete} className="mt-1 -ml-3" />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

/** 一張票券：左邊照片，中間資訊，最右邊是裝飾條碼。children 放在資訊右下角，放不下就換到下一行 */
const TicketCard: React.FC<{ ticket: Ticket; isLarge?: boolean; children?: React.ReactNode }> = ({ ticket, isLarge, children }) => {
  const photo = PHOTOS[`../assets/ticket-${PHOTO_NAMES[ticket.type] || 'other'}.webp`];
  const duration = isLarge && ticketDuration(ticket);
  const hasTime = Boolean(ticket.departure); // 標題縮小時票券只留一個訊息（ticket-key）：出發時間，沒填就留地點
  return (
    <span className={`ticket-card ${isLarge ? 'is-large' : ''}`}>
      <span className="ticket-photo"><img src={photo} alt="" /></span>
      <span className="ticket-body">
        <span className="block text-small text-muted-foreground truncate">
          {[ticket.kind, ticket.type, isLarge && ticket.date && shortDate(ticket.date)].filter(Boolean).join('・')}
        </span>
        <span className={`${hasTime ? 'ticket-key' : ''} block font-display font-black leading-snug whitespace-nowrap ${isLarge ? 'text-note tablet:text-place' : 'text-note'}`}>
          {ticket.departure || '--:--'}<span className="ticket-arrival"> → {ticket.arrival || '--:--'}</span>
        </span>
        <span className={`${hasTime ? '' : 'ticket-key is-route'} block text-small ${isLarge ? 'break-words' : 'truncate'}`}>
          {ticket.from} → {ticket.to}
        </span>
        <span className="ticket-foot">
          <span className={`ticket-facts text-small text-muted-foreground ${isLarge ? 'flex-wrap' : ''}`}>
            {[ticket.number, isLarge && ticket.company, duration].filter(Boolean).map((fact, index) => (
              <span key={index} className="ticket-fact">{fact}</span>
            ))}
          </span>
          {children}
        </span>
      </span>
      <span className="ticket-barcode" aria-hidden="true" />
    </span>
  );
};

/** 桌機版：當天的票券放在標題右邊，兩張以上在右邊露出後面那張的一點點，點開看全部 */
export const TicketStack: React.FC<TicketActions & { tickets: Ticket[]; dayLabel: string }> = ({ tickets, dayLabel, onEdit, onDelete }) => {
  const [isOpen, setIsOpen] = useState(false);
  // 先關掉這個視窗，再打開編輯或刪除的視窗
  const closeThen = (action: (ticket: Ticket) => void) => (ticket: Ticket) => {
    setIsOpen(false);
    action(ticket);
  };
  const sorted = sortTickets(tickets);
  const label = `查看${dayLabel}的 ${tickets.length} 張交通票券`;
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        title="查看當天的交通票券"
        aria-label={label}
        className={`ticket-stack cursor-pointer ${sorted.length > 1 ? 'has-more' : ''}`}
      >
        <span className="ticket">
          <TicketCard ticket={sorted[0]} />
        </span>
        {sorted.length > 1 && (
          <span className="ticket ticket-under" aria-hidden="true">
            <span className="ticket-card" />
          </span>
        )}
      </button>
      {isOpen && (
        <Modal title={`${dayLabel}的交通票券（${tickets.length} 張）`} maxWidth="max-w-xl" isBusy={false} onClose={() => setIsOpen(false)}>
          <ul className="space-y-4">
            {sorted.map((ticket) => (
              <li key={ticket.id}>
                <div className="ticket">
                  <TicketCard ticket={ticket} isLarge>
                    <TicketButtons ticket={ticket} onEdit={closeThen(onEdit)} onDelete={closeThen(onDelete)} className="ml-auto -mr-2 -mb-2" />
                  </TicketCard>
                </div>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
};
