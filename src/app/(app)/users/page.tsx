import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { createUser, resetPassword, toggleUser } from "@/app/actions/auth";
import { Alert, Badge, Card, Field, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Staff logins" };

export default async function Users({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const me = await requireOwner();
  const sp = await searchParams;
  const users = await prisma.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return (
    <>
      <PageHeader title="Staff logins" subtitle="Staff can bill, move stock, import reports and handle queries. Only owners see money totals, reports and this page." />
      <Alert error={sp.error} notice={sp.notice} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card pad={false} className="lg:col-span-2">
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Added</th><th>New password</th><th></th></tr></thead>
              <tbody>{users.map((u) => (
                <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                  <td>{u.name}{u.id === me.uid && <span className="ml-1 text-xs text-slate-500">(you)</span>}</td>
                  <td className="text-slate-600">{u.email}</td>
                  <td><Badge value={u.role} /></td>
                  <td className="text-slate-500">{fmtDate(u.createdAt)}</td>
                  <td>
                    <form action={resetPassword} className="flex gap-1">
                      <input type="hidden" name="id" value={u.id} />
                      <input name="password" type="password" minLength={6} required className="input py-1 text-xs" placeholder="6+ characters" autoComplete="new-password" />
                      <SubmitButton className="btn btn-sm" pendingText="…">Set</SubmitButton>
                    </form>
                  </td>
                  <td className="text-right">
                    {u.id !== me.uid && (
                      <form action={toggleUser}>
                        <input type="hidden" name="id" value={u.id} />
                        <SubmitButton className="btn btn-sm" pendingText="…">{u.active ? "Turn off" : "Turn on"}</SubmitButton>
                      </form>
                    )}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        </Card>
        <Card title="Add a login">
          <form action={createUser} className="space-y-3">
            <Field label="Name"><input name="name" required className="input" /></Field>
            <Field label="Email"><input name="email" type="email" required className="input" autoComplete="off" /></Field>
            <Field label="Password"><input name="password" type="password" minLength={6} required className="input" autoComplete="new-password" /></Field>
            <Field label="Role">
              <select name="role" className="input"><option value="STAFF">Staff</option><option value="OWNER">Owner</option></select>
            </Field>
            <SubmitButton>Add login</SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}
