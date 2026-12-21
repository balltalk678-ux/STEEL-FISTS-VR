# Steel Fists VR

Steel Fists VR is an original one-on-one robot boxing game. It uses A-Frame, WebXR, JavaScript, a Blender model, and synthesized Web Audio. All runtime assets are local.

## Play on this PC

Run `powershell -ExecutionPolicy Bypass -File .\tools\serve.ps1` from the project directory, then visit **http://127.0.0.1:8080** in a WebGL-capable browser. The launcher uses Blender's bundled Python or an existing Python installation. Keep the PowerShell window open while playing.

Click **Start fight** or press **Enter**. Press **J** for a head punch or **K** for a body punch. Hold **Space** to guard or **G** to catch a punch. Use **A/D** to slip sideways and **S** to duck. Throw during the openings between FLUX-09's punches, or counter after blocking. You can win by taking two rounds. Rounds end after 45 seconds or when either boxer reaches zero health. The boxer with more health wins a timed round. Total remaining health across rounds breaks tied round scores.

## Play on Meta Quest 3S

Serve this entire folder from an HTTPS static host and open the page in Meta Quest Browser. Select **Enter VR**, then press a controller trigger to start or rematch. Each glove follows the corresponding controller's grip pose. Raise your gloves to block, or hold a controller's side grip button and meet the incoming glove or forearm for a catch. Move your head to slip or duck. The game uses physical movement in place.

The bundled Windows server is for desktop play over localhost. The Quest needs to reach an HTTPS URL from its own browser. [WebXR reference spaces](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API/Geometry)

## Blender source

Open `assets/flux-09.blend` in Blender 4.5 to edit the robot. `tools/build_robot.py` recreates the source and exports `assets/flux-09.glb` when run in background Blender. The game poses the named rigid shell groups dynamically for attacks and reactions. Keep those names when re-exporting an edited model.

The included A-Frame distribution is licensed under MIT. See `assets/AFRAME-LICENSE.txt`.

