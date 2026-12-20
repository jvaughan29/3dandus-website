import { Hono } from "hono";
import type { Env } from "../env";

export type AdminVariables = { adminEmail: string };
export type AdminApp = Hono<{ Bindings: Env; Variables: AdminVariables }>;
export const newAdminApp = (): AdminApp => new Hono();
