// Dev-only component preview (N-004). Shows every shared component in caree and carer sizes.
// Open from the dev link on the home screen, or exp://<host>:8081/--/dev/ui
import { caree, carer } from "@nell/copy";
import type { Mode } from "@nell/ui";
import { colors } from "@nell/ui";
import { Body, Button, Card, Heading, ModeProvider, Pill, TaskRow } from "@nell/ui/native";
import { Redirect } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function UiPreview() {
  const [mode, setMode] = useState<Mode>("caree");
  const [binsDone, setBinsDone] = useState(false);
  if (!__DEV__) return <Redirect href="/" />;

  const doneLabel = mode === "caree" ? caree.home.done : carer.task.markDone;
  const ticked = mode === "caree" ? caree.task.ticked : carer.task.done;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ground }}>
      <ModeProvider mode="carer">
        <View style={{ flexDirection: "row", gap: 8, padding: 16 }}>
          <Button
            label="Caree"
            variant={mode === "caree" ? "primary" : "secondary"}
            onPress={() => setMode("caree")}
          />
          <Button
            label="Carer"
            variant={mode === "carer" ? "primary" : "secondary"}
            onPress={() => setMode("carer")}
          />
        </View>
      </ModeProvider>

      <ModeProvider mode={mode}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
          <Heading level="title">{caree.home.title}</Heading>
          <Body color="muted">
            {mode === "caree"
              ? "Caree mode: 22px body, 64px targets"
              : "Carer mode: 16px body, 44px targets"}
          </Body>

          <Heading>Buttons</Heading>
          <Button label={caree.home.talkToNell} block />
          <Button label={caree.home.needHelp} variant="alert" block />
          <Button label={caree.home.callSomeone} variant="secondary" />
          <Button label={carer.status.claimCall} variant="quiet" />
          <Button label={doneLabel} disabled />

          <Heading>Cards</Heading>
          <Card>
            <Body weight="semibold">{caree.checkIn.question}</Body>
            <Button label={caree.checkIn.good} variant="secondary" block />
            <Button label={caree.checkIn.okay} variant="secondary" block />
            <Button label={caree.checkIn.low} variant="secondary" block />
          </Card>
          <Card tone="alert">
            <Body weight="semibold" color="alertText">
              {carer.status.notYet("Mum")}
            </Body>
            <Button label={carer.status.claimCall} variant="alert" />
          </Card>
          <Card tone="info">
            <Body weight="semibold" color="info">
              Mum mentioned her knee hurts
            </Body>
            <Body size="small" color="muted">
              {caree.checkIn.saidHello("Sarah")}
            </Body>
          </Card>

          <Heading>Pills</Heading>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Pill label={caree.taskSource.routine} />
            <Pill label={caree.taskSource.calendar} tone="info" />
            <Pill label={caree.taskSource.carer("Sarah")} tone="primary" />
            <Pill label={caree.taskSource.agency("Brightside")} tone="agency" />
            <Pill label={caree.checkIn.saidHello("Sarah")} tone="primary" />
            <Pill label={carer.status.notYet("Mum")} tone="alert" />
          </View>

          <Heading>Task rows</Heading>
          <TaskRow
            time="9:00am"
            title="Take your morning tablets"
            sourceLabel={caree.taskSource.routine}
            done
            doneLabel={doneLabel}
            doneStatusLabel={ticked}
          />
          <TaskRow
            time="6:00pm"
            title="Put the bins out"
            sourceLabel={caree.taskSource.carer("Sarah")}
            sourceTone="primary"
            canTick
            done={binsDone}
            onDone={() => setBinsDone(true)}
            doneLabel={doneLabel}
            doneStatusLabel={ticked}
          />
          <TaskRow
            time="2:30pm"
            title="Dr Patel, the surgery"
            sourceLabel={caree.taskSource.calendar}
            sourceTone="info"
            doneLabel={doneLabel}
            doneStatusLabel={ticked}
          />
          <TaskRow
            time="11:00am"
            title="Care visit with Jo"
            sourceLabel={caree.taskSource.agency("Brightside")}
            sourceTone="agency"
            doneLabel={doneLabel}
            doneStatusLabel={ticked}
          />
        </ScrollView>
      </ModeProvider>
    </SafeAreaView>
  );
}
