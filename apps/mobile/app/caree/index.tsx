// Caree mode home: "Your day". Greeting only for now; tasks, Done and the bottom bar arrive in N-007.
import { getCareeHome, type CareeHome } from "@nell/api";
import { caree } from "@nell/copy";
import { colors } from "@nell/ui";
import { Body, Card, Heading } from "@nell/ui/native";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Screen } from "../../src/components/Screen";
import { supabase } from "../../src/lib/supabase";

export default function YourDay() {
  const [home, setHome] = useState<CareeHome | null>();

  useEffect(() => {
    getCareeHome(supabase)
      .then(setHome)
      .catch(() => setHome(null));
  }, []);

  if (home === undefined) {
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

  return (
    <Screen mode="caree">
      {home ? <Body color="muted">{caree.home.greeting(home.careeName)}</Body> : null}
      <Heading level="title">{caree.home.title}</Heading>
      <Card>
        <Body>{caree.home.nothingYet}</Body>
      </Card>
    </Screen>
  );
}
