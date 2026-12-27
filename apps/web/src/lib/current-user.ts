import { createContext, useContext } from "react";

/** Identifies the signed-in user; browser storage is kept per value. Provided by the auth gate. */
export const CurrentUserContext = createContext<string | null>(null);

export function useCurrentUser() {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error("useCurrentUser must be used inside the auth gate");
  return user;
}
