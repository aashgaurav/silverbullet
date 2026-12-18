import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, ShieldCheck, UserMinus, UserPlus, Users } from "lucide-react";
import { getGetCurrentAccountQueryKey, getListManagedUsersQueryKey, useAddManagedUser, useListManagedUsers, useRevokeManagedUser } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function AdminUsers() {
  const client = useQueryClient();
  const users = useListManagedUsers({ query: { queryKey: getListManagedUsersQueryKey() } });
  const add = useAddManagedUser();
  const revoke = useRevokeManagedUser();
  const [clerkUserId, setClerkUserId] = useState("");
  const [message, setMessage] = useState("");
  const refresh = () => {
    client.invalidateQueries({ queryKey: getListManagedUsersQueryKey() });
    client.invalidateQueries({ queryKey: getGetCurrentAccountQueryKey() });
  };
  const grant = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const id = clerkUserId.trim();
    if (!id) return;
    setMessage("");
    add.mutate({ data: { clerkUserId: id } }, {
      onSuccess: () => { setClerkUserId(""); setMessage("Account access granted."); refresh(); },
      onError: () => setMessage("Could not grant access. Check the Clerk user ID and try again."),
    });
  };
  const remove = (id: string, email: string) => {
    if (!window.confirm(`Revoke SilverBullet access for ${email}?`)) return;
    revoke.mutate({ clerkUserId: id }, {
      onSuccess: () => { setMessage("Account access revoked."); refresh(); },
      onError: () => setMessage("Could not revoke access. Try again."),
    });
  };
  return (
    <main className="mx-auto max-w-5xl space-y-8 pb-10">
      <header>
        <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-primary"><ShieldCheck size={15}/>Administrator</div>
        <h1 className="font-serif text-4xl font-bold tracking-tight sm:text-5xl">Account access</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Grant or revoke access to SilverBullet. Admin access is assigned outside this screen; new accounts enter as standard users.</p>
      </header>
      <section className="rounded-3xl border bg-card p-5 sm:p-7">
        <div className="mb-5 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-foreground"><KeyRound size={18}/></span><div><h2 className="font-serif text-xl font-bold">Grant access</h2><p className="text-sm text-muted-foreground">Enter the existing Clerk user ID for the account.</p></div></div>
        <form onSubmit={grant} className="flex flex-col gap-3 sm:flex-row">
          <Input aria-label="Clerk user ID" data-testid="input-clerk-user-id" value={clerkUserId} onChange={(event) => setClerkUserId(event.target.value)} placeholder="user_…" required className="h-12 font-mono"/>
          <Button type="submit" disabled={add.isPending} className="h-12 shrink-0 rounded-full px-6" data-testid="button-grant-access"><UserPlus className="mr-2 h-4 w-4"/>{add.isPending ? "Granting…" : "Grant access"}</Button>
        </form>
        {message && <p role="status" className="mt-3 text-sm text-muted-foreground" data-testid="status-admin-action">{message}</p>}
      </section>
      <section className="overflow-hidden rounded-3xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-5 sm:px-7"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Allowlist</p><h2 className="mt-1 font-serif text-2xl font-bold">Managed accounts</h2></div><span className="flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-xs font-bold"><Users size={14}/>{users.data?.length ?? 0}</span></div>
        {users.isLoading ? <div className="space-y-3 p-5" aria-label="Loading users"><div className="h-14 animate-pulse rounded-xl bg-muted"/><div className="h-14 animate-pulse rounded-xl bg-muted"/><div className="h-14 animate-pulse rounded-xl bg-muted"/></div>
        : users.isError ? <div className="p-8 text-center"><p className="font-semibold">Accounts could not load.</p><p className="mt-1 text-sm text-muted-foreground">The access list is unchanged. Retry the request.</p><Button variant="outline" className="mt-4" onClick={() => users.refetch()} data-testid="button-retry-users">Retry</Button></div>
        : !users.data?.length ? <div className="p-10 text-center"><Users className="mx-auto h-8 w-8 text-primary"/><p className="mt-3 font-bold">No managed accounts yet</p><p className="mt-1 text-sm text-muted-foreground">Grant access with an existing Clerk user ID above.</p></div>
        : <div className="divide-y">{users.data.map((user) => <div key={user.clerkUserId} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-7" data-testid={`row-managed-user-${user.clerkUserId}`}>
          <div className="min-w-0"><p className="truncate font-semibold">{user.email}</p><p className="mt-1 truncate font-mono text-xs text-muted-foreground">{user.clerkUserId}</p><p className="mt-1 text-xs text-muted-foreground">Added {new Date(user.createdAt).toLocaleDateString()}</p></div>
          <div className="flex items-center gap-3"><span className={`rounded-full px-3 py-1 text-xs font-bold ${user.active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>{user.active ? "Active" : "Revoked"} · {user.role}</span>{user.active && <Button variant="outline" size="sm" disabled={revoke.isPending} onClick={() => remove(user.clerkUserId,user.email)} data-testid={`button-revoke-${user.clerkUserId}`}><UserMinus className="mr-2 h-4 w-4"/>Revoke</Button>}</div>
        </div>)}</div>}
      </section>
      <p className="text-xs leading-relaxed text-muted-foreground">Account access management shows account identifiers and access status only. Body photos and photo metadata are not available to administrators.</p>
    </main>
  );
}
