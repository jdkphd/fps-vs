# Iron Vault

A first-person 3D loot-and-shoot dungeon crawler built with **Babylon.js**, **Cannon-es** physics, **React**, and **Tailwind CSS**.

## Features

- **First-Person Exploration & Combat**: Pointer-lock FPS movement, sprinting, jumping, recoil, reload animations, hitmarkers, and floating screen-space damage numbers.
- **Physics Interactions**: Rigid-body supply crates and pressurized explosive canisters that can be shot, knocked across rooms, or grabbed and hurled into enemies (`F` / Left Click).
- **Procedural Sectors**: Multi-room industrial dungeons with tactical cover, supply vaults, fog-of-war radar, a Sector Warden boss, and an extraction portal to deeper floors.
- **Loot & Inventory Management**: Rarity-tiered weapons, armor, core mods, and consumables with stat comparisons, scrap salvaging, and workbench upgrades (`Tab` or `I`).
- **Vampire Survivors-Style Skill Drafts**: Magnetized XP gems and randomized level-up skill cards including Sentinel Drones, Orbital Sawblades, Arc Discharge, Twin Trigger, and stat augments.
- **Live Developer Panel**: Press `` ` `` (backtick) or `F9` to pause simulation and tune gravity, speed, fire rate, damage, infinite ammo, drop rates, and sandbox spawns in real time.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` + `Shift` | Move and sprint |
| `Space` | Jump |
| `Mouse` + `Left Click` | Aim and fire (or throw held object) |
| `R` | Reload |
| `1` / `2` | Swap primary and secondary weapons |
| `F` | Grab or launch physics crates and barrels |
| `E` | Open vault chests and extraction portal |
| `Tab` / `I` | Open inventory and loadout |
| `` ` `` / `F9` | Toggle Developer Panel (pauses game) |
| `P` | Pause menu |

## Local Development

```bash
npm install
npm run dev
```

Run type-checking and a production build locally:

```bash
npm run lint
npm run build
```

## Hosting on GitHub Pages

This repository includes GitHub Actions workflows in `.github/workflows/`:

- `deploy.yml`: Runs on pushes to `main` (and manual dispatch), builds with the repository's GitHub Pages `VITE_BASE_PATH`, and deploys `./dist` to GitHub Pages.
- `ci.yml`: Runs `npm run lint` and `npm run build` on pull requests and non-`main` branches.

To enable hosting on GitHub:

1. Push this repository to GitHub with `main` as your default branch.
2. Open **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Push to `main` (or trigger the **Deploy to GitHub Pages** workflow from the **Actions** tab).
