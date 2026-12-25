import { Theme, THEMES } from "./themes";

const STORAGE_KEY = 'groot-clock-backdrop';

/**
 * Let the panel's select change the theme, and remember the choice. The background of a theme is a
 * style in index.html, picked by the data-backdrop attribute of the page.
 *
 * @param paint - gives the clock the colors of a theme. Without a theme it has its own colors.
 *                It also gets the value of the choice. Called right away with the saved choice,
 *                and again after each change
 */
export function bindThemePicker(paint: (theme: Theme | undefined, name: string) => void): void {
    const panel = document.getElementById('sound-panel') as HTMLFormElement;
    const select = panel.elements.namedItem('backdrop') as HTMLSelectElement;
    const show = () => {
        document.documentElement.dataset.backdrop = select.value;
        paint(THEMES[select.value], select.value);
    };

    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        // skip a saved choice that is no longer offered
        if (Array.from(select.options).some(option => option.value == saved)) select.value = saved;
    } catch {
        // no access to saved settings
    }
    show();
    select.addEventListener('input', () => {
        show();
        try {
            localStorage.setItem(STORAGE_KEY, select.value);
        } catch {
            // the choice lasts until the page closes
        }
    });
}
