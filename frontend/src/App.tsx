import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { api } from './lib/api';
import { GeniePage } from './pages/GeniePage';
import { LoginPage } from './pages/LoginPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import type { ConversationSummary } from './types';

function ProtectedShell() {
  const { user, loading } = useAuth();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.listConversations();
      setConversations(res.conversations);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#FAF8F5] text-sm font-medium text-stone-500">
        Loading Twiggy Genie…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const handleDeleteConversation = async (id: string) => {
    await api.deleteConversation(id).catch(() => {});
    if (activeConvId === id) setActiveConvId(undefined);
    await loadConversations();
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF8F5]">
      <div className="hidden lg:block">
        <Sidebar
          conversations={conversations}
          activeConversationId={activeConvId}
          onNewChat={() => setActiveConvId(undefined)}
          onSelectConversation={(id) => setActiveConvId(id)}
          onDeleteConversation={(id) => void handleDeleteConversation(id)}
        />
      </div>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex bg-stone-950/40 lg:hidden">
          <div className="relative h-full bg-white shadow-2xl">
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-2 top-2 z-10 rounded-lg p-1.5 text-stone-500"
            >
              <X className="h-4 w-4" />
            </button>
            <Sidebar
              conversations={conversations}
              activeConversationId={activeConvId}
              onNewChat={() => {
                setActiveConvId(undefined);
                setMobileMenuOpen(false);
              }}
              onSelectConversation={(id) => {
                setActiveConvId(id);
                setMobileMenuOpen(false);
              }}
              onDeleteConversation={(id) => void handleDeleteConversation(id)}
            />
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      <main className="flex min-w-0 flex-1 overflow-hidden">
        <Routes>
          <Route
            path="/"
            element={
              <GeniePage
                conversationId={activeConvId}
                onConversationCreated={(id) => setActiveConvId(id)}
                onRefreshConversations={() => void loadConversations()}
                onOpenMobileSidebar={() => setMobileMenuOpen(true)}
              />
            }
          />
          <Route
            path="/orders"
            element={<OrdersPage onOpenMobileSidebar={() => setMobileMenuOpen(true)} />}
          />
          <Route
            path="/profile"
            element={<ProfilePage onOpenMobileSidebar={() => setMobileMenuOpen(true)} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/*" element={<ProtectedShell />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
