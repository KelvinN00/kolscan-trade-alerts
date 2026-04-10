#!/usr/bin/env node
/**
 * KolScan Trade Alert Bot
 * Monitors top Solana memecoin traders via Supabase realtime
 * Sends buy/sell alerts to Discord
 */

const { createClient } = require('@supabase/supabase-js');
const https = require('https');
require('dotenv').config();

// ── Config ───────────────────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const ALERTS_CHANNEL_ID = process.env.DISCORD_CHANNEL_ID;
const MIN_SOL_ALERT = parseFloat(process.env.MIN_SOL || '0.5');

// ── Top KOL Wallets ──────────────────────────────────────────────────────────
// Add or remove wallets here. Get wallet addresses from kolscan.io/leaderboard
const TOP_WALLETS = {
  'CyaE1VxvBrahnPWkqm5VsdCvyS2QmNht2UFrKJHga54o': { name: 'Cented',    twitter: 'https://x.com/Cented7' },
  'Bi4rd5FH5bYEN8scZ7wevxNZyNmKHdaBcvewdPFxYdLt': { name: 'theo',      twitter: 'https://x.com/theonomix' },
  '4BdKaxN8G6ka4GYtQQWk4G4dZRUTX2vQH9GcXdBREFUk': { name: 'Jijo',      twitter: 'https://x.com/jijo_exe' },
  'G6fUXjMKPJzCY1rveAE6Qm7wy5U3vZgKDJmN1VPAdiZC': { name: 'clukz',     twitter: 'https://x.com/clukzSOL' },
  '4vw54BmAogeRV3vPKWyFet5yf8DTLcREzdSzx4rw9Ud9': { name: 'decu',      twitter: 'https://x.com/notdecu' },
  'G3gZWqrYkNmYFKYCyfRCNtGuxdyuE2wiYKkZpiZn4WSS': { name: 'Goyim',     twitter: 'https://x.com/goyimpnl' },
  'Hw5UKBU5k3YudnGwaykj5E8cYUidNMPuEewRRar5Xoc7': { name: 'Trenchman', twitter: 'https://x.com/trenchmanjames' },
  '78N177fzNJpp8pG49xDv1efYcTMSzo9tPTKEA9mAVkh2': { name: 'Sheep',     twitter: 'https://x.com/imsheepsol' },
  'BCagckXeMChUKrHEd6fKFA1uiWDtcmCXMsqaheLiUPJd': { name: 'dv',        twitter: 'https://x.com/vibed333' },
  'DuQabFqdC9eeBULVa7TTdZYxe8vK8ct5DZr4Xcf7docy': { name: 'orangie',   twitter: 'https://x.com/orangie' },
};

// ── Setup ────────────────────────────────────────────────────────────────────
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ── Message queue (Discord rate limit protection) ─────────────────────────────
const messageQueue = [];
let sending = false;

async function processQueue() {
  if (sending || messageQueue.length === 0) return;
  sending = true;
  while (messageQueue.length > 0) {
    const embed = messageQueue.shift();
    await sendDiscord(embed);
    await new Promise(r => setTimeout(r, 1200));
  }
  sending = false;
}

function queueAlert(embed) {
  messageQueue.push(embed);
  processQueue();
}

// ── Discord send ─────────────────────────────────────────────────────────────
function sendDiscord(embed) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ embeds: [embed] });
    const req = https.request({
      hostname: 'discord.com',
      path: `/api/v10/channels/${ALERTS_CHANNEL_ID}/messages`,
      method: 'POST',
      headers: {
        'Authorization': `Bot ${DISCORD_TOKEN}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (res) => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        if (res.statusCode === 429) {
          const retry = JSON.parse(data);
          setTimeout(() => sendDiscord(embed).then(resolve).catch(reject), (retry.retry_after + 0.5) * 1000);
        } else {
          if (res.statusCode >= 400) console.error('[Discord] Error:', res.statusCode, data);
          resolve();
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ── Format alert ─────────────────────────────────────────────────────────────
function formatAlert(trade, kol) {
  const isBuy = trade.spl_direction === 'Buy';
  const isSwap = trade.spl_direction === 'Swap';
  const emoji = isBuy ? '🟢' : isSwap ? '🔄' : '🔴';
  const action = isBuy ? 'BUY' : isSwap ? 'SWAP' : 'SELL';
  const color = isBuy ? 0x00ff88 : isSwap ? 0xffaa00 : 0xff4444;

  const token = isBuy
    ? (trade.out_token_symbol || trade.out_token_address?.slice(0, 8) + '...')
    : (trade.in_token_symbol || trade.in_token_address?.slice(0, 8) + '...');

  const tokenAddr = isBuy ? trade.out_token_address : trade.in_token_address;
  const sol = Math.abs(trade.sol_change).toFixed(2);
  const amount = isBuy
    ? (trade.out_amount ? formatAmount(trade.out_amount) : '?')
    : (trade.in_amount ? formatAmount(trade.in_amount) : '?');

  const walletShort = trade.wallet_address.slice(0, 6) + '...' + trade.wallet_address.slice(-4);
  const twitterLink = kol.twitter ? ` | [Twitter](${kol.twitter})` : '';
  const dexLink = tokenAddr ? `https://dexscreener.com/solana/${tokenAddr}` : null;
  const pumpLink = tokenAddr?.endsWith('pump') ? `https://pump.fun/${tokenAddr}` : null;

  const links = [
    `[Tx](https://solscan.io/tx/${trade.signature})`,
    dexLink ? `[Chart](${dexLink})` : null,
    pumpLink ? `[Pump](${pumpLink})` : null,
  ].filter(Boolean).join(' · ');

  return {
    color,
    title: `${emoji} ${kol.name} ${action} — ${token}`,
    description: `**${sol} SOL** → **${amount} ${token}**\nDex: ${trade.dex || 'Unknown'}${twitterLink}\n\n${links}`,
    footer: { text: `${walletShort} · ${new Date(trade.timestamp * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}` },
    thumbnail: trade.out_token_image?.startsWith('http') ? { url: trade.out_token_image }
      : trade.in_token_image?.startsWith('http') ? { url: trade.in_token_image } : undefined,
  };
}

function formatAmount(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return n.toFixed(0);
}

// ── Handle trade ──────────────────────────────────────────────────────────────
async function onTrade(payload) {
  const trade = payload.new;
  if (!trade) return;
  const kol = TOP_WALLETS[trade.wallet_address];
  if (!kol) return;
  const sol = Math.abs(trade.sol_change);
  if (sol < MIN_SOL_ALERT) return;
  const tokenName = trade.out_token_symbol || trade.in_token_symbol || 'Unknown';
  console.log(`[KolScan] ${kol.name} ${trade.spl_direction} ${tokenName} — ${sol.toFixed(2)} SOL`);
  queueAlert(formatAlert(trade, kol));
}

// ── Start ─────────────────────────────────────────────────────────────────────
supabase
  .channel('kolscan-top-wallets')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'transactions_realtime' }, onTrade)
  .subscribe(status => console.log('[KolScan] Status:', status));

process.on('SIGINT', () => { supabase.removeAllChannels(); process.exit(0); });

console.log(`[KolScan] ✅ Watching ${Object.keys(TOP_WALLETS).length} wallets | Min: ${MIN_SOL_ALERT} SOL`);
setInterval(() => {}, 60_000);
