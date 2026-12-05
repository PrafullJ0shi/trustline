// Ask the Concordium testnet faucet (wallet-proxy testnetGTUDrop) for test CCD.
import { proxy } from '../src/net.js';
import { accounts } from '../src/keys.js';
const roles = process.argv.slice(2).length ? process.argv.slice(2) : ['owner', 'agent'];
for (const r of roles) console.log(r, (await proxy.drop(accounts()[r])).submissionId);
