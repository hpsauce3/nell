// Carer mode for one circle: Today and Her day tabs (Follow-ups and Circle arrive in Phase 1).
// "pair" and "add-task" are screens reached from buttons, not tabs.
import { carer } from "@nell/copy";
import { colors, nativeFonts } from "@nell/ui";
import { Tabs } from "expo-router";

export default function CircleTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.ground, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: nativeFonts.bodySemiBold, fontSize: 15 },
        tabBarIconStyle: { display: "none" },
        tabBarItemStyle: { justifyContent: "center", minHeight: 44 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: carer.tabs.today }} />
      <Tabs.Screen name="her-day" options={{ title: carer.tabs.herDay }} />
      <Tabs.Screen name="pair" options={{ href: null }} />
      <Tabs.Screen name="add-task" options={{ href: null }} />
    </Tabs>
  );
}
