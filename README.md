# Steel Fists VR

Steel Fists VR is an original one-on-one robot boxing game. It uses A-Frame, WebXR, JavaScript, Blender models, and synthesized Web Audio. The game ships all assets locally. Solo play needs no network service. Private multiplayer uses PeerJS and WebRTC.

## Private multiplayer

1. Open the same version of the game on both devices. For Quest 2 or Quest 3S, open the HTTPS site in the headset browser. Choose movement speed before joining.
2. Select **Multiplayer** in the browser menu. One player chooses **Create room**. Once connected to signaling, select the eight-character code to copy it and share it privately. The other player enters it under **Join**. Codes expire when the host leaves.
3. On a headset, select **Enter VR** from the room before readying up. Room creation and code entry use the browser UI outside immersive VR.
4. The host chooses an event. Both players select **Ready up**. Changing events clears both ready flags. A shared countdown starts when both players are ready.

| Event | Rules for one 45-second game |
| --- | --- |
| Boxing | Start with 100 health. Clean head hits take 14, body hits take 11. Block with raised gloves or move out of the way. Win by knockout or higher remaining health. |
| Target Rush | Hit the lit pad with either glove. Each target is worth one point, once per 0.9-second window. |
| Signal Strike | Wait for cyan GO. Each cue awards 3 points for the first 0.45 seconds and 1 for the next 0.45 seconds. |

Both players see the same arcade pattern on separate boards at their own starting heights. The higher score wins. Equal scores draw. Multiplayer starts in the existing ring. Solo retains its walkout, three-round structure and difficulty choices.

| Action | Desktop | Quest controllers |
| --- | --- | --- |
| Change event in lobby | Host selects an event | Host flicks right stick up or down |
| Ready, cancel ready or request rematch | Select the button | A |
| Move | Arrow keys | Left stick, right stick to snap-turn |
| Box or hit pads | J / K for head / body or either key for the lit pad | Punch gently with either glove |
| Defend | Space to guard, A / D to slip, S to duck | Raise gloves, slip or duck |
| Return both players to lobby | Return to lobby | X |
| Leave room | Leave or Escape | Y |

Both players must opt in to a rematch. Each player stays on their own side of the ring. The arcade lanes constrain movement to keep the boards within reach. Trigger and grip do not control multiplayer.

### Networking, privacy and limits

- No accounts, directory, chat, microphone, analytics or game database. Share codes only with someone you trust. Anyone who knows a code can take the open seat. There is no identity check.
- Creating or joining a room contacts [PeerJS signaling](https://peerjs.com/client/getting-started) and Google's STUN service. Network services process connection metadata and direct WebRTC can expose network addresses to the other player. The game sends the current head and glove transforms, play state, temporary identifiers and timing data. It does not record those streams or persist room codes.
- GitHub Pages can serve the unchanged folder over HTTPS. Both browsers must support WebRTC data channels. There is no dedicated server or TURN relay. Restrictive networks can prevent direct connections, and the free public signaling service can be unavailable. A failed connection does not disable solo play.
- A lost data channel cancels the event and clears readiness. Keep both pages open. The guest retries automatically and the host reserves the seat for 30 seconds with an in-memory credential. A refresh loses that credential. A voluntary exit frees the seat, and host exit closes the room. No host migration or restoration of a partially completed match. If either browser stops sending motion for four seconds during play, the host returns both players to the lobby.
- The host owns the clock, countdown, pad sequence, hit tests, health and results. The guest estimates clock offset from ping replies. The host uses up to 140 ms of guest latency compensation for pad timing. Motion uses a reliable ordered data channel at up to about 26 snapshots per second. The receiver smooths the displayed avatar separately from collision tests. Lag or packet loss can still delay contact.
- Incoming packets use bounded JSON arrays, a 768-character limit, type, role, range, reach, rotation, sequence and event checks, plus separate token buckets for total traffic and controls. Repeated violations close the channel. This is a casual game for trusted friends. A modified client can falsify poses and the host can modify outcomes.

### Multiplayer checks

Run the local server described below and open **http://127.0.0.1:8080/tools/multiplayer-check.html**. Select **Run checks**. This localhost-only page uses two embedded game clients, the bundled PeerJS library and real WebRTC data channels. A test-only BroadcastChannel fixture replaces the public signaling socket, and STUN is disabled for that run. It exercises lobby, guard, hits, results, rematch, arcade scores, reconnect and return to solo. The normal game never loads this fixture.

For live signaling, open the regular game in two browser windows. Keep both windows active, create a room in one and use its code in the other. Physical headset tracking, headset frame rates and connectivity across different home networks still need device testing.

## Fight Night Walkout

Every solo match and rematch starts backstage. Follow the lit chevrons through the press line. The Steel Dome doors open as you approach. Cross the runway and step onto the orange **Launch** pad for an automatic 2.4-second jump into the ring. The scene moves the player rig while you keep control of where you look in VR.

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

The multiplayer avatar shares the existing model geometry and uses separate materials.

Open `assets/flux-09.blend` in Blender 4.5 to edit the robot. `tools/build_robot.py` recreates the source and exports `assets/flux-09.glb` when run in background Blender. The game poses the named rigid shell groups dynamically for attacks and reactions. Keep those names when re-exporting an edited model.

The player gloves use `assets/gloves.blend` and `assets/gloves.glb`. Run `tools/build_gloves.py` in background Blender to regenerate both files. The art attaches to the existing tracked glove pivots.

## Licenses

The bundled PeerJS 1.5.5 client is MIT licensed. See `assets/PeerJS-LICENSE.txt`. The included A-Frame distribution is licensed under MIT. See `assets/AFRAME-LICENSE.txt`. The local Anton and Oxanium fonts use the SIL Open Font License. See `assets/Anton-OFL.txt` and `assets/Oxanium-OFL.txt`.

