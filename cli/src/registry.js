// Concordium Agent Registry (CIS-8004) through the hosted MCP service. The service holds no
// keys: it returns sign-ready parameters, which we sign and submit ourselves.
export const MCP = 'https://agent-registry-mcp.concordium.com';
export const REGISTRY = { cis8004: 12802, cis8: 12801 };

let id = 0;
export async function mcp(name, args) {
  const res = await fetch(`${MCP}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: { network: 'testnet', ...args } } }),
  });
  let text = await res.text();
  if (text.startsWith('event:') || text.startsWith('data:')) {
    text = text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('');
  }
  const j = JSON.parse(text);
  if (j.error) throw new Error(`mcp ${name}: ${JSON.stringify(j.error)}`);
  const r = j.result;
  if (r.isError) throw new Error(`mcp ${name}: ${r.content?.[0]?.text}`);
  if (r.structuredContent) return r.structuredContent;
  const t = r.content?.[0]?.text;
  try { return JSON.parse(t); } catch { return t; }
}

export async function rest(path) {
  const res = await fetch(`${MCP}${path}`, { headers: { accept: 'application/json' } });
  const t = await res.text();
  try { return JSON.parse(t); } catch { return t; }
}
