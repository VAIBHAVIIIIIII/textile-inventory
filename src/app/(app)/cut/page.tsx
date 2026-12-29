import { redirect } from "next/navigation";

/** Old Cut links lead into the combined Take out workflow. */
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  redirect(code ? `/take-out?code=${encodeURIComponent(code)}` : "/take-out");
}
