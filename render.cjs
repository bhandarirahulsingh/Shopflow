// Render portfolio deployment. Only patch the disposable build checkout.
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
function change(file, from, to) {
  const data = fs.readFileSync(file, 'utf8');
  if (!data.includes(from)) throw Error('Review deployment override for ' + file);
  fs.writeFileSync(file, data.replace(from, to));
}
function build() {
  change('src/app.ts', 'app.use(helmet());', `app.use(helmet({contentSecurityPolicy: {directives: {imgSrc: ["'self'", "data:", "blob:", "https:"], workerSrc: ["'self'", "blob:"]}}}));
app.use(express.static('frontend/dist'));`);
  change('src/db/index.ts', "pool.on('error'", `pool.on('connect', client => {
    void client.query('SET search_path TO shopflow, pg_catalog').catch(error => console.error(error.message));
});
pool.on('error'`);
  change('src/db/index.ts','max: 20','max: 5');
  change('src/db/index.ts','connectionTimeoutMillis: 3000','connectionTimeoutMillis: 15000');
  const modal = 'frontend/src/components/CheckoutModal.tsx';
  change(modal,'Shipping Details</h2>', 'Demo checkout</h2><p className="text-sm text-blue-700">Use a fictional address. No payment or delivery will take place.</p>');
  change(modal,'Scan QR with Google Pay, PhonePe, or Paytm','Demo only. No payment will be taken.');
  change(modal,'Pay ₹','Simulate payment of ₹');
}
async function start() {
  const { Client } = require('pg');
  const client = new Client({connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15000});
  await client.connect();
  try {
    await client.query('CREATE SCHEMA IF NOT EXISTS shopflow');
    await client.query('SET search_path TO shopflow, pg_catalog');
    const run = file => execFileSync(process.execPath, ['dist/db/' + file + '.js'], {stdio: 'inherit'});
    run('migrate');
    if (!(await client.query('SELECT 1 FROM products LIMIT 1')).rowCount) {
      // Avoid creating the default seed account with a known password.
      await client.query("INSERT INTO users(email,password_hash,first_name,last_name,role) VALUES ('catalog@example.invalid','disabled','ShopFlow','Catalog','SELLER') ON CONFLICT DO NOTHING");
      run('seed');
    }
  } finally { await client.end(); }
  require('./dist/index.js');
}
if (process.argv[2] === 'build') build();
else start().catch(error => { console.error(error.message); process.exit(1); });
