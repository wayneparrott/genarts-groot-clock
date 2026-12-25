import { gsap } from "gsap";
import { GrootClock } from "./groot-clock";
import { ScenePanel } from "./scene-panel";
import { bindThemePicker } from "./theme-picker";
import { CrookedLinesExample } from "./crooked-lines-example";
import { Circles } from "./circles";
import { Lines } from "./lines";


// the #cover element is optional, see index.html
gsap.config({ nullTargetWarn: false });

const clock = new GrootClock();
const scenePanel = new ScenePanel(clock);
bindThemePicker((theme, name) => {
    clock.setTheme(theme);
    clock.setBackdrop(name);
    scenePanel.setBackdrop(name);
});
clock.start();

// (new CrookedLinesExample()).start();
// (new Circles()).start();
// (new Lines()).start();


