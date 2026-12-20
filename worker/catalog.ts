import type { Catalog } from "../shared/schema";
import catalogJson from "./generated/catalog.json";

export const catalog = catalogJson as Catalog;
