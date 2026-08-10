const mongoose = require("mongoose");
const fetch = global.fetch || require('node-fetch');

async function dohResolve(name, type = 'SRV') {
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`;
  const res = await fetch(url, { headers: { Accept: 'application/dns-json' } });
  if (!res.ok) throw new Error(`DoH lookup failed: ${res.status}`);
  return res.json();
}

const connectDB = async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('❌ MongoDB Connection Failed: MONGO_URI is not set');
    process.exit(1);
  }

  try {
    await mongoose.connect(uri);
    console.log("✅ MongoDB Connected");
  } catch (err) {
    console.error("❌ MongoDB Connection Failed:", err && err.message ? err.message : err);

    // If the error looks like a DNS SRV lookup refusal, attempt to fetch SRV info via DoH
    const isSrv = typeof uri === 'string' && uri.startsWith('mongodb+srv:');
    if (isSrv && err && (err.message.includes('querySrv') || err.code === 'ENOTFOUND' || err.code === 'ECONNREFUSED')) {
      try {
        // extract host from mongodb+srv URI
        const hostMatch = uri.match(/^mongodb\+srv:\/\/.+@([^/]+)/) || uri.match(/^mongodb\+srv:\/\/([^/]+)/);
        const host = hostMatch && hostMatch[1] ? hostMatch[1] : null;
        if (host) {
          const srvName = `_mongodb._tcp.${host}`;
          console.log('Attempting DoH SRV lookup for', srvName);
          const srvJson = await dohResolve(srvName, 'SRV');
          if (srvJson && srvJson.Answer) {
            console.log('DoH SRV answers:');
            srvJson.Answer.forEach(a => console.log(' -', a.data));
          } else {
            console.log('No SRV answers returned by DoH.');
          }

          console.log('Attempting DoH A/AAAA lookup for host', host);
          const aJson = await dohResolve(host, 'A');
          const aaaaJson = await dohResolve(host, 'AAAA');
          if (aJson && aJson.Answer) aJson.Answer.forEach(a => console.log('A:', a.data));
          if (aaaaJson && aaaaJson.Answer) aaaaJson.Answer.forEach(a => console.log('AAAA:', a.data));

          console.error('\nNetwork/DNS appears to be blocking SRV lookups from this machine.');
          console.error('Possible fixes:');
          console.error(' - Allow DNS SRV (port 53) queries or use a network that permits DNS lookups.');
          console.error(' - Add your IP to the Atlas project IP whitelist (Network Access -> Add IP Address).');
          console.error(' - If your company network blocks DNS, try from a different network or use a VPN.');
        }
      } catch (dohErr) {
        console.error('DoH diagnostic failed:', dohErr && dohErr.message ? dohErr.message : dohErr);
      }
    }

    process.exit(1);
  }
};

module.exports = connectDB;
