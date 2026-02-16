const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    backgroundColor: '#1a1a1a',
    titleBarStyle: 'default',
    icon: path.join(__dirname, 'icon.png')
  });

  mainWindow.loadFile('index.html');
  
  // Open DevTools in development
  // mainWindow.webContents.openDevTools();
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Get available drives
ipcMain.handle('get-drives', async () => {
  const platform = process.platform;
  let drives = [];

  if (platform === 'win32') {
    // Windows drives
    const driveLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let letter of driveLetters) {
      const drivePath = `${letter}:\\`;
      try {
        if (fs.existsSync(drivePath)) {
          drives.push({
            name: `${letter}:`,
            path: drivePath
          });
        }
      } catch (err) {
        // Drive not accessible
      }
    }
  } else {
    // macOS and Linux
    drives.push({
      name: 'Home',
      path: os.homedir()
    });
    
    if (platform === 'darwin') {
      drives.push({
        name: 'Root',
        path: '/'
      });
    } else {
      drives.push({
        name: 'Root',
        path: '/'
      });
    }
  }

  return drives;
});

// Select custom folder
ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  
  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});

// File categorization
const FILE_CATEGORIES = {
  'Documents': ['.doc', '.docx', '.pdf', '.txt', '.rtf', '.odt', '.xls', '.xlsx', '.ppt', '.pptx', '.csv'],
  'Images': ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.svg', '.webp', '.ico', '.tiff', '.raw', '.heic'],
  'Videos': ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm', '.m4v', '.mpeg', '.mpg'],
  'Audio': ['.mp3', '.wav', '.flac', '.aac', '.ogg', '.wma', '.m4a', '.opus'],
  'Archives': ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz', '.iso'],
  'Code': ['.js', '.py', '.java', '.cpp', '.c', '.h', '.cs', '.php', '.rb', '.go', '.rs', '.swift', '.kt'],
  'Applications': ['.exe', '.app', '.dmg', '.deb', '.rpm', '.apk', '.msi'],
  'System': []
};

function categorizeFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  
  for (const [category, extensions] of Object.entries(FILE_CATEGORIES)) {
    if (extensions.includes(ext)) {
      return category;
    }
  }
  
  // Check if it's a system file
  const fileName = path.basename(filePath);
  if (fileName.startsWith('.') || fileName === 'System Volume Information' || 
      fileName === '$RECYCLE.BIN' || fileName === 'hiberfil.sys' || 
      fileName === 'pagefile.sys' || fileName === 'swapfile.sys') {
    return 'System';
  }
  
  return 'Other';
}

// Scan directory recursively
async function scanDirectory(dirPath, categories, largestFiles, maxDepth = 5, currentDepth = 0, cancelToken = { cancelled: false }) {
  if (currentDepth > maxDepth || cancelToken.cancelled) return;

  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      if (cancelToken.cancelled) break;

      const fullPath = path.join(dirPath, entry.name);
      
      try {
        if (entry.isDirectory()) {
          // Skip certain system directories to avoid permission issues
          if (entry.name === 'node_modules' || 
              entry.name === '$RECYCLE.BIN' || 
              entry.name === 'System Volume Information' ||
              entry.name === '.git') {
            continue;
          }
          
          await scanDirectory(fullPath, categories, largestFiles, maxDepth, currentDepth + 1, cancelToken);
        } else if (entry.isFile()) {
          const stats = fs.statSync(fullPath);
          const size = stats.size;
          const category = categorizeFile(fullPath);
          
          categories[category] = (categories[category] || 0) + size;
          
          // Track largest files
          largestFiles.push({
            path: fullPath,
            size: size,
            name: entry.name
          });
          
          // Keep only top 100 largest files
          if (largestFiles.length > 100) {
            largestFiles.sort((a, b) => b.size - a.size);
            largestFiles.length = 100;
          }
        }
      } catch (err) {
        // Skip files/folders we can't access
        console.error(`Error accessing ${fullPath}:`, err.message);
      }
    }
  } catch (err) {
    console.error(`Error reading directory ${dirPath}:`, err.message);
  }
}

// Get drive/folder info
ipcMain.handle('scan-path', async (event, targetPath) => {
  try {
    const categories = {};
    const largestFiles = [];
    const cancelToken = { cancelled: false };

    // Get total and free space
    let totalSpace = 0;
    let freeSpace = 0;

    try {
      if (process.platform === 'win32') {
        // Windows - use PowerShell to get accurate disk space
        const { execSync } = require('child_process');
        // Extract drive letter (e.g., "C:" from "C:\path")
        const driveLetter = targetPath.substring(0, 2);
        
        // Use PowerShell Get-PSDrive for accurate disk info
        const psCommand = `powershell -Command "Get-PSDrive ${driveLetter.charAt(0)} | Select-Object Used,Free | ConvertTo-Json"`;
        const output = execSync(psCommand, { encoding: 'utf8' });
        const driveInfo = JSON.parse(output);
        
        totalSpace = (driveInfo.Used || 0) + (driveInfo.Free || 0);
        freeSpace = driveInfo.Free || 0;
      } else {
        // Unix-like systems
        const { execSync } = require('child_process');
        const dfOutput = execSync(`df -k "${targetPath}"`).toString();
        const lines = dfOutput.trim().split('\n');
        if (lines.length > 1) {
          const parts = lines[1].split(/\s+/);
          totalSpace = parseInt(parts[1]) * 1024; // Convert from KB to bytes
          freeSpace = parseInt(parts[3]) * 1024;
        }
      }
    } catch (err) {
      console.error('Error getting disk space:', err);
    }

    // Scan directory
    await scanDirectory(targetPath, categories, largestFiles, 5, 0, cancelToken);

    // Calculate total used space from scan
    const usedSpace = Object.values(categories).reduce((sum, size) => sum + size, 0);

    // Sort largest files
    largestFiles.sort((a, b) => b.size - a.size);

    return {
      success: true,
      categories,
      largestFiles: largestFiles.slice(0, 20),
      totalSpace: totalSpace || usedSpace * 2,
      freeSpace: Math.max(0, totalSpace - usedSpace) || usedSpace * 0.3,
      usedSpace
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
});