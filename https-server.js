#!/usr/bin/env node

/**
 * HTTPS Server for serving React build with SSL
 * Usage: node https-server.js <port> <build-dir>
 */

const https = require('https');
const fs = require('fs');
const path = require('path');

const port = parseInt(process.argv[2]) || 443;
const buildDir = process.argv[3] || path.join(__dirname, 'build');

const certPath = path.join(__dirname, 'certs', 'server.crt');
const keyPath = path.join(__dirname, 'certs', 'server.key');

// Check if certificates exist
if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) {
  console.error('ERROR: SSL certificates not found!');
  console.error('Please run: ./generate-ssl.sh <YOUR_IP_ADDRESS>');
  console.error('Or place your SSL certificates in the certs/ directory:');
  console.error('  - certs/server.crt');
  console.error('  - certs/server.key');
  process.exit(1);
}

const options = {
  cert: fs.readFileSync(certPath),
  key: fs.readFileSync(keyPath),
};

// Simple static file server
function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.eot': 'application/vnd.ms-fontobject',
  };
  return mimeTypes[ext] || 'application/octet-stream';
}

const server = https.createServer(options, (req, res) => {
  let filePath = path.join(buildDir, req.url === '/' ? 'index.html' : req.url);

  // Security: prevent directory traversal
  filePath = path.normalize(filePath);
  if (!filePath.startsWith(path.resolve(buildDir))) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      // If file not found, serve index.html for SPA routing
      if (err.code === 'ENOENT') {
        const indexPath = path.join(buildDir, 'index.html');
        fs.readFile(indexPath, (err, data) => {
          if (err) {
            res.writeHead(404);
            res.end('File not found');
          } else {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(data);
          }
        });
      } else {
        res.writeHead(500);
        res.end('Server Error');
      }
    } else {
      const mimeType = getMimeType(filePath);
      res.writeHead(200, { 'Content-Type': mimeType });
      res.end(data);
    }
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`HTTPS server running on https://0.0.0.0:${port}`);
  console.log(`Serving files from: ${buildDir}`);
  console.log(
    '\n⚠️  Using self-signed certificate - browsers will show security warning'
  );
  console.log('   Accept the certificate to proceed.\n');
});
