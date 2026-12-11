# Video Ribbon / Sphere Gallery implementation contract

2026-12-12 user selected these two designs to replace Shelf and Director. Original homepage and About remain. Seven actual portfolio works; style links stay bottom right, no selector project card.

## Verified sources

- Video Ribbon: https://motionsites.ai/design/vante-ribbon-hero
- Sphere Gallery: https://motionsites.ai/?prompt=sphere-gallery
- Public reference pages: https://uidiscovery.com/motionsites/vante-ribbon-hero and https://uidiscovery.com/motionsites/sphere-gallery

The official Copy full prompt control opened a paid-plan dialog and did not copy text. No purchase or trial was opened. Both official pages also expose a public Build with Google AI Studio link whose URL fragment contains the actual prompt. Those DOM link fragments were read and decoded: Video Ribbon 21,849 characters, Sphere Gallery 30,201 characters. This document is an adaptation brief from those verified instructions, not a claim that Copy full prompt succeeded or that original source was saved verbatim.

## Video Ribbon: decisive behavior

One smoothed scroll progress drives headline crossing, movement along a fixed 3D rail, then convergence into a clean project grid. Reverse scrolling reverses the scene. Two headlines travel in opposite horizontal directions. Cards are a connected, gently curved strip, not a flat carousel or an endlessly waving decorative background.

The rail uses 161 samples on a centripetal CatmullRomCurve3. For t in 0..1: phase=-1.5+t*(2*PI+2.85), c=cos(phase), depth=c>0?7.6+16.4*pow(c,.9):7.6+2.2*c; edge=.84+.5*(1-clamp(t/.14))+.8*clamp((t-.84)/.16); u=2*t-1; point=(edge*sin(phase)*depth*.561, .5*sign(u)*pow(abs(u),1.4)*depth*.63,-depth). Read by arc length. Camera FOV35; portrait aspect adapts horizontal framing. Source cards 2.1x1.32 with gap .03, segmented geometry (28x3) bent along the rail; ensure backside texture remains readable. Source progress: headline rises 0..12%, crosses 0..58%; ribbon traverses 14..63%; caption fades52..57%; each card transitions to its own grid slot over ~13% progress. Use a shorter practical scroll distance than source900vh if helpful. Include working previous/next or progress controls for discoverability, seven real project grid entries and real open links.

## Sphere Gallery: decisive behavior

Real WebGL sphere of camera-facing media planes, Fibonacci placement, depth sorting, idle rotation, inertial drag yaw/pitch. About 21 planes may repeat the seven works three times; do not pretend these are 21 unique projects. Camera FOV60 at z12. Base radius250 CSSpx desktop, ~200 at1025..1440. Planes104px (desktop scaling .8), phone72px. On phone radius=half viewport width-24-half plane size. Convert pixel units to world using visible height at sphere depth / viewport height.

Position i: y=i*(2/N)-1+1/N; r=sqrt(1-y*y); angle=PI*(3-sqrt(5))*i; direction=(cos(angle)*r,y,sin(angle)*r). Drag velocity gains pointer delta*.001, decays*.94 each frame, rotation easing*.11. Idle rotation .001rad/frame on a23degree tilted axis ends after first manual interaction. Raycast hover shows real work title. Under6px movement counts as click. Selection moves the chosen plane toward center and enlarges it to ~70% available height (phone width bounded); other planes move outward1.8x and fade~.1. A second click or explicit details control reveals title/description and open-work link. Escape/Close restores sphere, pointer drag must never accidentally activate a project. Provide accessible HTML controls/list and actual seven-project grid view as fallback. Keep main About link to owner's existing About instead of implementing the source's fictional robot/persona/awards.

## Adaptation and acceptance

Use locally hosted Three.js MIT, bounded DPR<=2 (mobile<=1.5 desirable), no paid dependencies. Parent supplies `lab/img/motion-previews/{aiot,fitting,fighter,rps,weather,pet,table}.mp4`; these are animated poster previews made from existing site imagery, not recordings of tool operation. Actual tools are accessed through their real links. Label preview honestly. Limit concurrent mobile video decodes (prefer2..3), pause offscreen/hidden videos and animation clocks. Never wait indefinitely for media; posters and usable HTML links remain.

Normal motion must visibly change frames; scroll must create materially different 3D compositions. Reduced motion skips intro/auto-spin and allows explicit controls. WebGL unavailable or context loss must reveal usable HTML links. Touch and keyboard controls, no overflow or trapping in the scroll scene; footer/corner controls remain readable. No design selector card or old deleted tools return.
