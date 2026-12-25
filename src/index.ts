import { gsap } from "gsap";
import { GrootClock } from "./groot-clock";
import { bindBackdrop } from "./backdrop";
import { CrookedLinesExample } from "./crooked-lines-example";
import { Circles } from "./circles";
import { Lines } from "./lines";


// the #cover element is optional, see index.html
gsap.config({ nullTargetWarn: false });

const clock = new GrootClock();
clock.start();
bindBackdrop(name => clock.setBackdrop(name));

// (new CrookedLinesExample()).start();
// (new Circles()).start();
// (new Lines()).start();


