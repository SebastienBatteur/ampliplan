import { useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useStore } from '../store';
import { THEMES, setTheme, storedTheme, type Theme } from './theme';

const ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

/**
 * Choix du thème : comme le système, clair ou sombre (retenu sur l'appareil).
 *  - `button` : bouton de la barre sur grand écran, qui passe au thème suivant à chaque clic ;
 *  - sinon : liste du menu « ⋯ » sur petit écran.
 */
export function ThemeChoice({ button }: { button?: boolean }) {
  const t = useStore((s) => s.t);
  const [theme, setLocal] = useState<Theme>(storedTheme);
  const pick = (v: Theme) => {
    setLocal(v);
    setTheme(v);
  };
  if (button) {
    const Icon = ICONS[theme];
    const label = t('theme.current', { name: t('theme.' + theme) });
    return (
      <button className="wide-only" title={label} aria-label={label} onClick={() => pick(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length])}>
        <Icon />
      </button>
    );
  }
  return (
    <label className="toolbar-more-lang">
      {t('menu.theme')}
      <select value={theme} onChange={(e) => pick(e.target.value as Theme)}>
        {THEMES.map((v) => (
          <option key={v} value={v}>
            {t('theme.' + v)}
          </option>
        ))}
      </select>
    </label>
  );
}
