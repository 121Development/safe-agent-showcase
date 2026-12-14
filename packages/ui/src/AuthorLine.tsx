import type { Lang } from "./i18n";
import { STRINGS } from "./i18n";

export function AuthorLine({ lang }: { lang: Lang }) {
  return (
    <footer className="site-footer">
      <div className="container">
        <p style={{ margin: 0 }}>
          <a href="https://121eliasson.com">{STRINGS[lang].builtBy}</a>
        </p>
      </div>
    </footer>
  );
}
