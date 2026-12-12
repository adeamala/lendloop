"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "../../convex/_generated/api";
import { errorMessage } from "@/lib/format";

type Me = NonNullable<typeof api.users.me._returnType>;
type State = { status: "loading" } | { status: "signed_out" } | { status: "error"; message: string } | { status: "ready"; me: Me };

const Ctx = createContext<State>({ status: "loading" });

// Makes sure the signed-in Clerk user has a row in Convex (users.store), then shares it.
export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const store = useMutation(api.users.store);
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    store({}).catch((e) => setError(errorMessage(e)));
  }, [isAuthenticated, store]);

  let state: State;
  if (isLoading) state = { status: "loading" };
  else if (!isAuthenticated) state = { status: "signed_out" };
  else if (error) state = { status: "error", message: error };
  else if (!me) state = { status: "loading" };
  else state = { status: "ready", me };
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useCurrentUser = () => useContext(Ctx);
