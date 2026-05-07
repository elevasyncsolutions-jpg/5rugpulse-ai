exports.handler = async function () {
  const hasKey = Boolean(process.env.BIRDEYE_API_KEY);
  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' },
    body: JSON.stringify({
      ok: true,
      app: 'RugPulse AI',
      mode: hasKey ? 'server-live-ready' : 'missing-key',
      chain: process.env.BIRDEYE_CHAIN || 'solana',
      time: new Date().toISOString()
    })
  };
};
