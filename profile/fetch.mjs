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
    // Allow today to still be 0 if yesterday had contributions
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

function aggregateLanguages(repoNodes) {
  const totals = new Map();
  for (const repo of repoNodes) {
    for (const edge of repo?.languages?.edges ?? []) {
      const name = edge?.node?.name;
      const size = edge?.size ?? 0;
      if (!name || size <= 0) continue;
      totals.set(name, (totals.get(name) ?? 0) + size);
    }
  }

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

  // Largest-remainder rounding so percentages sum cleanly to 100
  const floored = top.map((item) => ({
    name: item.name,
    bytes: item.bytes,
    percent: Math.floor(item.rawPercent),
    rem: item.rawPercent - Math.floor(item.rawPercent)
  }));

  let remaining = 100 - floored.reduce((s, i) => s + i.percent, 0);
  const byRem = [...floored].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remaining && i < byRem.length; i += 1) {
    byRem[i].percent += 1;
  }

  return floored
    .filter((item) => item.percent > 0)
    .map(({ name, bytes, percent }) => ({ name, bytes, percent }));
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('GITHUB_TOKEN not set; skipping GitHub GraphQL fetch (render.mjs will use sample data).');
    return;
  }

  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const username = config.username;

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
  if (!user) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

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

  const output = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits: (cc.totalCommitContributions ?? 0) + (cc.restrictedContributionsCount ?? 0),
      prs: cc.totalPullRequestContributions ?? 0,
      issues: cc.totalIssueContributions ?? 0,
      stars,
      repos: user.repositories?.totalCount ?? repoNodes.length,
      followers: user.followers?.totalCount ?? 0
    },
    languages: aggregateLanguages(repoNodes),
    calendar: {
      totalContributions: cc.contributionCalendar?.totalContributions ?? 0,
      weeks,
      currentStreak: streaks.current,
      longestStreak: streaks.longest
    }
  };

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(output, null, 2), 'utf8');
  console.log(`Saved GitHub stats for ${username} to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
