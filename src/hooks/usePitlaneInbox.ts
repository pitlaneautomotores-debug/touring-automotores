import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/supabase";

type Tables = Database["public"]["Tables"];
export type PitlaneInboxContact = Tables["contacts"]["Row"];
export type PitlaneInboxConversation = Tables["conversations"]["Row"];
export type PitlaneInboxMessage = Tables["messages"]["Row"];
export type PitlaneInboxVehicle = Tables["vehicles"]["Row"];
export type PitlaneInboxOpportunity = Tables["opportunities"]["Row"];
export type PitlaneInboxLead = Tables["leads"]["Row"];
export type PitlaneInboxConsignmentCase = Tables["consignment_cases"]["Row"];

interface UsePitlaneInboxOptions {
  client: SupabaseClient<Database>;
  initialConversationId?: string | null;
  realtime?: boolean;
}

export function usePitlaneInbox({
  client,
  initialConversationId = null,
  realtime = true,
}: UsePitlaneInboxOptions) {
  const [contacts, setContacts] = useState<PitlaneInboxContact[]>([]);
  const [conversations, setConversations] = useState<PitlaneInboxConversation[]>([]);
  const [messages, setMessages] = useState<PitlaneInboxMessage[]>([]);
  const [vehicles, setVehicles] = useState<PitlaneInboxVehicle[]>([]);
  const [opportunities, setOpportunities] = useState<PitlaneInboxOpportunity[]>([]);
  const [leads, setLeads] = useState<PitlaneInboxLead[]>([]);
  const [consignmentCases, setConsignmentCases] = useState<PitlaneInboxConsignmentCase[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(
    initialConversationId,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const [
        conversationsResult,
        contactsResult,
        vehiclesResult,
        opportunitiesResult,
        leadsResult,
        casesResult,
        messagesResult,
      ] = await Promise.all([
        client
          .from("conversations")
          .select("*")
          .order("last_message_at", { ascending: false, nullsFirst: false })
          .limit(200),
        client.from("contacts").select("*").order("updated_at", { ascending: false }).limit(500),
        client.from("vehicles").select("*").order("updated_at", { ascending: false }).limit(500),
        client.from("opportunities").select("*").order("updated_at", { ascending: false }).limit(500),
        client.from("leads").select("*").order("updated_at", { ascending: false }).limit(500),
        client.from("consignment_cases").select("*").order("updated_at", { ascending: false }).limit(500),
        selectedConversationId
          ? client
              .from("messages")
              .select("*")
              .eq("conversation_id", selectedConversationId)
              .order("created_at", { ascending: false })
              .limit(200)
          : Promise.resolve({ data: [] as PitlaneInboxMessage[], error: null }),
      ]);

      const error =
        conversationsResult.error ??
        contactsResult.error ??
        vehiclesResult.error ??
        opportunitiesResult.error ??
        leadsResult.error ??
        casesResult.error ??
        messagesResult.error;

      if (error) throw error;

      setConversations(conversationsResult.data ?? []);
      setContacts(contactsResult.data ?? []);
      setVehicles(vehiclesResult.data ?? []);
      setOpportunities(opportunitiesResult.data ?? []);
      setLeads(leadsResult.data ?? []);
      setConsignmentCases(casesResult.data ?? []);
      setMessages([...(messagesResult.data ?? [])].reverse());
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "No se pudieron cargar los datos de PITLANE.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [client, selectedConversationId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!realtime) return;

    const channel = client
      .channel("pitlane-inbox-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "contacts" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "vehicles" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "opportunities" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "leads" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "consignment_cases" }, refresh)
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [client, realtime, refresh]);

  const selectConversation = useCallback((conversationId: string | null) => {
    setSelectedConversationId(conversationId);
  }, []);

  return {
    contacts,
    conversations,
    messages,
    vehicles,
    opportunities,
    leads,
    consignmentCases,
    selectedConversationId,
    selectConversation,
    isLoading,
    errorMessage,
    refresh,
  };
}
