// Dev-only component preview (N-004): carer sizes, then the same components in caree sizes.
import { caree, carer } from "@nell/copy";
import { notFound } from "next/navigation";
import { Button, Card, Pill, TaskRow } from "@/components/ui";

function Section({ mode }: { mode: "carer" | "caree" }) {
  const doneLabel = mode === "caree" ? caree.home.done : carer.task.markDone;
  const ticked = mode === "caree" ? caree.task.ticked : carer.task.done;
  return (
    <section className={`nell-${mode}`} style={{ display: "grid", gap: 16, maxWidth: 560 }}>
      <h2>{mode === "caree" ? "Caree sizes" : "Carer sizes"}</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Button label={caree.home.talkToNell} />
        <Button label={caree.home.needHelp} variant="alert" />
        <Button label={caree.home.callSomeone} variant="secondary" />
        <Button label={carer.status.claimCall} variant="quiet" />
        <Button label={doneLabel} disabled />
      </div>
      <Card tone="alert">
        <strong style={{ color: "var(--nell-alert-text)" }}>{carer.status.notYet("Mum")}</strong>
        <div>
          <Button label={carer.status.claimCall} variant="alert" />
        </div>
      </Card>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Pill label={caree.taskSource.routine} />
        <Pill label={caree.taskSource.calendar} tone="info" />
        <Pill label={caree.taskSource.carer("Sarah")} tone="primary" />
        <Pill label={caree.taskSource.agency("Brightside")} tone="agency" />
      </div>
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
    </section>
  );
}

export default function UiPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main style={{ display: "grid", gap: 48 }}>
      <h1>UI preview</h1>
      <Section mode="carer" />
      <Section mode="caree" />
    </main>
  );
}
