# Steel Fists VR

Steel Fists VR is an original one-on-one robot boxing game. It uses A-Frame, WebXR, JavaScript, Blender models, and synthesized Web Audio. All runtime assets are local.

## Fight Night Walkout

Every match and rematch starts backstage. Follow the lit chevrons through the press line. The Steel Dome doors open as you approach. Cross the runway and step onto the orange **Launch** pad for an automatic 2.4-second jump into the ring. The scene moves the player rig while you keep control of where you look in VR.

| During the walkout | Meta Quest 3S | Desktop |
| --- | --- | --- |
| Walk | Left stick | WASD, arrow keys or hold the on-screen walk button |
| Skip Walkout | Tap **A** or **X** | Click **Skip Walkout** or press **Space** |

Skip works from the tunnel, the runway and midair. With movement speed set to zero, use **A** or **X** to go directly to the ring. Both paths include the **3, 2, 1, FIGHT** countdown. The timer and combat start at FIGHT. Subsequent rounds keep their original breaks and start in the ring.

## Choose your difficulty

Select a level on the title or rematch screen. Inside VR, flick the **right stick up or down** and let it return to centre between changes. The selection stays fixed through all rounds and carries over to the rematch screen. Reloading starts on Easy.

| Level | FLUX-09's tactics | Longest combo |
| --- | --- | --- |
| Easy | Original game balance and behaviour | 2 punches |
| Medium | Shorter rests and occasional counters after blocking | 3 punches |
| Hard | Guards early in the windup and resists interruptions | 4 punches |
| Impossible | Guards throughout the windup and hits exceptionally hard | 5 punches |

Each level uses the same glove size, punch detection and player damage calculation. On the higher levels, watch for the raised guard. Block, parry or slip the incoming punch and counter as FLUX-09 recovers. A short, gentle punch works on every level.

## Play on this PC

Run `powershell -ExecutionPolicy Bypass -File .\tools\serve.ps1` from the project directory, then visit **http://127.0.0.1:8080** in a WebGL-capable browser. The launcher uses Blender's bundled Python or an existing Python installation. Keep the PowerShell window open while playing.

Click **Start fight** or press **Enter** to begin the walkout. In the ring, press **J** for a head punch or **K** for a body punch. Hold **Space** to guard. Use **A/D** to slip sideways and **S** to duck. Throw during the openings between FLUX-09's punches, or counter after blocking. You can win by taking two rounds. Rounds end after 45 seconds or when either boxer reaches zero health. The boxer with more health wins a timed round. Total remaining health across rounds breaks tied round scores.

## Play on Meta Quest 3S

Serve this entire folder from an HTTPS static host and open the page in Meta Quest Browser. Open **VR settings** to set **Movement speed** before selecting **Enter VR**. The default is 0.9 m/s, and setting it to zero disables thumbstick translation for stationary play. Seated and standing play use your starting eye height.

Press a controller trigger to start or rematch. Trigger and side grip have no effect during a match. Move with the **left thumbstick** relative to where you look. Flick the **right thumbstick** left or right for a 30-degree turn, then let it return to center before turning again. The ropes stop virtual movement.

Each glove follows the corresponding controller's grip pose. Use short, controlled punches and raise your gloves to block. Move your head to slip or duck.

To inspect alignment, check **Show glove collisions** before entering VR. Green marks the left glove and pink marks the right. The transparent shapes cover each glove and its knuckle pad. Rotate your wrists, move with the thumbstick, and snap-turn to check their placement. The cuffs are cosmetic. Clear the checkbox to hide the overlays.

### Temporary VR diagnostics

From the start or rematch screen, open **VR settings**, check **Stationary target diagnostics** and select **Enter VR**. A test sphere appears in front of you at chest height. The robot and round timer are inactive. Exit VR to end the test and clear the option.

Move one glove gently into the sphere, then withdraw it and repeat at a different wrist angle. Rest the hand between attempts. Even a slow touch shows geometric contact. The separate punch check mirrors the game's VR punch conditions against a stationary head-sized sphere.

- **Grip XYZ** and **Rotation XYZ** show the controller grip pose in world metres and degrees. The coloured axes mark the grip origin. **Glove XYZ** and **Collider XYZ** report the visible shell and collision sphere centres independently.
- **Mesh** tests the visible glove and knuckle triangles against the target. **Overlap** checks the collision sphere now. **Sweep** also checks the path from the previous frame. A negative **Gap** means the collision spheres overlap.
- **Punch check** reports the first failed condition or acceptance. A negative **Dot** means movement away from the target. The test has its own cooldown and one-hit-per-swing state.
- **Last contact** keeps the first contact reading after withdrawal, or the accepted reading if the same touch later qualifies. Compare the reason, speed, wrist angles and three overlap readings across attempts.

The bundled Windows server is for desktop play over localhost. The Quest needs to reach an HTTPS URL from its own browser. [WebXR reference spaces](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API/Geometry)

## Blender source

Open `assets/flux-09.blend` in Blender 4.5 to edit the robot. `tools/build_robot.py` recreates the source and exports `assets/flux-09.glb` when run in background Blender. The game poses the named rigid shell groups dynamically for attacks and reactions. Keep those names when re-exporting an edited model.

The player gloves use `assets/gloves.blend` and `assets/gloves.glb`. Run `tools/build_gloves.py` in background Blender to regenerate both files. The art attaches to the existing tracked glove pivots.

The included A-Frame distribution is licensed under MIT. See `assets/AFRAME-LICENSE.txt`. The local Anton and Oxanium fonts use the SIL Open Font License. See `assets/Anton-OFL.txt` and `assets/Oxanium-OFL.txt`.

