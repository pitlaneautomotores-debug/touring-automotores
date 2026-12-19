import { useCallback, useEffect, useState } from "react";
import type { Database } from "../types/supabase";

type Tables = Database["public"]["Tables"];
export type PitlaneInboxContact = Tables["contacts"]["Row"];
export type PitlaneInboxConversation = Tables["conversations"]["Row"];
export type PitlaneInboxMessage = Tables["messages"]["Row"];
export type PitlaneInboxVehicle = Tables["vehicles"]["Row"];
export type PitlaneInboxOpportunity = Tables["opportunities"]["Row"];
export type PitlaneInboxLead = Tables["leads"]["Row"];
export type PitlaneInboxConsignmentCase = Tables["consignment_cases"]["Row"];

interface InboxPayload {
  contacts: PitlaneInboxContact[];
  conversations: PitlaneInboxConversation[];
  messages: PitlaneInboxMessage[];
  vehicles: PitlaneInboxVehicle[];
  opportunities: PitlaneInboxOpportunity[];
  leads: PitlaneInboxLead[];
  consignment_cases: PitlaneInboxConsignmentCase[];
  isOutboundEnabled: false;
  error?: string;
}

export function usePitlaneInbox(initialConversationId: string | null = null) {
  const [contacts, setContacts] = useState<PitlaneInboxContact[]>([]);
  const [conversations, setConversations] = useState<PitlaneInboxConversation[]>([]);
  const [messages, setMessages] = useState<PitlaneInboxMessage[]>([]);
  const [vehicles, setVehicles] = useState<PitlaneInboxVehicle[]>([]);
  const [opportunities, setOpportunities] = useState<PitlaneInboxOpportunity[]>([]);
  const [leads, setLeads] = useState<PitlaneInboxLead[]>([]);
  const [consignmentCases, setConsignmentCases] = useState<PitlaneInboxConsignmentCase[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(initialConversationId);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams();
      if (selectedConversationId) params.set("conversationId", selectedConversationId);
      const query = params.toString();
      const response = await fetch(query ? `/api/inbox?${query}` : "/api/inbox", {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const payload = await response.json() as InboxPayload;
      if (!response.ok) throw new Error(payload.error || `Error HTTP ${response.status}`);

      setConversations(payload.conversations ?? []);
      setContacts(payload.contacts ?? []);
      setVehicles(payload.vehicles ?? []);
      setOpportunities(payload.opportunities ?? []);
      setLeads(payload.leads ?? []);
      setConsignmentCases(payload.consignment_cases ?? []);
      setMessages(payload.messages ?? []);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "No se pudieron cargar los datos de PITLANE.");
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [selectedConversationId]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const poll = () => {
      if (document.visibilityState === "visible") void refresh(true);
    };
    const interval = window.setInterval(poll, 10_000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh]);

  const selectConversation = useCallback((conversationId: string | null) => {
    setSelectedConversationId(conversationId);
  }, []);

  return {
    contacts, conversations, messages, vehicles, opportunities, leads, consignmentCases,
    selectedConversationId, selectConversation, isLoading, errorMessage, refresh,
    isOutboundEnabled: false as const,
  };
}
