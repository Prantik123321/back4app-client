// App Configuration
const CONFIG = {
    OCR_SERVER: 'https://server-c6h5.onrender.com',
    APP_ID: 'lensTranslateAppId',
    SERVER_URL: window.location.origin + '/parse'
};

// Initialize Parse
Parse.initialize(CONFIG.APP_ID);
Parse.serverURL = CONFIG.SERVER_URL;

// App State
let state = {
    cameraActive: false,
    stream: null,
    currentResult: null,
    history: [],
    autoMode: true,
    interval: 3000,
    lastCapture: 0
};

// DOM Elements
const elements = {
    camera: document.getElementById('camera'),
    canvas: document.getElementById('canvas'),
    cameraOverlay: document.getElementById('camera-overlay'),
    cameraSelect: document.getElementById('camera-select'),
    cameraBtn: document.getElementById('camera-btn'),
    captureBtn: document.getElementById('capture-btn'),
    originalText: document.getElementById('original-text'),
    translatedText: document.getElementById('translated-text'),
    speakBtn: document.getElementById('speak-btn'),
    copyBtn: document.getElementById('copy-btn'),
    saveBtn: document.getElementById('save-btn'),
    languageSelect: document.getElementById('language'),
    intervalSlider: document.getElementById('interval'),
    intervalValue: document.getElementById('interval-value'),
    autoModeCheck: document.getElementById('auto-mode'),
    status: document.getElementById('status'),
    message: document.getElementById('message'),
    serverDot: document.getElementById('server-dot'),
    serverText: document.getElementById('server-text'),
    loading: document.getElementById('loading'),
    loadingText: document.getElementById('loading-text'),
    toast: document.getElementById('toast'),
    historyList: document.getElementById('history-list'),
    tabs: document.querySelectorAll('.tab'),
    tabContents: document.querySelectorAll('.tab-content')
};

// Initialize App
async function init() {
    showMessage('Initializing app...');
    
    // Setup event listeners
    setupEventListeners();
    
    // Load cameras
    await loadCameras();
    
    // Test server connection
    await testServer();
    
    // Load history
    await loadHistory();
    
    showMessage('Ready to translate!');
    showToast('App initialized successfully');
}

// Event Listeners
function setupEventListeners() {
    // Camera controls
    elements.cameraBtn.addEventListener('click', toggleCamera);
    elements.captureBtn.addEventListener('click', captureAndTranslate);
    elements.cameraSelect.addEventListener('change', changeCamera);
    
    // Settings
    elements.languageSelect.addEventListener('change', saveSettings);
    elements.intervalSlider.addEventListener('input', updateInterval);
    elements.autoModeCheck.addEventListener('change', toggleAutoMode);
    
    // Actions
    elements.speakBtn.addEventListener('click', speakTranslation);
    elements.copyBtn.addEventListener('click', copyTranslation);
    elements.saveBtn.addEventListener('click', saveTranslation);
    
    // Tabs
    elements.tabs.forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });
    
    // Auto capture loop
    setInterval(() => {
        if (state.autoMode && state.cameraActive) {
            autoCapture();
        }
    }, 1000);
}

