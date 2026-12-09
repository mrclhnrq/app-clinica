// Testes unitários do painel do Assistente de IA, do card de sugestão e do serviço que chama a IA.
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { PainelAssistenteIA, type DadosDashboardIA } from "@/components/assistente-ia/PainelAssistenteIA";
import { SugestaoCard, type SugestaoIA } from "@/components/assistente-ia/SugestaoCard";
import { AssistenteIABotao } from "@/components/assistente-ia/AssistenteIABotao";
import { gerarSugestoesIA } from "@/services/assistenteIA";
import { mockApi } from "@/test-utils/mockApi";
import { renderComProvedores } from "@/test-utils/render";

const dados = (periodo: string, servicos: DadosDashboardIA["servicos"] = []): DadosDashboardIA => ({
  periodo, faturamento: 1500, ticketMedio: 300, totalAtendimentos: 5, totalClientes: 12, servicos,
});

const servicos = Array.from({ length: 7 }, (_, i) => ({ nome: `Serviço ${i + 1}`, quantidade: i + 1, faturamento: 100 * (i + 1) }));

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => mock?.restaurar());

describe("PainelAssistenteIA", () => {
  test.each([
    ["hoje", "Hoje"], ["semana", "Esta semana"], ["ano", "Este ano"], ["trimestre", "trimestre"],
  ])("período %s aparece como %s", async (periodo, rotulo) => {
    mock = mockApi([{ method: "POST", url: "/assistente-ia/sugestoes", data: [] }]);
    await renderComProvedores(<PainelAssistenteIA visible onClose={jest.fn()} dadosDashboard={dados(periodo)} />);
    expect(screen.getByText(rotulo)).toBeOnTheScreen();
    expect(await screen.findByText("Nenhuma recomendação foi gerada para este período.")).toBeOnTheScreen();
    expect(screen.getByText("Nenhum serviço encontrado neste período.")).toBeOnTheScreen();
  });

  test("mostra só os 5 serviços principais e o resumo do período", async () => {
    mock = mockApi([{ method: "POST", url: "/assistente-ia/sugestoes", data: [] }]);
    await renderComProvedores(<PainelAssistenteIA visible onClose={jest.fn()} dadosDashboard={dados("mes", servicos)} />);
    expect(screen.getByText("Serviço 5")).toBeOnTheScreen();
    expect(screen.queryByText("Serviço 6")).not.toBeOnTheScreen();
    expect(screen.getByText("12")).toBeOnTheScreen();
    expect(screen.getByText(/R\$\s1\.500,00/)).toBeOnTheScreen();
    await screen.findByText("Nenhuma recomendação foi gerada para este período.");
  });

  test("erro da IA mostra o motivo e tenta de novo", async () => {
    let tentativas = 0;
    mock = mockApi([{ method: "POST", url: "/assistente-ia/sugestoes", reply: () => (++tentativas === 1
      ? { status: 400, data: { message: "Sem dados suficientes" } }
      : { data: [{ id: "x", titulo: "Faça uma promoção", tipo: "VENDAS", descricao: "d", acao: "a", prioridade: "ALTA" }] }) }]);
    await renderComProvedores(<PainelAssistenteIA visible onClose={jest.fn()} dadosDashboard={dados("mes")} />);
    expect(await screen.findByText("Não foi possível gerar as recomendações.")).toBeOnTheScreen();
    expect(screen.getByText("Sem dados suficientes")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Tentar novamente"));
    expect(await screen.findByText("Faça uma promoção")).toBeOnTheScreen();
  });

  test("fechado não chama a IA; ao abrir chama e ao fechar limpa", async () => {
    mock = mockApi([{ method: "POST", url: "/assistente-ia/sugestoes", data: [] }]);
    const fechar = jest.fn();
    const tela = await renderComProvedores(<PainelAssistenteIA visible={false} onClose={fechar} dadosDashboard={dados("mes")} />);
    expect(mock.chamadas).toHaveLength(0);
    await tela.rerender(<PainelAssistenteIA visible onClose={fechar} dadosDashboard={dados("mes")} />);
    await waitFor(() => expect(mock!.chamadas).toHaveLength(1));
    await tela.rerender(<PainelAssistenteIA visible={false} onClose={fechar} dadosDashboard={dados("mes")} />);
    expect(screen.queryByText("Assistente IA")).not.toBeOnTheScreen();
  });
});

describe("SugestaoCard", () => {
  test("tipo e prioridade desconhecidos usam os rótulos padrão", async () => {
    const sugestao = { id: "1", titulo: "Ideia", tipo: "OUTRO", descricao: "Descrição", acao: "Ação", prioridade: "URGENTE" } as unknown as SugestaoIA;
    await renderComProvedores(<SugestaoCard sugestao={sugestao} />);
    expect(screen.getByText("Sugestão")).toBeOnTheScreen();
    expect(screen.getByText("URGENTE")).toBeOnTheScreen();
    expect(screen.getByText("Ação")).toBeOnTheScreen();
  });
});

describe("AssistenteIABotao", () => {
  test("abre o assistente ao tocar", async () => {
    const abrir = jest.fn();
    await renderComProvedores(<AssistenteIABotao onPress={abrir} />);
    await fireEvent.press(screen.getByLabelText("Abrir assistente de inteligência artificial"));
    expect(abrir).toHaveBeenCalled();
  });
});

describe("serviço gerarSugestoesIA", () => {
  test("envia o período e devolve as sugestões", async () => {
    mock = mockApi([{ method: "POST", url: "/assistente-ia/sugestoes", data: [{ id: "1" }] }]);
    await expect(gerarSugestoesIA("semana")).resolves.toEqual([{ id: "1" }]);
    expect(mock.chamadas[0].data).toEqual({ periodo: "semana" });
  });

  test("erro vira mensagem amigável", async () => {
    mock = mockApi([{ method: "POST", url: "/assistente-ia/sugestoes", status: 500 }]);
    await expect(gerarSugestoesIA("mes")).rejects.toThrow("Erro no servidor. Tente novamente em instantes.");
  });
});
