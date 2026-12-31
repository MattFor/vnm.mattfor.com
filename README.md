# Von Neumann Machine Simulator Website

[![CI](https://github.com/MattFor/vnm.mattfor.com/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/MattFor/vnm.mattfor.com/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![|](https://img.shields.io/badge/-6e7681?style=flat)
[![Discord](https://img.shields.io/badge/Discord-5865F2?logo=discord&logoColor=white)](https://discord.gg/T2yNra8A9x)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/mattfor)

The website of the Von Neumann Machine Simulator, a free simulator of simple computers for computer science classes.

![Four views of vnm.mattfor.com in the dark theme: the Little Man Computer adds two numbers step by step, the students and teachers sections, an exercise gets checked, fixed and solved, and the table of machines](docs/images/showcase.gif)

## Features

- A small Little Man Computer in the page: each step moves one word over the address bus and the data bus
- The seven machines, the 21 exercises and their file format, and the installation on a computer
- Light and dark, with a typeface that tells 0 from O and 1 from l
- No cookie, no tracker, no request to another host. Plain HTML, CSS and one script
- Open to every search engine, AI crawler and archive: `robots.txt`, `sitemap.xml`, `llms.txt` and JSON-LD

## Requirements

- Node.js to run the test suite and the `site/cpu.js` self-check.
- Python (or any static HTTP server) to view the site locally.

## Building

This site uses static files in `site/` and needs no build step.

```sh
git clone https://github.com/MattFor/vnm.mattfor.com
cd vnm.mattfor.com
python3 -m http.server 8000 --bind 127.0.0.1 -d site   # view at http://127.0.0.1:8000
node --test test/site.test.mjs                         # check links, metadata and site files
node site/cpu.js                                       # run the Little Man Computer self-check
```

The link preview `site/img/share.gif` is a recording of `share/index.html`.

The `/run/` path is compiled from the [simulator repository](https://github.com/MattFor/von-neumann-machine-simulator), so it returns 404 when served locally.

## License

MIT, see [LICENSE](LICENSE). By [MattFor](https://github.com/MattFor).

Atkinson Hyperlegible Next and Atkinson Hyperlegible Mono in `site/font/` use the SIL Open Font License, see [site/font/LICENSE.txt](site/font/LICENSE.txt).
