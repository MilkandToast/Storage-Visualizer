// DOM Elements
const driveSelect = document.getElementById('drive-select');
const selectFolderBtn = document.getElementById('select-folder-btn');
const scanBtn = document.getElementById('scan-btn');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const results = document.getElementById('results');
const canvas = document.getElementById('storage-chart');
const ctx = canvas.getContext('2d');
const tooltip = document.getElementById('chart-tooltip');
const legend = document.getElementById('legend');
const filesList = document.getElementById('files-list');

// Category colors
const CATEGORY_COLORS = {
  'Documents': '#667eea',
  'Images': '#f093fb',
  'Videos': '#fa709a',
  'Audio': '#4facfe',
  'Archives': '#43e97b',
  'Code': '#feca57',
  'Applications': '#ff6b6b',
  'System': '#95afc0',
  'Other': '#a29bfe'
};

let currentData = null;
let selectedPath = null;
let hoveredSegment = null;

// Initialize
async function init() {
  try {
    const drives = await window.electronAPI.getDrives();
    driveSelect.innerHTML = drives.map(drive => 
      `<option value="${drive.path}">${drive.name} - ${drive.path}</option>`
    ).join('');
    scanBtn.disabled = false;
  } catch (err) {
    showError('Failed to load drives: ' + err.message);
  }
}

// Event Listeners
driveSelect.addEventListener('change', (e) => {
  selectedPath = e.target.value;
});

selectFolderBtn.addEventListener('click', async () => {
  try {
    const folderPath = await window.electronAPI.selectFolder();
    if (folderPath) {
      selectedPath = folderPath;
      // Add custom option to dropdown
      const option = document.createElement('option');
      option.value = folderPath;
      option.textContent = `Custom: ${folderPath}`;
      option.selected = true;
      driveSelect.appendChild(option);
    }
  } catch (err) {
    showError('Failed to select folder: ' + err.message);
  }
});

scanBtn.addEventListener('click', async () => {
  const pathToScan = selectedPath || driveSelect.value;
  if (!pathToScan) {
    showError('Please select a drive or folder to scan');
    return;
  }

  hideError();
  showLoading();
  hideResults();

  try {
    const data = await window.electronAPI.scanPath(pathToScan);
    
    if (data.success) {
      currentData = data;
      displayResults(data);
      hideLoading();
      showResults();
    } else {
      throw new Error(data.error || 'Scan failed');
    }
  } catch (err) {
    hideLoading();
    showError('Scan failed: ' + err.message);
  }
});

// Canvas setup
function setupCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
  canvas.style.width = rect.width + 'px';
  canvas.style.height = rect.height + 'px';
}

