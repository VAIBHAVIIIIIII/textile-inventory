import { prisma } from "@/lib/db";
import { ImportWizard } from "@/components/ImportWizard";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Import marketplace report" };

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ channel?: string }> }) {
  const sp = await searchParams;
  const channels = await prisma.channel.findMany({ orderBy: { id: "asc" } });
  const initial = channels.find((c) => c.code === sp.channel)?.id;
  return (
    <div className="max-w-5xl">
      <PageHeader title="Import a marketplace report"
        subtitle="Upload the orders or returns report you download from Amazon, Flipkart or Meesho. Importing the same report again only updates orders, so nothing is counted twice." />
      <ImportWizard channels={channels.map((c) => ({ id: c.id, code: c.code, name: c.name }))} initialChannelId={initial} />
    </div>
  );
}
