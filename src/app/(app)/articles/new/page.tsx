import { prisma } from "@/lib/db";
import { ArticleForm } from "@/components/ArticleForm";
import { Alert, PageHeader } from "@/components/ui";

export const metadata = { title: "New article" };

export default async function NewArticle({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [materials, racks, sp] = await Promise.all([
    prisma.materialType.findMany({ orderBy: { name: "asc" } }), prisma.rack.findMany({ orderBy: { rackNo: "asc" } }), searchParams,
  ]);
  return (
    <div className="max-w-4xl">
      <PageHeader title="New article" subtitle="A fabric you stock, counted in meters" />
      <Alert error={sp.error} />
      <ArticleForm materials={materials} racks={racks} />
    </div>
  );
}
