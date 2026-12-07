
import { api, getErrorMessage } from "@/services/api";

export type SugestaoIA = {
  id: string;
  titulo: string;
  tipo: "VENDAS" | "GESTAO" | "FIDELIZACAO" | "DESEMPENHO";
  descricao: string;
  acao: string;
  prioridade: "ALTA" | "MEDIA" | "BAIXA";
};

export async function gerarSugestoesIA(periodo: string) {
  try {
    const resposta = await api.post<SugestaoIA[]>(
      "/assistente-ia/sugestoes",
      { periodo },
      { timeout: 60000 }
    );

    return resposta.data;

  } catch (error) {
    throw new Error(
      getErrorMessage(error)
    );
  }
}
