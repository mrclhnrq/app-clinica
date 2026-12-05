import {
  deleteOrder, getOrder, itemName, itemTotals, itemUnitPrice, listOrders, loadOrderRelations, nowTime, orderPayload,
  orderRelationsError, orderTotals, parseDate, parseDateTime, saveOrder, toDateInput, toDateTimeInput, updateOrderStatus,
  type OrderDraft, type OrderRelations, type ServiceOrder,
} from "@/services/ordens";
import { mockApi } from "@/test-utils/mockApi";

const relacoes: OrderRelations = {
  clients: [{ id: 1, nomeCompleto: "Maria" }],
  users: [{ id: 8, nome: "Ana" }],
  catalog: [
    { idProdutoServico: 3, nome: "Limpeza de pele", valorVenda: 125.5, produto: false },
    { idProdutoServico: 4, nome: "Protetor solar", valorVenda: 32.9, produto: true },
  ],
  combos: [{ idCombo: 2, nome: "Combo Pele", valorFinal: 180 }],
};

const rascunho = (mudancas: Partial<OrderDraft> = {}): OrderDraft => ({
  clienteId: 1,
  usuarioId: 8,
  observacao: "  Cliente prefere manhã  ",
  itens: [
    { servicoProdutoId: 3, quantidade: 1, desconto: 0 },
    { produtoId: 4, quantidade: 2, desconto: 10 },
    { comboId: 2, quantidade: 1, desconto: 0 },
  ],
  atendimento: "05/11/2026 14:30",
  precisaRetorno: false,
  dataRetorno: "",
  ...mudancas,
});

describe("itens e valores da OS", () => {
  test("nome e preço vêm do catálogo quando a OS não gravou", () => {
    expect(itemName({ produtoId: 4, quantidade: 1, desconto: 0 }, relacoes)).toBe("Protetor solar");
    expect(itemName({ comboId: 2, quantidade: 1, desconto: 0 }, relacoes)).toBe("Combo Pele");
    expect(itemName({ comboId: 99, quantidade: 1, desconto: 0 }, relacoes)).toBe("Combo #99");
    expect(itemName({ servicoProdutoId: 77, quantidade: 1, desconto: 0 }, relacoes)).toBe("Item #77");
    expect(itemUnitPrice({ comboId: 2, quantidade: 1, desconto: 0 }, relacoes)).toBe(180);
  });

  test("valor gravado na OS tem prioridade sobre o catálogo (histórico)", () => {
    const item = { produtoId: 4, quantidade: 1, desconto: 0, valorUnitario: 29.9, nomeServicoProduto: "Protetor antigo" };
    expect(itemUnitPrice(item, relacoes)).toBe(29.9);
    expect(itemName(item, relacoes)).toBe("Protetor antigo");
  });

  test("itemTotals aplica o desconto em centavos", () => {
    expect(itemTotals({ produtoId: 4, quantidade: 2, desconto: 10 }, relacoes)).toEqual({
      unitario: 32.9, bruto: 65.8, desconto: 6.58, total: 59.22,
    });
    expect(itemTotals({ servicoProdutoId: 77, quantidade: 1, desconto: 0 }, relacoes)).toBeNull();
  });

  test("orderTotals soma subtotal, desconto e total e conta itens sem preço", () => {
    const itens = [...rascunho().itens, { servicoProdutoId: 77, quantidade: 1, desconto: 0 }];
    expect(orderTotals(itens, relacoes)).toEqual({ subtotal: 371.3, desconto: 6.58, total: 364.72, semPreco: 1 });
  });
});

