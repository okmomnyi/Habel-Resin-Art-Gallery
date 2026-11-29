import { themeBootstrap } from "@/lib/cookie-preferences";

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />;
}
