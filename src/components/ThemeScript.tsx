export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: `(()=>{const pref=document.cookie.match(/(?:^|;\\s*)gallery-theme=(light|dark)(?:;|$)/);if(pref)document.documentElement.dataset.theme=pref[1]})()` }} />;
}
