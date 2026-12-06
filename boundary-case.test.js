const { formatAlert, sendDiscord } = require('./monitor.js');

const kol = { name: 'Trader Alpha', twitter: 'https://x.com' };

function fakeTrade(sol) {
  return {
    spl_direction: 'Buy', sol_change: -sol,
    out_token_symbol: 'TEST', out_token_address: 'TestToken',
    out_amount: 1000, wallet_address: 'TestWallet',
    signature: 'TestSig',
    timestamp: Math.floor(Date.now() / 1000), dex: 'Raydium',
  };
}

const below = formatAlert(fakeTrade(3), kol);
console.log(`[${below.isWhale === false ? 'PASS' : 'FAIL'}] 3 SOL -> not a whale`);

const at = formatAlert(fakeTrade(5), kol);
console.log(`[${at.isWhale === true ? 'PASS' : 'FAIL'}] 5 SOL -> whale`);

const above = formatAlert(fakeTrade(8), kol);
console.log(`[${above.isWhale === true ? 'PASS' : 'FAIL'}] 8 SOL -> whale`);

sendDiscord(below, below.isWhale)
  .then(() => sendDiscord(above, above.isWhale))
  .then(() => console.log('Sent normal and whale alerts to Discord.'));