// Camera Functions
async function loadCameras() {
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const cameras = devices.filter(d => d.kind === 'videoinput');
        
        elements.cameraSelect.innerHTML = '';
        cameras.forEach((camera, index) => {
            const option = document.createElement('option');
            option.value = camera.deviceId;
            option.text = camera.label || `Camera ${index + 1}`;
            elements.cameraSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Failed to load cameras:', error);
        showToast('Failed to load cameras');
    }
}

async function toggleCamera() {
    if (state.cameraActive) {
        stopCamera();
    } else {
        await startCamera();
    }
}

async function startCamera() {
    try {
        const deviceId = elements.cameraSelect.value;
        const constraints = {
            video: { deviceId: deviceId ? { exact: deviceId } : undefined }
        };
        
        state.stream = await navigator.mediaDevices.getUserMedia(constraints);
        elements.camera.srcObject = state.stream;
        
        // Wait for video to be ready
        await new Promise(resolve => {
            elements.camera.onloadedmetadata = () => {
                elements.camera.play();
                resolve();
            };
        });
        
        // Setup canvas
        elements.canvas.width = elements.camera.videoWidth;
        elements.canvas.height = elements.camera.videoHeight;
        
        state.cameraActive = true;
        elements.cameraOverlay.style.display = 'none';
        elements.cameraBtn.innerHTML = '<i class="fas fa-stop"></i> Stop Camera';
        elements.captureBtn.disabled = false;
        
        showMessage('Camera started');
    } catch (error) {
        console.error('Failed to start camera:', error);
        showToast('Failed to start camera');
    }
}

function stopCamera() {
    if (state.stream) {
        state.stream.getTracks().forEach(track => track.stop());
        state.stream = null;
    }
    
    state.cameraActive = false;
    elements.camera.srcObject = null;
    elements.cameraOverlay.style.display = 'flex';
    elements.cameraBtn.innerHTML = '<i class="fas fa-play"></i> Start Camera';
    elements.captureBtn.disabled = true;
    
    showMessage('Camera stopped');
}

function changeCamera() {
    if (state.cameraActive) {
        stopCamera();
        startCamera();
    }
}

// Capture and Translation
async function captureAndTranslate() {
    if (!state.cameraActive) {
        showToast('Please start camera first');
        return;
    }
    
    showLoading('Processing image...');
    
    try {
        // Capture frame
        const ctx = elements.canvas.getContext('2d');
        ctx.drawImage(elements.camera, 0, 0);
        const imageData = elements.canvas.toDataURL('image/jpeg', 0.8);
        
        // Send to OCR server
        const result = await processOCR(imageData, elements.languageSelect.value);
        
        // Update UI
        updateResults(result);
        
        showToast('Translation complete!');
    } catch (error) {
        console.error('Translation failed:', error);
        showToast('Translation failed: ' + error.message);
    } finally {
        hideLoading();
    }
}

async function processOCR(imageData, targetLanguage) {
    const response = await fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
            image: imageData, 
            target_language: targetLanguage 
        })
    });
    
    if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
    }
    
    return response.json();
}

function autoCapture() {
    const now = Date.now();
    if (now - state.lastCapture >= state.interval) {
        state.lastCapture = now;
        captureAndTranslate();
    }
}

// Results Management
function updateResults(result) {
    state.currentResult = result;
    
    // Update text
    elements.originalText.textContent = result.ocr?.text || 'No text detected';
    elements.translatedText.textContent = result.translation?.translated || 'Translation failed';
    
    // Update metadata
    const langElement = document.getElementById('detected-lang');
    const confidenceElement = document.getElementById('confidence');
    
    if (langElement) langElement.textContent = `Language: ${result.translation?.detected_lang || 'Unknown'}`;
    if (confidenceElement) confidenceElement.textContent = `Confidence: ${((result.translation?.confidence || 0) * 100).toFixed(1)}%`;
    
    // Enable action buttons
    elements.speakBtn.disabled = false;
    elements.copyBtn.disabled = false;
    elements.saveBtn.disabled = false;
    
    // Add to history
    addToHistory(result);
}

function addToHistory(result) {
    const historyItem = {
        id: Date.now(),
        timestamp: new Date().toLocaleTimeString(),
        original: result.ocr?.text || '',
        translated: result.translation?.translated || '',
        language: result.translation?.detected_lang || 'unknown'
    };
    
    state.history.unshift(historyItem);
    if (state.history.length > 50) state.history.pop();
    
    updateHistoryDisplay();
}

// Action Functions
function speakTranslation() {
    if (!state.currentResult?.translation?.translated) {
        showToast('No translation to speak');
        return;
    }
    
    const utterance = new SpeechSynthesisUtterance(state.currentResult.translation.translated);
    utterance.lang = elements.languageSelect.value;
    speechSynthesis.speak(utterance);
    showToast('Speaking translation...');
}

function copyTranslation() {
    if (!state.currentResult?.translation?.translated) {
        showToast('No translation to copy');
        return;
    }
    
    navigator.clipboard.writeText(state.currentResult.translation.translated)
        .then(() => showToast('Copied to clipboard'))
        .catch(() => showToast('Failed to copy'));
}

