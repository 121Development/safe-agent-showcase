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
  },
};

export function pickLang(value: string | null | undefined): Lang {
  return value === "sv" ? "sv" : "en";
}
