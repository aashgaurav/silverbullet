import { appendFileSync, readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const baselinePath = path.join(
  repositoryRoot,
  "security/dependency-audit-baseline.json",
);
const blockingSeverities = new Set(["high", "critical"]);
const knownSeverities = new Set([
  "info",
  "low",
  "moderate",
  "high",
  "critical",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function loadWorkspaceManifests() {
  const output = execFileSync(
    "pnpm",
    ["list", "--recursive", "--depth=-1", "--json"],
    { cwd: repositoryRoot, encoding: "utf8" },
  );
  const packages = JSON.parse(output);

  if (!Array.isArray(packages)) {
    throw new Error("pnpm list did not return a workspace package list.");
  }

  return packages.map((workspacePackage) => {
    const relativeDirectory = path
      .relative(repositoryRoot, workspacePackage.path)
      .split(path.sep)
      .filter(Boolean)
      .join("/");
    return {
      name: workspacePackage.name,
      manifestPath: relativeDirectory
        ? `${relativeDirectory}/package.json`
        : "package.json",
    };
  });
}

function resolveManifest(importer, manifests) {
  const normalizedImporter = importer.replace(/^\.\//, "").replace(/\/$/, "");
  const workspacePackage = manifests.find(
    (candidate) =>
      candidate.name === importer ||
      candidate.manifestPath.replace(/\/package\.json$/, "") ===
        normalizedImporter ||
      (normalizedImporter === "." && candidate.manifestPath === "package.json"),
  );

  return workspacePackage?.manifestPath ?? "unknown manifest";
}

function pathDetails(rawPath, finding, manifests, packageName) {
  const segments = String(rawPath)
    .split(">")
    .map((segment) => segment.trim())
    .filter(Boolean);
  const importer = segments[0] ?? "";
  const manifest =
    finding.manifest_path ??
    (importer ? resolveManifest(importer, manifests) : "unknown manifest");
  const inferredRelationship =
    segments.length > 2
      ? "transitive"
      : segments.length === 2
        ? "direct"
        : "unknown";
  const relationship =
    finding.isDirect === true
      ? "direct"
      : finding.isDirect === false
        ? "transitive"
        : inferredRelationship;

  return {
    manifest,
    relationship,
    dependencyPath: segments.length
      ? segments.join(" > ")
      : packageName || "path unavailable",
  };
}

export function normalizeAuditReport(report, manifests = []) {
  if (!isRecord(report) || !isRecord(report.advisories)) {
    const modernFindings = report?.vulnerabilities;
    if (isRecord(modernFindings) && Object.keys(modernFindings).length === 0) {
      return [];
    }
    throw new Error(
      "Unsupported pnpm audit JSON format; refusing to pass without detailed advisory paths.",
    );
  }

  const findings = [];
  for (const [reportId, advisory] of Object.entries(report.advisories)) {
    if (!isRecord(advisory)) {
      throw new Error(`Invalid advisory record for ${reportId}.`);
    }

    const packageName = String(
      advisory.module_name ?? advisory.name ?? "unknown",
    );
    const advisoryId = String(
      advisory.ghsa_id ??
        advisory.id ??
        advisory.cves?.[0] ??
        `unknown:${packageName}`,
    );
    const severity = String(advisory.severity ?? "unknown").toLowerCase();
    if (!knownSeverities.has(severity)) {
      throw new Error(
        `Advisory ${advisoryId} has an unsupported severity: ${severity}.`,
      );
    }
    const advisoryFindings = Array.isArray(advisory.findings)
      ? advisory.findings
      : [];

    if (advisoryFindings.length === 0) {
      findings.push({
        advisoryId,
        packageName,
        severity,
        ...pathDetails("", {}, manifests, packageName),
      });
      continue;
    }

    for (const finding of advisoryFindings) {
      const paths = Array.isArray(finding.paths) ? finding.paths : [];
      if (paths.length === 0) {
        findings.push({
          advisoryId,
          packageName,
          severity,
          ...pathDetails("", finding, manifests, packageName),
        });
        continue;
      }

      for (const dependencyPath of paths) {
        findings.push({
          advisoryId,
          packageName,
          severity,
          ...pathDetails(dependencyPath, finding, manifests, packageName),
        });
      }
    }
  }

  return [
    ...new Map(
      findings.map((finding) => [
        [
          finding.advisoryId,
          finding.packageName,
          finding.severity,
          finding.manifest,
          finding.dependencyPath,
        ].join("\u0000"),
        finding,
      ]),
    ).values(),
  ];
}

function findingKey(finding) {
  return [finding.advisoryId, finding.packageName, finding.severity].join(
    "\u0000",
  );
}

export function findNewBlockingFindings(findings, baseline) {
  if (!Array.isArray(baseline?.allowedFindings)) {
    throw new Error("Dependency audit baseline must contain allowedFindings.");
  }
  for (const allowedFinding of baseline.allowedFindings) {
    if (
      !allowedFinding?.advisoryId ||
      !allowedFinding?.packageName ||
      !blockingSeverities.has(allowedFinding.severity) ||
      typeof allowedFinding.reason !== "string" ||
      !allowedFinding.reason.trim()
    ) {
      throw new Error(
        "Each baseline exception needs an advisory ID, package, high/critical severity, and review reason.",
      );
    }
  }

  const allowed = new Set(
    baseline.allowedFindings.map((finding) => findingKey(finding)),
  );
  const blocking = findings.filter((finding) =>
    blockingSeverities.has(finding.severity),
  );
  const newFindings = blocking.filter(
    (finding) => !allowed.has(findingKey(finding)),
  );

  return [
    ...new Map(
      newFindings.map((finding) => [findingKey(finding), finding]),
    ).values(),
  ];
}

function escapeMarkdown(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
}

function formatFindingsTable(findings) {
  if (!findings.length) {
    return "_No advisories found._";
  }

  const rows = findings.map(
    (finding) =>
      `| ${escapeMarkdown(finding.advisoryId)} | ${escapeMarkdown(
        finding.packageName,
      )} | ${escapeMarkdown(finding.severity)} | ${escapeMarkdown(
        finding.manifest,
      )} | ${escapeMarkdown(finding.relationship)} | ${escapeMarkdown(
        finding.dependencyPath,
      )} |`,
  );

  return [
    "| Advisory ID | Package | Severity | Manifest | Relationship | Dependency path |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}

function vulnerabilityCounts(report, findings) {
  const counts = report?.metadata?.vulnerabilities;
  if (isRecord(counts)) {
    return {
      critical: Number(counts.critical ?? 0),
      high: Number(counts.high ?? 0),
      moderate: Number(counts.moderate ?? 0),
      low: Number(counts.low ?? 0),
      info: Number(counts.info ?? 0),
    };
  }

  return findings.reduce(
    (summary, finding) => {
      if (Object.hasOwn(summary, finding.severity)) {
        summary[finding.severity] += 1;
      }
      return summary;
    },
    { critical: 0, high: 0, moderate: 0, low: 0, info: 0 },
  );
}

function appendStepSummary(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  }
}

function runAudit() {
  const audit = spawnSync("pnpm", ["audit", "--json"], {
    cwd: repositoryRoot,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });

  if (audit.error) {
    throw new Error(`Could not run pnpm audit: ${audit.error.message}`);
  }
  if (audit.signal) {
    throw new Error(`pnpm audit was terminated by ${audit.signal}.`);
  }

  let report;
  try {
    report = JSON.parse(audit.stdout);
  } catch {
    const details = audit.stderr.trim() || audit.stdout.trim();
    throw new Error(
      `pnpm audit did not return valid JSON (exit ${audit.status}): ${details || "no diagnostic output"}`,
    );
  }

  if (audit.status !== 0 && audit.status !== 1) {
    throw new Error(
      `pnpm audit failed with exit ${audit.status}: ${audit.stderr.trim()}`,
    );
  }

  const manifests = loadWorkspaceManifests();
  const findings = normalizeAuditReport(report, manifests);
  if (
    audit.status === 1 &&
    findings.length === 0 &&
    Number(report?.metadata?.vulnerabilities?.total ?? 0) === 0
  ) {
    throw new Error(
      `pnpm audit exited with status 1 but reported no advisories: ${audit.stderr.trim() || "unknown audit error"}`,
    );
  }

  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  const newBlockingFindings = findNewBlockingFindings(findings, baseline);
  const counts = vulnerabilityCounts(report, findings);
  const totalAdvisories = new Set(findings.map((finding) => finding.advisoryId))
    .size;
  const markdown = [
    "# pnpm dependency audit",
    "",
    `Advisories: **${totalAdvisories}** · Critical: **${counts.critical}** · High: **${counts.high}** · Moderate: **${counts.moderate}** · Low: **${counts.low}**`,
    "",
    formatFindingsTable(findings),
    "",
    newBlockingFindings.length
      ? `## New high/critical findings (${newBlockingFindings.length})\n\n${formatFindingsTable(
          findings.filter((finding) =>
            newBlockingFindings.some(
              (blocking) => findingKey(blocking) === findingKey(finding),
            ),
          ),
        )}`
      : "No new high or critical findings.",
  ].join("\n");

  console.log(markdown);
  appendStepSummary(markdown);

  if (newBlockingFindings.length > 0) {
    process.exitCode = 1;
  }
}

function isDirectExecution() {
  const entryPoint = process.argv[1];
  return entryPoint
    ? path.resolve(entryPoint) === fileURLToPath(import.meta.url)
    : false;
}

if (isDirectExecution()) {
  try {
    runAudit();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const markdown = `# pnpm dependency audit\n\nAudit failed: ${message}`;
    console.error(markdown);
    appendStepSummary(markdown);
    process.exitCode = 1;
  }
}
