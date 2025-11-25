module.exports = {
  apps: [
    {
      name: 'privy-app-dev',
      script: 'npm',
      args: 'start',
      cwd: './',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
    },
    {
      name: 'privy-app-prod',
      script: './node_modules/.bin/serve',
      args: '-s build -l 127.0.0.1:3000',
      cwd: './',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      // Access via: http://localhost:3000 (localhost is treated as secure context by Privy)
      // Only start this after building
      // Run: npm run build && pm2 start ecosystem.config.js --only privy-app-prod
    },
    {
      name: 'privy-fe',
      script: './node_modules/.bin/serve',
      args: '-s build -l 127.0.0.1:443',
      cwd: './',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 443,
      },
      // Note: Port 443 requires root privileges
      // Access via: http://localhost:443 (localhost is treated as secure context by Privy)
      // Run: npm run build && sudo pm2 start ecosystem.config.js --only privy-fe
    },
    {
      name: 'privy-fe-https',
      script: 'node',
      args: 'https-server.js 9090',
      cwd: './',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 9090,
      },
      // HTTPS server for IP-based deployment
      // Steps:
      // 1. Generate SSL cert: ./generate-ssl.sh <YOUR_SERVER_IP>
      // 2. Build app: npm run build
      // 3. Start: sudo pm2 start ecosystem.config.js --only privy-fe-https
      // Access via: https://YOUR_SERVER_IP:443
    },
  ],
};
