const STORAGE_KEY = 'groot-clock-backdrop';

/**
 * Let the panel's select change what is behind the clock, and remember the choice. The looks are
 * styles in index.html, picked by the data-backdrop attribute of the page.
 *
 * @param onShow - called with the value of the choice, right away and after each change
 */
export function bindBackdrop(onShow: (name: string) => void): void {
    const panel = document.getElementById('sound-panel') as HTMLFormElement;
    const select = panel.elements.namedItem('backdrop') as HTMLSelectElement;
    const show = () => {
        document.documentElement.dataset.backdrop = select.value;
        onShow(select.value);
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