async function saveTranslation() {
    if (!state.currentResult) {
        showToast('No result to save');
        return;
    }
    
    try {
        await Parse.Cloud.run('saveTranslation', {
            original: state.currentResult.ocr?.text || '',
            translated: state.currentResult.translation?.translated || '',
            language: state.currentResult.translation?.detected_lang || 'unknown'
        });
        
        showToast('Saved to cloud');
    } catch (error) {
        console.error('Failed to save:', error);
        showToast('Failed to save');
    }
}

// History Functions
async function loadHistory() {
    try {
        const history = await Parse.Cloud.run('getTranslations');
        state.history = history.map(item => ({
            id: item.id,
            timestamp: new Date(item.get('createdAt')).toLocaleTimeString(),
            original: item.get('original') || '',
            translated: item.get('translated') || '',
            language: item.get('language') || 'unknown'
        }));
        
        updateHistoryDisplay();
    } catch (error) {
        console.error('Failed to load history:', error);
    }
}

function updateHistoryDisplay() {
    if (state.history.length === 0) {
        elements.historyList.innerHTML = `
            <div class="empty-history">
                <i class="fas fa-history"></i>
                <p>No history yet</p>
            </div>
        `;
        return;
    }
    
    elements.historyList.innerHTML = state.history.map(item => `
        <div class="history-item">
            <div class="history-time">${item.timestamp}</div>
            <div class="history-original">${item.original.substring(0, 100)}${item.original.length > 100 ? '...' : ''}</div>
            <div class="history-translated">${item.translated.substring(0, 100)}${item.translated.length > 100 ? '...' : ''}</div>
        </div>
    `).join('');
}

// Settings
function updateInterval() {
    state.interval = elements.intervalSlider.value * 1000;
    elements.intervalValue.textContent = elements.intervalSlider.value;
    saveSettings();
}

function toggleAutoMode() {
    state.autoMode = elements.autoModeCheck.checked;
    showMessage(`Auto mode ${state.autoMode ? 'enabled' : 'disabled'}`);
    saveSettings();
}

function saveSettings() {
    const settings = {
        language: elements.languageSelect.value,
        interval: state.interval,
        autoMode: state.autoMode
    };
    localStorage.setItem('lensTranslateSettings', JSON.stringify(settings));
}

// Tab Switching
function switchTab(tabName) {
    // Update tab buttons
    elements.tabs.forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabName);
    });
    
    // Update tab content
    elements.tabContents.forEach(content => {
        content.classList.toggle('active', content.id === `${tabName}-tab`);
    });
}

// Server Functions
async function testServer() {
    try {
        const response = await fetch('/health');
        if (response.ok) {
            elements.serverDot.classList.add('online');
            elements.serverText.textContent = 'Server: Online';
            showMessage('Server connected');
        } else {
            throw new Error('Server not responding');
        }
    } catch (error) {
        elements.serverDot.classList.remove('online');
        elements.serverText.textContent = 'Server: Offline';
        showMessage('Server offline');
    }
}

// UI Helpers
function showMessage(text) {
    elements.message.textContent = text;
    elements.status.textContent = text;
}

function showToast(message, type = 'info') {
    elements.toast.textContent = message;
    elements.toast.style.display = 'block';
    
    // Set color based on type
    if (type === 'error') {
        elements.toast.style.background = 'var(--danger)';
    } else if (type === 'success') {
        elements.toast.style.background = 'var(--success)';
    } else {
        elements.toast.style.background = 'var(--dark)';
    }
    
    // Auto hide
    setTimeout(() => {
        elements.toast.style.display = 'none';
    }, 3000);
}

function showLoading(text) {
    elements.loadingText.textContent = text;
    elements.loading.style.display = 'flex';
}

function hideLoading() {
    elements.loading.style.display = 'none';
}

// Load saved settings
function loadSettings() {
    const saved = JSON.parse(localStorage.getItem('lensTranslateSettings') || '{}');
    if (saved.language) elements.languageSelect.value = saved.language;
    if (saved.interval) {
        state.interval = saved.interval;
        elements.intervalSlider.value = saved.interval / 1000;
        elements.intervalValue.textContent = saved.interval / 1000;
    }
    if (saved.autoMode !== undefined) {
        state.autoMode = saved.autoMode;
        elements.autoModeCheck.checked = saved.autoMode;
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    init();
});