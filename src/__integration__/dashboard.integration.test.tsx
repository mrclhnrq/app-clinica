// Integração do Dashboard (indicadores, gráfico, ranking) e do Assistente de IA.
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import Dashboard from "@/app/(autenticado)/dashboard";
import { mockApi, type Rota } from "@/test-utils/mockApi";
import { removerStorage, renderTela, sessaoLogada } from "@/test-utils/telas";

const pad = (n: number) => String(n).padStart(2, "0");
const agora = new Date();
const hojeIso = `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}`;
const anoPassado = `${agora.getFullYear() - 1}-06-15`;

const base = { clienteId: 1, usuarioId: 7, observacao: null, dataRetorno: null, retorno: false, dataCriacao: `${hojeIso}T08:00:00` };
const ordens = [
  { ...base, id: 1, status: "CONCLUIDA", valorFinal: 1200, dt_hora: `${hojeIso}T09:00:00`,
    itens: [{ servicoProdutoId: 5, quantidade: 2, desconto: 0, nomeServicoProduto: "Limpeza de pele", valorUnitario: 150 }] },
  { ...base, id: 2, status: "CONCLUIDA", valorFinal: 243, dt_hora: `${hojeIso}T11:00:00`,
    itens: [
      { comboId: 3, quantidade: 1, desconto: 0, nomeCombo: "Combo Verão", valorUnitario: 243 },
      { servicoProdutoId: 5, quantidade: 1, desconto: 0, nomeServicoProduto: "limpeza de pele ", valorUnitario: 150 },
      { produtoId: 9, quantidade: 1, desconto: 0, nomeServicoProduto: "Protetor solar", ehProduto: true, valorUnitario: 120 },
    ] },
  { ...base, id: 3, status: "CANCELADA", valorFinal: 100, dt_hora: `${hojeIso}T12:00:00`, itens: [] },
  { ...base, id: 4, status: "PENDENTE", valorFinal: 80, dt_hora: `${hojeIso}T15:00:00`, itens: [] },
  { ...base, id: 5, status: "CONCLUIDA", valorFinal: 500, dt_hora: "", dataCriacao: `${anoPassado}T10:00:00`, itens: [] },
];

const clientes: Rota = { method: "GET", url: "/cliente", data: [{ id: 1, nomeCompleto: "Maria" }, { id: 2, nomeCompleto: "Joana" }] };
const cadastros: Rota[] = [clientes, { method: "GET", url: "/servico-produto", data: [] }, { method: "GET", url: "/combo", data: [] }];
const listaOrdens = (lista: unknown[]): Rota => ({ method: "GET", url: "/ordens-servico", data: { content: lista, totalPages: 1 } });

const sugestoes = [
  { id: "1", titulo: "Divulgue o Combo Verão", tipo: "VENDAS", descricao: "O combo saiu bem hoje.", acao: "Poste no Instagram", prioridade: "ALTA" },
  { id: "2", titulo: "Revise a agenda", tipo: "GESTAO", descricao: "Há horários vagos.", acao: "Abra encaixes", prioridade: "MEDIA" },
  { id: "3", titulo: "Chame clientes antigas", tipo: "FIDELIZACAO", descricao: "Retornos pendentes.", acao: "Envie lembretes", prioridade: "BAIXA" },
  { id: "4", titulo: "Ticket médio alto", tipo: "DESEMPENHO", descricao: "Bom resultado.", acao: "Mantenha", prioridade: "BAIXA" },
];

let mock: ReturnType<typeof mockApi> | undefined;
beforeEach(() => sessaoLogada());
afterEach(() => {
  mock?.restaurar();
  removerStorage();
});

