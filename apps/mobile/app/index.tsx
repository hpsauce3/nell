// Placeholder caree home. Real "Your day" lands in N-007.
import { caree } from "@nell/copy";
import { colors } from "@nell/ui";
import { Heading, ModeProvider } from "@nell/ui/native";
import { Link } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, View } from "react-native";

export default function YourDay() {
  return (
    <ModeProvider mode="caree">
      <View style={styles.container}>
        <Heading level="title">{caree.home.title}</Heading>
        {__DEV__ ? (
          <Link href="/dev/ui" style={styles.devLink}>
            UI preview (dev only)
          </Link>
        ) : null}
        <StatusBar style="dark" />
      </View>
    </ModeProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.ground,
    alignItems: "center",
    justifyContent: "center",
    gap: 24,
  },
  devLink: { color: colors.primary, fontSize: 18, padding: 12 },
});
