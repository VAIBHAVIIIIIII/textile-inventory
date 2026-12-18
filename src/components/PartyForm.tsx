import type { Party } from "@prisma/client";
import { saveParty } from "@/app/actions/billing";
import { INDIAN_STATES } from "@/lib/config";
import { Field } from "./ui";
import { SubmitButton } from "./SubmitButton";

export function PartyForm({ party, defaultType }: { party?: Party; defaultType?: string }) {
  return (
    <form action={saveParty} className="card card-pad max-w-3xl space-y-4">
      {party && <input type="hidden" name="id" value={party.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name*"><input name="name" required defaultValue={party?.name} className="input" /></Field>
        <Field label="Type">
          <select name="type" defaultValue={party?.type ?? defaultType ?? "CUSTOMER"} className="input">
            <option value="CUSTOMER">Customer</option><option value="SUPPLIER">Supplier</option><option value="BOTH">Both</option>
          </select>
        </Field>
        <Field label="Phone"><input name="phone" defaultValue={party?.phone ?? ""} className="input" /></Field>
        <Field label="Email"><input name="email" type="email" defaultValue={party?.email ?? ""} className="input" /></Field>
        <Field label="GSTIN" hint="Leave blank for unregistered buyers"><input name="gstin" defaultValue={party?.gstin ?? ""} className="input uppercase" /></Field>
        <Field label="State" hint="Decides CGST + SGST or IGST on bills">
          <select name="state" defaultValue={party?.state ?? ""} className="input">
            <option value="">Not known</option>
            {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Address" className="sm:col-span-2"><input name="address" defaultValue={party?.address ?? ""} className="input" /></Field>
        <Field label="Opening balance (₹)" hint="Positive if they owed you before you started, negative if you owed them">
          <input name="openingBalance" inputMode="decimal" defaultValue={party?.openingBalance?.toString() ?? "0"} className="input" />
        </Field>
      </div>
      <SubmitButton>{party ? "Save changes" : "Add"}</SubmitButton>
    </form>
  );
}
