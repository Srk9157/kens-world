import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import styles from './traffic.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: "Visitor Analytics | ken's-world",
  robots: { index: false, follow: false },
};

type GroupRow = {
  timestamp?: string;
  requestPath?: string;
  country?: string;
  referrerHostname?: string;
  pageviews?: number;
  visitors?: number;
};
type QueryResponse = { data?: unknown; error?: { message?: string } };
type TrafficResult = {
  total: { visitors: number; pageviews: number } | null;
  daily: GroupRow[];
  paths: GroupRow[];
  countries: GroupRow[];
  referrers: GroupRow[];
  errors: string[];
};

const options = [7, 30, 90] as const;
function validDays(input: string | undefined): (typeof options)[number] {
  const days = Number(input);
  return options.includes(days as (typeof options)[number]) ? days as (typeof options)[number] : 7;
}
function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}
function getRows(value: unknown): GroupRow[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is GroupRow => !!item && typeof item === 'object')
    .map(item => ({
      timestamp: typeof item.timestamp === 'string' ? item.timestamp : undefined,
      requestPath: typeof item.requestPath === 'string' ? item.requestPath : undefined,
      country: typeof item.country === 'string' ? item.country : undefined,
      referrerHostname: typeof item.referrerHostname === 'string' ? item.referrerHostname : undefined,
      pageviews: numberValue(item.pageviews),
      visitors: numberValue(item.visitors),
    }));
}
async function readAnalytics(days: number): Promise<TrafficResult> {
  const token = process.env.VERCEL_ANALYTICS_TOKEN;
  const projectId = process.env.VERCEL_ANALYTICS_PROJECT_ID;
  const teamId = process.env.VERCEL_ANALYTICS_TEAM_ID;
  const empty: TrafficResult = { total: null, daily: [], paths: [], countries: [], referrers: [], errors: [] };
  if (!token || !projectId || !teamId) return { ...empty, errors: ['setup'] };

  const until = new Date();
  const since = new Date(until.getTime() - days * 86_400_000);
  async function request(kind: 'count' | 'aggregate', by?: string): Promise<QueryResponse> {
    const path = kind === 'count' ? 'count' : 'aggregate';
    const url = new URL(`https://api.vercel.com/v1/query/web-analytics/visits/${path}`);
    url.searchParams.set('projectId', projectId!);
    url.searchParams.set('teamId', teamId!);
    url.searchParams.set('since', since.toISOString());
    url.searchParams.set('until', until.toISOString());
    if (by) {
      url.searchParams.set('by', by);
      url.searchParams.set('limit', by === 'day' ? '100' : '100');
    }
    const result = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!result.ok) throw new Error(`Vercel Analytics HTTP ${result.status}`);
    const json = await result.json() as QueryResponse;
    if (json.error) throw new Error(json.error.message || 'Vercel Analytics rejected this query');
    return json;
  }
  const settled = await Promise.allSettled([
    request('count'),
    request('aggregate', 'day'),
    request('aggregate', 'requestPath'),
    request('aggregate', 'country'),
    request('aggregate', 'referrerHostname'),
  ]);
  const labels = ['Totals', 'Daily trend', 'Pages', 'Countries', 'Referrers'];
  settled.forEach((part, i) => {
    if (part.status === 'rejected') empty.errors.push(`${labels[i]} unavailable${part.reason instanceof Error ? ` (${part.reason.message.replace(/[^\w\s.()-]/g, '').slice(0, 60)})` : ''}`);
  });
  const response = (index: number): QueryResponse | null => {
    const part = settled[index];
    return part.status === 'fulfilled' ? part.value : null;
  };
  const count = response(0)?.data;
  if (count && !Array.isArray(count) && typeof count === 'object') {
    const values = count as { visitors?: unknown; pageviews?: unknown };
    empty.total = { visitors: numberValue(values.visitors), pageviews: numberValue(values.pageviews) };
  }
  empty.daily = getRows(response(1)?.data).sort((a,b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
  empty.paths = getRows(response(2)?.data).filter(x => {
    const path = x.requestPath ?? '';
    // Do not include the admin/login pages in a public-content popularity list.
    return path.startsWith('/') && !/^\/(admin|login|api)(\/|$)/.test(path);
  }).sort((a,b) => (b.pageviews || 0) - (a.pageviews || 0)).slice(0, 12);
  empty.countries = getRows(response(3)?.data).sort((a,b) => (b.pageviews || 0) - (a.pageviews || 0)).slice(0, 10);
  empty.referrers = getRows(response(4)?.data).filter(x => !!x.referrerHostname)
    .sort((a,b) => (b.pageviews || 0) - (a.pageviews || 0)).slice(0, 10);
  return empty;
}

function TableSection({ title, description, rows, dimension }: {
  title: string;
  description: string;
  rows: GroupRow[];
  dimension: 'requestPath' | 'country' | 'referrerHostname';
}) {
  return <section className={styles.panel}>
    <h2>{title}</h2><p className={styles.help}>{description}</p>
    {rows.length ? <div className={styles.tableWrap}><table className={styles.table}>
      <thead><tr><th>{dimension === 'requestPath' ? 'Page' : dimension === 'country' ? 'Country code' : 'Referrer'}</th><th>Views</th><th>Visitors</th></tr></thead>
      <tbody>{rows.map((item, i) => <tr key={`${item[dimension]}-${i}`}>
        <td>{item[dimension] || 'Unknown'}</td>
        <td>{(item.pageviews ?? 0).toLocaleString('en-IN')}</td>
        <td>{(item.visitors ?? 0).toLocaleString('en-IN')}</td>
      </tr>)}</tbody>
    </table></div> : <p className={styles.empty}>No data returned for this period.</p>}
  </section>;
}

export default async function TrafficPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  // Authenticate first. The Vercel token is only accessed on the server.
  await requireAdmin();
  const params = await searchParams;
  const days = validDays(params.days);
  const result = await readAnalytics(days);
  const maxViews = Math.max(1, ...result.daily.map(row => row.pageviews ?? 0));
  return <main className={styles.main}>
    <div className={styles.top}>
      <div>
        <span className={styles.eyebrow}>KEN'S-WORLD / VERCEL WEB ANALYTICS</span>
        <h1>Visitor analytics<span className={styles.accent}>.</span></h1>
        <p>Real production traffic from Vercel Web Analytics, shown in your private workspace.</p>
      </div>
      <div className={styles.links}>
        <Link href="/admin/dashboard">← Dashboard</Link>
        <Link href="/admin/insights">Engagement Insights ↗</Link>
        <a href="https://vercel.com/dashboard" target="_blank" rel="noopener noreferrer">Vercel ↗</a>
      </div>
    </div>
    <nav aria-label="Analytics date range" className={styles.filters}>
      {options.map(n => <Link key={n} className={n === days ? styles.active : ''} href={`/admin/traffic?days=${n}`} aria-current={n === days ? 'page' : undefined}>Last {n} days</Link>)}
    </nav>
    {result.errors.includes('setup') ? <section className={styles.panel}>
      <h2>One-time secure setup required</h2>
      <p>Add <code>VERCEL_ANALYTICS_TOKEN</code> (Secret), <code>VERCEL_ANALYTICS_PROJECT_ID</code> (Config) and <code>VERCEL_ANALYTICS_TEAM_ID</code> (Config) to the Production environment of your Vercel project, then redeploy. Never prefix the token with NEXT_PUBLIC_.</p>
    </section> : <>
      {result.errors.length > 0 && <p className={styles.alert} role="alert">Some Vercel data could not be retrieved: {result.errors.join('; ')}. Missing values are not zero.</p>}
      <div className={styles.cards}>
        <div className={styles.card}><span>Unique visitors</span><strong>{result.total ? result.total.visitors.toLocaleString('en-IN') : '—'}</strong></div>
        <div className={styles.card}><span>Page views</span><strong>{result.total ? result.total.pageviews.toLocaleString('en-IN') : '—'}</strong></div>
        <div className={styles.card}><span>Views per visitor</span><strong>{result.total && result.total.visitors > 0 ? (result.total.pageviews / result.total.visitors).toFixed(1) : '—'}</strong></div>
      </div>
      <section className={styles.panel}>
        <h2>Daily page views</h2>
        <p className={styles.help}>Dates are shown in UTC; totals may include your own visits and admin traffic.</p>
        {result.daily.length ? <div className={styles.bars}>
          {result.daily.map((row, i) => <div className={styles.barGroup} key={`${row.timestamp}-${i}`}>
            <span className={styles.barValue}>{row.pageviews ?? 0}</span>
            <div className={styles.barTrack}><div className={styles.bar} style={{ height: `${Math.max(2, (row.pageviews ?? 0) / maxViews * 100)}%` }} /></div>
            <span className={styles.barDate}>{row.timestamp?.slice(5,10) || '—'}</span>
          </div>)}
        </div> : <p className={styles.empty}>No daily results returned for this period.</p>}
      </section>
      <div className={styles.columns}>
        <TableSection title="Top public pages" description="Excludes admin, login and API routes. This is page traffic, not article likes." rows={result.paths} dimension="requestPath" />
        <TableSection title="Visitor countries" description="Country codes reported by Vercel." rows={result.countries} dimension="country" />
        <TableSection title="Traffic sources" description="Sites that referred visitors; direct visits may not have a referrer." rows={result.referrers} dimension="referrerHostname" />
      </div>
      <p className={styles.footnote}>Source: Vercel Web Analytics API. Visitors are estimated unique visitors under Vercel's analytics methodology; analytics can differ from server request logs.</p>
    </>}
  </main>;
}
