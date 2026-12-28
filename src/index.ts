import { gsap } from "gsap";
import { AboutWindow } from "./about";
import { GrootClock } from "./groot-clock";
import { PreviewPanel } from "./preview-panel";
import { ScenePanel } from "./scene-panel";
import { bindThemePicker } from "./theme-picker";
import { CrookedLinesExample } from "./crooked-lines-example";
import { Circles } from "./circles";
import { Lines } from "./lines";


// the #cover element is optional, see index.html
gsap.config({ nullTargetWarn: false });

const clock = new GrootClock();
const scenePanel = new ScenePanel(clock);
const previewPanel = new PreviewPanel(clock);
bindThemePicker((theme, name) => {
    clock.setTheme(theme);
    clock.setBackdrop(name);
    scenePanel.setBackdrop(name);
    previewPanel.setBackdrop(name, !theme);
});
const about = new AboutWindow();
clock.onGrown = () => about.hint();
clock.start();

// (new CrookedLinesExample()).start();
// (new Circles()).start();
// (new Lines()).start();


