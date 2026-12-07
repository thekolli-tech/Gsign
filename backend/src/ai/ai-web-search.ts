export interface WebSearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

export interface WebSearchResponse {
  ok: boolean;
  provider?: 'tavily' | 'serper';
  query: string;
  results?: WebSearchResultItem[];
  error?: string;
}

export async function executeWebSearch(query: string, maxResults = 5): Promise<WebSearchResponse> {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) {
    return { ok: false, query: '', error: 'Search query cannot be empty.' };
  }

  const limit = Math.min(8, Math.max(1, Number(maxResults) || 5));
  const tavilyKey = (process.env.TAVILY_API_KEY || '').trim();
  const serperKey = (process.env.SERPER_API_KEY || '').trim();

  if (tavilyKey) {
    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          api_key: tavilyKey,
          query: cleanQuery,
          max_results: limit,
          include_answer: false,
        }),
      });
      if (!res.ok) {
        return {
          ok: false,
          provider: 'tavily',
          query: cleanQuery,
          error: `Web search service returned HTTP ${res.status}.`,
        };
      }
      const data = await res.json();
      const results: WebSearchResultItem[] = (Array.isArray(data?.results) ? data.results : [])
        .slice(0, limit)
        .map((r: any) => ({
          title: String(r.title || r.url || 'Source'),
          url: String(r.url || ''),
          snippet: String(r.content || '').slice(0, 400),
        }))
        .filter((r: WebSearchResultItem) => Boolean(r.url));

      return { ok: true, provider: 'tavily', query: cleanQuery, results };
    } catch (err: any) {
      return {
        ok: false,
        provider: 'tavily',
        query: cleanQuery,
        error: `Web search request failed: ${err?.message || 'network error'}`,
      };
    }
  }

  if (serperKey) {
    try {
      const res = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': serperKey,
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ q: cleanQuery, num: limit }),
      });
      if (!res.ok) {
        return {
          ok: false,
          provider: 'serper',
          query: cleanQuery,
          error: `Web search service returned HTTP ${res.status}.`,
        };
      }
      const data = await res.json();
      const results: WebSearchResultItem[] = (Array.isArray(data?.organic) ? data.organic : [])
        .slice(0, limit)
        .map((r: any) => ({
          title: String(r.title || r.link || 'Source'),
          url: String(r.link || ''),
          snippet: String(r.snippet || '').slice(0, 400),
        }))
        .filter((r: WebSearchResultItem) => Boolean(r.url));

      return { ok: true, provider: 'serper', query: cleanQuery, results };
    } catch (err: any) {
      return {
        ok: false,
        provider: 'serper',
        query: cleanQuery,
        error: `Web search request failed: ${err?.message || 'network error'}`,
      };
    }
  }

  return {
    ok: false,
    query: cleanQuery,
    error:
      'Live web search provider is unavailable (no TAVILY_API_KEY, SERPER_API_KEY, or OpenAI built-in web_search enabled).',
  };
}
