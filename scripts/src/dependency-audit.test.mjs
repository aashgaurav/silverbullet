import assert from "node:assert/strict";
import test from "node:test";

import {
  findNewBlockingFindings,
  normalizeAuditReport,
} from "./dependency-audit.mjs";

const manifests = [
  {
    name: "workspace",
    manifestPath: "package.json",
  },
  {
    name: "@workspace/api-server",
    manifestPath: "artifacts/api-server/package.json",
  },
];

test("reports advisory IDs, manifests, severity, and dependency paths", () => {
  const findings = normalizeAuditReport(
    {
      advisories: {
        "GHSA-test-high": {
          id: "GHSA-test-high",
          module_name: "vulnerable-package",
          severity: "high",
          findings: [
            {
              paths: [
                "@workspace/api-server>vulnerable-package",
                "@workspace/api-server>parent-package>vulnerable-package",
              ],
            },
          ],
        },
      },
    },
    manifests,
  );

  assert.deepEqual(
    findings.map(({ advisoryId, manifest, relationship, dependencyPath }) => ({
      advisoryId,
      manifest,
      relationship,
      dependencyPath,
    })),
    [
      {
        advisoryId: "GHSA-test-high",
        manifest: "artifacts/api-server/package.json",
        relationship: "direct",
        dependencyPath: "@workspace/api-server > vulnerable-package",
      },
      {
        advisoryId: "GHSA-test-high",
        manifest: "artifacts/api-server/package.json",
        relationship: "transitive",
        dependencyPath:
          "@workspace/api-server > parent-package > vulnerable-package",
      },
    ],
  );
});

test("maps the workspace root importer to the root manifest", () => {
  const findings = normalizeAuditReport(
    {
      advisories: {
        123: {
          id: 123,
          module_name: "root-package",
          severity: "moderate",
          findings: [{ paths: ["workspace>root-package"] }],
        },
      },
    },
    manifests,
  );

  assert.equal(findings[0].manifest, "package.json");
  assert.equal(findings[0].relationship, "direct");
});

test("does not block a reviewed high finding but blocks a new advisory", () => {
  const findings = normalizeAuditReport({
    advisories: {
      "GHSA-existing": {
        id: "GHSA-existing",
        module_name: "existing-package",
        severity: "high",
      },
      "GHSA-new": {
        id: "GHSA-new",
        module_name: "new-package",
        severity: "critical",
      },
      "GHSA-low": {
        id: "GHSA-low",
        module_name: "low-package",
        severity: "low",
      },
    },
  });

  const newFindings = findNewBlockingFindings(findings, {
    allowedFindings: [
      {
        advisoryId: "GHSA-existing",
        packageName: "existing-package",
        severity: "high",
        reason: "Reviewed and tracked for the next dependency update.",
      },
    ],
  });

  assert.deepEqual(
    newFindings.map(({ advisoryId }) => advisoryId),
    ["GHSA-new"],
  );
});

test("blocks a severity escalation even when the advisory was reviewed", () => {
  const findings = normalizeAuditReport({
    advisories: {
      "GHSA-escalated": {
        id: "GHSA-escalated",
        module_name: "package-name",
        severity: "critical",
      },
    },
  });

  assert.equal(
    findNewBlockingFindings(findings, {
      allowedFindings: [
        {
          advisoryId: "GHSA-escalated",
          packageName: "package-name",
          severity: "high",
          reason: "Reviewed at high severity.",
        },
      ],
    }).length,
    1,
  );
});

test("fails closed for unknown report formats with findings", () => {
  assert.throws(
    () =>
      normalizeAuditReport({
        advisories: undefined,
        vulnerabilities: { packageName: { severity: "critical" } },
      }),
    /Unsupported pnpm audit JSON format/,
  );
});

test("fails closed when an advisory has an unknown severity", () => {
  assert.throws(
    () =>
      normalizeAuditReport({
        advisories: {
          "GHSA-unknown-severity": {
            id: "GHSA-unknown-severity",
            module_name: "package-name",
            severity: "urgent",
          },
        },
      }),
    /unsupported severity: urgent/,
  );
});
