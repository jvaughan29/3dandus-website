"use client";

import { useCallback, useEffect, useState } from "react";
import { adminFetch } from "./admin-api";

type State<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error"; message: string };

export function useAdminResource<T>(path: string) {
  const [state, setState] = useState<State<T>>({ status: "loading" });
  const reload = useCallback(() => {
    setState({ status: "loading" });
    adminFetch<T>(path).then(
      (data) => setState({ status: "ready", data }),
      (err: Error) => setState({ status: "error", message: err.message }),
    );
  }, [path]);
  useEffect(reload, [reload]);
  return { state, reload };
}
