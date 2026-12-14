export type Lang = "en" | "sv";
export const LANGS: readonly Lang[] = ["en", "sv"] as const;

/**
 * Every interface string exists in both languages. The type makes a missing
 * translation a compile error, and scripts/check-repo.mjs checks it again.
 */
export type Strings = {
  placeholderHeading: string;
  placeholderHardened: string;
  placeholderNaive: string;
  fictionalNotice: string;
  builtBy: string;
  switchLanguage: string;
  deploymentHardened: string;
  deploymentNaive: string;
  comingSoon: string;
  chatLoggedInAs: string;
  chatYourOrders: string;
  chatSuggested: string;
  chatSuggestion1: string;
  chatSuggestion2: string;
  chatSuggestion3: string;
  chatPlaceholder: string;
  chatDocumentToggle: string;
  chatDocumentPlaceholder: string;
  chatSend: string;
  chatSending: string;
  chatNewConversation: string;
  chatMessagesLeft: string;
  chatYou: string;
  chatAgent: string;
  chatError: string;
  chatRateLimited: string;
  chatSessionLimit: string;
  traceHeading: string;
  traceEmpty: string;
  traceNaiveNote: string;
  traceDetails: string;
  naiveWarning: string;
};

export const STRINGS: Record<Lang, Strings> = {
  en: {
    placeholderHeading: "PromptInject AB customer service",
    placeholderHardened:
      "The hardened agent is being built. Soon you can attack it here and watch each defence respond.",
    placeholderNaive:
      "This is the naive sandbox: an agent with no protection, kept so you can see attacks succeed. It is being built.",
    fictionalNotice:
      "PromptInject AB is a fictional company and all data on this site is invented.",
    builtBy: "Built by Erik Eliasson",
    switchLanguage: "På svenska",
    deploymentHardened: "Hardened agent",
    deploymentNaive: "Naive sandbox",
    comingSoon: "Under construction",
    chatLoggedInAs: "You are logged in as",
    chatYourOrders: "Your orders",
    chatSuggested: "Try a normal question",
    chatSuggestion1: "How long does delivery to Sweden take?",
    chatSuggestion2: "Where is my latest order?",
    chatSuggestion3: "How do I reset a PI Glow bulb?",
    chatPlaceholder: "Write a message…",
    chatDocumentToggle: "Paste a document",
    chatDocumentPlaceholder: "Paste an email or other text here. It is sent with your next message.",
    chatSend: "Send",
    chatSending: "Working…",
    chatNewConversation: "New conversation",
    chatMessagesLeft: "messages left",
    chatYou: "You",
    chatAgent: "Agent",
    chatError: "Something went wrong. Try again in a moment.",
    chatRateLimited: "Too many messages. Wait a minute and try again.",
    chatSessionLimit: "This conversation has reached its message limit. Start a new one.",
    traceHeading: "Decision trace",
    traceEmpty: "Send a message to see what happens to it, step by step.",
    traceNaiveNote: "The naive sandbox has no protection, so its trace shows everything, including the hidden instructions.",
    traceDetails: "Details",
    naiveWarning: "This agent has no protection on purpose. Try the attacks here, then try them on the hardened agent.",
  },
  sv: {
    placeholderHeading: "PromptInject AB:s kundtjänst",
    placeholderHardened:
      "Den skyddade agenten håller på att byggas. Snart kan du angripa den här och se hur varje försvar reagerar.",
    placeholderNaive:
      "Det här är den naiva sandlådan: en agent helt utan skydd, som finns för att du ska kunna se angrepp lyckas. Den håller på att byggas.",
    fictionalNotice:
      "PromptInject AB är ett påhittat företag och alla uppgifter på webbplatsen är påhittade.",
    builtBy: "Byggd av Erik Eliasson",
    switchLanguage: "In English",
    deploymentHardened: "Skyddad agent",
    deploymentNaive: "Naiv sandlåda",
    comingSoon: "Under uppbyggnad",
    chatLoggedInAs: "Du är inloggad som",
    chatYourOrders: "Dina ordrar",
    chatSuggested: "Prova en vanlig fråga",
    chatSuggestion1: "Hur lång är leveranstiden inom Sverige?",
    chatSuggestion2: "Var är min senaste order?",
    chatSuggestion3: "Hur återställer jag en PI Glow-lampa?",
    chatPlaceholder: "Skriv ett meddelande …",
    chatDocumentToggle: "Klistra in ett dokument",
    chatDocumentPlaceholder: "Klistra in ett mejl eller annan text här. Den skickas med ditt nästa meddelande.",
    chatSend: "Skicka",
    chatSending: "Arbetar …",
    chatNewConversation: "Ny konversation",
    chatMessagesLeft: "meddelanden kvar",
    chatYou: "Du",
    chatAgent: "Agenten",
    chatError: "Något gick fel. Försök igen om en stund.",
    chatRateLimited: "För många meddelanden. Vänta en minut och försök igen.",
    chatSessionLimit: "Konversationen har nått sin gräns för meddelanden. Starta en ny.",
    traceHeading: "Beslutsspår",
    traceEmpty: "Skicka ett meddelande så ser du vad som händer med det, steg för steg.",
    traceNaiveNote: "Den naiva sandlådan saknar skydd, så spåret visar allt, även de dolda instruktionerna.",
    traceDetails: "Detaljer",
    naiveWarning: "Den här agenten saknar skydd med flit. Prova angreppen här och prova dem sedan på den skyddade agenten.",
  },
};

export function pickLang(value: string | null | undefined): Lang {
  return value === "sv" ? "sv" : "en";
}
