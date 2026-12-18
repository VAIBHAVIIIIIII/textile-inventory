import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ArticleForm } from "@/components/ArticleForm";
import { Alert, PageHeader } from "@/components/ui";

export default async function EditArticle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const article = await prisma.article.findUnique({ where: { id: Number(id) }, include: { materialType: true } });
  if (!article) notFound();
  const [materials, racks, sp] = await Promise.all([
    prisma.materialType.findMany({ orderBy: { name: "asc" } }), prisma.rack.findMany({ orderBy: { rackNo: "asc" } }), searchParams,
  ]);
  return (
    <div className="max-w-4xl">
      <PageHeader title={`Edit ${article.articleNo}`} />
      <Alert error={sp.error} />
      <ArticleForm article={article} materials={materials} racks={racks} />
    </div>
  );
}
