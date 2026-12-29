# Rig & Animate Studio (0.1)

Run: `npm install` then `npm start` (needs Node.js).

Working in code, not yet run: viewport, GLB import, hierarchy, bone picking, rotate/move gizmo, numeric fields, reset.

Test with a rigged GLB: pick a bone, rotate it, check the mesh deforms and child bones follow.

## 0.2 (skeleton building, not yet run)
Add bone, delete, rename, mirroring, front/side/top views. New bones do not deform the mesh until skin weighting is built.
Move a bone off the centre line to create its mirrored twin.

## 0.3 (animation, not yet run)
Clips, keyframes (linear), timeline, playback, GLB export. Unkeyed poses are lost when the frame changes.
Export before closing, then re-import: exported clips come back read-only.

## 0.4 (interface redesign)
Rigging and Animation workspaces, Lucide icons, light/dark, resizable panels, bone search, wireframe and skeleton toggles.
Shortcuts: W move, E rotate, F frame, K key, Space play, Del delete bone.

## 1.0 candidate (not yet run)
Projects (.rasproj, model embedded), recent list, undo/redo, orthographic view, render quality.
Windows build: `npm run dist` on Windows, output in dist/.

Sign-off checklist: import, select, rotate, move, mesh deforms, key, play, clips, save and reopen, export, play in Godot 4.6, Windows build starts.
