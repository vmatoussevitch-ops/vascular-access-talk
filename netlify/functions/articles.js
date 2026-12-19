exports.handler = async (event, context) => {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: cors, body: '' };

  const TOKEN = process.env.GITHUB_TOKEN;
  const URL = 'https://api.github.com/repos/vmatoussevitch-ops/vat-articles/contents/articles.json';
  const GH = { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'vat' };
  if (TOKEN) GH['Authorization'] = `token ${TOKEN}`;

  try {
    if (event.httpMethod === 'GET') {
      // Metadaten (sha) und Inhalt getrennt laden: die Contents-API liefert
      // den Inhalt nur bis 1 MB mit, der Raw-Abruf funktioniert bis 100 MB.
      // sha wird nur zum Speichern gebraucht; Fehler hier (z. B. API-Limit) dürfen das Lesen nicht verhindern
      let meta = {};
      try { meta = await (await fetch(URL, { headers: GH })).json(); } catch (e) {}
      let raw = await fetch(URL, { headers: { ...GH, 'Accept': 'application/vnd.github.raw' } });
      if (!raw.ok) raw = await fetch('https://raw.githubusercontent.com/vmatoussevitch-ops/vat-articles/main/articles.json');
      if (!raw.ok) throw new Error('articles.json konnte nicht geladen werden (' + raw.status + ')');
      const parsed = JSON.parse(await raw.text());
      return { statusCode: 200, headers: cors, body: JSON.stringify({ articles: parsed.articles || [], sha: meta.sha }) };
    }

    if (event.httpMethod === 'PUT') {
      // Nur eingeloggte Admins (Netlify Identity) dürfen speichern
      const user = context && context.clientContext && context.clientContext.user;
      if (!user) return { statusCode: 401, headers: cors, body: JSON.stringify({ error: 'Nicht eingeloggt' }) };
      const { articles, sha } = JSON.parse(event.body);
      const content = Buffer.from(JSON.stringify({ articles, version: 1 }, null, 2)).toString('base64');
      const res = await fetch(URL, {
        method: 'PUT', headers: GH,
        body: JSON.stringify({ message: 'Update articles', content, sha })
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message);
      return { statusCode: 200, headers: cors, body: JSON.stringify({ sha: d.content.sha }) };
    }
  } catch(e) {
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: e.message }) };
  }
};
