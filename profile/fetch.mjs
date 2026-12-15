import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = resolve(__dirname, 'config.json');
const OUTPUT_PATH = resolve(__dirname, 'data', 'github.json');

const GRAPHQL_QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    followers {
      totalCount
    }
    repositories(
      first: 100
      ownerAffiliations: OWNER
      isFork: false
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      totalRepositoryContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            contributionCount
            date
            contributionLevel
          }
        }
      }
    }
  }
}
`;

function levelToNumber(level) {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      return 0;
  }
}

function computeStreaks(days) {
  let longest = { length: 0, startDate: null, endDate: null };
  let runLen = 0;
  let runStart = null;

  for (const day of days) {
    if (day.count > 0) {
      if (runLen === 0) runStart = day.date;
      runLen += 1;
      if (runLen > longest.length) {
        longest = { length: runLen, startDate: runStart, endDate: day.date };
      }
    } else {
      runLen = 0;
      runStart = null;
    }
  }

  let current = { length: 0, startDate: null, endDate: null };
  if (days.length > 0) {
    let idx = days.length - 1;
    if (days[idx].count === 0 && idx > 0 && days[idx - 1].count > 0) {
      idx -= 1;
    }
    if (days[idx].count > 0) {
      const endDate = days[idx].date;
      let startDate = endDate;
      let length = 0;
      while (idx >= 0 && days[idx].count > 0) {
        startDate = days[idx].date;
        length += 1;
        idx -= 1;
      }
      current = { length, startDate, endDate };
    }
  }

  return { current, longest };
}

function normalizeLanguageMap(totals) {
  const totalBytes = [...totals.values()].reduce((a, b) => a + b, 0);
  if (totalBytes === 0) return [];

  const sorted = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({
      name,
      bytes,
      rawPercent: (bytes / totalBytes) * 100
    }));

  const top = sorted.slice(0, 5);
  const restBytes = sorted.slice(5).reduce((sum, item) => sum + item.bytes, 0);
  if (restBytes > 0) {
    top.push({
      name: 'Other',
      bytes: restBytes,
      rawPercent: (restBytes / totalBytes) * 100
    });
  }

  const floored = top.map((item) => ({
    name: item.name,
    bytes: item.bytes,
    percent: Math.floor(item.rawPercent),
    rem: item.rawPercent - Math.floor(item.rawPercent)
  }));

  const remaining = 100 - floored.reduce((s, i) => s + i.percent, 0);
  const byRem = [...floored].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remaining && i < byRem.length; i += 1) {
    byRem[i].percent += 1;
  }

  return floored
    .filter((item) => item.percent > 0)
    .map(({ name, bytes, percent }) => ({ name, bytes, percent }));
}

function aggregateLanguagesFromGraphQL(repoNodes) {
  const totals = new Map();
  for (const repo of repoNodes) {
    for (const edge of repo?.languages?.edges ?? []) {
      const name = edge?.node?.name;
      const size = edge?.size ?? 0;
      if (!name || size <= 0) continue;
      totals.set(name, (totals.get(name) ?? 0) + size);
    }
  }
  return normalizeLanguageMap(totals);
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'profile-cards-generator', ...headers }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchPublicContributions(username) {
  const res = await fetch(`https://github.com/users/${username}/contributions`, {
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching contributions calendar`);
  }
  const html = await res.text();

  const headerMatch = html.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i);
  const headerTotal = headerMatch ? Number(headerMatch[1].replaceAll(',', '')) : null;

  const tips = new Map();
  const tipRegex = /<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/g;
  let tm;
  while ((tm = tipRegex.exec(html)) !== null) {
    tips.set(tm[1], tm[2]);
  }

  const days = [];
  const tdRegex = /<td[^>]*ContributionCalendar-day[^>]*>/g;
  let cm;
  while ((cm = tdRegex.exec(html)) !== null) {
    const tag = cm[0];
    const idM = tag.match(/id="([^"]+)"/);
    const dateM = tag.match(/data-date="(\d{4}-\d{2}-\d{2})"/);
    const lvlM = tag.match(/data-level="(\d)"/);
    if (!dateM || !lvlM) continue;
    const id = idM?.[1] ?? '';
    const level = Number(lvlM[1]);
    const tipText = tips.get(id) ?? '';
    const countM = tipText.match(/(\d+)\s+contribution/i);
    const count = countM ? Number(countM[1]) : level === 0 ? 0 : level;
    days.push({ date: dateM[1], count, level });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));

  const weeks = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7));
  }

  const totalFromDays = days.reduce((s, d) => s + d.count, 0);
  const totalContributions = headerTotal ?? totalFromDays;
  const streaks = computeStreaks(days);

  return { totalContributions, weeks, ...streaks };
}

async function fetchViaGraphQL(username, token) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`
    },
    body: JSON.stringify({
      query: GRAPHQL_QUERY,
      variables: { login: username }
    })
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GitHub GraphQL error ${response.status}: ${body}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL returned errors: ${JSON.stringify(payload.errors)}`);
  }

  const user = payload.data?.user;
  if (!user) throw new Error(`GitHub user "${username}" not found.`);

  const repoNodes = user.repositories?.nodes ?? [];
  const stars = repoNodes.reduce((sum, r) => sum + (r.stargazerCount ?? 0), 0);
  const cc = user.contributionsCollection;

  const weeks = (cc.contributionCalendar?.weeks ?? []).map((w) =>
    w.contributionDays.map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: levelToNumber(d.contributionLevel)
    }))
  );
  const flatDays = weeks.flat();
  const streaks = computeStreaks(flatDays);

  return {
    fetchedAt: new Date().toISOString(),
    source: 'graphql',
    username: user.login,
    stats: {
      commits: (cc.totalCommitContributions ?? 0) + (cc.restrictedContributionsCount ?? 0),
      prs: cc.totalPullRequestContributions ?? 0,
      issues: cc.totalIssueContributions ?? 0,
      stars,
      repos: user.repositories?.totalCount ?? repoNodes.length,
      followers: user.followers?.totalCount ?? 0
    },
    languages: aggregateLanguagesFromGraphQL(repoNodes),
    calendar: {
      totalContributions: cc.contributionCalendar?.totalContributions ?? 0,
      weeks,
      currentStreak: streaks.current,
      longestStreak: streaks.longest
    }
  };
}

async function fetchViaPublicApis(username) {
  const [user, repos, prs, issues, cal] = await Promise.all([
    fetchJson(`https://api.github.com/users/${username}`),
    fetchJson(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated&type=owner`),
    fetchJson(`https://api.github.com/search/issues?q=author:${username}+type:pr`),
    fetchJson(`https://api.github.com/search/issues?q=author:${username}+type:issue`),
    fetchPublicContributions(username)
  ]);

  const ownRepos = repos.filter((r) => !r.fork && r.name !== username);
  const stars = ownRepos.reduce((sum, r) => sum + (r.stargazers_count ?? 0), 0);

  // Aggregate exact language bytes across up to 25 largest/recent repos
  const langTotals = new Map();
  const candidateRepos = [...ownRepos].sort((a, b) => (b.size ?? 0) - (a.size ?? 0)).slice(0, 25);
  const langResponses = await Promise.allSettled(
    candidateRepos.map((r) => fetchJson(`https://api.github.com/repos/${username}/${r.name}/languages`))
  );
  for (const res of langResponses) {
    if (res.status !== 'fulfilled') continue;
    for (const [lang, bytes] of Object.entries(res.value)) {
      if (bytes > 0) langTotals.set(lang, (langTotals.get(lang) ?? 0) + bytes);
    }
  }

  return {
    fetchedAt: new Date().toISOString(),
    source: 'public-api',
    username: user.login,
    stats: {
      commits: cal.totalContributions,
      prs: prs.total_count ?? 0,
      issues: issues.total_count ?? 0,
      stars,
      repos: user.public_repos ?? ownRepos.length,
      followers: user.followers ?? 0
    },
    languages: normalizeLanguageMap(langTotals),
    calendar: {
      totalContributions: cal.totalContributions,
      weeks: cal.weeks,
      currentStreak: cal.current,
      longestStreak: cal.longest
    }
  };
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const username = config.username;
  const token = process.env.GITHUB_TOKEN?.trim();

  const output = token
    ? await fetchViaGraphQL(username, token)
    : await fetchViaPublicApis(username);

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(output, null, 2), 'utf8');
  console.log(
    `Fetched live GitHub data for ${username} via ${output.source} (${output.calendar.totalContributions} contribs, ${output.stats.repos} repos) -> ${OUTPUT_PATH}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
