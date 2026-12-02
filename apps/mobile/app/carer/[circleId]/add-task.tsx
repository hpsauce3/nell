// The one add-task form (HANDOFF §3). Opened from Her day → "+ Add" now; a raised item or a follow-up
// will open it pre-filled by passing ?title=… (Phase 1/2). Shows exactly what Nell will say.
import { addTask, midSentence, WEEKDAYS, type Repeat, type Weekday } from "@nell/api";
import { caree, carer } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Button, Card, Heading, TextField } from "@nell/ui/native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Switch, View } from "react-native";
import { Screen } from "../../../src/components/Screen";
import { useCircleId, useMyCircle } from "../../../src/lib/circle";
import { supabase } from "../../../src/lib/supabase";

type When = "today" | "tomorrow" | "anytime";
type RepeatKind = Repeat["kind"];

const weekdayOf = (d: Date): Weekday => WEEKDAYS[(d.getDay() + 6) % 7]!;

function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {options.map((o) => (
        <Button
          key={o.value}
          label={o.label}
          variant={o.value === value ? "primary" : "secondary"}
          onPress={() => onChange(o.value)}
        />
      ))}
    </View>
  );
}

function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 44,
        gap: 12,
      }}
    >
      <Body style={{ flex: 1 }}>{label}</Body>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.borderStrong }}
      />
    </View>
  );
}

export default function AddTask() {
  const params = useLocalSearchParams<{ title?: string }>();
  const circleId = useCircleId();
  const circle = useMyCircle(circleId);
  const label = circle?.careeLabel ?? "";
  const name = circle?.careeName || label;

  const [title, setTitle] = useState(params.title ?? "");
  // Default to the next whole hour; late at night that's tomorrow, not a time already past today.
  const [time, setTime] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return d;
  });
  const [when, setWhen] = useState<When>(() =>
    time.getDate() === new Date().getDate() ? "today" : "tomorrow",
  );
  const [repeatKind, setRepeatKind] = useState<RepeatKind>("once");
  const [days, setDays] = useState<Weekday[]>([]);
  const [askToTick, setAskToTick] = useState(true);
  const [notifyIfMissed, setNotifyIfMissed] = useState(true);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  // The first time the task happens, combining the chosen day and time.
  const dueAt = useMemo(() => {
    if (when === "anytime") return null;
    const d = new Date(time);
    const base = new Date();
    if (when === "tomorrow") base.setDate(base.getDate() + 1);
    d.setFullYear(base.getFullYear(), base.getMonth(), base.getDate());
    return d;
  }, [when, time]);

  const spoken = caree.reminder(name, midSentence(title));

  function chooseRepeat(kind: RepeatKind) {
    setRepeatKind(kind);
    if (kind === "weekly" && days.length === 0) setDays([weekdayOf(dueAt ?? new Date())]);
  }

  function toggleDay(d: Weekday) {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  }

  async function save() {
    if (!title.trim()) {
      setError(carer.addTask.missingTitle);
      return;
    }
    setError(undefined);
    setSaving(true);
    const repeat: Repeat =
      repeatKind === "weekly"
        ? { kind: "weekly", days }
        : repeatKind === "daily"
          ? { kind: "daily" }
          : { kind: "once" };
    try {
      await addTask(supabase, {
        circleId,
        title: title.trim(),
        dueAt: dueAt ? dueAt.toISOString() : null,
        repeat,
        askToTick,
        notifyIfMissed: askToTick && notifyIfMissed,
        spokenReminder: spoken,
      });
      router.back();
    } catch {
      setError(carer.addTask.failed);
      setSaving(false);
    }
  }

  return (
    <Screen mode="carer">
      <Heading level="title">{label ? carer.addTask.title(label) : " "}</Heading>

      <TextField
        label={carer.addTask.what}
        hint={carer.addTask.whatHint}
        value={title}
        onChangeText={setTitle}
        autoCapitalize="sentences"
        maxLength={120}
        error={error === carer.addTask.missingTitle ? error : undefined}
      />

      <Body weight="semibold">{carer.addTask.when}</Body>
      <Chips<When>
        value={when}
        onChange={setWhen}
        options={[
          { value: "today", label: carer.addTask.today },
          { value: "tomorrow", label: carer.addTask.tomorrow },
          { value: "anytime", label: carer.addTask.anytime },
        ]}
      />
      {when !== "anytime" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Body>{carer.addTask.time}</Body>
          <DateTimePicker
            value={time}
            mode="time"
            display="compact"
            minuteInterval={5}
            onChange={(_e, d) => d && setTime(d)}
          />
        </View>
      ) : null}

      <Body weight="semibold">{carer.addTask.repeat}</Body>
      <Chips<RepeatKind>
        value={repeatKind}
        onChange={chooseRepeat}
        options={[
          { value: "once", label: carer.addTask.once },
          { value: "daily", label: carer.addTask.daily },
          { value: "weekly", label: carer.addTask.weekly },
        ]}
      />
      {repeatKind === "weekly" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {WEEKDAYS.map((d) => (
            <Button
              key={d}
              label={carer.addTask.weekdays[d]}
              variant={days.includes(d) ? "primary" : "secondary"}
              onPress={() => toggleDay(d)}
            />
          ))}
        </View>
      ) : null}

      <Toggle label={carer.addTask.askToTick(label)} value={askToTick} onChange={setAskToTick} />
      {askToTick ? (
        <Toggle
          label={carer.addTask.notifyIfMissed}
          value={notifyIfMissed}
          onChange={setNotifyIfMissed}
        />
      ) : null}

      <Card tone="info">
        <Body size="small" color="info">
          {carer.addTask.preview}
        </Body>
        <Body weight="semibold">{title.trim() ? `“${spoken}”` : "…"}</Body>
      </Card>

      {error && error !== carer.addTask.missingTitle ? (
        <Body color="alertText">{error}</Body>
      ) : null}
      <Button
        label={saving ? carer.addTask.saving : carer.addTask.save}
        onPress={save}
        disabled={saving}
        block
      />
    </Screen>
  );
}
