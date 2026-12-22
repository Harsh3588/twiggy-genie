import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send,
  Sparkles,
  UtensilsCrossed,
  ShoppingBag,
  Menu,
  X,
  AlertCircle,
  ShieldCheck,
  Server,
} from 'lucide-react';
import { CartPanel } from '../components/CartPanel';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { McpInspectorModal } from '../components/McpInspectorModal';
import { MessageBubble } from '../components/MessageBubble';
import { RestaurantBrowser } from '../components/RestaurantBrowser';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../lib/api';
import type { CartView, ChatMessage, OrderPreview, ToolTrace } from '../types';

const SUGGESTIONS = [
  'I want something spicy under ₹300 that arrives within 30 minutes',
  'Suggest a light healthy dinner matching my diet profile',
  'Show me top-rated desserts under ₹200',
  'What is in my cart right now?',
];

interface Props {
  conversationId?: string;
  onConversationCreated: (id: string) => void;
  onRefreshConversations: () => void;
  onOpenMobileSidebar: () => void;
}

export function GeniePage({
  conversationId,
  onConversationCreated,
  onRefreshConversations,
  onOpenMobileSidebar,
}: Props) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'chat' | 'browse'>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [cart, setCart] = useState<CartView | null>(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);
  const [mcpOpen, setMcpOpen] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);

  const totalToolCalls = useMemo(
    () => messages.reduce((sum, m) => sum + (m.toolTraces?.length ?? 0), 0),
    [messages]
  );

  const followUpPills = useMemo(() => {
    if (cart && cart.items.length > 0) {
      return [
        'Preview my order',
        'Make it two',
        'Show something milder',
        'What is my total with ETA?',
      ];
    }
    return [
      'Add the top-rated option to my cart',
      'Show cheaper options under ₹200',
      'Filter for fastest delivery',
      'Something Jain-friendly?',
    ];
  }, [cart]);

  useEffect(() => {
    void api.genieStatus().then((s) => setAiConfigured(s.configured)).catch(() => {});
    void loadCart();
  }, []);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    void api
      .getConversation(conversationId)
      .then((res) => setMessages(res.conversation.messages))
      .catch(() => setMessages([]));
  }, [conversationId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const loadCart = async () => {
    setCartLoading(true);
    try {
      setCart(await api.getCart());
    } catch {
      // ignore transient error
    } finally {
      setCartLoading(false);
    }
  };

  const handleSend = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming) return;

    setTab('chat');
    setBannerError(null);
    setInput('');
    setStreaming(true);

    const userMsg: ChatMessage = {
      id: `local_u_${Date.now()}`,
      role: 'user',
      content: text,
    };
    const assistantId = `local_a_${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      toolTraces: [],
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    let activeTraces: ToolTrace[] = [];

    await api.streamGenieChat(
      { conversation_id: conversationId, message: text },
      {
        onToken: (delta) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + delta } : m))
          );
        },
        onToolStart: (trace) => {
          activeTraces = [...activeTraces, trace];
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, toolTraces: [...activeTraces] } : m))
          );
        },
        onToolResult: (trace) => {
          activeTraces = activeTraces.map((t) => (t.id === trace.id ? trace : t));
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, toolTraces: [...activeTraces] } : m))
          );
        },
        onCartUpdate: (nextCart) => {
          setCart(nextCart);
        },
        onPreviewReady: (nextPreview) => {
          setPreview(nextPreview);
          setConfirmError(null);
          showToast('Order preview ready — please confirm!', 'info');
        },
        onOrderPlaced: (order) => {
          setPreview(null);
          showToast(`Order ${order.order_id} placed!`, 'success');
          navigate(`/orders?highlight=${encodeURIComponent(order.order_id)}`);
        },
        onDone: (meta) => {
          if (!conversationId && meta.conversation_id) {
            onConversationCreated(meta.conversation_id);
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: meta.reply,
                    toolTraces: meta.tool_traces,
                  }
                : m
            )
          );
          onRefreshConversations();
        },
        onError: (err) => {
          setBannerError(err.message);
          showToast(err.message, 'error');
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: `⚠️ ${err.message}`,
                  }
                : m
            )
          );
        },
      }
    );

    setStreaming(false);
  };

  const handleAddToCart = async (dishId: string) => {
    setBannerError(null);
    setAddingDishId(dishId);
    try {
      const updated = await api.addToCart(dishId, 1, false);
      setCart(updated);
      const item = updated.items.find((i) => i.dish_id === dishId);
      showToast(`Added ${item?.name ?? dishId} to cart`, 'success');
    } catch (err: any) {
      if (err?.code === 'DIFFERENT_RESTAURANT') {
        const confirmReplace = window.confirm(
          'Your cart has items from another restaurant. Replace your cart with this item?'
        );
        if (confirmReplace) {
          const updated = await api.addToCart(dishId, 1, true);
          setCart(updated);
          showToast('Cart replaced with new restaurant item', 'info');
        }
      } else {
        const msg = err instanceof Error ? err.message : 'Could not add item to cart';
        setBannerError(msg);
        showToast(msg, 'error');
      }
    } finally {
      setAddingDishId(null);
    }
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    setCartLoading(true);
    setBannerError(null);
    try {
      const updated = await api.updateCartItem(dishId, qty);
      setCart(updated);
      if (qty === 0) showToast('Item removed from cart', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update cart';
      setBannerError(msg);
      showToast(msg, 'error');
    } finally {
      setCartLoading(false);
    }
  };

  const handleClearCart = async () => {
    setCartLoading(true);
    try {
      setCart(await api.clearCart());
      showToast('Cart cleared', 'info');
    } finally {
      setCartLoading(false);
    }
  };

  const handlePreviewOrder = async () => {
    setPreviewLoading(true);
    setConfirmError(null);
    setBannerError(null);
    try {
      const p = await api.previewOrder();
      setPreview(p);
      setMobileCartOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to preview order';
      setBannerError(msg);
      showToast(msg, 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmPlaceOrder = async (confirmHighValue: boolean) => {
    if (!preview) return;
    setPlacingOrder(true);
    setConfirmError(null);
    try {
      const order = await api.placeOrder(preview.confirmation_id, confirmHighValue);
      setPreview(null);
      await loadCart();
      showToast(`Order ${order.order_id} placed successfully!`, 'success');
      navigate(`/orders?highlight=${encodeURIComponent(order.order_id)}`);
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : 'Could not place order');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-2 border-b border-stone-200/80 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={onOpenMobileSidebar}
              className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="inline-flex rounded-xl bg-stone-100 p-1">
              <button
                onClick={() => setTab('chat')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === 'chat'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-brand-500" />
                Genie Chat
              </button>
              <button
                onClick={() => setTab('browse')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === 'browse'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                <UtensilsCrossed className="h-3.5 w-3.5" />
                Browse Menus
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMcpOpen(true)}
              className="hidden items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-brand-300 hover:bg-brand-50/60 sm:flex"
              title="Inspect the 8 connected MCP tools"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <Server className="h-3.5 w-3.5 text-stone-500" />
              <span>8 MCP Tools</span>
              {totalToolCalls > 0 && (
                <span className="rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                  {totalToolCalls}
                </span>
              )}
            </button>

            <button
              onClick={() => setMobileCartOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 lg:hidden"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{cart?.item_count ?? 0}</span>
            </button>
          </div>
        </header>

        {!aiConfigured && tab === 'chat' && (
          <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-6">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Gemini API key not configured.</strong> Set <code className="font-mono">GEMINI_API_KEY</code> in <code className="font-mono">.env</code> to enable Genie AI chat. Browse Menus, Cart, Orders, and the <code className="font-mono">/mcp</code> server are live.
            </span>
          </div>
        )}

        {bannerError && (
          <div className="flex items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800 sm:px-6">
            <span className="truncate">{bannerError}</span>
            <button onClick={() => setBannerError(null)} aria-label="Dismiss error">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {tab === 'browse' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="mx-auto max-w-4xl">
              <RestaurantBrowser
                cart={cart}
                onAddToCart={handleAddToCart}
                onUpdateCartQty={handleUpdateQty}
                onAskGenie={(prompt) => void handleSend(prompt)}
                addingDishId={addingDishId}
              />
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
              <div className="mx-auto max-w-3xl space-y-5">
                {messages.length === 0 ? (
                  <div className="fade-up py-10 text-center">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-500 to-amber-500 text-white shadow-card">
                      <Sparkles className="h-8 w-8" />
                    </div>
                    <h2 className="font-display text-2xl font-extrabold text-stone-900">
                      Hi {user?.profile.name.split(' ')[0] ?? 'there'}, what are you craving?
                    </h2>
                    <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
                      I check your <strong className="capitalize">{user?.profile.diet}</strong> profile
                      {user?.profile.allergens.length
                        ? `, exclude ${user.profile.allergens.join(', ')}`
                        : ''}
                      , calculate real delivery ETAs in <strong>{user?.profile.city}</strong>, and
                      always ask before placing an order.
                    </p>

                    <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                      {SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          onClick={() => void handleSend(s)}
                          className="rounded-2xl border border-stone-200/80 bg-white px-4 py-3 text-left text-xs font-medium text-stone-700 shadow-soft transition hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50/40 hover:shadow-card"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((m, idx) => (
                      <MessageBubble
                        key={m.id}
                        message={m}
                        isStreaming={streaming && idx === messages.length - 1 && m.role === 'assistant'}
                      />
                    ))}

                    {!streaming && messages[messages.length - 1]?.role === 'assistant' && (
                      <div className="fade-up flex flex-wrap gap-1.5 pl-10">
                        {followUpPills.map((pill) => (
                          <button
                            key={pill}
                            onClick={() => void handleSend(pill)}
                            className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-stone-600 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                          >
                            {pill}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                <div ref={endRef} />
              </div>
            </div>

            <div className="border-t border-stone-200/80 bg-white px-4 py-3 sm:px-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSend();
                }}
                className="mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-stone-200 bg-stone-50 p-1.5 pl-4 focus-within:border-brand-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-100"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={streaming}
                  placeholder="Ask Genie for spicy veg under ₹300, modify cart, or track an order…"
                  className="flex-1 bg-transparent text-sm text-stone-900 placeholder:text-stone-400 outline-none"
                />
                <button
                  type="submit"
                  disabled={streaming || !input.trim()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white shadow-sm transition hover:bg-brand-600 active:scale-95 disabled:opacity-40"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
              <p className="mt-1.5 flex items-center justify-center gap-1 text-[10px] text-stone-400">
                <ShieldCheck className="h-3 w-3 text-emerald-600" />
                Powered by the exact 8 MCP tools at <code className="font-mono">/mcp</code> · Always confirms before ordering
              </p>
            </div>
          </>
        )}
      </div>

      {/* Desktop live cart panel */}
      <div className="hidden lg:block">
        <CartPanel
          cart={cart}
          loading={cartLoading}
          onUpdateQty={handleUpdateQty}
          onClear={handleClearCart}
          onPreviewOrder={handlePreviewOrder}
          previewLoading={previewLoading}
        />
      </div>

      {/* Mobile cart drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-stone-950/40 lg:hidden">
          <div className="relative flex h-full w-80 max-w-[90vw] flex-col bg-white shadow-2xl">
            <button
              onClick={() => setMobileCartOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"
            >
              <X className="h-4 w-4" />
            </button>
            <CartPanel
              cart={cart}
              loading={cartLoading}
              onUpdateQty={handleUpdateQty}
              onClear={handleClearCart}
              onPreviewOrder={handlePreviewOrder}
              previewLoading={previewLoading}
            />
          </div>
        </div>
      )}

      {preview && (
        <ConfirmationModal
          preview={preview}
          submitting={placingOrder}
          error={confirmError}
          onConfirm={handleConfirmPlaceOrder}
          onClose={() => setPreview(null)}
        />
      )}

      {mcpOpen && (
        <McpInspectorModal
          toolCallCount={totalToolCalls}
          onClose={() => setMcpOpen(false)}
        />
      )}
    </div>
  );
}
