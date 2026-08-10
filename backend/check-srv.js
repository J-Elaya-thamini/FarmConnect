const dns = require('dns').promises;
const dotenv = require('dotenv');

dotenv.config();

const uri = process.env.MONGO_URI;

if (!uri) {
  console.error('MONGO_URI not set in .env');
  process.exit(1);
}

function extractHost(mongoUri) {
  // mongodb+srv://user:pass@cluster0.mdhned7.mongodb.net/...
  const match = mongoUri.match(/^mongodb\+srv:\/\/.+@([^/]+)/);
  if (match && match[1]) return match[1];
  // fallback: try after protocol
  const parts = mongoUri.split('@');
  if (parts.length === 2) return parts[1].split('/')[0];
  return null;
}

async function check() {
  const host = extractHost(uri);
  if (!host) {
    console.error('Could not extract host from MONGO_URI');
    process.exit(1);
  }

  const srvName = `_mongodb._tcp.${host}`;
  console.log('Resolving SRV for', srvName);
  try {
    const records = await dns.resolveSrv(srvName);
    console.log('SRV records:', records);
  } catch (err) {
    console.error('SRV lookup failed:', err && err.code ? err.code : err.message || err);
  }

  try {
    const addrs = await dns.resolve(host);
    console.log('A records for host:', addrs);
  } catch (err) {
    console.error('A record lookup failed:', err && err.code ? err.code : err.message || err);
  }
}

check();
