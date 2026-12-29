import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { m } from "@/lib/meters";
import { PageHead } from "@/components/ui";
import { UsersEditor, MerchantsEditor, SettingsEditor } from "@/components/SettingsForms";
import { IconGear } from "@/components/icons";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Settings") };
}
export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await requireOwner();
  const { lang } = await getT();
  const [users, merchants, s] = await Promise.all([
    prisma.user.findMany({ orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }], select: { id: true, name: true, phone: true, role: true, active: true } }),
    prisma.merchant.findMany({ orderBy: { name: "asc" } }),
    getSettings(),
  ]);
  return (
    <div className="settings-page space-y-5">
      <PageHead icon={<IconGear className="h-8 w-8" />} k="settings" tone="bg-ink" lang={lang} />
      <UsersEditor users={users} me={me.uid} />
      <SettingsEditor initial={{ trimM: m(s.trimCm), trimSuiting: s.trimSuiting, alertDays: s.alertDays, categories: s.categories.join(", "), platforms: s.platforms.join(", "), dispatchTypes: (s.dispatchTypes ?? []).join(", "), returnReasons: s.returnReasons.join("\n"), destinations: s.destinations }} />
      <MerchantsEditor merchants={merchants.map((x) => ({ id: x.id, name: x.name, gstin: x.gstin ?? "", phone: x.phone ?? "", city: x.city ?? "" }))} />
    </div>
  );
}