describe("datas da OS", () => {
  test("converte entre o formato da tela e o da API", () => {
    expect(parseDateTime("05/11/2026 14:30")).toBe("2026-11-05T14:30:00");
    expect(parseDate("20/11/2026")).toBe("2026-11-20");
    expect(toDateTimeInput("2026-11-05T14:30:00")).toBe("05/11/2026 14:30");
    expect(toDateTimeInput("2026-11-05")).toBe("05/11/2026 00:00");
    expect(toDateInput("2026-11-20")).toBe("20/11/2026");
    expect(toDateTimeInput(null)).toBe("");
    expect(toDateInput(undefined)).toBe("");
  });

  test.each([
    ["", /Informe a data e o horário/],
    ["31/02/2026 10:00", /Data inválida/],
    ["05/11/2026 25:00", /Horário do atendimento inválido/],
  ])("parseDateTime(%p) falha", (texto, erro) => {
    expect(() => parseDateTime(texto)).toThrow(erro);
  });

  test("parseDate valida formato e dia", () => {
    expect(() => parseDate("2026-11-20")).toThrow(/Informe a data do retorno/);
    expect(() => parseDate("30/02/2026")).toThrow(/Data inválida/);
  });

  test("nowTime devolve HH:mm:ss", () => {
    expect(nowTime()).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });
});

describe("orderPayload (montagem do envio)", () => {
  test("monta a OS com nomes e preços gravados", () => {
    const p = orderPayload(rascunho(), relacoes);
    expect(p).toMatchObject({
      clienteId: 1, usuarioId: 8, observacao: "Cliente prefere manhã", dt_hora: "2026-11-05T14:30:00",
      dataRetorno: null, retorno: false, status: "PENDENTE", valorFinal: 364.72,
    });
    expect(p.itens[0]).toMatchObject({ nomeServicoProduto: "Limpeza de pele", ehProduto: false, valorUnitario: 125.5 });
    expect(p.itens[1]).toMatchObject({ nomeServicoProduto: "Protetor solar", ehProduto: true });
    expect(p.itens[2]).toMatchObject({ nomeCombo: "Combo Pele", valorUnitario: 180 });
  });

  test("com retorno, a data precisa ser depois do atendimento", () => {
    expect(orderPayload(rascunho({ precisaRetorno: true, dataRetorno: "05/12/2026" }), relacoes).dataRetorno).toBe("2026-12-05");
    expect(() => orderPayload(rascunho({ precisaRetorno: true, dataRetorno: "05/11/2026" }), relacoes)).toThrow(/depois da data do atendimento/);
  });

  test("OS antiga marcada como retorno mantém data e status", () => {
    const original = { retorno: true, dt_hora: "2026-01-10T09:00:00", status: "EM_ANDAMENTO" } as ServiceOrder;
    const p = orderPayload(rascunho({ atendimento: "inválido" }), relacoes, original);
    expect(p.dt_hora).toBe("2026-01-10T09:00:00");
    expect(p.retorno).toBe(true);
    expect(p.status).toBe("EM_ANDAMENTO");
  });

  test.each<[Partial<OrderDraft>, RegExp]>([
    [{ clienteId: 0 }, /Selecione o cliente/],
    [{ usuarioId: 0 }, /Selecione o responsável/],
    [{ observacao: "x".repeat(256) }, /até 255 caracteres/],
    [{ itens: [] }, /pelo menos um serviço/],
    [{ itens: [{ servicoProdutoId: 3, quantidade: 0, desconto: 0 }] }, /quantidade/],
    [{ itens: [{ servicoProdutoId: 3, quantidade: 1, desconto: 120 }] }, /desconto/],
    [{ itens: [{ servicoProdutoId: 77, quantidade: 1, desconto: 0 }] }, /Não foi possível obter o preço de "Item #77"/],
  ])("valida %p", (mudanca, erro) => {
    expect(() => orderPayload(rascunho(mudanca), relacoes)).toThrow(erro);
  });
});

