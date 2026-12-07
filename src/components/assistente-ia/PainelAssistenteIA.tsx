
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { BottomSheet } from "@/components/BottomSheet";
import { colors, spacing } from "@/constants/theme";
import { api, getErrorMessage } from "@/services/api";
import { SugestaoCard, type SugestaoIA } from "./SugestaoCard";

export type DadosDashboardIA = {
  periodo: string;
  faturamento: number;
  ticketMedio: number;
  totalAtendimentos: number;
  totalClientes: number;
  servicos: {
    nome: string;
    quantidade: number;
    faturamento: number;
  }[];
};

type Props = {
  visible: boolean;
  onClose: () => void;
  dadosDashboard: DadosDashboardIA;
};


function dinheiro(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function nomePeriodo(periodo: string) {
  switch (periodo) {
    case "hoje":
      return "Hoje";
    case "semana":
      return "Esta semana";
    case "mes":
      return "Este mês";
    case "ano":
      return "Este ano";
    default:
      return periodo;
  }
}

export function PainelAssistenteIA({
  visible,
  onClose,
  dadosDashboard,
}: Props) {
  const [sugestoes, setSugestoes] = useState<SugestaoIA[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function carregarSugestoes() {
    setCarregando(true);
    setErro(null);

    try {
      const resposta = await api.post<SugestaoIA[]>(
  "/assistente-ia/sugestoes",
  {
    periodo: dadosDashboard.periodo,
  },
  {
    timeout: 60000,
  }
);

setSugestoes(resposta.data);
    } catch (error) {
      setErro(getErrorMessage(error));
      setSugestoes([]);
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    if (visible) {
      carregarSugestoes();
    } else {
      setSugestoes([]);
      setErro(null);
    }
  }, [visible, dadosDashboard.periodo]);

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.container}
      >
        <View style={styles.cabecalho}>
          <View style={styles.tituloLinha}>
            <View style={styles.iconeIA}>
              <Ionicons
                name="sparkles"
                size={22}
                color={colors.white}
              />
            </View>

            <View style={styles.tituloContainer}>
              <Text style={styles.titulo}>
                Assistente IA
              </Text>

              <Text style={styles.subtitulo}>
                Análise inteligente do seu negócio
              </Text>
            </View>
          </View>

          <Pressable onPress={onClose} style={styles.botaoFechar}>
            <Ionicons
              name="close"
              size={24}
              color={colors.text}
            />
          </Pressable>
        </View>

        <View style={styles.introducao}>
          <Text style={styles.introducaoTitulo}>
            Olá! Vamos analisar seus resultados?
          </Text>

          <Text style={styles.introducaoTexto}>
            Confira os indicadores do período e as recomendações
            geradas pela inteligência artificial.
          </Text>
        </View>

        <View style={styles.secao}>
          <View style={styles.secaoCabecalho}>
            <Text style={styles.secaoTitulo}>
              Resumo do período
            </Text>

            <Text style={styles.periodo}>
              {nomePeriodo(dadosDashboard.periodo)}
            </Text>
          </View>

          <View style={styles.indicadores}>
            <View style={styles.indicador}>
              <Text style={styles.indicadorLabel}>
                Faturamento
              </Text>

              <Text style={styles.indicadorValor}>
                {dinheiro(dadosDashboard.faturamento)}
              </Text>
            </View>

            <View style={styles.indicador}>
              <Text style={styles.indicadorLabel}>
                Ticket médio
              </Text>

              <Text style={styles.indicadorValor}>
                {dinheiro(dadosDashboard.ticketMedio)}
              </Text>
            </View>

            <View style={styles.indicador}>
              <Text style={styles.indicadorLabel}>
                Atendimentos
              </Text>

              <Text style={styles.indicadorValor}>
                {dadosDashboard.totalAtendimentos}
              </Text>
            </View>

            <View style={styles.indicador}>
              <Text style={styles.indicadorLabel}>
                Clientes
              </Text>

              <Text style={styles.indicadorValor}>
                {dadosDashboard.totalClientes}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.secao}>
          <Text style={styles.secaoTitulo}>
            Serviços em destaque
          </Text>

          {dadosDashboard.servicos.length === 0 ? (
            <Text style={styles.textoVazio}>
              Nenhum serviço encontrado neste período.
            </Text>
          ) : (
            dadosDashboard.servicos.slice(0, 5).map((servico, index) => (
              <View key={`${servico.nome}-${index}`} style={styles.servico}>
                <View style={styles.servicoPosicao}>
                  <Text style={styles.servicoPosicaoTexto}>
                    {index + 1}
                  </Text>
                </View>

                <View style={styles.servicoInfo}>
                  <Text style={styles.servicoNome}>
                    {servico.nome}
                  </Text>

                  <Text style={styles.servicoQuantidade}>
                    {servico.quantidade} atendimento(s)
                  </Text>
                </View>

                <Text style={styles.servicoValor}>
                  {dinheiro(servico.faturamento)}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={styles.secao}>
          <View style={styles.secaoCabecalho}>
            <Text style={styles.secaoTitulo}>
              Recomendações da IA
            </Text>

            <Pressable
              onPress={carregarSugestoes}
              disabled={carregando}
              style={styles.botaoAtualizar}
            >
              <Ionicons
                name="refresh"
                size={17}
                color={colors.primary}
              />
            </Pressable>
          </View>

          {carregando ? (
            <View style={styles.estado}>
              <ActivityIndicator
                size="large"
                color={colors.primary}
              />

              <Text style={styles.estadoTexto}>
                Analisando os dados do dashboard...
              </Text>
            </View>
          ) : erro ? (
            <View style={styles.erroContainer}>
              <Ionicons
                name="alert-circle-outline"
                size={28}
                color="#DC2626"
              />

              <Text style={styles.erroTexto}>
                Não foi possível gerar as recomendações.
              </Text>

              <Text style={styles.erroDetalhe}>
                {erro}
              </Text>

              <Pressable
                onPress={carregarSugestoes}
                style={styles.botaoTentarNovamente}
              >
                <Text style={styles.botaoTentarNovamenteTexto}>
                  Tentar novamente
                </Text>
              </Pressable>
            </View>
          ) : sugestoes.length === 0 ? (
            <View style={styles.estado}>
              <Ionicons
                name="sparkles-outline"
                size={30}
                color={colors.textSecondary}
              />

              <Text style={styles.estadoTexto}>
                Nenhuma recomendação foi gerada para este período.
              </Text>
            </View>
          ) : (
            sugestoes.map((sugestao) => (
              <SugestaoCard
                key={sugestao.id}
                sugestao={sugestao}
              />
            ))
          )}
        </View>

        <View style={styles.rodape}>
          <Ionicons
            name="information-circle-outline"
            size={16}
            color={colors.textSecondary}
          />

          <Text style={styles.rodapeTexto}>
            As recomendações são geradas por inteligência artificial
            com base nos dados disponíveis do período selecionado.
          </Text>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  cabecalho: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  tituloLinha: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  iconeIA: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.sm,
  },
  tituloContainer: {
    flex: 1,
  },
  titulo: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text,
  },
  subtitulo: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  botaoFechar: {
    padding: 6,
  },
  introducao: {
    backgroundColor: colors.primary + "10",
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  introducaoTitulo: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 6,
  },
  introducaoTexto: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  secao: {
    marginBottom: spacing.lg,
  },
  secaoCabecalho: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  secaoTitulo: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  periodo: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: "600",
  },
  indicadores: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  indicador: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: spacing.md,
  },
  indicadorLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 6,
  },
  indicadorValor: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  servico: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  servicoPosicao: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary + "15",
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.sm,
  },
  servicoPosicaoTexto: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary,
  },
  servicoInfo: {
    flex: 1,
  },
  servicoNome: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.text,
  },
  servicoQuantidade: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 3,
  },
  servicoValor: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
  },
  textoVazio: {
    fontSize: 13,
    color: colors.textSecondary,
    paddingVertical: spacing.sm,
  },
  botaoAtualizar: {
    padding: 6,
  },
  estado: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  estadoTexto: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
  },
  erroContainer: {
    alignItems: "center",
    padding: spacing.md,
    gap: spacing.sm,
  },
  erroTexto: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
  },
  erroDetalhe: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: "center",
  },
  botaoTentarNovamente: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 10,
    marginTop: spacing.sm,
  },
  botaoTentarNovamenteTexto: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },
  rodape: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginTop: spacing.sm,
  },
  rodapeTexto: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    color: colors.textSecondary,
  },
});
