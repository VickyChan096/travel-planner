import React, { useState } from 'react';
import { Ticket } from '../data/tripApi';
import { shortDate, sortTickets, ticketDuration } from '../data/tripView';
import { Bus, ChevronDown, LucideIcon, Plane, Ship, Ticket as TicketIcon, TrainFront } from 'lucide-react';

const TICKET_ICONS: Record<string, LucideIcon> = { 高鐵: TrainFront, 台鐵: TrainFront, 客運: Bus, 飛機: Plane, 船: Ship };

export const TicketPanel: React.FC<{ tickets: Ticket[] }> = ({ tickets }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="bg-white rounded-lg border border-slate-200 p-5 sm:p-6">
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className={`flex items-center justify-between cursor-pointer select-none ${
          isExpanded ? 'mb-3.5' : ''
        }`}
      >
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#1f7766]/10 text-[#1f7766] flex items-center justify-center shrink-0">
            <TicketIcon className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            交通票券
          </h2>
        </div>

        <button
          type="button"
          className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
          aria-label={isExpanded ? '收合' : '展開'}
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              isExpanded ? 'rotate-180 text-slate-700' : ''
            }`}
          />
        </button>
      </div>

      {isExpanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sortTickets(tickets).map((ticket) => {
            const Icon = TICKET_ICONS[ticket.type] || TicketIcon;
            return (
            <div
              key={ticket.id}
              className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#1f7766] uppercase tracking-wide">
                  {[ticket.kind, ticket.type].filter(Boolean).join('・')}
                </span>
                <span className="text-sm font-semibold text-slate-600">
                  {ticket.date && shortDate(ticket.date)}
                </span>
              </div>

              <div className="flex items-center justify-between my-2.5">
                <div className="text-left">
                  <p className="text-lg font-bold font-mono text-slate-900">
                    {ticket.departure || '--:--'}
                  </p>
                  <p className="text-sm text-slate-600">{ticket.from}</p>
                </div>

                <div className="flex flex-col items-center px-1.5 sm:px-3 shrink-0">
                  <span className="text-[11px] text-slate-400 font-mono leading-none">
                    {ticketDuration(ticket)}
                  </span>
                  <div className="flex items-center space-x-1 text-slate-300 my-1">
                    <div className="w-3.5 sm:w-4 border-t border-slate-300"></div>
                    <Icon className={`w-4 h-4 text-[#1f7766] ${ticket.type === '飛機' ? 'rotate-90' : ''}`} />
                    <div className="w-3.5 sm:w-4 border-t border-slate-300"></div>
                  </div>
                  <div className="flex flex-col items-center text-center leading-tight">
                    <span className="text-[11px] font-bold font-mono text-slate-700">
                      {ticket.number}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400 mt-0.5">
                      {ticket.company}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-lg font-bold font-mono text-slate-900">
                    {ticket.arrival || '--:--'}
                  </p>
                  <p className="text-sm text-slate-600">{ticket.to}</p>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
