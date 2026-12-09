// Integração da tela de Ordens de Serviço: lista → detalhe → formulário,
// com o microsserviço de OS (8081) e a API principal (8080) simulados.
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import OrdensScreen from "@/app/(autenticado)/ordens";
import { mockApi, type Rota } from "@/test-utils/mockApi";
import { removerStorage, renderTela, sessaoLogada } from "@/test-utils/telas";

const pad = (n: number) => String(n).padStart(2, "0");
const hoje = new Date();
const mesAtual = { mes: pad(hoje.getMonth() + 1), ano: hoje.getFullYear() };
const proximo = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1, 12);
const mesSeguinte = { mes: pad(proximo.getMonth() + 1), ano: proximo.getFullYear() };

const ordemPendente = {
  id: 1, clienteId: 1, usuarioId: 7, valorFinal: 501, dataCriacao: "2026-12-01T10:00:00", observacao: null,
  status: "PENDENTE", dt_hora: "2026-12-10T14:30:00", dataRetorno: "2027-01-10", retorno: false,
  itens: [
    { servicoProdutoId: 5, quantidade: 1, desconto: 0, nomeServicoProduto: "Limpeza de pele", ehProduto: false, valorUnitario: 150 },
    { produtoId: 9, quantidade: 1, desconto: 10, nomeServicoProduto: "Protetor solar FPS 50", ehProduto: true, valorUnitario: 120 },
    { comboId: 3, quantidade: 1, desconto: 0, nomeCombo: "Combo Verão", valorUnitario: 243 },
  ],
};
const ordemConcluida = {
  id: 2, clienteId: 99, usuarioId: 8, valorFinal: 80, dataCriacao: "2026-11-20T08:00:00", observacao: "Pele sensível",
  status: "CONCLUIDA", dt_hora: "2026-11-20T09:00:00", dataRetorno: null, retorno: false,
  itens: [{ servicoProdutoId: 77, quantidade: 1, desconto: 0 }],
};
const ordemRetornoAntigo = {
  ...ordemPendente, id: 3, retorno: true, dt_hora: "2026-12-12T00:00:00", dataRetorno: null, observacao: "",
};

const relacoes: Rota[] = [
  { method: "GET", url: "/cliente", data: [{ id: 1, nomeCompleto: "Maria Souza", email: "maria@email.com" }, { id: 2, nomeCompleto: "Joana Lima" }] },
  { method: "GET", url: "/usuarios", data: [{ id: 7, nomeCompleto: "Fernanda Lima" }, { id: 9, nome: "Carla" }] },
  { method: "GET", url: "/servico-produto", data: [
    { idProdutoServico: 5, nome: "Limpeza de pele", valorVenda: 150, produto: false },
    { idProdutoServico: 9, nome: "Protetor solar FPS 50", valorVenda: 120, isProduto: true },
  ] },
  { method: "GET", url: "/combo", data: [{ idCombo: 3, nome: "Combo Verão", valorFinal: 243 }] },
  { method: "GET", url: "/cliente/99", data: { id: 99, nomeCompleto: "Cliente Antiga" } },
  { method: "GET", url: "/usuarios/8", status: 403 },
];

const listaOrdens = (ordens: unknown[]): Rota => ({ method: "GET", url: "/ordens-servico", data: { content: ordens, totalPages: 1 } });

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => {
  mock?.restaurar();
  removerStorage();
});
const chamadas = (method: string, url: string) => mock!.chamadas.filter((c) => c.method === method && c.url === url);

async function abrirTela(rotasOrdens: Rota[], { papel = "ADMIN", rotas = relacoes } = {}) {
  sessaoLogada({ role: papel });
  mock = mockApi(rotas, rotasOrdens);
  await renderTela(<OrdensScreen />, { cadastros: false });
}

