import { getMyCircles, type MyCircle } from "@nell/api";
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

/** The carer's view of one circle (labels and the caree's name). undefined while loading. */
export function useMyCircle(circleId: string | undefined): MyCircle | null | undefined {
  const [circle, setCircle] = useState<MyCircle | null>();
  useEffect(() => {
    if (!circleId) return;
    let live = true;
    getMyCircles(supabase)
      .then((all) => live && setCircle(all.find((c) => c.circleId === circleId) ?? null))
      .catch(() => live && setCircle(null));
    return () => {
      live = false;
    };
  }, [circleId]);
  return circle;
}
