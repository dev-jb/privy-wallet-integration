# Deployment Guide for IP-Only Server

Since Privy's embedded wallet requires HTTPS (except for `localhost`), you need to set up SSL certificates when deploying to a server with only an IP address.

## Quick Start

### Step 1: Generate SSL Certificate

Replace `YOUR_SERVER_IP` with your actual server IP address:

```bash
./generate-ssl.sh YOUR_SERVER_IP
```

This will create:
- `certs/server.crt` - SSL certificate
- `certs/server.key` - Private key

### Step 2: Build the Application

```bash
npm run build
```

### Step 3: Start HTTPS Server with PM2

```bash
sudo npm run pm2:https
```

Or manually:
```bash
sudo pm2 start ecosystem.config.js --only privy-fe-https
```

### Step 4: Access Your Application

Open your browser and navigate to:
```
https://YOUR_SERVER_IP:443
```

**Note:** Browsers will show a security warning for self-signed certificates. Click "Advanced" → "Proceed to [IP]" to accept the certificate.

## Alternative Solutions

### Option 1: Use a Reverse Proxy (Nginx)

If you have Nginx installed, you can use it as a reverse proxy with SSL:

1. Install Nginx and Certbot:
```bash
sudo apt-get update
sudo apt-get install nginx certbot python3-certbot-nginx
```

2. Get a free SSL certificate from Let's Encrypt (requires a domain name):
```bash
sudo certbot --nginx -d yourdomain.com
```

3. Configure Nginx to proxy to your app (running on port 3000):
```nginx
server {
    listen 443 ssl;
    server_name YOUR_SERVER_IP;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### Option 2: Use Cloudflare Tunnel (Free)

Cloudflare Tunnel provides HTTPS without exposing your server's IP:

1. Install Cloudflare Tunnel:
```bash
# Download from https://github.com/cloudflare/cloudflared/releases
```

2. Create a tunnel:
```bash
cloudflared tunnel create my-tunnel
```

3. Run the tunnel:
```bash
cloudflared tunnel run my-tunnel
```

This gives you a `https://*.trycloudflare.com` URL with valid SSL.

### Option 3: Use ngrok (Free/Paid)

1. Sign up at https://ngrok.com
2. Install ngrok
3. Run:
```bash
ngrok http 3000
```

This provides a `https://*.ngrok.io` URL.

## Troubleshooting

### Port 443 Permission Error

If you get "EACCES" error, port 443 requires root privileges:
```bash
sudo pm2 start ecosystem.config.js --only privy-fe-https
```

### Certificate Not Found

Make sure you've generated the SSL certificate:
```bash
./generate-ssl.sh YOUR_SERVER_IP
```

### Browser Security Warning

Self-signed certificates will always show a warning. This is normal for testing. Users need to:
1. Click "Advanced"
2. Click "Proceed to [IP]" (or similar)

For production, use Let's Encrypt or a paid SSL certificate.

## Environment Variables

Make sure to set these in your `.env` file:

```env
REACT_APP_PRIVY_APP_ID=your-privy-app-id
REACT_APP_BACKEND_URL=https://your-backend-url
REACT_APP_FRONTEND_URL=https://YOUR_SERVER_IP:443
```

## PM2 Commands

```bash
# Start HTTPS server
sudo npm run pm2:https

# View logs
pm2 logs privy-fe-https

# Restart
pm2 restart privy-fe-https

# Stop
pm2 stop privy-fe-https

# Status
pm2 status
```

