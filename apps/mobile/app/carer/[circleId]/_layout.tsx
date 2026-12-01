// Carer mode for one circle: the Today / Her day tabs, with "pair" and "add-task" opening on top
// (so Back returns to where you were). The circle id is shared by context because tab presses
// don't carry the [circleId] segment's param to sibling tabs.
import { Stack, useLocalSearchParams } from "expo-router";
import { CircleIdContext } from "../../../src/lib/circle";

export default function CircleLayout() {
  const { circleId } = useLocalSearchParams<{ circleId: string }>();
  return (
    <CircleIdContext.Provider value={circleId}>
      <Stack screenOptions={{ headerShown: false }} />
    </CircleIdContext.Provider>
  );
}
