# Generated OBS Asset Packs

Generated on 2026-06-05 with the built-in image generation tool using flat chroma-key backgrounds, then locally processed into alpha PNG/WebP cutouts.

## Packs

- `porcelain-tea`
- `moonlit-linen`
- `sage-glass`
- `velvet-pearl`
- `aurora-loft`

Each pack contains:

- `source-sheet.png`: original generated chroma-key sheet.
- `source-sheet-alpha.png`: full sheet with chroma-key removed.
- `chat-frame.png` / `.webp`: wide OBS chat frame overlay.
- `bubble-skin.png` / `.webp`: message bubble skin.
- `message-ornament.png` / `.webp`: small draggable message decoration.
- `nameplate.png` / `.webp`: standalone username/nameplate asset for OBS.
- `divider.png` / `.webp`: slim divider flourish for OBS.
- `corner-cluster.png` / `.webp`: draggable chat-frame corner decoration.

`message-ornament.webp`, `bubble-skin.webp`, and `corner-cluster.webp` are wired into the app as visual asset packs. The PNG files are the OBS-ready transparent assets for manual scene composition.

`manifest.json` records dimensions for every exported slot, and `obs-pack-contact-sheet.png` previews all pack assets.
