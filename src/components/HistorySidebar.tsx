import { memo } from 'react';
import { MessageSquare, Plus, Settings, Trash2, X } from './Icons';
import type { ChatSession } from '../types/chat';
import { formatRelativeDate } from '../utils/storage';
import { BrandLogo } from './BrandLogo';
import type { FestivalTheme } from '../utils/festivalTheme';

interface HistorySidebarProps {
  appName: string;
  customLogo: string | null;
  festivalTheme?: FestivalTheme;
  sessions: ChatSession[];
  activeSessionId: string;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectSession: (sessionId: string) => void;
  onNewChat: () => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenSettings: () => void;
}

export const HistorySidebar = memo(function HistorySidebar({
  appName,
  customLogo,
  festivalTheme,
  sessions,
  activeSessionId,
  isMobileOpen,
  onCloseMobile,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  onOpenSettings,
}: HistorySidebarProps) {
  const sidebarContent = (
    <div className="flex flex-col h-full festive-sidebar border-r text-[#F4F6FA]">
      {/* Brand header inside drawer on mobile, compact header on desktop */}
      <div className="flex items-center justify-between gap-3 px-4 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo
            customLogo={customLogo}
            appName={appName}
            size="sm"
            festivalTheme={festivalTheme}
          />
          <span
            className="text-sm font-bold tracking-[0.11em] festive-accent-text truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {appName}
          </span>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close chat history"
          className="lg:hidden min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-[#94A3B8] hover:text-[#F4DE96] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Primary New Chat CTA */}
      <div className="p-4 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5C158] text-[#060D1F] font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-150 hover:brightness-105 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DE96] focus-visible:ring-offset-2 focus-visible:ring-offset-[#091226]"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          <span className="whitespace-nowrap">New Chat</span>
        </button>
      </div>

      {/* History List */}
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <div className="px-2 pb-2 flex items-center justify-between text-xs text-[#94A3B8]">
          <span className="font-medium">Saved Chats</span>
          <span className="tabular-nums">{sessions.length}</span>
        </div>

        {sessions.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[#94A3B8]/80">
            Your conversations are saved locally on this device.
          </div>
        ) : (
          <ul className="space-y-1" aria-label="Saved conversations">
            {sessions.map((session) => {
              const isActive = session.id === activeSessionId;
              const messageCount = session.messages.length;

              return (
                <li key={session.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSession(session.id);
                      onCloseMobile();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex-1 min-w-0 min-h-[52px] px-3 py-2 rounded-xl text-left transition-colors duration-150 flex items-start gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] ${
                      isActive
                        ? 'bg-[#122244] border border-[#D4AF37]/35 text-[#F4F6FA]'
                        : 'border border-transparent text-[#CBD5E1] hover:bg-[#0E1A36] hover:text-[#F4F6FA]'
                    }`}
                  >
                    <MessageSquare
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        isActive ? 'text-[#E5C158]' : 'text-[#64748B]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{session.title}</p>
                      <p className="text-xs text-[#94A3B8] mt-0.5 flex items-center gap-1.5 tabular-nums">
                        <span>
                          {messageCount} {messageCount === 1 ? 'msg' : 'msgs'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeDate(session.updatedAt)}</span>
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteSession(session.id)}
                    aria-label={`Delete conversation "${session.title}"`}
                    className="min-h-[44px] min-w-[40px] rounded-xl text-[#64748B] hover:text-rose-300 hover:bg-rose-500/10 flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-[#D4AF37]/12 shrink-0 flex items-center justify-between gap-2">
        <span className="text-xs text-[#94A3B8] pl-2 truncate">Stored locally</span>
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenSettings();
          }}
          className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#E5C158] hover:bg-[#122244] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
        >
          <Settings className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Settings</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent left sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 h-full" aria-label="Chat history">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#020611]/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            className="relative z-10 w-[82vw] max-w-[300px] h-full shadow-2xl"
            aria-label="Chat history drawer"
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
});
