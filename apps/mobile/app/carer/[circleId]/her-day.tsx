// Carer "Her day": the caree's list for today with what's done, updating live, and "+ Add to Mum's day".
import { getDayTasks, watchCircleDay, type DayTask } from "@nell/api";
import { carer } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button, Card, Heading, TaskRow } from "@nell/ui/native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Screen } from "../../../src/components/Screen";
import { sourceLabel, timeLabel } from "../../../src/lib/task-labels";
import { useMyCircle } from "../../../src/lib/circle";
import { supabase } from "../../../src/lib/supabase";

export default function HerDay() {
  const { circleId } = useLocalSearchParams<{ circleId: string }>();
  const circle = useMyCircle(circleId);
  const [tasks, setTasks] = useState<DayTask[]>();

  const load = useCallback(() => {
    getDayTasks(supabase, circleId)
      .then(setTasks)
      .catch(() => setTasks((t) => t ?? []));
  }, [circleId]);

  // Refresh when the tab is shown (e.g. after adding a task) and whenever the day changes anywhere.
  useFocusEffect(load);
  useEffect(() => watchCircleDay(supabase, circleId, load), [circleId, load]);

  const label = circle?.careeLabel ?? "";

  return (
    <Screen mode="carer">
      <Body size="small" color="muted">
        {carer.tabs.herDay}
      </Body>
      <Heading level="title">{label ? carer.herDay.title(label) : " "}</Heading>
      {label ? (
        <Button
          label={carer.herDay.add(label)}
          block
          onPress={() => router.push(`/carer/${circleId}/add-task`)}
        />
      ) : null}

      {tasks === undefined ? (
        <View style={{ padding: 24, alignItems: "center" }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : tasks.length === 0 ? (
        <Card>
          <Body>{carer.herDay.empty(label)}</Body>
        </Card>
      ) : (
        tasks.map((t) => {
          const { label: source, tone } = sourceLabel(t);
          return (
            <TaskRow
              key={t.taskId}
              title={t.title}
              time={timeLabel(t.dueAt)}
              sourceLabel={source}
              sourceTone={tone}
              done={t.done}
              doneLabel={carer.task.markDone}
              doneStatusLabel={carer.herDay.doneStatus}
            />
          );
        })
      )}
    </Screen>
  );
}
