import * as Sentry from "@sentry/nextjs";
import { anchorConfigured, runAnchorRecon } from "./anchor";
import { daytonaConfigured, runDaytonaAudit } from "./daytona";
import { runPassiveCheck } from "./passive";
import { currentRunMode } from "./partners";
import { simulatedAnchorFindings, simulatedDaytonaFindings } from "./simulate";
import {
  appendScanEvent,
  createScan,
  insertFindings,
} from "./store";
import type { FindingDraft, Scan, ScanModule } from "./types";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function launchScan(input: {
  targetId: string;
  targetUrl: string;
  modules: ScanModule[];
  onDone?: () => void;
}): Promise<Scan> {
  const mode = currentRunMode();
  const scan = await createScan({
    targetId: input.targetId,
    modules: input.modules,
    mode,
  });

  void executeScan(scan, input.modules)
    .catch(async (error: unknown) => {
      Sentry.captureException(error);
      await appendScanEvent(scan.id, {
        stage: scan.stage,
        status: "failed",
        message: error instanceof Error ? error.message : "Scan failed.",
        error: error instanceof Error ? error.message : "Scan failed.",
      });
    })
    .finally(() => {
      input.onDone?.();
    });

  return scan;
}

async function executeScan(scan: Scan, modules: ScanModule[]) {
  await Sentry.startSpan(
    { name: "scan.run", op: "scan", attributes: { scanId: scan.id } },
    async () => {
      Sentry.addBreadcrumb({
        category: "scan",
        message: `Scan started for ${scan.targetUrl}`,
        data: { scanId: scan.id, modules },
      });

      await appendScanEvent(scan.id, {
        stage: "Queued",
        status: "running",
        message: "Live passive HTTP security check starting.",
        partner: "convex",
      });

      const collected: FindingDraft[] = [];
      const passive = await runPassiveCheck(scan.targetUrl);
      collected.push(...passive.findings);
      for (const line of passive.log) {
        await appendScanEvent(scan.id, {
          stage: "Queued",
          status: "running",
          message: line,
        });
      }

      if (modules.includes("anchor")) {
        await appendScanEvent(scan.id, {
          stage: "Anchor Browser Recon",
          status: "running",
          message: "Anchor Browser recon starting.",
          partner: "anchorbrowser",
        });
        try {
          if (!anchorConfigured()) {
            throw new Error("Anchor API key is not configured");
          }
          const recon = await runAnchorRecon(scan.targetUrl);
          collected.push(...recon.findings);
          for (const line of recon.log) {
            await appendScanEvent(scan.id, {
              stage: "Anchor Browser Recon",
              status: "running",
              message: line,
              partner: "anchorbrowser",
            });
          }
        } catch (error) {
          const simulated = simulatedAnchorFindings(scan.targetUrl);
          collected.push(...simulated.findings);
          await appendScanEvent(scan.id, {
            stage: "Anchor Browser Recon",
            status: "running",
            message:
              error instanceof Error
                ? `Anchor Browser live session unavailable (${error.message}). Using labeled simulated telemetry.`
                : "Anchor Browser live session unavailable. Using labeled simulated telemetry.",
            partner: "anchorbrowser",
          });
          for (const line of simulated.log) {
            await appendScanEvent(scan.id, {
              stage: "Anchor Browser Recon",
              status: "running",
              message: line,
              partner: "anchorbrowser",
            });
          }
        }
        await sleep(250);
      }

      if (modules.includes("daytona")) {
        await appendScanEvent(scan.id, {
          stage: "Daytona Sandbox Audit",
          status: "running",
          message: "Daytona isolated sandbox audit starting.",
          partner: "daytona",
        });
        try {
          if (!daytonaConfigured()) {
            throw new Error("DAYTONA_API_KEY is not configured");
          }
          const audit = await runDaytonaAudit(scan.targetUrl);
          collected.push(...audit.findings);
          for (const line of audit.log) {
            await appendScanEvent(scan.id, {
              stage: "Daytona Sandbox Audit",
              status: "running",
              message: line,
              partner: "daytona",
            });
          }
        } catch (error) {
          const simulated = simulatedDaytonaFindings(scan.targetUrl);
          collected.push(...simulated.findings);
          await appendScanEvent(scan.id, {
            stage: "Daytona Sandbox Audit",
            status: "running",
            message:
              error instanceof Error
                ? `Daytona live sandbox unavailable (${error.message}). Using labeled simulated telemetry.`
                : "Daytona live sandbox unavailable. Using labeled simulated telemetry.",
            partner: "daytona",
          });
          for (const line of simulated.log) {
            await appendScanEvent(scan.id, {
              stage: "Daytona Sandbox Audit",
              status: "running",
              message: line,
              partner: "daytona",
            });
          }
        }
        await sleep(250);
      }

      await appendScanEvent(scan.id, {
        stage: "Findings Triage",
        status: "running",
        message: `Writing ${collected.length} findings to the triage board.`,
        partner: "convex",
      });
      await insertFindings(scan.id, collected);
      await appendScanEvent(scan.id, {
        stage: "Complete",
        status: "complete",
        message: "Scan complete. Findings are ready for triage.",
      });
    },
  );
}
