// Backend for the iPhone's Safari: web search results, fetched server-side because search
// engines refuse to be shown inside another page.
// GET /api/search?q=... -> { results: [{ title, url, snippet }] }
// Sources (all keyless, asked in parallel, each given at most 3 seconds): DuckDuckGo instant answers,
// Marginalia, Wiby and Wikipedia search, merged.
const decode = s => String(s || '')
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/\s+/g, ' ').trim();
const timeout = () => AbortSignal.timeout(3000);

async function marginalia(q) {
  const res = await fetch('https://api.marginalia.nu/public/search/' + encodeURIComponent(q) + '?count=8', { signal: timeout() });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results || []).map(r => ({ title: decode(r.title) || r.url, url: r.url, snippet: decode(r.description) }));
}

async function duckduckgo(q) {
  const res = await fetch('https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=' + encodeURIComponent(q), { signal: timeout() });
  if (!res.ok) return [];
  const d = await res.json(), out = [];
  if (d.AbstractURL && d.AbstractText) out.push({ title: d.Heading || q, url: d.AbstractURL, snippet: d.AbstractText });
  for (const r of d.Results || []) if (r.FirstURL) out.push({ title: decode(r.Text) || r.FirstURL, url: r.FirstURL, snippet: '' });
  for (const t of (d.RelatedTopics || []).flatMap(t => t.Topics || [t])) {
    if (t.FirstURL && t.Text) out.push({ title: decode(t.Text).split(' - ')[0].slice(0, 80), url: t.FirstURL.replace('https://duckduckgo.com/', 'https://en.wikipedia.org/wiki/'), snippet: decode(t.Text) });
  }
  return out.slice(0, 6);
}

async function wiby(q) {
  const res = await fetch('https://wiby.me/json/?q=' + encodeURIComponent(q), { signal: timeout() });
  if (!res.ok) return [];
  return ((await res.json()) || []).map(r => ({ title: decode(r.Title) || r.URL, url: r.URL, snippet: decode(r.Snippet) })).slice(0, 5);
}

async function wikipedia(q) {
  const res = await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=5&srsearch=' + encodeURIComponent(q), { headers: { 'user-agent': 'iPhoneOS-sim/1.0' }, signal: timeout() });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.query?.search || []).map(r => ({ title: r.title + ' - Wikipedia', url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(r.title.replace(/ /g, '_')), snippet: decode(r.snippet) }));
}

// The iPhone's signed-in Apple account, kept per websim user so it stays signed in on any browser.
// GET /api/account -> { account } | PUT { account } saves it | DELETE (Sign Out) clears it.
export const schema = `
  CREATE TABLE IF NOT EXISTS apple_accounts (
    user_id TEXT PRIMARY KEY,
    account TEXT NOT NULL
  );
`;

async function appleAccount(request, env) {
  const userId = request.headers.get('x-websim-user-id');
  if (!userId || request.headers.get('x-websim-user-is-anonymous') === 'true') return Response.json({ account: null });
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT account FROM apple_accounts WHERE user_id = ?').bind(userId).first();
    return Response.json({ account: row ? JSON.parse(row.account) : null });
  }
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM apple_accounts WHERE user_id = ?').bind(userId).run();
    return Response.json({ ok: true });
  }
  if (request.method === 'PUT') {
    const a = (await request.json().catch(() => ({}))).account;
    if (!a || typeof a.username !== 'string' || typeof a.password !== 'string') return Response.json({ error: 'bad account' }, { status: 400 });
    const account = { username: a.username.slice(0, 32), password: a.password.slice(0, 32), created: Number(a.created) || Date.now() };
    await env.DB.prepare('INSERT INTO apple_accounts (user_id, account) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET account = excluded.account')
      .bind(userId, JSON.stringify(account)).run();
    return Response.json({ ok: true });
  }
  return new Response('Method not allowed', { status: 405 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/account') return appleAccount(request, env);
    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
      if (!q) return Response.json({ results: [] });
      const [ddg, web, small, wiki] = await Promise.all([duckduckgo, marginalia, wiby, wikipedia].map(f => f(q).catch(() => [])));
      // The instant answer first, then web results, with the top Wikipedia article near the top.
      const merged = [...ddg.slice(0, 1), ...web.slice(0, 2), ...wiki.slice(0, 1), ...web.slice(2), ...small, ...ddg.slice(1), ...wiki.slice(1)];
      const seen = new Set(), results = [];
      for (const r of merged) { if (r.url && !seen.has(r.url)) { seen.add(r.url); results.push(r); } }
      return Response.json({ results: results.slice(0, 12) }, { headers: { 'cache-control': 'public, max-age=600' } });
    }
    return new Response('Not found', { status: 404 });
  },
};
