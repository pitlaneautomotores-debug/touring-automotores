import React, { useMemo, useState } from "react";
import type { Database } from "../types/supabase";

type Tables = Database["public"]["Tables"];

export type InboxContact = Tables["contacts"]["Row"];
export type InboxConversation = Tables["conversations"]["Row"];
export type InboxMessage = Tables["messages"]["Row"];
export type InboxVehicle = Tables["vehicles"]["Row"];
export type InboxOpportunity = Tables["opportunities"]["Row"];
export type InboxLead = Tables["leads"]["Row"];
export type InboxConsignmentCase = Tables["consignment_cases"]["Row"];

export interface PitlaneInboxProps {
  contacts?: InboxContact[];
  conversations?: InboxConversation[];
  messages?: InboxMessage[];
  vehicles?: InboxVehicle[];
  opportunities?: InboxOpportunity[];
  leads?: InboxLead[];
  consignmentCases?: InboxConsignmentCase[];
  isLoading?: boolean;
  /** Mantener en false hasta que pitlane-bot y pitlane-core estén reconciliados y verificados */
  isOutboundEnabled?: boolean;
  errorMessage?: string | null;
  onSelectConversation?: (conversationId: string) => void;
  onRefresh?: () => void;
  onSendMessage?: (conversationId: string, body: string) => Promise<void>;
}

const formatARS = (val: number | null | undefined) =>
  val !== null && val !== undefined ? `$ ${val.toLocaleString("es-AR")}` : "Sin definir";

const formatKm = (val: number | null | undefined) =>
  val !== null && val !== undefined ? `${val.toLocaleString("es-AR")} km` : "Sin definir";