describe("chamadas ao microsserviço de OS", () => {
  let mock: ReturnType<typeof mockApi>;
  afterEach(() => mock.restaurar());
  const os = { id: 10, clienteId: 1, usuarioId: 8, valorFinal: "170.5", itens: null, dataRetorno: undefined, retorno: null };

  test("listOrders percorre todas as páginas e normaliza a OS", async () => {
    mock = mockApi([], [{
      method: "GET", url: "/ordens-servico",
      reply: (config) => ({ data: { content: [{ ...os, id: 10 + Number(config.params.page) }], totalPages: 2 } }),
    }]);
    const ordens = await listOrders();
    expect(ordens.map((o) => o.id)).toEqual([10, 11]);
    expect(ordens[0]).toMatchObject({ itens: [], dataRetorno: null, retorno: false, valorFinal: 170.5 });
  });

  test("listOrders rejeita resposta sem content", async () => {
    mock = mockApi([], [{ url: "/ordens-servico", data: {} }]);
    await expect(listOrders()).rejects.toThrow("Resposta de ordens inválida.");
  });

  test("get, save (criar e editar), status e delete", async () => {
    mock = mockApi([], [
      { method: "GET", url: "/ordens-servico/10", data: os },
      { method: "POST", url: "/ordens-servico", data: os },
      { method: "PUT", url: "/ordens-servico/10", data: os },
      { method: "PATCH", url: "/ordens-servico/10/status", data: { ...os, status: "CONCLUIDA" } },
      { method: "DELETE", url: "/ordens-servico/10", status: 204 },
    ]);
    expect((await getOrder(10)).id).toBe(10);
    const payload = orderPayload(rascunho(), relacoes);
    await saveOrder(payload);
    await saveOrder(payload, 10);
    expect((await updateOrderStatus(10, "CONCLUIDA", "2026-11-05T15:00:00")).status).toBe("CONCLUIDA");
    expect(mock.chamadas[3].data).toEqual({ status: "CONCLUIDA", dt_hora: "2026-11-05T15:00:00" });
    await updateOrderStatus(10, "CONCLUIDA");
    await deleteOrder(10);
  });

  test("404 vira mensagem própria da OS", async () => {
    mock = mockApi([], [{ url: "/ordens-servico/99", status: 404 }]);
    await expect(getOrder(99)).rejects.toThrow("Ordem de serviço não encontrada. Atualize a lista.");
  });
});

describe("loadOrderRelations", () => {
  let mock: ReturnType<typeof mockApi>;
  afterEach(() => mock.restaurar());

  test("carrega cadastros ativos e busca à parte o cliente inativo da OS", async () => {
    mock = mockApi([
      { url: "/cliente", data: [{ id: 1, nomeCompleto: "Maria" }] },
      { url: "/usuarios", data: [{ id: 8, nome: "Ana" }] },
      { url: "/servico-produto", data: [{ idProdutoServico: 4, nome: "Protetor", valorVenda: "32.9", isProduto: true }] },
      { url: "/combo", data: [{ idCombo: 2, nome: "Combo", valorFinal: "180" }] },
      { url: "/cliente/5", data: { id: 5, nomeCompleto: "Cliente inativa" } },
    ]);
    const r = await loadOrderRelations({ admin: true, order: { clienteId: 5, usuarioId: 8 } });
    expect(r.errors).toBeUndefined();
    expect(r.clients.map((c) => c.id)).toEqual([1, 5]);
    expect(r.catalog[0]).toEqual({ idProdutoServico: 4, nome: "Protetor", valorVenda: 32.9, produto: true });
    expect(r.combos[0].valorFinal).toBe(180);
    expect(mock.chamadas.find((c) => c.url === "/cliente")?.params).toEqual({ status: "ATIVO" });
  });

  test("quem não é admin não consulta /usuarios e falhas viram erros por lista", async () => {
    mock = mockApi([
      { url: "/cliente", status: 500 },
      { url: "/servico-produto", status: 204, data: "" },
      { url: "/combo", status: 403 },
    ]);
    const r = await loadOrderRelations({ admin: false });
    expect(mock.chamadas.some((c) => c.url === "/usuarios")).toBe(false);
    expect(r.users).toEqual([]);
    expect(r.errors).toEqual({
      clients: "Erro no servidor. Tente novamente em instantes.",
      combos: "Você não tem permissão para esta ação.",
    });
    expect(orderRelationsError(r)).toBe("Clientes: Erro no servidor. Tente novamente em instantes.\nCombos: Você não tem permissão para esta ação.");
  });

  test("orderRelationsError com a mesma falha em tudo mostra só uma vez", () => {
    expect(orderRelationsError({ ...relacoes, errors: { clients: "Sem conexão", combos: "Sem conexão" } })).toBe("Sem conexão");
    expect(orderRelationsError(relacoes)).toBe("");
  });
});
