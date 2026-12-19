import { usePitlaneInbox } from "../hooks/usePitlaneInbox";
import { getSupabaseClient } from "../lib/supabaseClient";
import { PitlaneInbox } from "./PitlaneInbox";

function ConnectedPitlaneInbox({ client }: { client: ReturnType<typeof getSupabaseClient> }) {
  const inbox = usePitlaneInbox({ client });

  return (
    <PitlaneInbox
      contacts={inbox.contacts}
      conversations={inbox.conversations}
      messages={inbox.messages}
      vehicles={inbox.vehicles}
      opportunities={inbox.opportunities}
      leads={inbox.leads}
      consignmentCases={inbox.consignmentCases}
      isLoading={inbox.isLoading}
      errorMessage={inbox.errorMessage}
      onSelectConversation={inbox.selectConversation}
      isOutboundEnabled={false}
    />
  );
}

export function PitlaneInboxContainer() {
  try {
    return <ConnectedPitlaneInbox client={getSupabaseClient()} />;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "No se pudo configurar la conexión con pitlane-core.";

    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm text-red-400">
        {message}
      </div>
    );
  }
}
