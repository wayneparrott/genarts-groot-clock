import { gsap } from "gsap";
import { GrootClock } from "./groot-clock";
import { CrookedLinesExample } from "./crooked-lines-example";
import { Circles } from "./circles";
import { Lines } from "./lines";


// the #cover element is optional, see index.html
gsap.config({ nullTargetWarn: false });

const clock = new GrootClock();
clock.start();

// (new CrookedLinesExample()).start();
// (new Circles()).start();
// (new Lines()).start();


