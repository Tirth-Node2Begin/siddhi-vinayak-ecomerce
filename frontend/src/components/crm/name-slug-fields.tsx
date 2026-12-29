"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { Field, Input } from "@/components/ui/field";
import { slugify } from "@/lib/slugify";

type Props = {
  /** The address follows the name until the record exists or someone writes their own */
  isNew: boolean;
  savedSlug: string;
  /** "product", "brand" */
  noun: string;
  maxSlug: number;
};

/** Name and address of a product, category or brand. Its form has the fields `name` and `slug`. */
export function NameSlugFields({ isNew, savedSlug, noun, maxSlug }: Props) {
  const {
    register,
    control,
    getValues,
    setValue,
    formState: { errors },
  } = useFormContext<{ name: string; slug: string }>();
  const slug = useWatch({ control, name: "slug" });
  const name = register("name");
  return (
    <>
      <Field label="Name" error={errors.name?.message}>
        {(attributes) => (
          <Input
            {...attributes}
            {...name}
            onChange={(event) => {
              const follows = isNew && getValues("slug") === slugify(getValues("name"), maxSlug);
              void name.onChange(event);
              if (follows) {
                const next = slugify(event.target.value, maxSlug);
                setValue("slug", next, { shouldDirty: true, shouldValidate: !!errors.slug });
              }
            }}
            aria-required
            autoComplete="off"
          />
        )}
      </Field>
      <Field
        label="Address on the website"
        hint={
          !isNew && slug !== savedSlug
            ? "Links with the old address keep working."
            : `The end of the ${noun}'s link. Small letters, digits and hyphens.`
        }
        error={errors.slug?.message}
      >
        {(attributes) => (
          <Input
            {...attributes}
            {...register("slug")}
            aria-required
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
        )}
      </Field>
    </>
  );
}
