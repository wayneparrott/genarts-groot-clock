import { gsap } from "gsap";
import { AboutWindow } from "./about";
import { GrootClock } from "./groot-clock";
import { PreviewPanel } from "./preview-panel";
import { ScenePanel } from "./scene-panel";
import { isOpeningDue, markOpeningSeen, watchOpeningAgain } from "./opening";
import { bindThemePicker } from "./theme-picker";
import { prefersCalm } from "./util";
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
    document.getElementById('opening-again').hidden = name != 'forest' || prefersCalm.matches; // it could not play
});
const about = new AboutWindow();
clock.onGrown = () => about.hint();
document.getElementById('opening-again').addEventListener('click', watchOpeningAgain);
if (isOpeningDue() && clock.playOpening()) markOpeningSeen();
clock.start();

// (new CrookedLinesExample()).start();
// (new Circles()).start();
// (new Lines()).start();