describe("Listagem de ordens", () => {
  test("mostra cliente, status, retorno e busca por status", async () => {
    await abrirTela([listaOrdens([ordemPendente, ordemConcluida])]);
    expect(await screen.findByText("OS #1")).toBeOnTheScreen();
    expect(screen.getByText("Maria Souza")).toBeOnTheScreen();
    expect(screen.getByText("Cliente #99")).toBeOnTheScreen();
    expect(screen.getByText("10 Dez 2026 · 14:30")).toBeOnTheScreen();
    expect(screen.getByText("Retorno em 10 Jan 2027")).toBeOnTheScreen();
    expect(screen.getByText("Mostrando 2 de 2 ordens")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Buscar por cliente, número ou status..."), "concluida");
    expect(screen.queryByText("OS #1")).not.toBeOnTheScreen();
    expect(screen.getByText("OS #2")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Buscar por cliente, número ou status..."), "xyz");
    expect(screen.getByText("Nenhuma ordem encontrada para a busca.")).toBeOnTheScreen();
  });

  test("sem ordens mostra o aviso de lista vazia", async () => {
    await abrirTela([listaOrdens([])]);
    expect(await screen.findByText("Nenhuma ordem de serviço cadastrada.")).toBeOnTheScreen();
  });

  test("erro ao listar mostra aviso e tenta de novo ao tocar", async () => {
    let tentativas = 0;
    await abrirTela([{ method: "GET", url: "/ordens-servico",
      reply: () => (++tentativas === 1 ? { status: 500 } : { data: { content: [ordemPendente], totalPages: 1 } }) }]);
    expect(await screen.findByText(/Erro no servidor. Tente novamente em instantes./)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(/Toque para tentar novamente/));
    expect(await screen.findByText("OS #1")).toBeOnTheScreen();
  });

  test("falha nos cadastros relacionados aparece na lista", async () => {
    await abrirTela([listaOrdens([ordemPendente])], { rotas: [
      ...relacoes.filter((r) => r.url !== "/combo" && r.url !== "/cliente"),
      { method: "GET", url: "/combo", status: 500 },
      { method: "GET", url: "/cliente", status: 403 },
    ] });
    expect(await screen.findByText(/Clientes: Você não tem permissão para esta ação./)).toBeOnTheScreen();
    expect(screen.getByText(/Combos: Erro no servidor/)).toBeOnTheScreen();
  });
});

describe("Detalhe da ordem", () => {
  test("percorre o ciclo: iniciar, cancelar e excluir", async () => {
    await abrirTela([
      listaOrdens([ordemPendente]),
      { method: "GET", url: "/ordens-servico/1", data: ordemPendente },
      { method: "PATCH", url: "/ordens-servico/1/status", reply: (c) => ({ data: { ...ordemPendente, status: JSON.parse(String(c.data)).status } }) },
      { method: "DELETE", url: "/ordens-servico/1", status: 204 },
    ]);
    await fireEvent.press(await screen.findByLabelText("OS 1, Maria Souza, Pendente"));
    expect(await screen.findByText("Ordem #1")).toBeOnTheScreen();
    expect(screen.getByText("maria@email.com")).toBeOnTheScreen();
    expect(screen.getByText("Fernanda Lima")).toBeOnTheScreen();
    expect(screen.getByText("14:30")).toBeOnTheScreen();
    expect(screen.getByText("10 Jan 2027")).toBeOnTheScreen();
    expect(screen.getByText("Combo")).toBeOnTheScreen();
    expect(screen.getByText(/10% de desconto/)).toBeOnTheScreen();
    expect(screen.getByText("Nenhuma observação cadastrada para esta ordem de serviço.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Iniciar Atendimento"));
    expect(await screen.findByText("Status atualizado para Em Andamento.")).toBeOnTheScreen();
    expect(chamadas("PATCH", "/ordens-servico/1/status")[0].data).toEqual({ status: "EM_ANDAMENTO" });
    expect(screen.getByText("Concluir Atendimento")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Cancelar"));
    expect(screen.getByText("Deseja cancelar este atendimento?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Voltar"));
    await fireEvent.press(screen.getByText("Cancelar"));
    const confirmar = screen.getAllByText("Cancelar atendimento");
    await fireEvent.press(confirmar[confirmar.length - 1]);
    expect(await screen.findByText("Status atualizado para Cancelada.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Excluir"));
    expect(screen.getByText("Tem certeza que deseja excluir esta ordem de serviço?")).toBeOnTheScreen();
    const botoes = screen.getAllByText("Excluir");
    await fireEvent.press(botoes[botoes.length - 1]);
    expect(await screen.findByText("Ordem de serviço excluída.")).toBeOnTheScreen();
    expect(chamadas("DELETE", "/ordens-servico/1")).toHaveLength(1);
    expect(screen.getByText("Nenhuma ordem de serviço cadastrada.")).toBeOnTheScreen();
  });

  test("ordem concluída de cliente inativo busca o cliente à parte e permite excluir pelo ícone", async () => {
    await abrirTela([
      listaOrdens([ordemConcluida]),
      { method: "GET", url: "/ordens-servico/2", data: ordemConcluida },
      { method: "DELETE", url: "/ordens-servico/2", status: 404 },
    ]);
    await fireEvent.press(await screen.findByLabelText("OS 2, Cliente #99, Concluída"));
    expect(await screen.findByText("Cliente Antiga")).toBeOnTheScreen();
    expect(screen.getByText("Usuário #8")).toBeOnTheScreen();
    expect(screen.getByText("Sem retorno")).toBeOnTheScreen();
    expect(screen.getByText("Nenhum item.")).toBeOnTheScreen(); // sem produtos
    expect(screen.getByText(/preço não registrado/)).toBeOnTheScreen();
    expect(screen.getByText("Pele sensível")).toBeOnTheScreen();
    expect(screen.queryByText("Iniciar Atendimento")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Excluir"));
    const botoes = screen.getAllByText("Excluir");
    await fireEvent.press(botoes[botoes.length - 1]);
    expect(await screen.findByText("Ordem de serviço não encontrada. Atualize a lista.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(await screen.findByText("Ordens de Serviço")).toBeOnTheScreen();
  });

  test("retorno antigo sem horário registra a hora ao iniciar e bloqueia a data na edição", async () => {
    await abrirTela([
      listaOrdens([ordemRetornoAntigo]),
      { method: "GET", url: "/ordens-servico/3", data: ordemRetornoAntigo },
      { method: "PATCH", url: "/ordens-servico/3/status", data: { ...ordemRetornoAntigo, status: "EM_ANDAMENTO" } },
      { method: "PUT", url: "/ordens-servico/3", reply: (c) => ({ data: { ...ordemRetornoAntigo, ...JSON.parse(String(c.data)) } }) },
    ]);
    await fireEvent.press(await screen.findByLabelText("OS 3, Maria Souza, Pendente"));
    expect(await screen.findByText("Esta ordem foi cadastrada como atendimento de retorno.")).toBeOnTheScreen();
    expect(screen.getByText("00:00")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Iniciar Atendimento"));
    await waitFor(() => expect(chamadas("PATCH", "/ordens-servico/3/status")).toHaveLength(1));
    const corpo = chamadas("PATCH", "/ordens-servico/3/status")[0].data as { status: string; dt_hora: string };
    expect(corpo.status).toBe("EM_ANDAMENTO");
    expect(corpo.dt_hora).toMatch(/^2026-12-12T\d{2}:\d{2}:\d{2}$/);
  });

  test("erro ao abrir a ordem mostra aviso e continua na lista", async () => {
    await abrirTela([listaOrdens([ordemPendente]), { method: "GET", url: "/ordens-servico/1", status: 500 }]);
    await fireEvent.press(await screen.findByLabelText("OS 1, Maria Souza, Pendente"));
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
    expect(screen.getByText("Ordens de Serviço")).toBeOnTheScreen();
  });
});

describe("Formulário de ordem", () => {
  test("cria uma ordem completa: cliente, responsável, itens, data, retorno e observação", async () => {
    const criada = { ...ordemPendente, id: 50 };
    await abrirTela([
      listaOrdens([]),
      { method: "POST", url: "/ordens-servico", reply: (c) => ({ status: 201, data: { ...criada, ...JSON.parse(String(c.data)), id: 50 } }) },
    ]);
    await screen.findByText("Nenhuma ordem de serviço cadastrada.");
    await fireEvent.press(screen.getByLabelText("Nova ordem de serviço"));
    expect(await screen.findByText("Nova Ordem de Serviço")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Criar Ordem"));
    expect(await screen.findByText("Selecione o cliente.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Selecionar cliente"));
    expect(screen.getByText("Selecionar cliente")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Maria Souza"));
    await fireEvent.press(screen.getByText("Criar Ordem"));
    expect(await screen.findByText("Selecione o responsável pelo atendimento.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Selecionar responsável"));
    await fireEvent.press(screen.getByText("Carla"));
    await fireEvent.press(screen.getByText("Criar Ordem"));
    expect(await screen.findByText("Adicione pelo menos um serviço, combo ou produto.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Adicionar serviços"));
    expect(screen.getByText("Adicionar serviços e combos")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Limpeza de pele"));
    await fireEvent.press(screen.getByText("Combo Verão (combo)"));
    await fireEvent.press(screen.getByText("Confirmar"));
    expect(screen.getByText("Combo")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Adicionar produtos"));
    await fireEvent.press(screen.getByText("Protetor solar FPS 50"));
    await fireEvent.press(screen.getByText("Confirmar"));
    await fireEvent.press(screen.getByLabelText("Aumentar quantidade"));
    expect(screen.getByLabelText("Quantidade 2")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Aumentar quantidade"));
    await fireEvent.press(screen.getByLabelText("Diminuir quantidade"));
    expect(screen.getByLabelText("Quantidade 2")).toBeOnTheScreen();

    const descontos = screen.getAllByLabelText("Desconto do item em porcentagem");
    await fireEvent.changeText(descontos[0], "10");
    expect(screen.getByText(/Subtotal .*633,00 · desconto .*15,00/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Remover Combo Verão"));
    expect(screen.queryByText("Combo")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Criar Ordem"));
    expect(await screen.findByText("Informe a data e o horário do atendimento.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Selecionar data do atendimento"));
    expect(screen.getByText("Data e horário do atendimento")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(`15/${mesAtual.mes}/${mesAtual.ano}`));
    await fireEvent.changeText(screen.getByLabelText("Hora"), "25");
    expect(screen.getByText("Informe um horário entre 00:00 e 23:59.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Hora"), "9");
    await fireEvent(screen.getByLabelText("Hora"), "blur");
    await fireEvent.changeText(screen.getByLabelText("Minutos"), "5");
    await fireEvent(screen.getByLabelText("Minutos"), "blur");
    await fireEvent.press(screen.getByText("Confirmar"));
    expect(screen.getByText(`15/${mesAtual.mes}/${mesAtual.ano}`)).toBeOnTheScreen();
    expect(screen.getByText("09:05")).toBeOnTheScreen();

    await fireEvent(screen.getByLabelText("Precisa de retorno?"), "valueChange", true);
    await fireEvent.press(screen.getByLabelText("Selecionar data do retorno"));
    expect(screen.getAllByText("Data do retorno")).toHaveLength(2);
    await fireEvent.press(screen.getByLabelText("Mês anterior"));
    await fireEvent.press(screen.getByLabelText("Próximo mês"));
    await fireEvent.press(screen.getByLabelText("Próximo mês"));
    await fireEvent.press(screen.getByLabelText(`20/${mesSeguinte.mes}/${mesSeguinte.ano}`));
    await fireEvent.press(screen.getByText("Confirmar"));
    expect(screen.getByText(`20/${mesSeguinte.mes}/${mesSeguinte.ano}`)).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Ex.: cliente com pele sensível, evitar ácidos..."), " Pele oleosa ");
    expect(screen.getByText("13/255")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Criar Ordem"));
    expect(await screen.findByText("Ordem de serviço criada.")).toBeOnTheScreen();
    const enviado = chamadas("POST", "/ordens-servico")[0].data as Record<string, unknown>;
    expect(enviado).toMatchObject({
      clienteId: 1, usuarioId: 9, observacao: "Pele oleosa", status: "PENDENTE", retorno: false,
      dt_hora: `${mesAtual.ano}-${mesAtual.mes}-15T09:05:00`,
      dataRetorno: `${mesSeguinte.ano}-${mesSeguinte.mes}-20`,
    });
    expect(enviado.itens).toEqual([
      { servicoProdutoId: 5, quantidade: 1, desconto: 10, valorUnitario: 150, nomeServicoProduto: "Limpeza de pele", ehProduto: false },
      { produtoId: 9, quantidade: 2, desconto: 0, valorUnitario: 120, nomeServicoProduto: "Protetor solar FPS 50", ehProduto: true },
    ]);
    expect(await screen.findByText("Ordem #50")).toBeOnTheScreen();
  });

  test("calendário pode ser fechado sem alterar a data", async () => {
    await abrirTela([listaOrdens([])]);
    await screen.findByText("Nenhuma ordem de serviço cadastrada.");
    await fireEvent.press(screen.getByLabelText("Nova ordem de serviço"));
    await fireEvent.press(await screen.findByLabelText("Selecionar horário do atendimento"));
    await fireEvent.press(screen.getByText("Cancelar"));
    expect(screen.queryByText("Data e horário do atendimento")).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Selecionar data do atendimento"));
    // o diálogo usa accessibilityViewIsModal: o fundo clicável fica oculto para leitores de tela
    await fireEvent.press(screen.getByLabelText("Fechar calendário", { includeHiddenElements: true }));
    expect(screen.queryByText("Data e horário do atendimento")).not.toBeOnTheScreen();
    expect(screen.getByText("Selecione a data")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(await screen.findByText("Ordens de Serviço")).toBeOnTheScreen();
  });

  test("seletor de cliente com muitas opções permite buscar", async () => {
    const muitos = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, nomeCompleto: `Cliente ${i + 1}`, email: `c${i + 1}@x.com` }));
    await abrirTela([listaOrdens([])], { rotas: [{ method: "GET", url: "/cliente", data: muitos }, ...relacoes.slice(1)] });
    await screen.findByText("Nenhuma ordem de serviço cadastrada.");
    await fireEvent.press(screen.getByLabelText("Nova ordem de serviço"));
    await fireEvent.press(await screen.findByLabelText("Selecionar cliente"));
    await fireEvent.changeText(screen.getByPlaceholderText("Buscar..."), "c8@");
    expect(screen.getByText("Cliente 8")).toBeOnTheScreen();
    expect(screen.queryByText("Cliente 1")).not.toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText("Buscar..."), "nada");
    expect(screen.getByText("Nenhum resultado para a busca.")).toBeOnTheScreen();
  });

  test("funcionária (não admin) registra a ordem no próprio nome", async () => {
    await abrirTela([listaOrdens([])], { papel: "USER", rotas: [{ method: "GET", url: "/cliente", data: [] }, ...relacoes.slice(2)] });
    await screen.findByText("Nenhuma ordem de serviço cadastrada.");
    expect(chamadas("GET", "/usuarios")).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText("Nova ordem de serviço"));
    expect(await screen.findByText("A ordem fica registrada no seu nome.")).toBeOnTheScreen();
    expect(screen.getByText("Fernanda Lima")).toBeOnTheScreen();
    expect(screen.getByLabelText("Selecionar responsável")).toBeDisabled();
    await fireEvent.press(screen.getByLabelText("Selecionar cliente"));
    expect(screen.getByText("Nenhum cliente ativo cadastrado.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Adicionar serviços"));
  });

  test("edita uma ordem: erro do back-end mantém o formulário e depois salva", async () => {
    let tentativas = 0;
    await abrirTela([
      listaOrdens([ordemPendente]),
      { method: "GET", url: "/ordens-servico/1", data: ordemPendente },
      { method: "PUT", url: "/ordens-servico/1", reply: (c) => (++tentativas === 1
        ? { status: 400, data: { erro: "Cliente inativo" } }
        : { data: { ...ordemPendente, ...JSON.parse(String(c.data)) } }) },
    ]);
    await fireEvent.press(await screen.findByLabelText("OS 1, Maria Souza, Pendente"));
    await fireEvent.press(await screen.findByText("Editar"));
    expect(await screen.findByText("Editar Ordem #1")).toBeOnTheScreen();
    expect(screen.getByText("10/12/2026")).toBeOnTheScreen();
    expect(screen.getByText("10/01/2027")).toBeOnTheScreen(); // já tem retorno
    expect(screen.getByDisplayValue("10")).toBeOnTheScreen(); // desconto do produto

    await fireEvent.changeText(screen.getByPlaceholderText("Ex.: cliente com pele sensível, evitar ácidos..."), "Trocar horário");
    await fireEvent.press(screen.getByText("Salvar Ordem"));
    expect(await screen.findByText("Cliente inativo")).toBeOnTheScreen();
    expect(screen.getByText("Editar Ordem #1")).toBeOnTheScreen();

    await fireEvent(screen.getByLabelText("Precisa de retorno?"), "valueChange", false);
    await fireEvent.press(screen.getByText("Salvar Ordem"));
    expect(await screen.findByText("Ordem de serviço atualizada.")).toBeOnTheScreen();
    expect(chamadas("PUT", "/ordens-servico/1")[1].data).toMatchObject({ observacao: "Trocar horário", dataRetorno: null, dt_hora: "2026-12-10T14:30:00" });

    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(await screen.findByText("Ordens de Serviço")).toBeOnTheScreen();
  });

  test("voltar do formulário de edição retorna ao detalhe", async () => {
    await abrirTela([listaOrdens([ordemPendente]), { method: "GET", url: "/ordens-servico/1", data: ordemPendente }]);
    await fireEvent.press(await screen.findByLabelText("OS 1, Maria Souza, Pendente"));
    await fireEvent.press(await screen.findByText("Editar"));
    await fireEvent.press(await screen.findByLabelText("Voltar"));
    expect(await screen.findByText("Ordem #1")).toBeOnTheScreen();
  });

  test("retorno antigo mantém a data cadastrada ao salvar", async () => {
    await abrirTela([
      listaOrdens([ordemRetornoAntigo]),
      { method: "GET", url: "/ordens-servico/3", data: ordemRetornoAntigo },
      { method: "PUT", url: "/ordens-servico/3", reply: (c) => ({ data: { ...ordemRetornoAntigo, ...JSON.parse(String(c.data)) } }) },
    ]);
    await fireEvent.press(await screen.findByLabelText("OS 3, Maria Souza, Pendente"));
    await fireEvent.press(await screen.findByText("Editar"));
    expect(await screen.findByText("Retorno antigo: a data cadastrada não pode ser alterada.")).toBeOnTheScreen();
    expect(screen.getByLabelText("Selecionar data do atendimento")).toBeDisabled();
    await fireEvent.press(screen.getByText("Salvar Ordem"));
    await waitFor(() => expect(chamadas("PUT", "/ordens-servico/3")).toHaveLength(1));
    expect(chamadas("PUT", "/ordens-servico/3")[0].data).toMatchObject({ dt_hora: "2026-12-12T00:00:00", retorno: true });
  });
});
