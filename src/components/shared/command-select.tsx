"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { type LucideIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { cn } from "@/lib/utils";

export interface CommandSelectOption {
  value: string;
  /** Shown in the list and on the chip (translated by the caller). */
  label: string;
  /** Secondary, in mono: the OSM tag behind a sector («amenity=cafe»). */
  hint?: string;
}

interface BaseProps {
  options: readonly CommandSelectOption[];
  placeholder?: string;
  emptyText?: string;
  /** Server filtering: called with the typed query; `options` is then the result window and the list doesn't filter. */
  onSearch?: (query: string) => void;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  "aria-describedby"?: string;
  // drawn before each chip's label (a pin on cities)
  chipIcon?: LucideIcon;
}

interface SingleProps extends BaseProps {
  multiple?: false;
  value: string | null;
  onValueChange: (value: string | null) => void;
}

interface MultipleProps extends BaseProps {
  multiple: true;
  value: readonly string[];
  onValueChange: (value: string[]) => void;
}

type Props = SingleProps | MultipleProps;

const isSameOption = (a: CommandSelectOption, b: CommandSelectOption) => a.value === b.value;

const OptionLabel = ({ option }: { option: CommandSelectOption }) => (
  <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
    <span className="truncate">{option.label}</span>
    {option.hint ? <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{option.hint}</span> : null}
  </span>
);

/**
 * Base UI Combobox, since the base-nova registry ships `combobox`: no cmdk. Values are plain strings, the form's own
 * type; options carry the labels.
 */
export const CommandSelect = (props: Props) => {
  const t = useTranslations("common");
  const anchor = useComboboxAnchor();
  const { options, placeholder, emptyText, onSearch, id, disabled, invalid, className, chipIcon: ChipIcon } = props;

  // Selected options stay resolvable while a server search shows another window of results.
  const byValue = useMemo(() => new Map(options.map((option) => [option.value, option])), [options]);
  const resolve = (value: string): CommandSelectOption => byValue.get(value) ?? { value, label: value };

  const shared = {
    items: options as CommandSelectOption[],
    isItemEqualToValue: isSameOption,
    itemToStringLabel: (option: CommandSelectOption) => option.label,
    itemToStringValue: (option: CommandSelectOption) => option.value,
    disabled,
    ...(onSearch ? { filter: null, onInputValueChange: (query: string) => onSearch(query) } : {}),
  };

  const list = (
    <>
      <ComboboxEmpty>{emptyText ?? t("commandSelect.empty")}</ComboboxEmpty>
      <ComboboxList>
        {(option: CommandSelectOption) => (
          <ComboboxItem key={option.value} value={option}>
            <OptionLabel option={option} />
          </ComboboxItem>
        )}
      </ComboboxList>
    </>
  );

  if (props.multiple) {
    return (
      <Combobox
        {...shared}
        multiple
        value={props.value.map(resolve)}
        onValueChange={(next: CommandSelectOption[]) => props.onValueChange(next.map((option) => option.value))}
      >
        <ComboboxChips ref={anchor} aria-invalid={invalid || undefined} className={cn("min-h-8 bg-background", className)}>
          <ComboboxValue>
            {(selected: CommandSelectOption[]) => (
              <>
                {selected.map((option) => (
                  <ComboboxChip
                    key={option.value}
                    showRemove={false}
                    className="h-6 gap-1.5 border bg-muted pr-0.5 pl-2 text-[12.5px]"
                  >
                    {ChipIcon ? <ChipIcon aria-hidden className="size-3.5 text-muted-foreground" /> : null}
                    {option.label}
                    {option.hint ? (
                      <span className="font-mono text-[10.5px] font-normal text-muted-foreground">{option.hint}</span>
                    ) : null}
                    <ComboboxPrimitive.ChipRemove
                      aria-label={t("actions.remove", { label: option.label })}
                      className="flex size-5 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      <XIcon aria-hidden className="size-3" />
                    </ComboboxPrimitive.ChipRemove>
                  </ComboboxChip>
                ))}
                <ComboboxChipsInput
                  id={id}
                  aria-describedby={props["aria-describedby"]}
                  placeholder={selected.length === 0 ? (placeholder ?? t("commandSelect.placeholder")) : undefined}
                  className="min-w-24 bg-transparent px-1 text-sm placeholder:text-muted-foreground"
                />
              </>
            )}
          </ComboboxValue>
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>{list}</ComboboxContent>
      </Combobox>
    );
  }

  return (
    <Combobox
      {...shared}
      value={props.value === null ? null : resolve(props.value)}
      onValueChange={(next: CommandSelectOption | null) => props.onValueChange(next?.value ?? null)}
    >
      <ComboboxInput
        id={id}
        aria-describedby={props["aria-describedby"]}
        aria-invalid={invalid || undefined}
        placeholder={placeholder ?? t("commandSelect.placeholder")}
        className={cn("w-full", className)}
      />
      <ComboboxContent>{list}</ComboboxContent>
    </Combobox>
  );
};
