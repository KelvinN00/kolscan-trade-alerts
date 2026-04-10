# KolScan Trade Alert Bot

A real-time Solana trade alert bot that monitors the top memecoin traders on [kolscan.io](https://kolscan.io) and sends instant Discord notifications when they buy or sell.

## Features

- ⚡ **Real-time alerts** via Supabase WebSocket — no polling, instant delivery
- 🟢🔴 **Buy/Sell/Swap** detection with color-coded Discord embeds
- 🔗 **Direct links** to DexScreener chart, Pump.fun, and Solscan transaction
- 🛡️ **Rate limit protection** — message queue with automatic retry on 429s
- 💰 **Configurable minimum SOL** threshold to filter out micro-trades
- 🔧 **Easy wallet management** — add/remove wallets in one place

## How It Works

KolScan runs on Supabase. This bot subscribes directly to their `transactions_realtime` PostgreSQL table via WebSocket, filters for tracked wallets, and fires Discord alerts the moment a trade hits.

## Setup

**1. Clone the repo**
```bash
git clone https://github.com/KelvinN00/kolscan-trade-alerts.git
cd kolscan-trade-alerts
```

**2. Install dependencies**
```bash
npm install
```

**3. Configure environment**
```bash
cp .env.example .env
# Fill in your Discord bot token and channel ID
```

**4. Run**
```bash
npm start
# or with PM2: pm2 start monitor.js --name kolscan-alerts
```

## Configuration

Edit `.env` to configure:
- `DISCORD_TOKEN` — your Discord bot token
- `DISCORD_CHANNEL_ID` — channel to send alerts to
- `MIN_SOL` — minimum trade size to alert on (default: 0.5)

To change tracked wallets, edit the `TOP_WALLETS` object in `monitor.js`.

## Tech Stack

- **Node.js** — runtime
- **Supabase JS** — real-time PostgreSQL subscriptions
- **Discord API** — alert delivery
- **PM2** — production process management
