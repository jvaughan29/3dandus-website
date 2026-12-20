export type PublishPhase = "idle" | "running" | "failed";

export interface PublishStatus {
  configured: boolean;
  /** Saved edits the live site doesn't have yet */
  pending: boolean;
  phase: PublishPhase;
  runUrl: string | null;
  changedAt: string | null;
  publishedAt: string | null;
  /** Set when GitHub couldn't be asked about a publish in progress */
  checkFailed?: boolean;
}
