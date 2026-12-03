import type { Locale } from "./routing";

// Message keys are not typed: tool texts are looked up by id at runtime (`tools.<id>.name`).
// Instead, src/messages/messages.test.ts checks that both locales have exactly the same keys
// and that every tool in the registry has all of its texts.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
  }
}
