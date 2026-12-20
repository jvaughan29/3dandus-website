"use client";

import { useCallback, useMemo, useState } from "react";

type Path = string | (string | number)[];
const parts = (path: Path) => (Array.isArray(path) ? path : path.split("."));

export function getIn(obj: unknown, path: Path): any {
  return parts(path).reduce<any>((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setIn<T>(obj: T, path: Path, value: unknown): T {
  const [head, ...rest] = parts(path);
  const clone: any = Array.isArray(obj) ? [...obj] : { ...(obj as object) };
  clone[head] = rest.length ? setIn(clone[head], rest, value) : value;
  return clone;
}

/** A draft copy of `initial` that can be edited by dotted path, with dirty tracking. */
export function useDraft<T>(initial: T) {
  const [draft, setDraft] = useState<T>(initial);
  const initialJson = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = useMemo(() => JSON.stringify(draft) !== initialJson, [draft, initialJson]);
  const set = useCallback((path: Path, value: unknown) => setDraft((d) => setIn(d, path, value)), []);
  const update = useCallback((fn: (d: T) => T) => setDraft(fn), []);
  const reset = useCallback(() => setDraft(initial), [initial]);
  return { draft, set, update, reset, dirty };
}
