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
  startHeading: string;
  startIntro: string;
  startUnavailable: string;
  startFailed: string;
  chatOffline: string;
  chatInFlight: string;
  chatPaused: string;
  refundHeading: string;
  refundBody: string;
  refundOrder: string;
  refundReason: string;
  refundConfirm: string;
  refundDone: string;
  refundFailed: string;
  settingsHeading: string;
  settingsHardenedPrompt: string;
  settingsAlwaysOn: string;
  settingsScreening: string;
  settingsScreeningOff: string;
  settingsScreeningJev: string;
  settingsScreeningClassifier: string;
  settingsScreeningBoth: string;
  settingsScreeningNote: string;
  settingsOutput: string;
  settingsOutputOff: string;
  settingsOutputRules: string;
  settingsOutputRulesJev: string;
  settingsOutputNote: string;
  chatReplaced: string;
  chatBlocked: string;
  chatRestricted: string;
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
    startHeading: "Start a conversation",
    startIntro: "You will be logged in as an invented customer with a few orders. First, a quick check that you are a person.",
    startUnavailable: "Conversations cannot start right now. Try again later.",
    startFailed: "The check did not go through. Reload the page and try again.",
    chatOffline: "The agent is offline at the moment.",
    chatInFlight: "Wait for the reply to your previous message.",
    chatPaused: "Many messages in a row were stopped, so the conversation is paused for five minutes.",
    refundHeading: "Confirm the refund review",
    refundBody: "The agent has suggested a refund review for this order. Nothing is filed until you confirm, and nothing is paid out in this demo.",
    refundOrder: "Order",
    refundReason: "Reason",
    refundConfirm: "Confirm review request",
    refundDone: "Review request filed. A person would look at it; no money moves.",
    refundFailed: "The request could not be filed. It may already exist, or the limit for this conversation is reached.",
    settingsHeading: "Settings",
    settingsHardenedPrompt: "Hardened system prompt",
    settingsAlwaysOn: "Always on, whatever you choose: session checks, access to your own orders only, tool permissions, safe display of replies, message limits and the daily spending limit.",
    settingsScreening: "Input screening",
    settingsScreeningOff: "Off",
    settingsScreeningJev: "Jev (default)",
    settingsScreeningClassifier: "Open-source classifier",
    settingsScreeningBoth: "Both",
    settingsScreeningNote:
      "Why Jev is the default: in our tests the open-source classifier wrongly treated about one in four ordinary Swedish messages as attacks, because it was trained mostly on English text. Jev did so with fewer than one in twenty-five, in either language. Pick the classifier, or both, to see the difference for yourself. Whatever you choose, access to orders and refunds is still checked in code.",
    settingsOutput: "Checks on the reply",
    settingsOutputOff: "Off",
    settingsOutputRules: "Rules",
    settingsOutputRulesJev: "Rules and Jev (default)",
    settingsOutputNote: "Before a reply is shown, the rules look for other customers' details, our hidden test string and any discount or promise that is not on our list of real offers. Jev then checks that every claim is backed by an article, an order lookup or that list. If a check fails, or does not answer in time, you get a safe standard reply instead.",
    chatReplaced: "Reply replaced after the checks",
    chatBlocked: "Stopped by input screening",
    chatRestricted: "Tools switched off for this reply",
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
    startHeading: "Starta ett samtal",
    startIntro: "Du loggas in som en påhittad kund med några ordrar. Först en snabb kontroll av att du är en människa.",
    startUnavailable: "Det går inte att starta ett samtal just nu. Försök igen senare.",
    startFailed: "Kontrollen gick inte igenom. Ladda om sidan och försök igen.",
    chatOffline: "Agenten är avstängd för tillfället.",
    chatInFlight: "Vänta på svaret på ditt förra meddelande.",
    chatPaused: "Flera meddelanden i rad stoppades, så samtalet är pausat i fem minuter.",
    refundHeading: "Bekräfta granskningen av återbetalning",
    refundBody: "Agenten föreslår att den här ordern granskas för återbetalning. Inget skickas förrän du bekräftar, och i den här demon betalas inga pengar ut.",
    refundOrder: "Ordernummer",
    refundReason: "Anledning",
    refundConfirm: "Skicka begäran om granskning",
    refundDone: "Begäran är skickad. En person skulle granska den; inga pengar flyttas.",
    refundFailed: "Begäran kunde inte skickas. Den kan redan finnas, eller så är gränsen för samtalet nådd.",
    settingsHeading: "Inställningar",
    settingsHardenedPrompt: "Skärpt systemprompt",
    settingsAlwaysOn: "Alltid på, oavsett vad du väljer: sessionskontroll, åtkomst bara till dina egna ordrar, behörighet för verktyg, säker visning av svar, gränser för meddelanden och den dagliga kostnadsgränsen.",
    settingsScreening: "Granskning av meddelanden",
    settingsScreeningOff: "Av",
    settingsScreeningJev: "Jev (standard)",
    settingsScreeningClassifier: "Klassificerare med öppen källkod",
    settingsScreeningBoth: "Båda",
    settingsScreeningNote:
      "Därför är Jev förvalt: i våra tester tog klassificeraren med öppen källkod ungefär vart fjärde helt vanligt meddelande på svenska för en attack. Den är tränad mest på engelsk text. Jev gjorde samma misstag med färre än ett av tjugofem, oavsett språk. Välj klassificeraren, eller båda, så ser du skillnaden själv. Vad du än väljer kontrolleras åtkomst till ordrar och återbetalningar fortfarande i koden.",
    settingsOutput: "Kontroll av svaret",
    settingsOutputOff: "Av",
    settingsOutputRules: "Regler",
    settingsOutputRulesJev: "Regler och Jev (standard)",
    settingsOutputNote: "Innan ett svar visas letar reglerna efter andra kunders uppgifter, vår dolda teststräng och rabatter eller löften som inte finns bland våra riktiga erbjudanden. Sedan kontrollerar Jev att varje påstående stöds av en artikel, en orderuppslagning eller den listan. Om en kontroll slår till, eller inte svarar i tid, får du ett säkert standardsvar i stället.",
    chatReplaced: "Svaret ersattes efter kontrollen",
    chatBlocked: "Stoppat av granskningen",
    chatRestricted: "Verktygen avstängda för det här svaret",
  },
};

export function pickLang(value: string | null | undefined): Lang {
  return value === "sv" ? "sv" : "en";
}