// Draw pie chart
function drawPieChart(categories) {
  setupCanvas();
  
  const total = Object.values(categories).reduce((sum, val) => sum + val, 0);
  if (total === 0) return;

  const rect = canvas.getBoundingClientRect();
  const centerX = rect.width / 2;
  const centerY = rect.height / 2;
  const radius = Math.max(Math.min(centerX, centerY) - 40, 50); // Ensure minimum radius of 50

  let currentAngle = -Math.PI / 2; // Start from top

  const segments = [];

  Object.entries(categories).forEach(([category, size]) => {
    const percentage = size / total;
    const angle = percentage * Math.PI * 2;
    const endAngle = currentAngle + angle;

    segments.push({
      category,
      size,
      percentage,
      startAngle: currentAngle,
      endAngle: endAngle,
      color: CATEGORY_COLORS[category] || '#95a5a6'
    });

    currentAngle = endAngle;
  });

  // Draw segments
  segments.forEach((segment, index) => {
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.arc(centerX, centerY, radius, segment.startAngle, segment.endAngle);
    ctx.closePath();
    
    // Highlight hovered segment
    if (hoveredSegment === index) {
      ctx.fillStyle = lightenColor(segment.color, 20);
      ctx.shadowColor = segment.color;
      ctx.shadowBlur = 20;
    } else {
      ctx.fillStyle = segment.color;
      ctx.shadowBlur = 0;
    }
    
    ctx.fill();

    // Draw border
    ctx.strokeStyle = 'rgba(26, 26, 26, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Draw center circle for donut effect
  const innerRadius = Math.max(radius * 0.5, 25); // Ensure minimum inner radius
  ctx.beginPath();
  ctx.arc(centerX, centerY, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(42, 42, 42, 0.95)';
  ctx.fill();

  // Draw total in center
  ctx.fillStyle = '#e0e0e0';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Total Used', centerX, centerY - 15);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#667eea';
  ctx.fillText(formatBytes(total), centerX, centerY + 15);

  return segments;
}

// Handle mouse move for tooltip
canvas.addEventListener('mousemove', (e) => {
  if (!currentData) return;

  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const centerX = rect.width / 2;
  const centerY = rect.height / 2;

  // Calculate angle and distance from center
  const dx = x - centerX;
  const dy = y - centerY;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const radius = Math.max(Math.min(centerX, centerY) - 40, 50); // Match the drawing radius
  const innerRadius = Math.max(radius * 0.5, 25);
  
  let angle = Math.atan2(dy, dx);
  angle = (angle + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);

  const total = Object.values(currentData.categories).reduce((sum, val) => sum + val, 0);
  let currentAngle = 0;
  let found = -1;

  Object.entries(currentData.categories).forEach(([category, size], index) => {
    const percentage = size / total;
    const segmentAngle = percentage * Math.PI * 2;
    const endAngle = currentAngle + segmentAngle;

    if (angle >= currentAngle && angle < endAngle && 
        distance <= radius && distance >= innerRadius) {
      found = index;
      
      // Show tooltip
      tooltip.innerHTML = `
        <strong>${category}</strong><br>
        ${formatBytes(size)} (${(percentage * 100).toFixed(1)}%)
      `;
      tooltip.style.left = (e.clientX + 15) + 'px';
      tooltip.style.top = (e.clientY + 15) + 'px';
      tooltip.classList.remove('hidden');
    }

    currentAngle = endAngle;
  });

  if (found !== hoveredSegment) {
    hoveredSegment = found;
    drawPieChart(currentData.categories);
    canvas.style.cursor = found >= 0 ? 'pointer' : 'default';
  }

  if (found === -1) {
    tooltip.classList.add('hidden');
  }
});

canvas.addEventListener('mouseleave', () => {
  tooltip.classList.add('hidden');
  if (hoveredSegment !== null) {
    hoveredSegment = null;
    if (currentData) drawPieChart(currentData.categories);
    canvas.style.cursor = 'default';
  }
});

// Display results
function displayResults(data) {
  // Update storage overview
  document.getElementById('total-space').textContent = formatBytes(data.totalSpace);
  document.getElementById('used-space').textContent = formatBytes(data.usedSpace);
  document.getElementById('free-space').textContent = formatBytes(data.freeSpace);

  // Draw chart
  drawPieChart(data.categories);

  // Update legend
  const sortedCategories = Object.entries(data.categories)
    .sort((a, b) => b[1] - a[1]);

  legend.innerHTML = sortedCategories.map(([category, size]) => {
    const percentage = (size / data.usedSpace * 100).toFixed(1);
    return `
      <div class="legend-item">
        <div class="legend-color" style="background: ${CATEGORY_COLORS[category] || '#95a5a6'}"></div>
        <div class="legend-label">
          <div class="legend-name">${category}</div>
          <div class="legend-size">${formatBytes(size)} (${percentage}%)</div>
        </div>
      </div>
    `;
  }).join('');

  // Display largest files
  filesList.innerHTML = data.largestFiles.map((file, index) => `
    <div class="file-item">
      <div class="file-rank">#${index + 1}</div>
      <div class="file-info">
        <div class="file-name">${file.name}</div>
        <div class="file-path">${file.path}</div>
      </div>
      <div class="file-size">${formatBytes(file.size)}</div>
    </div>
  `).join('');
}

// Utility functions
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

function lightenColor(color, percent) {
  const num = parseInt(color.replace("#", ""), 16);
  const amt = Math.round(2.55 * percent);
  const R = (num >> 16) + amt;
  const G = (num >> 8 & 0x00FF) + amt;
  const B = (num & 0x0000FF) + amt;
  return "#" + (
    0x1000000 +
    (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
    (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
    (B < 255 ? B < 1 ? 0 : B : 255)
  ).toString(16).slice(1);
}

function showLoading() {
  loading.classList.remove('hidden');
}

function hideLoading() {
  loading.classList.add('hidden');
}

function showError(message) {
  error.textContent = message;
  error.classList.remove('hidden');
}

function hideError() {
  error.classList.add('hidden');
}

function showResults() {
  results.classList.remove('hidden');
}

function hideResults() {
  results.classList.add('hidden');
}

// Handle window resize
window.addEventListener('resize', () => {
  if (currentData) {
    drawPieChart(currentData.categories);
  }
});

// Initialize app
init();