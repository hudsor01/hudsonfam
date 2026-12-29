// QUAL-10: alert logic for the daily production check (hydration-check.mjs and
// site-check.mjs). CommonJS so actions/github-script can require it. One
// auto-managed issue: opened on the first failure, commented on later failures,
// commented on and closed by the next green run. The issue is public, so bodies
// carry only a date, the run URL, fixed assertion names and fixed hints.
const fs = process.getBuiltinModule("node:fs");

const ISSUE_TITLE = "Production daily check failed";
const ISSUE_LABEL = "monitoring";
// The workflow's GITHUB_TOKEN acts as this user. Only its issues are managed:
// anyone can open an issue with the same title in a public repo.
const ISSUE_CREATOR = "github-actions[bot]";
const CHECK_URL_TEXT = "https://thehudsonfam.com";
const INCOMPLETE = "the check did not finish (see the run log)";

// What to look at first, by failure.
const HINTS = [
  [
    /client runtime|hydration error|rocketscript/,
    "Pages not starting usually means Cloudflare Rocket Loader or a similar proxy rewrote the scripts. See SEED-007.",
  ],
  [
    /^security certificate/,
    "For the certificate, open the Vercel project's Domains page: it shows why a renewal is stuck.",
  ],
  [
    /trash cleanup/,
    "For the trash cleanup, open Cron Jobs in the Vercel project and check the last purge-trash run. A 401 means CRON_SECRET is missing or wrong.",
  ],
];

function formatUtc(date) {
  return date.toISOString().slice(0, 16).replace("T", " ");
}

function readFailures(path) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path, "utf8"));
    if (Array.isArray(parsed.failures) && parsed.failures.length > 0) {
      return parsed.failures.map(String);
    }
  } catch {
    // missing or unreadable report: the check did not finish
  }
  return [INCOMPLETE];
}

function decideAlert({ failed, issue }) {
  if (failed) return issue ? "comment" : "open";
  return issue ? "close" : "none";
}

function firstFailureBody({ date, failures, runUrl }) {
  const hints = HINTS.filter(([pattern]) => failures.some((f) => pattern.test(f))).map(
    ([, hint]) => ` ${hint}`,
  );
  return `The daily check of ${CHECK_URL_TEXT} failed on ${date} (UTC). Failed: ${failures.join("; ")}. Run: ${runUrl}.${hints.join("")}`;
}

function stillFailingBody({ date, failures, runUrl }) {
  return `Still failing as of ${date} (UTC). Failed: ${failures.join("; ")}. Run: ${runUrl}.`;
}

function recoveredBody({ date }) {
  return `The check passed on ${date} (UTC). Closing.`;
}

async function runAlert({ github, context, failed, failures, now }) {
  const { owner, repo } = context.repo;
  const issues = github.rest.issues;
  const date = formatUtc(now);
  const runUrl = `${context.serverUrl}/${owner}/${repo}/actions/runs/${context.runId}`;

  // Every page: past 100 open issues and PRs a single page would miss the alert.
  const open = await github.paginate(issues.listForRepo, {
    owner,
    repo,
    state: "open",
    creator: ISSUE_CREATOR,
    per_page: 100,
  });
  const issue =
    open.find(
      (i) =>
        !i.pull_request &&
        i.title === ISSUE_TITLE &&
        i.user &&
        i.user.login === ISSUE_CREATOR,
    ) ?? null;

  const action = decideAlert({ failed, issue });
  if (action === "open") {
    const params = {
      owner,
      repo,
      title: ISSUE_TITLE,
      body: firstFailureBody({ date, failures, runUrl }),
    };
    try {
      await issues.create({ ...params, labels: [ISSUE_LABEL] });
    } catch (err) {
      if (err && (err.status === 403 || err.status === 422)) {
        await issues.create(params);
      } else {
        throw err;
      }
    }
  } else if (action === "comment") {
    await issues.createComment({
      owner,
      repo,
      issue_number: issue.number,
      body: stillFailingBody({ date, failures, runUrl }),
    });
  } else if (action === "close") {
    await issues.createComment({
      owner,
      repo,
      issue_number: issue.number,
      body: recoveredBody({ date }),
    });
    await issues.update({
      owner,
      repo,
      issue_number: issue.number,
      state: "closed",
    });
  }
}

module.exports = {
  ISSUE_TITLE,
  ISSUE_LABEL,
  ISSUE_CREATOR,
  CHECK_URL_TEXT,
  INCOMPLETE,
  formatUtc,
  readFailures,
  decideAlert,
  firstFailureBody,
  stillFailingBody,
  recoveredBody,
  runAlert,
};
