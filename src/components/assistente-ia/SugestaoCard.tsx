
import { colors, spacing } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

export type SugestaoIA = {
  id: string;
  titulo: string;
  tipo: "VENDAS" | "GESTAO" | "FIDELIZACAO" | "DESEMPENHO";
  descricao: string;
  acao: string;
  prioridade: "ALTA" | "MEDIA" | "BAIXA";
};

type Props = {
  sugestao: SugestaoIA;
};

function obterIcone(tipo: SugestaoIA["tipo"]): keyof typeof Ionicons.glyphMap {
  switch (tipo) {
    case "VENDAS":
      return "trending-up";
    case "GESTAO":
      return "settings-outline";
    case "FIDELIZACAO":
      return "people-outline";
    case "DESEMPENHO":
      return "stats-chart-outline";
    default:
      return "sparkles";
  }
}

function obterNomeTipo(tipo: SugestaoIA["tipo"]) {
  switch (tipo) {
    case "VENDAS":
      return "Vendas";
    case "GESTAO":
      return "Gestão";
    case "FIDELIZACAO":
      return "Fidelização";
    case "DESEMPENHO":
      return "Desempenho";
    default:
      return "Sugestão";
  }
}

function obterNomePrioridade(prioridade: SugestaoIA["prioridade"]) {
  switch (prioridade) {
    case "ALTA":
      return "Alta";
    case "MEDIA":
      return "Média";
    case "BAIXA":
      return "Baixa";
    default:
      return prioridade;
  }
}

function obterCorPrioridade(prioridade: SugestaoIA["prioridade"]) {
  switch (prioridade) {
    case "ALTA":
      return "#DC2626";
    case "MEDIA":
      return "#D97706";
    case "BAIXA":
      return "#16A34A";
    default:
      return colors.textSecondary;
  }
}

export function SugestaoCard({ sugestao }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.cabecalho}>
        <View style={styles.iconeContainer}>
          <Ionicons
            name={obterIcone(sugestao.tipo)}
            size={20}
            color={colors.primary}
          />
        </View>

        <View style={styles.tituloContainer}>
          <Text style={styles.tipo}>
            {obterNomeTipo(sugestao.tipo)}
          </Text>

          <Text style={styles.titulo}>
            {sugestao.titulo}
          </Text>
        </View>

        <View
          style={[
            styles.prioridade,
            { backgroundColor: obterCorPrioridade(sugestao.prioridade) + "18" },
          ]}
        >
          <Text
            style={[
              styles.prioridadeTexto,
              { color: obterCorPrioridade(sugestao.prioridade) },
            ]}
          >
            {obterNomePrioridade(sugestao.prioridade)}
          </Text>
        </View>
      </View>

      <Text style={styles.descricao}>
        {sugestao.descricao}
      </Text>

      <View style={styles.acaoContainer}>
        <Ionicons
          name="arrow-forward-circle-outline"
          size={18}
          color={colors.primary}
        />

        <Text style={styles.acao}>
          {sugestao.acao}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cabecalho: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.sm,
  },
  iconeContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primary + "15",
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.sm,
  },
  tituloContainer: {
    flex: 1,
  },
  tipo: {
    fontSize: 11,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  titulo: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  prioridade: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
  },
  prioridadeTexto: {
    fontSize: 11,
    fontWeight: "700",
  },
  descricao: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  acaoContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  acao: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: colors.primary,
    fontWeight: "600",
  },
});
