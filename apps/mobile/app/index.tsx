// Placeholder caree home. Real "Your day" lands in N-007.
import { caree } from "@nell/copy";
import { colors, sizes } from "@nell/ui";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";

export default function YourDay() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{caree.home.title}</Text>
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.ground,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: {
    fontFamily: "BricolageGrotesque_700Bold",
    fontSize: sizes.caree.heading,
    color: colors.ink,
  },
});
