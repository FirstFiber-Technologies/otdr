# SOR Reader — OTDR `.sor` trace viewer

Open and inspect OTDR trace files (`.sor`) **directly in your browser**.
No install, no upload — parsing is 100% client-side, so your trace never leaves your device.

🔗 **Live demo:** <https://firstfiber-technologies.github.io/otdr/>

**More tools in this repo:**
- 🧮 [FTTH Link Loss Calculator](https://firstfiber-technologies.github.io/otdr/calculator/) — optical power budget for PON / point-to-point

Built by [FirstFiber Technologies](https://firstfibertech.com/) — OTDR manufacturer.

## Features

- Parses **Telcordia SR-4731 / Bellcore v1 and v2** trace files
- Trace curve with event markers
- Event table: distance, splice loss, reflectance, slope, type, comments
- Summary: total loss, ORL, range, resolution, IOR, wavelength, pulse width
- General / Supplier / Fixed parameters panels
- Export events as **CSV**, or the whole parsed trace as **JSON**
- Works offline after the first load · no backend, no telemetry

## How to use

1. Open the [live demo](https://firstfiber-technologies.github.io/otdr/)
2. Drag & drop your `.sor` file (or click the drop zone)
3. Inspect the curve, events and parameters

Or run locally — any static file server works:

```bash
git clone https://github.com/FirstFiber-Technologies/otdr.git
cd otdr
python -m http.server 8080
# open http://localhost:8080
```

## Supported blocks

| Block | Used for |
|---|---|
| `GenParams` | cable ID, fiber ID, fiber type, locations, operator |
| `SupParams` | instrument supplier, model, serial, module, software |
| `FxdParams` | date, wavelength, pulse width, sample spacing, IOR, number of points |
| `KeyEvents` | event table and summary (total loss, ORL, end of fiber) |
| `DataPts` | trace samples (scaled to dB) |
| `Cksum` / `Map` | read/skipped, not required for display |

Unknown blocks are ignored safely, so vendor-specific extensions don't break parsing.

## File format notes (SR-4731)

A `.sor` file is a sequence of blocks:

```
block = name (2 ASCII chars) + '\0'
      + version (uint16 LE, e.g. 200 = v2.00)
      + size    (uint32 LE, payload size)
      + payload
```

The file starts with a `Map` block that indexes all following blocks.
All multi-byte integers are **little-endian**; strings are NUL-terminated.
Sample spacing is in microseconds, distances in km (`dx = spacing × c / IOR`).

## Project structure

```
index.html            UI
css/style.css         styles
js/sor-parser.js      binary parser (SR-4731 v1/v2)
js/app.js             UI logic, chart, CSV/JSON export
```

No build step, no dependencies — plain HTML/CSS/JS.

## Privacy

Everything runs in the browser. The tool does not send your file, file name or parsed data anywhere.

## License

MIT — see [LICENSE](LICENSE).

## Need OTDR equipment or trace analysis support?

→ <https://firstfibertech.com/> · sales@firstfibertech.com
