import {
  Sparkles,
  Plus,
  MessageSquare,
  Package,
  UserCircle,
  LogOut,
  Trash2,
  Shield,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import type { ConversationSummary } from '../types';

interface Props {
  conversations: ConversationSummary[];
  activeConversationId?: string;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
}

export function Sidebar({
  conversations,
  activeConversationId,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
}: Props) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-brand-50 text-brand-700'
        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
    }`;

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-stone-200/80 bg-white">
      <div className="flex items-center gap-2.5 border-b border-stone-100 px-4 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-amber-500 text-white shadow-sm">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-base font-extrabold leading-tight text-stone-900">
            Twiggy Genie
          </h1>
          <p className="text-[11px] font-medium text-stone-400">MCP AI Ordering</p>
        </div>
      </div>

      <div className="p-3">
        <button
          onClick={() => {
            onNewChat();
            navigate('/');
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800"
        >
          <Plus className="h-4 w-4" />
          New Genie Chat
        </button>
      </div>

      <nav className="space-y-1 px-3 pb-3">
        <NavLink to="/" end className={linkClass}>
          <Sparkles className="h-4 w-4" />
          Genie Assistant
        </NavLink>
        <NavLink to="/orders" className={linkClass}>
          <Package className="h-4 w-4" />
          Orders & Tracking
        </NavLink>
        <NavLink to="/profile" className={linkClass}>
          <UserCircle className="h-4 w-4" />
          Taste & Safety Profile
        </NavLink>
      </nav>

      <div className="flex min-h-0 flex-1 flex-col border-t border-stone-100 px-3 pt-3">
        <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
          Recent Chats
        </p>
        <div className="flex-1 space-y-1 overflow-y-auto pb-2">
          {conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs text-stone-400">No conversations yet.</p>
          ) : (
            conversations.map((c) => {
              const active = c.id === activeConversationId;
              return (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs transition ${
                    active
                      ? 'bg-brand-50 font-semibold text-brand-700'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  <button
                    onClick={() => {
                      onSelectConversation(c.id);
                      navigate('/');
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{c.title}</span>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(c.id);
                    }}
                    className="hidden rounded p-1 text-stone-400 hover:bg-white hover:text-rose-600 group-hover:block"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {user && (
        <div className="border-t border-stone-100 p-3">
          <div className="mb-2 rounded-xl bg-stone-50 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-800">
              <Shield className="h-3 w-3 text-emerald-600" />
              <span className="capitalize">{user.profile.diet}</span>
              <span className="text-stone-300">·</span>
              <span className="truncate">{user.profile.city}</span>
            </div>
            {user.profile.allergens.length > 0 && (
              <p className="mt-0.5 truncate text-[10px] text-rose-600">
                Avoids: {user.profile.allergens.join(', ')}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-stone-900">
                {user.profile.name}
              </p>
              <p className="truncate text-[10px] text-stone-500">{user.email}</p>
            </div>
            <button
              onClick={logout}
              className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
