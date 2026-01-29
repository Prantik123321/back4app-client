const express = require('express');
const { ParseServer } = require('parse-server');
const path = require('path');
const cors = require('cors');

// Configuration
const PORT = process.env.PORT || 1337;
const SERVER_URL = process.env.SERVER_URL || `http://localhost:${PORT}/parse`;
const APP_ID = process.env.APP_ID || 'lensTranslateAppId';
const MASTER_KEY = process.env.MASTER_KEY || 'lensTranslateMasterKey';
const OCR_SERVER = process.env.OCR_SERVER || 'https://server-c6h5.onrender.com';

// Initialize Express
const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Parse Server Configuration
const parseServer = new ParseServer({
  databaseURI: process.env.DATABASE_URI || 'mongodb://localhost:27017/lensTranslate',
  appId: APP_ID,
  masterKey: MASTER_KEY,
  serverURL: SERVER_URL,
  cloud: path.join(__dirname, 'cloud', 'main.js'),
  liveQuery: {
    classNames: ['Translation']
  },
  allowClientClassCreation: true,
  enableAnonymousUsers: true
});

// Mount Parse Server
app.use('/parse', parseServer.app);

// Proxy endpoint for OCR
app.post('/api/ocr', async (req, res) => {
  try {
    const { image, target_language = 'en' } = req.body;
    
    if (!image) {
      return res.status(400).json({ error: 'No image provided' });
    }

    // Extract base64 data
    const base64Data = image.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    
    // Create FormData-like structure
    const FormData = require('form-data');
    const form = new FormData();
    form.append('file', buffer, { filename: 'capture.jpg', contentType: 'image/jpeg' });
    form.append('target_language', target_language);
    
    // Send to OCR server
    const axios = require('axios');
    const response = await axios.post(`${OCR_SERVER}/api/process`, form, {
      headers: {
        ...form.getHeaders(),
      }
    });
    
    res.json(response.data);
  } catch (error) {
    console.error('OCR Error:', error.message);
    res.status(500).json({ 
      error: 'OCR processing failed',
      details: error.message 
    });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    service: 'LensTranslate API',
    ocrServer: OCR_SERVER 
  });
});

// Config endpoint
app.get('/config', (req, res) => {
  res.json({
    appId: APP_ID,
    serverURL: SERVER_URL,
    ocrServer: OCR_SERVER
  });
});

// Serve index.html for all routes (SPA)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`
  🚀 LensTranslate Pro Server Started!
  📍 Port: ${PORT}
  🔗 Parse: ${SERVER_URL}
  🎯 OCR Server: ${OCR_SERVER}
  📱 App ID: ${APP_ID}
  `);
});

module.exports = app;