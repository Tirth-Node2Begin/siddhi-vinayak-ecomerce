import { Reveal } from "./reveal";

export function SectionHead({ title, text }: { title: string; text?: string }) {
  return (
    <Reveal className="mb-8 min-[960px]:mb-10">
      <h2 className="h-section">{title}</h2>
      {text && <p className="mt-3 max-w-[54ch] text-[17px] text-ink-2">{text}</p>}
    </Reveal>
  );
}
