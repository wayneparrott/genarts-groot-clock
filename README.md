# Groot Clock - a computer art project

This web project experiment implements a fun analog clock constructed 
from a growth of branches and leaves. The project is named Groot Clock after the tree-like superhero [Groot](https://en.wikipedia.org/wiki/Groot). 

**[See the live demo](https://wayneparrott.github.io/genarts-groot-clock/)**. The clock takes about 25 seconds to grow in, 
then keeps your local time. Drag to orbit and scroll to zoom.

Like any proper timepiece it carries its maker's name on the dial, *Groot Works*, written in vines. The small line above the 6 vouches for its *Vine Movement*.

Once it has grown, leaves fall from the vines and pile up on the ground, and new leaves grow in their place. 
When the pile gets tall, a run of light gusts gradually blows about half of it away. The first gusts come after about 40 minutes, 
or in about a minute in the [sped-up version](https://wayneparrott.github.io/genarts-groot-clock/?leaf-pace=60).

Once or twice an hour, when there is a pile to play in, an aardvark made of vines wanders in, digs, rolls around in the leaves and ambles off. 
You can [see it right away](https://wayneparrott.github.io/genarts-groot-clock/?aardvark). 
**Call the animals** in the panel behind the leaf button brings all the animals of the scene in soon after each other, in random order. 
If there is no pile yet, it looks up at the clock until a few leaves come down. With the sound on, it clicks its tongue now and then.

A few times an hour a red bird woven from vines flies in and perches on top of the clock. It hops, preens, sings, watches the second hand go by, 
and leaves when it feels like it, or when a gust or the aardvark startles it. You can [see it right away](https://wayneparrott.github.io/genarts-groot-clock/?bird) too.

The leaf button in the corner opens a panel where you pick a theme. The clock starts in the forest clearing. Warm parchment, misty woods and pale cyan change the background. 
Midnight ember, neon jungle, cobalt and gold, sunset, northern lights and color wheel also recolor the vines, leaves, numbers and hands. 
In the forest clearing the clock hangs from the branch of an old tree, and the light follows the time of day, from pink mist at dawn to moonbeams at night. A squirrel runs along the branch by day, an owl lands on it at night, and now and then a deer passes in the mist. Wildflowers grow by the tree, and butterflies visit them by day, except in winter and in snow. Sometimes the mist thickens, or a light shower passes and leaves the branch dripping. Enter your town in the panel and the rain, snow and mist follow its real weather. On a warm, dry night in firefly season there, a few fireflies come out one by one. Snow settles on the branch, the grass and the clock, and lies there as long as it does in your town. Rain and mist can also come at random, or not at all.

The tree can also carry a thermometer. Switch it on in the panel, and a vine climbs past the numbers carved around the trunk, as high as it is warm outside. In the cold it has small frosted leaves and a closed bud, on a hot day it is lush and in bloom. The thermometer is off at first. The weather comes from [Open-Meteo](https://open-meteo.com/), and your town is sent there only once you enter it. You need a wide window to see the tree. 

The Sound tab of the panel turns on sound: a quiet background of wind, leaves and a few far-off notes, and a wooden chime at the top of the hour. 
With the sound on, it has other background sounds and chimes, the volumes, and a switch for the knocks that count the hours. The sounds are made live in the browser, so the background never repeats. 
The birds follow the season: they sing in full from spring to autumn, give only a few single calls in winter, and are almost silent while it snows or rains hard in the forest.

Key technologies used include: TypeScript, the [three.js](https://threejs.org) 
library for graphics, the [Greensock](https://greensock.com/) tween 
library for animation and the [CodeMix](https://www.genuitec.com/products/codemix/) 
plugin for Eclipse. 

Learn more about this project on [blog](http://www.wayneparrott.com/groot-clock-animating-simulated-hand-drawn-gradient-colored-three-js-lines-part-1/).


![](screenshot-animated.gif)

## Run it locally

You need [Node.js](https://nodejs.org) 22.15 or later.

```
npm install
npm start
```

Then open http://localhost:8080. To make a production build in `dist/`, run `npm run build`.

## Demo deployment

Every push to `master` builds the project and publishes it to GitHub Pages, using 
[this workflow](.github/workflows/pages.yml). It needs **Settings > Pages > Source** set to **GitHub Actions**.
