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
  'CyaE1VxvBrahnPWkqm5VsdCvyS2QmNht2UFrKJHga54o': { name: 'Trader Alpha',   twitter: 'https://x.com' },
  'Bi4rd5FH5bYEN8scZ7wevxNZyNmKHdaBcvewdPFxYdLt': { name: 'Trader Bravo',   twitter: 'https://x.com' },
  '4BdKaxN8G6ka4GYtQQWk4G4dZRUTX2vQH9GcXdBREFUk': { name: 'Trader Charlie', twitter: 'https://x.com' },
  'G6fUXjMKPJzCY1rveAE6Qm7wy5U3vZgKDJmN1VPAdiZC': { name: 'Trader Delta',   twitter: 'https://x.com' },
  '4vw54BmAogeRV3vPKWyFet5yf8DTLcREzdSzx4rw9Ud9': { name: 'Trader Echo',    twitter: 'https://x.com' },
  '4xY9T1Q7foJzJsJ6YZDSsfp9zkzeZsXnxd45SixduMmr': { name: 'Trader Foxtrot', twitter: 'https://x.com' },
  'Hw5UKBU5k3YudnGwaykj5E8cYUidNMPuEewRRar5Xoc7': { name: 'Trader Golf',    twitter: 'https://x.com' },
  '78N177fzNJpp8pG49xDv1efYcTMSzo9tPTKEA9mAVkh2': { name: 'Trader Hotel',   twitter: 'https://x.com' },
  'BCagckXeMChUKrHEd6fKFA1uiWDtcmCXMsqaheLiUPJd': { name: 'Trader India',   twitter: 'https://x.com' },
  'DuQabFqdC9eeBULVa7TTdZYxe8vK8ct5DZr4Xcf7docy': { name: 'Trader Juliet',  twitter: 'https://x.com' },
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
     await sendDiscord(embed, embed.isWhale);
     await new Promise(r => setTimeout(r, 1200));
   }
   sending = false;
 }
 
 function queueAlert(embed) {
   messageQueue.push(embed);
   processQueue();
 }
 
 // ── Discord send ─────────────────────────────────────────────────────────────
 function sendDiscord(embed, isWhale) {
   return new Promise((resolve, reject) => {
     const body = JSON.stringify({ content: isWhale ? '@here' : undefined, embeds: [embed] });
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
           setTimeout(() => sendDiscord(embed, isWhale).then(resolve).catch(reject), (retry.retry_after + 0.5) * 1000);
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
   const sol = Math.abs(trade.sol_change).toFixed(2);
   const whaleThreshold = parseFloat(process.env.WHALE_SOL_ALERT) || 5;
   const isWhale = Number(sol) >= whaleThreshold;
   const emoji = isWhale ? '🐋' : isBuy ? '🟢' : isSwap ? '🔄' : '🔴';
   const action = isBuy ? 'BUY' : isSwap ? 'SWAP' : 'SELL';
   const color = isWhale ? 0x9b59b6 : isBuy ? 0x00ff88 : isSwap ? 0xffaa00 : 0xff4444;
 
   const token = isBuy
     ? (trade.out_token_symbol || trade.out_token_address?.slice(0, 8) + '...')
     : (trade.in_token_symbol || trade.in_token_address?.slice(0, 8) + '...');
 
   const tokenAddr = isBuy ? trade.out_token_address : trade.in_token_address;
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
     isWhale,
     color,
     title: `${emoji} ${isWhale ? 'WHALE ' : ''}${kol.name} ${action} — ${token}`,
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
 
 // ── Start (only when run directly, not when imported by the test file) ───────
 if (require.main === module) {
   supabase
     .channel('kolscan-top-wallets')
     .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'transactions_realtime' }, onTrade)
     .subscribe(status => console.log('[KolScan] Status:', status));
 
   process.on('SIGINT', () => { supabase.removeAllChannels(); process.exit(0); });
 
   console.log(`[KolScan] ✅ Watching ${Object.keys(TOP_WALLETS).length} wallets | Min: ${MIN_SOL_ALERT} SOL`);
   setInterval(() => {}, 60_000);
 }
 
 // ── Export for the boundary-case test file ────────────────────────────────────
 module.exports = { formatAlert, sendDiscord, onTrade, TOP_WALLETS };