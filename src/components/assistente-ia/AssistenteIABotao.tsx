
import { colors } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet } from "react-native";

type Props = {
  onPress: () => void;
};

export function AssistenteIABotao({ onPress }: Props) {
  return (
    <Pressable
      style={styles.botao}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Abrir assistente de inteligência artificial"
    >
      <Ionicons name="sparkles" size={28} color={colors.white} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  botao: {
    position: "absolute",
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    elevation: 7,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
});