export function PitlaneInbox({
  contacts = [],
  conversations = [],
  messages = [],
  vehicles = [],
  opportunities = [],
  leads = [],
  consignmentCases = [],
  isLoading = false,
  isOutboundEnabled = false,
  errorMessage = null,
  onSelectConversation,
  onRefresh,
  onSendMessage,
}: PitlaneInboxProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [channelFilter, setChannelFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);

  const availableChannels = useMemo(
    () => Array.from(new Set(conversations.map((c) => c.channel).filter(Boolean))),
    [conversations],
  );
  const availableStatuses = useMemo(
    () => Array.from(new Set(conversations.map((c) => c.status).filter(Boolean))),
    [conversations],
  );

  const filteredConversations = useMemo(
    () =>
      conversations
        .filter((c) => {
          if (channelFilter !== "all" && c.channel !== channelFilter) return false;
          if (statusFilter !== "all" && c.status !== statusFilter) return false;
          if (onlyUnread && (c.unread_count ?? 0) === 0) return false;
          return true;
        })
        .sort((a, b) => {
          const ta = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
          const tb = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
          return tb - ta;
        }),
    [conversations, channelFilter, statusFilter, onlyUnread],
  );

  const activeConv = filteredConversations.find((c) => c.id === selectedId) ?? null;
  const activeContact = activeConv?.contact_id
    ? contacts.find((ct) => ct.id === activeConv.contact_id) ?? null
    : null;

  const threadMessages = useMemo(() => {
    if (!activeConv) return [];
    return messages
      .filter((m) => m.conversation_id === activeConv.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }, [activeConv, messages]);

  const linkedOpportunity = activeConv?.contact_id
    ? opportunities.find((o) => o.contact_id === activeConv.contact_id) ?? null
    : null;
  const linkedLead = activeConv?.contact_id
    ? leads.find((l) => l.contact_id === activeConv.contact_id) ?? null
    : null;
  const resolvedVehicleId = linkedOpportunity?.vehicle_id ?? linkedLead?.vehicle_id ?? null;
  const linkedVehicle = resolvedVehicleId
    ? vehicles.find((v) => v.id === resolvedVehicleId) ?? null
    : null;
  const linkedCase = linkedVehicle
    ? consignmentCases.find((cs) => cs.vehicle_id === linkedVehicle.id) ?? null
    : null;

  const handleSelect = (id: string) => {
    setSelectedId(id);
    onSelectConversation?.(id);
  };

  const handleSend = async () => {
    if (!isOutboundEnabled || !onSendMessage || !activeConv || !draft.trim()) return;
    try {
      setIsSending(true);
      await onSendMessage(activeConv.id, draft.trim());
      setDraft("");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex h-screen bg-white text-neutral-900 font-sans antialiased">
      <aside className="w-80 border-r border-neutral-200 flex flex-col shrink-0">
        <div className="p-4 border-b border-neutral-200 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-semibold tracking-tight lowercase">
              pitlane <span className="text-neutral-400 font-normal">/ bandeja</span>
            </h1>
            <div className="flex items-center gap-2">
            <button
              onClick={onRefresh}
              disabled={!onRefresh || isLoading}
              className="text-xs px-2 py-1 rounded border border-neutral-200 text-neutral-600 hover:bg-neutral-50 disabled:opacity-40"
              title="Actualizar bandeja"
            >
              Actualizar
            </button>
            <button
              onClick={() => setOnlyUnread((u) => !u)}
              className={`text-xs px-2 py-1 rounded border transition ${onlyUnread ? "bg-neutral-900 text-white border-neutral-900" : "border-neutral-200 text-neutral-600 hover:bg-neutral-50"}`}
            >
              No leídos
            </button>
            </div>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            <button
              onClick={() => setChannelFilter("all")}
              className={`text-[11px] px-2.5 py-1 rounded-md border transition ${channelFilter === "all" ? "bg-neutral-900 text-white border-neutral-900" : "border-neutral-200 text-neutral-600 hover:bg-neutral-50"}`}
            >
              Todos
            </button>
            {availableChannels.map((ch) => (
              <button
                key={ch}
                onClick={() => setChannelFilter(ch)}
                className={`text-[11px] px-2.5 py-1 rounded-md border capitalize transition ${channelFilter === ch ? "bg-neutral-900 text-white border-neutral-900" : "border-neutral-200 text-neutral-600 hover:bg-neutral-50"}`}
              >
                {ch}
              </button>
            ))}
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full text-xs border border-neutral-200 rounded-md px-2.5 py-1.5 bg-white outline-none"
          >
            <option value="all">Estado: todos</option>
            {availableStatuses.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-neutral-100">
          {errorMessage ? (
            <div className="p-4 text-xs text-red-700 bg-red-50">{errorMessage}</div>
          ) : isLoading ? (
            <div className="p-4 text-xs text-neutral-400">Cargando conversaciones desde pitlane-core...</div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-6 text-center space-y-1">
              <p className="text-xs font-medium text-neutral-700">Sin conversaciones para mostrar</p>
              <p className="text-[11px] text-neutral-400">Pendiente de sincronización real entre pitlane-bot y pitlane-core.</p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const contact = conv.contact_id ? contacts.find((c) => c.id === conv.contact_id) : null;
              const isSelected = conv.id === activeConv?.id;
              return (
                <button
                  key={conv.id}
                  onClick={() => handleSelect(conv.id)}
                  className={`w-full text-left p-4 transition ${isSelected ? "bg-neutral-100" : "hover:bg-neutral-50"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm truncate">{contact?.full_name ?? contact?.phone_e164 ?? "Sin nombre"}</span>
                    {conv.channel && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-700 uppercase">{conv.channel}</span>}
                  </div>
                  <p className="text-xs text-neutral-500 truncate mt-1">{conv.last_message_preview ?? "Sin mensajes"}</p>
                  <div className="flex items-center justify-between mt-2 text-[11px] text-neutral-400">
                    <span className="capitalize">{conv.status ?? "—"}</span>
                    {(conv.unread_count ?? 0) > 0 && <span className="bg-neutral-900 text-white text-[10px] px-1.5 py-0.5 rounded-full font-medium">{conv.unread_count}</span>}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 bg-neutral-50/40">
        {activeConv ? (
          <>
            <header className="h-16 px-6 bg-white border-b border-neutral-200 flex items-center justify-between shrink-0">
              <div>
                <div className="font-semibold text-sm">{activeContact?.full_name ?? activeContact?.phone_e164 ?? "Contacto sin nombre"}</div>
                <div className="text-xs text-neutral-500">{activeContact?.phone_e164 ?? "Sin teléfono"} · <span className="uppercase">{activeConv.channel ?? "sin canal"}</span></div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                {activeConv.status && <span className="px-2.5 py-1 rounded border border-neutral-200 capitalize">{activeConv.status}</span>}
                <button disabled className="px-3 py-1.5 rounded bg-neutral-900 text-white font-medium opacity-40 cursor-not-allowed" title="Función no conectada">
                  Sugerir respuesta IA
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {threadMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-neutral-400">No hay mensajes registrados en esta conversación.</div>
              ) : (
                threadMessages.map((msg) => {
                  const isOut = msg.direction === "outbound";
                  return (
                    <div key={msg.id} className={`flex ${isOut ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-lg rounded-xl px-4 py-2.5 text-sm leading-relaxed border ${isOut ? "bg-neutral-900 text-white border-neutral-900" : "bg-white text-neutral-900 border-neutral-200"}`}>
                        <p>{msg.body ?? `[${msg.message_type ?? "mensaje"}]`}</p>
                        <div className="text-[10px] mt-1.5 flex justify-end gap-2 text-neutral-400">
                          <span>{new Date(msg.created_at).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}</span>
                          {isOut && msg.delivery_status && <span className="capitalize">{msg.delivery_status}</span>}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <footer className="p-4 bg-white border-t border-neutral-200 space-y-2 shrink-0">
              {!isOutboundEnabled && <p className="text-[11px] text-neutral-500">Envío deshabilitado hasta conectar pitlane-bot con Meta y persistencia real en pitlane-core.</p>}
              <div className="flex gap-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSend()}
                  disabled={!isOutboundEnabled || isSending}
                  placeholder={isOutboundEnabled ? "Escribí una respuesta..." : "Envío deshabilitado temporalmente"}
                  className="flex-1 text-sm border border-neutral-200 rounded-lg px-3.5 py-2 outline-none focus:border-neutral-900 disabled:bg-neutral-50 disabled:text-neutral-400"
                />
                <button
                  onClick={handleSend}
                  disabled={!isOutboundEnabled || isSending || !draft.trim()}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 transition disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {isSending ? "Enviando..." : "Enviar"}
                </button>
              </div>
            </footer>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-1">
            <p className="text-sm font-medium text-neutral-700">Bandeja lista para datos reales</p>
            <p className="text-xs text-neutral-400 max-w-sm">No se muestran conversaciones ni contactos de ejemplo. Conectá las consultas de Supabase (pitlane-core) para poblar esta vista.</p>
          </div>
        )}
      </main>

      <aside className="w-80 border-l border-neutral-200 bg-white p-5 overflow-y-auto space-y-5 shrink-0">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-3">Unidad vinculada</h2>
          {linkedVehicle ? (
            <div className="border border-neutral-200 rounded-xl p-4 space-y-3">
              <div>
                {linkedVehicle.code && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600">{linkedVehicle.code}</span>}
                <h3 className="font-semibold text-sm mt-1">{[linkedVehicle.make, linkedVehicle.model, linkedVehicle.year].filter(Boolean).join(" ")}</h3>
                <p className="text-xs text-neutral-500">{[linkedVehicle.version, linkedVehicle.transmission, formatKm(linkedVehicle.mileage_km)].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-100 text-xs">
                <div><div className="text-neutral-400">Lista</div><div className="font-semibold">{formatARS(linkedVehicle.price_ars)}</div></div>
                <div><div className="text-neutral-400">Neto dueño</div><div className="font-medium">{formatARS(linkedVehicle.owner_net_ars)}</div></div>
              </div>
              <div className="pt-2 border-t border-neutral-100 text-xs space-y-1">
                <div className="flex justify-between"><span className="text-neutral-400">Papeles</span><span className="font-medium">{linkedVehicle.intake_status ?? "Sin definir"}</span></div>
                <div className="flex justify-between"><span className="text-neutral-400">Publicación</span><span className="capitalize">{linkedVehicle.listing_status ?? "Sin definir"}</span></div>
                {linkedCase && <div className="flex justify-between"><span className="text-neutral-400">Mín. autorizado</span><span className="font-medium">{formatARS(linkedCase.authorized_min_price_ars)}</span></div>}
              </div>
            </div>
          ) : <div className="border border-dashed border-neutral-300 rounded-xl p-4 text-xs text-neutral-500">Sin unidad vinculada para esta conversación.</div>}
        </div>

        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-3">Oportunidad comercial</h2>
          {linkedOpportunity ? (
            <div className="border border-neutral-200 rounded-xl p-4 text-xs space-y-2">
              <div className="flex justify-between"><span className="text-neutral-400">Etapa</span><span className="font-semibold capitalize">{linkedOpportunity.stage ?? "Sin definir"}</span></div>
              <div className="flex justify-between"><span className="text-neutral-400">Valor est.</span><span className="font-medium">{formatARS(linkedOpportunity.estimated_value_ars)}</span></div>
              {linkedOpportunity.notes && <p className="text-neutral-600 pt-2 border-t border-neutral-100">{linkedOpportunity.notes}</p>}
            </div>
          ) : <div className="text-xs text-neutral-500">Sin oportunidad abierta.</div>}
        </div>
      </aside>
    </div>
  );
}
