#!/usr/bin/env node
/* Anonymous weekly counts of the online part of Playdeck, as a table: new players, who came back, groups, the daily
   challenge, the gallery. Totals only; nothing about a person leaves the database (see sk_growth in server/schema.sql).
   Needs the infaris-guard CLI, signed in with access to the database, and the database owner's rights (sk_growth is not
   in the Data API).

     npm run growth                      # the last 12 weeks of the production database
     npm run growth -- 26                # the last 26 weeks
     npm run growth -- 8 --db <id>       # another database (or PLAYDECK_DB=<id>)
     npm run growth -- --org <id>        # the workspace of the database, when it is not your active one (or PLAYDECK_ORG)
     npm run growth -- --json            # the raw JSON, for a spreadsheet or a script

   Players only exist on the server once they did something online (a group, a friend, Online, a leaderboard, the
   gallery); someone who only plays offline is not counted. "Back" is the share of that week's new players whose last
   online visit was at least 7 days after their first, so the newest weeks are not complete yet. */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PROD_DB = 'mdb6dfc753e178025e03172';

/** The rows of a table: one line per week, newest first, plus a line with the change against the week before. */
export function table(data) {
  const cols = [
    ['week', 'Week'], ['new_players', 'New'], ['came_back', 'Back'], ['daily_players', 'Daily'], ['new_groups', 'Groups'],
    ['group_joins', 'Joined'], ['online_rooms', 'Rooms'], ['pace_games', 'Pace'], ['friendships', 'Friends'],
    ['creations', 'Made'], ['creation_plays', 'Played'], ['creation_likes', 'Likes'],
  ];
  const weeks = data.weeks || [];
  const cell = (w, k) => {
    if (k === 'week') return String(w.week).slice(5);
    if (k === 'came_back') return w.new_players ? `${w.came_back} (${Math.round((100 * w.came_back) / w.new_players)}%)` : '0';
    return String(w[k] ?? 0);
  };
  const rows = [cols.map((c) => c[1]), ...weeks.map((w) => cols.map(([k]) => cell(w, k)))];
  const width = cols.map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  const line = (r) => r.map((v, i) => (i ? v.padStart(width[i]) : v.padEnd(width[i]))).join('  ');
  const now = data.now || {};
  return [
    `Now: ${now.players ?? 0} players online (${now.seen_7d ?? 0} seen this week, ${now.seen_30d ?? 0} this month, ${now.signed_in ?? 0} signed in)`,
    `     ${now.groups ?? 0} groups (${now.groups_3plus ?? 0} with 3+ members, ${now.groups_active ?? 0} with 2+ members active this week)`,
    `     ${now.push_players ?? 0} players with notifications, ${now.reminders ?? 0} with the evening reminder, ${now.creations ?? 0} creations in the gallery`,
    '',
    line(rows[0]),
    ...rows.slice(1).map(line),
    '',
    'New = new online players · Back = of those, still came back 7+ days later · Daily = signed-in players with a daily result',
    'Joined = players who joined someone else\'s group · Pace = At your pace games · Made/Played/Likes = the gallery',
  ].join('\n');
}

function main(argv) {
  const json = argv.includes('--json');
  const dbAt = argv.indexOf('--db');
  const db = (dbAt >= 0 && argv[dbAt + 1]) || process.env.PLAYDECK_DB || PROD_DB;
  const orgAt = argv.indexOf('--org');
  const org = (orgAt >= 0 && argv[orgAt + 1]) || process.env.PLAYDECK_ORG || '';
  const weeks = Math.min(Math.max(parseInt(argv.find((a) => /^\d+$/.test(a)) || '12', 10), 1), 104);
  let out;
  try {
    const args = ['hosting', 'db', 'sql', db, '--json', '--query', `select sk_growth(${weeks})`].concat(org ? ['--org', org] : []);
    out = execFileSync('infaris-guard', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  } catch (e) {
    console.error(e.code === 'ENOENT' ? 'growth: the infaris-guard CLI is not installed (see server/README.md).' : 'growth: the query failed. "Database not found": the database is in another workspace than your active one; pass --org <workspaceId> or set PLAYDECK_ORG (infaris-guard org lists them). Otherwise: is server/migrations/2026-12-growth.sql applied?');
    process.exit(1);
  }
  const res = JSON.parse(out);
  let v = res.rows ? res.rows[0][0] : res;
  if (typeof v === 'string') v = JSON.parse(v);
  console.log(json ? JSON.stringify(v, null, 2) : table(v));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
