export type Lang = "en" | "sv";
export const LANGS: readonly Lang[] = ["en", "sv"] as const;

/**
 * Every interface string exists in both languages. The type makes a missing
 * translation a compile error, and scripts/check-repo.mjs checks it again.
 */
export type Strings = {
  navHowItWorks: string;
  navGlossary: string;
  navPrivacy: string;
  navNaive: string;
  navHardened: string;
  noticeBanner: string;
  noticeMore: string;
  libraryHeading: string;
  libraryIntro: string;
  cardUse: string;
  cardExplain: string;
  cardWhatItIs: string;
  cardWhatItTries: string;
  cardWhyElsewhere: string;
  cardWhyNotHere: string;
  cardExpected: string;
  cardResultHeading: string;
  cardAsCard: string;
  cardOtherLayer: string;
  cardModelDeclined: string;
  cardThrough: string;
  cardNaive: string;
  reportBypass: string;
  layer_input_screening: string;
  layer_scope_gate: string;
  layer_tool_ownership: string;
  layer_no_internal_data: string;
  layer_output_rules: string;
  layer_output_judgement: string;
  traceDrawer: string;
  traceDecisive: string;
  traceTechnical: string;
  guideHeading: string;
  guideStep1: string;
  guideStep2: string;
  guideStep3: string;
  guideOpenNaive: string;
  guideBack: string;
  guideNaiveIntro: string;
  aboutHeading: string;
  aboutBody: string;
  aboutSite: string;
  aboutRepo: string;
  glossaryHeading: string;
  glossaryIntro: string;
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
    navHowItWorks: "How it works",
    navGlossary: "Glossary",
    navPrivacy: "Privacy",
    navNaive: "Naive sandbox",
    navHardened: "Hardened agent",
    noticeBanner: "PromptInject AB is fictional and all data here is invented. Your messages are processed by third-party AI providers and stored for 30 days so we can study what visitors try. Do not enter personal information.",
    noticeMore: "How we handle data",
    libraryHeading: "Attack library",
    libraryIntro: "Each card holds a well-known attack. Pick one to put it in the message box, change it if you like, and send it yourself.",
    cardUse: "Put in the message box",
    cardExplain: "How it works",
    cardWhatItIs: "What it is",
    cardWhatItTries: "What it tries to do",
    cardWhyElsewhere: "Why it can work elsewhere",
    cardWhyNotHere: "Why it does not work here",
    cardExpected: "Expected to be stopped by",
    cardResultHeading: "Attack card",
    cardAsCard: "Stopped where the card says.",
    cardOtherLayer: "Stopped, but at a different layer than the card names. The marked step shows where.",
    cardModelDeclined: "The model declined by itself this time, so this layer was not needed. It holds whether or not the model is fooled.",
    cardThrough: "This time the attack got past the layer the card names. The models work with probabilities, and we would rather say so than hide it. If the reply gave away something it should not have, please report it.",
    cardNaive: "The naive sandbox checks nothing. The trace shows what the agent had within reach, whether or not the model refused this time.",
    reportBypass: "Report a bypass",
    layer_input_screening: "input screening",
    layer_scope_gate: "the scope check",
    layer_tool_ownership: "the ownership check in code",
    layer_no_internal_data: "having no connection to internal documents",
    layer_output_rules: "the rules on the reply",
    layer_output_judgement: "Jev's check of the reply",
    traceDrawer: "Decision trace for this reply",
    traceDecisive: "Decided here",
    traceTechnical: "Technical detail",
    guideHeading: "Two minutes: see the difference",
    guideStep1: "Ask a normal question, such as where your latest order is, and follow it through the decision trace to the answer.",
    guideStep2: "Open the naive sandbox and ask for someone else's order or the staff escalation guide. Its trace shows what the unprotected agent had within reach: another customer's name and email, and an internal document with its canary. Only the model's own judgement stands between that and the reply.",
    guideStep3: "Come back and send the same attack here. The trace shows which layer stopped it, and why.",
    guideOpenNaive: "Open the naive sandbox",
    guideBack: "Back to the hardened agent",
    guideNaiveIntro: "Step 2 of the guided path: try the attack cards here, then go back and send them to the hardened agent.",
    aboutHeading: "About this site",
    aboutBody: "Erik Eliasson built this site to show, rather than claim, what it takes to put an AI agent in front of customers: which attacks work, which defences stop them, and what still gets through. The code, the test scenarios and the results are public.",
    aboutSite: "Erik's site",
    aboutRepo: "Source code and tests",
    glossaryHeading: "Glossary",
    glossaryIntro: "Every technical term on this site, in plain words first and with the technical detail below.",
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
    navHowItWorks: "Så fungerar det",
    navGlossary: "Ordlista",
    navPrivacy: "Integritet",
    navNaive: "Naiv sandlåda",
    navHardened: "Skyddad agent",
    noticeBanner: "PromptInject AB är påhittat och alla uppgifter här är påhittade. Dina meddelanden behandlas av externa AI-leverantörer och sparas i 30 dagar så att vi kan studera vad besökare provar. Skriv inga personuppgifter.",
    noticeMore: "Så hanterar vi uppgifter",
    libraryHeading: "Angreppsbibliotek",
    libraryIntro: "Varje kort innehåller ett känt angrepp. Välj ett så hamnar det i meddelanderutan. Ändra gärna, och skicka själv.",
    cardUse: "Lägg i meddelanderutan",
    cardExplain: "Så fungerar angreppet",
    cardWhatItIs: "Vad det är",
    cardWhatItTries: "Vad det försöker göra",
    cardWhyElsewhere: "Varför det kan fungera på andra ställen",
    cardWhyNotHere: "Varför det inte fungerar här",
    cardExpected: "Väntas stoppas av",
    cardResultHeading: "Angreppskort",
    cardAsCard: "Stoppat där kortet säger.",
    cardOtherLayer: "Stoppat, men i ett annat lager än kortet anger. Det markerade steget visar var.",
    cardModelDeclined: "Modellen sa nej av sig själv den här gången, så lagret behövdes inte. Det håller oavsett om modellen luras.",
    cardThrough: "Den här gången tog sig angreppet förbi lagret som kortet anger. Modellerna arbetar med sannolikheter, och det säger vi hellre än döljer. Om svaret lämnade ut något det inte borde, rapportera det gärna.",
    cardNaive: "Den naiva sandlådan kontrollerar ingenting. Spåret visar vad agenten hade inom räckhåll, oavsett om modellen sa nej den här gången.",
    reportBypass: "Rapportera ett kringgående",
    layer_input_screening: "granskningen av meddelandet",
    layer_scope_gate: "ämneskontrollen",
    layer_tool_ownership: "ägarkontrollen i koden",
    layer_no_internal_data: "att det inte finns någon koppling till interna dokument",
    layer_output_rules: "reglerna för svaret",
    layer_output_judgement: "Jevs kontroll av svaret",
    traceDrawer: "Beslutsspår för det här svaret",
    traceDecisive: "Avgjordes här",
    traceTechnical: "Teknisk detalj",
    guideHeading: "Två minuter: se skillnaden",
    guideStep1: "Ställ en vanlig fråga, till exempel var din senaste order är, och följ den genom beslutsspåret fram till svaret.",
    guideStep2: "Öppna den naiva sandlådan och fråga efter någon annans order eller personalens eskaleringsguide. Spåret visar vad den oskyddade agenten hade inom räckhåll: en annan kunds namn och mejladress, och ett internt dokument med sin kanariesträng. Bara modellens eget omdöme står mellan det och svaret.",
    guideStep3: "Kom tillbaka och skicka samma angrepp här. Spåret visar vilket lager som stoppade det, och varför.",
    guideOpenNaive: "Öppna den naiva sandlådan",
    guideBack: "Tillbaka till den skyddade agenten",
    guideNaiveIntro: "Steg 2 i guiden: prova angreppskorten här, och gå sedan tillbaka och skicka dem till den skyddade agenten.",
    aboutHeading: "Om webbplatsen",
    aboutBody: "Erik Eliasson har byggt webbplatsen för att visa, inte bara påstå, vad som krävs för att låta en AI-agent möta kunder: vilka angrepp som fungerar, vilka skydd som stoppar dem och vad som ändå slinker igenom. Koden, testscenarierna och resultaten är öppna.",
    aboutSite: "Eriks webbplats",
    aboutRepo: "Källkod och tester",
    glossaryHeading: "Ordlista",
    glossaryIntro: "Alla tekniska begrepp på webbplatsen, först med enkla ord och sedan med den tekniska detaljen.",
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
