import { useState } from 'react';
import { useStore } from '../store';
import { THEMES, setTheme, storedTheme, type Theme } from './theme';

/** Choix du thème dans le menu « ⋯ » : comme le système, clair ou sombre (retenu sur l'appareil). */
export function ThemeChoice() {
  const t = useStore((s) => s.t);
  const [theme, setLocal] = useState<Theme>(storedTheme);
  return (
    <label className="toolbar-more-lang">
      {t('menu.theme')}
      <select
        value={theme}
        onChange={(e) => {
          const v = e.target.value as Theme;
          setLocal(v);
          setTheme(v);
        }}
      >
        {THEMES.map((v) => (
          <option key={v} value={v}>
            {t('theme.' + v)}
          </option>
        ))}
      </select>
    </label>
  );
}
