import { usePitlaneInbox } from "../hooks/usePitlaneInbox";
import { PitlaneInbox } from "./PitlaneInbox";

export function PitlaneInboxContainer() {
  const inbox = usePitlaneInbox();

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
      onRefresh={() => void inbox.refresh()}
      isOutboundEnabled={false}
    />
  );
}