describe("Dashboard", () => {
  test("indicadores do mês ignoram canceladas e consideram só concluídas no faturamento", async () => {
    mock = mockApi(cadastros, [listaOrdens(ordens)]);
    await renderTela(<Dashboard />);
    expect(await screen.findByText(/R\$\s1\.443,00/)).toBeOnTheScreen(); // faturamento
    expect(screen.getByText(/R\$\s721,50/)).toBeOnTheScreen(); // ticket médio
    expect(screen.getByText("3")).toBeOnTheScreen(); // ordens (sem a cancelada)
    expect(screen.getByText("Distribuição por semana do mês")).toBeOnTheScreen();
    expect(screen.getByText("R$1,4 mil")).toBeOnTheScreen();

    // ranking soma o mesmo serviço escrito de formas diferentes e ignora produtos
    expect(screen.getByText("3 vendas no período")).toBeOnTheScreen();
    expect(screen.getByText("Combo Verão")).toBeOnTheScreen();
    expect(screen.getByText("1 venda no período")).toBeOnTheScreen();
    expect(screen.queryByText("Protetor solar")).not.toBeOnTheScreen();
    await waitFor(() => expect(screen.getAllByText("2").length).toBeGreaterThanOrEqual(2)); // clientes + 2º lugar do ranking
  });

  test("troca de período muda o gráfico", async () => {
    mock = mockApi(cadastros, [listaOrdens(ordens)]);
    await renderTela(<Dashboard />);
    await screen.findByText(/R\$\s1\.443,00/);
    await fireEvent.press(screen.getByText("Hoje"));
    expect(screen.getByText("Distribuição por dia")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Semana"));
    expect(screen.getByText("Distribuição por dia da semana")).toBeOnTheScreen();
    expect(screen.getByText("Dom")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Ano"));
    expect(screen.getByText("Distribuição por mês")).toBeOnTheScreen();
    expect(screen.getByText("Jan")).toBeOnTheScreen();
  });

  test("sem atendimentos concluídos mostra os avisos", async () => {
    mock = mockApi(cadastros, [listaOrdens([ordens[3]])]);
    await renderTela(<Dashboard />);
    expect(await screen.findByText("Nenhum atendimento concluído neste período.")).toBeOnTheScreen();
    expect(screen.getByText("Nenhum serviço vendido neste período.")).toBeOnTheScreen();
    expect(screen.getAllByText(/R\$\s0,00/)).toHaveLength(2);
  });

  test("erro ao carregar permite tentar de novo e atualizar", async () => {
    let tentativas = 0;
    mock = mockApi(cadastros, [{ method: "GET", url: "/ordens-servico",
      reply: () => (++tentativas === 1 ? { status: 503 } : { data: { content: ordens, totalPages: 1 } }) }]);
    await renderTela(<Dashboard />);
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Tentar novamente"));
    expect(await screen.findByText(/R\$\s1\.443,00/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Atualizar dashboard"));
    await waitFor(() => expect(tentativas).toBe(3));
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(router.back).toHaveBeenCalled();
  });
});

describe("Assistente de IA no Dashboard", () => {
  test("abre o painel com o resumo e mostra as recomendações da IA", async () => {
    mock = mockApi([...cadastros, { method: "POST", url: "/assistente-ia/sugestoes", data: sugestoes }], [listaOrdens(ordens)]);
    await renderTela(<Dashboard />);
    await screen.findByText(/R\$\s1\.443,00/);
    await fireEvent.press(screen.getByLabelText("Abrir assistente de inteligência artificial"));
    expect(screen.getByText("Assistente IA")).toBeOnTheScreen();
    expect(screen.getByText("Este mês")).toBeOnTheScreen();
    expect(await screen.findByText("Divulgue o Combo Verão")).toBeOnTheScreen();
    expect(screen.getByText("Vendas")).toBeOnTheScreen();
    expect(screen.getByText("Gestão")).toBeOnTheScreen();
    expect(screen.getByText("Fidelização")).toBeOnTheScreen();
    expect(screen.getByText("Desempenho")).toBeOnTheScreen();
    expect(screen.getByText("Alta")).toBeOnTheScreen();
    expect(screen.getByText("Média")).toBeOnTheScreen();
    expect(screen.getAllByText("Baixa")).toHaveLength(2);
    expect(screen.getByText("Poste no Instagram")).toBeOnTheScreen();
    expect(screen.getByText("3 atendimento(s)")).toBeOnTheScreen();

    const pedido = mock.chamadas.find((c) => c.url === "/assistente-ia/sugestoes");
    expect(pedido?.data).toEqual({ periodo: "mes" });
  });
});
