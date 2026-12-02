// Caree mode home: "Your day". Her tasks with who added them and a big Done button; works offline.
// The check-in card (N-009) and "Call someone" come later; Talk to Nell / I need help are placeholders
// until the Nell service (Phase 2) and the help escalation (Phase 1).
import { caree } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button, Card, Heading, Pill, TaskRow } from "@nell/ui/native";
import { ActivityIndicator, Alert, View } from "react-native";
import { CheckInCard } from "../../src/components/CheckInCard";
import { Screen } from "../../src/components/Screen";
import { useCheckIn } from "../../src/lib/check-in";
import { sourceLabel, timeLabel } from "../../src/lib/task-labels";
import { useCareeHome, useYourDay } from "../../src/lib/your-day";

export default function YourDay() {
  const home = useCareeHome();

  const timezone = home?.timezone ?? "Europe/London";
  const { tasks, pending, stale, tick } = useYourDay(home?.circleId, timezone);
  const checkIn = useCheckIn(home?.circleId, timezone);

  const soon = () => Alert.alert(caree.home.comingSoon);
  const footer = (
    <View
      style={{
        flexDirection: "row",
        gap: 12,
        padding: 16,
        paddingBottom: 24,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.ground,
      }}
    >
      <Button label={caree.home.talkToNell} onPress={soon} style={{ flex: 1 }} block />
      <Button
        label={caree.home.needHelp}
        variant="alert"
        onPress={soon}
        style={{ flex: 1 }}
        block
      />
    </View>
  );

  if (home === undefined || (home && tasks === undefined && !stale)) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.ground,
        }}
      >
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  const list = tasks ?? [];
  const allDone = list.length > 0 && list.every((t) => t.done || !t.askToTick);

  return (
    <Screen mode="caree" footer={footer}>
      {home ? <Body color="muted">{caree.home.greeting(home.careeName)}</Body> : null}
      <Heading level="title">{caree.home.title}</Heading>

      {home && checkIn.answered !== undefined ? (
        <CheckInCard
          answered={checkIn.answered}
          waiting={checkIn.waiting}
          carerLabel={home.carerLabel}
          careeName={home.careeName}
          onSubmit={checkIn.submit}
        />
      ) : null}

      {pending > 0 ? <Pill label={caree.home.savedOffline} tone="info" /> : null}
      {stale && pending === 0 ? <Pill label={caree.home.couldNotLoad} tone="neutral" /> : null}

      {list.length === 0 ? (
        <Card>
          <Body>{caree.home.nothingYet}</Body>
        </Card>
      ) : (
        list.map((t) => {
          const { label, tone } = sourceLabel(t);
          return (
            <TaskRow
              key={t.taskId}
              title={t.title}
              time={timeLabel(t.dueAt, timezone)}
              sourceLabel={label}
              sourceTone={tone}
              done={t.done}
              canTick={t.askToTick}
              onDone={() => tick(t.taskId, true)}
              doneLabel={caree.home.done}
              doneStatusLabel={caree.task.ticked}
            />
          );
        })
      )}
      {allDone ? <Body color="primary">{caree.home.allDone}</Body> : null}
    </Screen>
  );
}
