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
      args: '-s build -l 3000',
      cwd: './',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      // Only start this after building
      // Run: npm run build && pm2 start ecosystem.config.js --only privy-app-prod
    },
    {
      name: 'privy-fe',
      script: './node_modules/.bin/serve',
      args: '-s build -l 443',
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
      // Run: npm run build && sudo pm2 start ecosystem.config.js --only privy-fe
    },
  ],
};
