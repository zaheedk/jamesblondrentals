import { describe, expect, it } from "vitest";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { identityChanged, resetPersonalQueries } from "@/lib/identity-cache";

describe("personal cache on account changes", () => {
  it("does not treat the session found on page load as a change of account", () => {
    expect(identityChanged(undefined, "user-a")).toBe(false);
    expect(identityChanged(undefined, undefined)).toBe(false);
  });

  it("treats sign-in, sign-out and switching accounts as a change", () => {
    expect(identityChanged(null, "user-a")).toBe(true);
    expect(identityChanged("user-a", undefined)).toBe(true);
    expect(identityChanged("user-a", "user-b")).toBe(true);
    expect(identityChanged("user-a", "user-a")).toBe(false);
  });

  it("lets a page that is still loading finish, and forgets data no page is showing", async () => {
    const client = new QueryClient();
    client.setQueryData(["my-bookings"], ["private"]);
    let finish: (value: string) => void = () => {};
    let calls = 0;
    const observer = new QueryObserver(client, {
      queryKey: ["vehicles"],
      queryFn: () => { calls += 1; return calls === 1 ? new Promise<string>(resolve => { finish = resolve; }) : Promise.resolve("loaded"); },
    });
    const unsubscribe = observer.subscribe(() => {});
    resetPersonalQueries(client);
    finish("stale");
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(observer.getCurrentResult().data).toBe("loaded");
    expect(client.getQueryData(["my-bookings"])).toBeUndefined();
    unsubscribe();
  });
});
