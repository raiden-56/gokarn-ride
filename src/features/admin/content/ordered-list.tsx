"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/utils";
import { useActionRunner } from "./form-kit";

/**
 * A list whose order can be changed with up/down buttons. The new order is
 * saved immediately (optimistically) through `onReorder(ids)`.
 */
export function OrderedList<T extends { id: string }>({
  items, onReorder, renderItem, className, empty,
}: {
  items: T[];
  onReorder: (ids: string[]) => Promise<ActionResult<null>>;
  renderItem: (item: T, controls: React.ReactNode, index: number) => React.ReactNode;
  className?: string;
  empty?: React.ReactNode;
}) {
  const [list, setList] = useState(items);
  const { pending, run } = useActionRunner();
  const [prevItems, setPrevItems] = useState(items);
  if (items !== prevItems) {
    setPrevItems(items);
    setList(items);
  }

  function move(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[index], next[j]] = [next[j], next[index]];
    setList(next);
    run(() => onReorder(next.map((i) => i.id)), { onError: () => setList(items) });
  }

  if (!list.length) return <>{empty}</>;
  return (
    <ul className={cn("divide-y rounded-xl border bg-card", className)}>
      {list.map((item, i) => (
        <li key={item.id}>
          {renderItem(
            item,
            <div className="flex shrink-0 flex-col">
              <Button variant="ghost" size="icon-xs" onClick={() => move(i, -1)} disabled={pending || i === 0} aria-label="Move up">
                {pending ? <Loader2 className="animate-spin" /> : <ArrowUp />}
              </Button>
              <Button variant="ghost" size="icon-xs" onClick={() => move(i, 1)} disabled={pending || i === list.length - 1} aria-label="Move down">
                <ArrowDown />
              </Button>
            </div>,
            i,
          )}
        </li>
      ))}
    </ul>
  );
}
