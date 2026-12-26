import type { Metadata } from "next";
import Link from "next/link";
import { SOON } from "@/components/crm/menu";
import { PageHeader } from "@/components/crm/page-header";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Props = PageProps<"/crm/[section]">;

export const dynamicParams = false;
export const generateStaticParams = () => SOON.map(({ href }) => ({ section: href.split("/")[2] }));

const find = async ({ params }: Props) => {
  const { section } = await params;
  return SOON.find(({ href }) => href === `/crm/${section}/`)!;
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await find(props)).label };
}

/** Every menu section that isn't built yet (menu.ts). */
export default async function SoonPage(props: Props) {
  const { label, soon } = await find(props);
  return (
    <>
      <PageHeader title={label} />
      <Card className="flex flex-col items-start gap-5 md:p-8">
        <p className="max-w-xl">This section isn&apos;t built yet, but it will {soon}.</p>
        <Link href="/crm/" className={buttonClass()}>
          Back to the dashboard
        </Link>
      </Card>
    </>
  );
}
