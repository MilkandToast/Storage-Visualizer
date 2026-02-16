Storage Visualizer

A cross-platform desktop application that analyzes and visualizes disk usage with interactive charts.

Storage Visualizer helps users quickly understand where their storage space is being used by scanning drives or folders and presenting the data in a clean, interactive pie chart. Built with Electron and vanilla JavaScript, the app focuses on simplicity, performance, and clarity.

Overview

Manually digging through file explorers to find large files is inefficient. Storage Visualizer automates that process by:

Scanning selected drives or folders

Categorizing files by type

Displaying storage distribution visually

Highlighting the largest files

The application runs on Windows, macOS, and Linux using Electron.

Features

Interactive pie chart visualization

File type categorization

Top 20 largest files display

Hover tooltips with detailed breakdown

Toggleable legend categories

Dark theme UI

Cross-platform support

Installation
Requirements

Node.js v16 or higher

Run Locally
npm install
npm start


The Electron window will launch automatically.

Usage

Select a drive from the dropdown or choose a custom folder

Click Scan

Wait for the scan to complete (larger drives take longer)

Hover over chart segments to view detailed breakdowns

Use the legend to toggle file categories

Review the largest files listed at the bottom

File Categories

Files are automatically grouped into the following categories:

Documents (pdf, docx, xlsx, txt, etc.)

Images (jpg, png, gif, svg, etc.)

Videos (mp4, mkv, avi, mov, etc.)

Audio (mp3, wav, flac, etc.)

Archives (zip, rar, 7z, tar, etc.)

Code (js, py, java, cpp, etc.)

Applications (exe, app, dmg, etc.)

System Files

Other

Project Architecture
├── package.json    
├── main.js         # Electron main process (file system scanning logic)
├── preload.js      # Secure IPC bridge
├── index.html      # Application UI
├── styles.css      # Styling
├── renderer.js     # Chart rendering & UI logic
└── README.md

Architecture Notes

The main process handles file system access and directory scanning.

The renderer process manages UI rendering and chart drawing using HTML5 Canvas.

Communication between processes is handled securely via the preload script.

Customization
Change Chart Colors

Edit CATEGORY_COLORS inside renderer.js:

const CATEGORY_COLORS = {
  'Documents': '#667eea',
  'Images': '#f093fb',
};

Add New File Categories

Update FILE_CATEGORIES inside main.js and assign a matching color in renderer.js.

Adjust Scan Depth

The default scan depth is set to 5 levels to balance performance and completeness.
You can modify this value in main.js if deeper scanning is required (note: this will increase scan time).

Building Executables

Install electron-builder:

npm install --save-dev electron-builder


Build for Windows:

npx electron-builder --win --x64


Replace --win with --mac or --linux depending on your platform.

You will need to configure the build section in package.json.

Performance Considerations

Some directories may be skipped due to permission restrictions.

Large drives (multiple terabytes) may take several minutes to scan.

Scan depth is intentionally limited to prevent excessive processing time.

Roadmap

Planned or potential improvements:

CSV / PDF export

Multi-drive comparison

Scheduled automatic scans

File deletion directly from the app

Date-based filtering

Search functionality

Treemap visualization option

Cloud storage integration

Tech Stack

Electron

Node.js

Vanilla JavaScript

HTML5

CSS3

HTML5 Canvas

License

MIT License — free to use, modify, and distribute.