// Integração das telas de cadastro (clientes, serviços, produtos e combos):
// tela → contexto do cadastro → serviço → cliente HTTP real → back-end simulado.
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import ClientesListagem from "@/app/(autenticado)/clientes/index";
import ClienteFicha from "@/app/(autenticado)/clientes/[id]";
import NovoCliente from "@/app/(autenticado)/clientes/novo";
import EditarCliente from "@/app/(autenticado)/clientes/editar/[id]";
import ServicosListagem from "@/app/(autenticado)/servicos/index";
import ServicoFicha from "@/app/(autenticado)/servicos/[id]";
import NovoServico from "@/app/(autenticado)/servicos/novo";
import EditarServico from "@/app/(autenticado)/servicos/editar/[id]";
import ProdutosListagem from "@/app/(autenticado)/produtos/index";
import ProdutoFicha from "@/app/(autenticado)/produtos/[id]";
import NovoProduto from "@/app/(autenticado)/produtos/novo";
import EditarProduto from "@/app/(autenticado)/produtos/editar/[id]";
import CombosListagem from "@/app/(autenticado)/combos/index";
import ComboFicha from "@/app/(autenticado)/combos/[id]";
import NovoCombo from "@/app/(autenticado)/combos/novo";
import EditarCombo from "@/app/(autenticado)/combos/editar/[id]";
import { mockApi, type Rota } from "@/test-utils/mockApi";
import { removerStorage, renderTela, sessaoLogada } from "@/test-utils/telas";

const parametros = useLocalSearchParams as jest.Mock;

const clientesDto = [
  { id: 1, nomeCompleto: "Maria Souza", email: "maria@email.com", telefone: "(11) 98765-4321",
    cpf: "529.982.247-25", dataNascimento: "1990-02-01", ativo: true },
  { id: 2, nomeCompleto: "Joana &amp; Lima", email: "joana@email.com", telefone: "(11) 91111-2222",
    cpf: "111.444.777-35", dataNascimento: null, ativo: false },
];

const servicoProdutoDto = [
  { idProdutoServico: 5, nome: "Limpeza de pele", descricao: "Limpeza profunda", despesa: 40, valorVenda: 150, produto: false, ativo: true },
  { idProdutoServico: 6, nome: "Peeling antigo", descricao: "Fora de linha", despesa: 50, valorVenda: 200, produto: false, ativo: false },
  { idProdutoServico: 9, nome: "Protetor solar FPS 50", descricao: "Uso diário", marca: "Adcos", categoria: "Proteção",
    estoque: 3, despesa: 60, valorVenda: 120, isProduto: true, ativo: true },
  { idProdutoServico: 10, nome: "Creme hidratante", descricao: "", marca: "Vichy", categoria: "Hidratação",
    estoque: 30, despesa: 30, valorVenda: null, isProduto: true, ativo: true },
  { idProdutoServico: 11, nome: "Máscara facial", descricao: "", marca: "La Roche", categoria: "Tratamento",
    estoque: 1, despesa: 20, valorVenda: 80, isProduto: true, ativo: false },
];

const combosDto = [
  { idCombo: 3, nome: "Combo Verão", descricao: "Pele protegida", valorFinal: 243, desconto: 10, ativo: true,
    servicos: [{ idProdutoServico: 5, nome: "Limpeza de pele", valorVenda: 150, ativo: true }],
    produtos: [{ idProdutoServico: 9, nome: "Protetor solar FPS 50", valorVenda: 120, ativo: true }] },
  { idCombo: 4, nome: "Combo Antigo", descricao: null, valorFinal: 200, desconto: 0, ativo: false,
    servicos: [{ idProdutoServico: 6, nome: "Peeling antigo", valorVenda: 200, ativo: false }], produtos: [] },
];

const listas: Rota[] = [
  { method: "GET", url: "/cliente", data: clientesDto },
  { method: "GET", url: "/servico-produto", data: servicoProdutoDto },
  { method: "GET", url: "/combo", data: combosDto },
];

let mock: ReturnType<typeof mockApi> | undefined;
beforeEach(() => sessaoLogada());
afterEach(() => {
  mock?.restaurar();
  removerStorage();
});

const chamadas = (method: string, url: string) => mock!.chamadas.filter((c) => c.method === method && c.url === url);

describe("Clientes", () => {
  test("listagem mostra ativos, filtra inativos e busca por CPF sem pontuação", async () => {
    mock = mockApi(listas);
    await renderTela(<ClientesListagem />);
    expect(await screen.findByText("Maria Souza")).toBeOnTheScreen();
    expect(screen.queryByText("Joana & Lima")).not.toBeOnTheScreen();
    expect(screen.getByText("Mostrando 1 de 2 clientes cadastrados")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Inativos"));
    expect(screen.getByText("Joana & Lima")).toBeOnTheScreen(); // HTML decodificado
    await fireEvent.press(screen.getByText("Todos"));
    await fireEvent.changeText(screen.getByPlaceholderText("Buscar por nome, e-mail, telefone ou CPF..."), "52998224725");
    expect(screen.getByText("Maria Souza")).toBeOnTheScreen();
    expect(screen.queryByText("Joana & Lima")).not.toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Buscar por nome, e-mail, telefone ou CPF..."), "zzz");
    expect(screen.getByText("Nenhum resultado encontrado")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Buscar por nome, e-mail, telefone ou CPF..."), "");
    await fireEvent.press(screen.getByText("Maria Souza"));
    expect(router.push).toHaveBeenCalledWith("/clientes/1");
  });

  test("erro ao carregar mostra a mensagem e permite tentar de novo", async () => {
    let tentativas = 0;
    mock = mockApi([
      { method: "GET", url: "/cliente", reply: () => (++tentativas === 1 ? { status: 500 } : { data: clientesDto }) },
      ...listas.slice(1),
    ]);
    await renderTela(<ClientesListagem />);
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Tentar novamente"));
    expect(await screen.findByText("Maria Souza")).toBeOnTheScreen();
  });

  test("ficha mostra os dados e inativa com confirmação", async () => {
    parametros.mockReturnValue({ id: "1" });
    mock = mockApi([...listas, { method: "DELETE", url: "/cliente/1", status: 204 }]);
    await renderTela(<ClienteFicha />);
    expect(await screen.findByText("Ficha do Cliente")).toBeOnTheScreen();
    expect(screen.getByText("maria@email.com")).toBeOnTheScreen();
    expect(screen.getByText(/^01\/02\/1990 \(\d+ anos\)$/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Editar Ficha"));
    expect(router.push).toHaveBeenCalledWith("/clientes/editar/1");

    await fireEvent.press(screen.getByText("Inativar"));
    expect(screen.getByText("Tem certeza que deseja inativar este cliente?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Cancelar"));
    await fireEvent.press(screen.getByText("Inativar"));
    const botoes = screen.getAllByText("Inativar");
    await fireEvent.press(botoes[botoes.length - 1]);
    expect(await screen.findByText("Cliente inativado com sucesso")).toBeOnTheScreen();
    expect(chamadas("DELETE", "/cliente/1")).toHaveLength(1);
    expect(router.dismissAll).toHaveBeenCalled();
  });

  test("ficha de cliente inativo reativa; erro do back-end vira aviso", async () => {
    parametros.mockReturnValue({ id: "2" });
    mock = mockApi([...listas, { method: "PATCH", url: "/cliente/2/reativar", status: 409, data: { message: "Cliente bloqueado" } }]);
    await renderTela(<ClienteFicha />);
    expect(await screen.findByText("Joana & Lima")).toBeOnTheScreen();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0); // sem nascimento
    await fireEvent.press(screen.getByText("Reativar"));
    expect(await screen.findByText("Cliente bloqueado")).toBeOnTheScreen();
    expect(router.dismissAll).not.toHaveBeenCalled();
  });

  test("ficha de id inexistente não renderiza nada", async () => {
    parametros.mockReturnValue({ id: "999" });
    mock = mockApi(listas);
    await renderTela(<ClienteFicha />);
    await waitFor(() => expect(mock!.chamadas.some((c) => c.url === "/cliente")).toBe(true));
    expect(screen.queryByText("Ficha do Cliente")).not.toBeOnTheScreen();
  });

  test("novo cliente valida os campos e salva com máscara", async () => {
    mock = mockApi([
      ...listas,
      { method: "POST", url: "/cliente", reply: (c) => ({ status: 201, data: { id: 30, ...JSON.parse(String(c.data)), ativo: true } }) },
    ]);
    await renderTela(<NovoCliente />);
    await fireEvent.press(screen.getByText("Salvar Cliente"));
    expect(await screen.findByText("Preencha todos os campos corretamente")).toBeOnTheScreen();
    expect(screen.getByText("Informe o nome completo (mín. 3 letras)")).toBeOnTheScreen();
    expect(screen.getByText("Informe um e-mail válido")).toBeOnTheScreen();
    expect(screen.getByText("Informe DDD + número")).toBeOnTheScreen();
    expect(screen.getByText("CPF inválido")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Digite o nome completo do cliente"), "Ana; Paula");
    await fireEvent.changeText(screen.getByPlaceholderText("DD/MM/AAAA"), "31022020");
    await fireEvent.press(screen.getByText("Salvar Cliente"));
    expect(screen.getByText("O nome não pode conter aspas, ponto e vírgula ou *")).toBeOnTheScreen();
    expect(screen.getByText("Use o formato DD/MM/AAAA")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("DD/MM/AAAA"), "01012999");
    await fireEvent.press(screen.getByText("Salvar Cliente"));
    expect(screen.getByText("Data no futuro")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Digite o nome completo do cliente"), "  Ana   Paula  ");
    await fireEvent.changeText(screen.getByPlaceholderText("exemplo@email.com"), " ANA@Email.com ");
    await fireEvent.changeText(screen.getByPlaceholderText("(11) 99999-0000"), "11987654321");
    await fireEvent.changeText(screen.getByPlaceholderText("000.000.000-00"), "52998224725");
    await fireEvent.changeText(screen.getByPlaceholderText("DD/MM/AAAA"), "15081995");
    expect(screen.getByDisplayValue("(11) 98765-4321")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("529.982.247-25")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("15/08/1995")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Salvar Cliente"));
    expect(await screen.findByText("Cliente adicionado com sucesso")).toBeOnTheScreen();
    expect(chamadas("POST", "/cliente")[0].data).toEqual({
      nomeCompleto: "Ana Paula", email: "ana@email.com", telefone: "(11) 98765-4321",
      cpf: "529.982.247-25", dataNascimento: "1995-08-15",
    });
    expect(router.back).toHaveBeenCalled();
  });

  test("editar cliente: erro do back-end mantém a tela; sucesso volta à listagem", async () => {
    parametros.mockReturnValue({ id: "1" });
    let tentativas = 0;
    mock = mockApi([
      ...listas,
      { method: "PUT", url: "/cliente/1", reply: (c) => (++tentativas === 1
        ? { status: 400, data: { message: "E-mail já cadastrado" } }
        : { data: { id: 1, ...JSON.parse(String(c.data)), ativo: true } }) },
    ]);
    await renderTela(<EditarCliente />);
    expect(await screen.findByDisplayValue("Maria Souza")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByDisplayValue("Maria Souza"), "Maria Souza Lima");
    await fireEvent.changeText(screen.getByDisplayValue("01/02/1990"), "");
    await fireEvent.press(screen.getByText("Salvar Alterações"));
    expect(await screen.findByText("E-mail já cadastrado")).toBeOnTheScreen();
    expect(router.dismissAll).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Salvar Alterações"));
    expect(await screen.findByText("Cliente atualizado com sucesso")).toBeOnTheScreen();
    expect(chamadas("PUT", "/cliente/1")[1].data).toMatchObject({ nomeCompleto: "Maria Souza Lima", dataNascimento: null });
    expect(router.dismissAll).toHaveBeenCalled();

    await fireEvent.press(screen.getByText("Cancelar"));
    expect(router.back).toHaveBeenCalled();
  });

  test("editar cliente inexistente não renderiza o formulário", async () => {
    parametros.mockReturnValue({ id: "404" });
    mock = mockApi(listas);
    await renderTela(<EditarCliente />);
    await waitFor(() => expect(mock!.chamadas.some((c) => c.url === "/cliente")).toBe(true));
    expect(screen.queryByText("Editar Cliente")).not.toBeOnTheScreen();
  });
});

describe("Serviços", () => {
  test("listagem mostra o valor de venda e navega para a ficha e para o cadastro", async () => {
    mock = mockApi(listas);
    await renderTela(<ServicosListagem />);
    expect(await screen.findByText("Limpeza de pele")).toBeOnTheScreen();
    expect(screen.getByText("R$ 150,00")).toBeOnTheScreen();
    expect(screen.queryByText("Protetor solar FPS 50")).not.toBeOnTheScreen(); // produto não aparece
    await fireEvent.press(screen.getByText("Limpeza de pele"));
    expect(router.push).toHaveBeenCalledWith("/servicos/5");
    await fireEvent.press(screen.getByText("Inativos"));
    expect(screen.getByText("Peeling antigo")).toBeOnTheScreen();
  });

  test("ficha do serviço reativa um serviço inativo", async () => {
    parametros.mockReturnValue({ id: "6" });
    mock = mockApi([...listas, { method: "PATCH", url: "/servico-produto/6/reativar",
      data: { ...servicoProdutoDto[1], ativo: true } }]);
    await renderTela(<ServicoFicha />);
    expect(await screen.findByText("Ficha do Serviço")).toBeOnTheScreen();
    expect(screen.getByText("R$ 50,00")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Editar Ficha"));
    expect(router.push).toHaveBeenCalledWith("/servicos/editar/6");
    await fireEvent.press(screen.getByText("Reativar"));
    expect(await screen.findByText("Serviço reativado com sucesso")).toBeOnTheScreen();
  });

  test("ficha do serviço inexistente não renderiza", async () => {
    parametros.mockReturnValue({ id: "77" });
    mock = mockApi(listas);
    await renderTela(<ServicoFicha />);
    await waitFor(() => expect(mock!.chamadas.length).toBeGreaterThan(0));
    expect(screen.queryByText("Ficha do Serviço")).not.toBeOnTheScreen();
  });

  test("novo serviço exige valores maiores que zero e envia como serviço", async () => {
    mock = mockApi([...listas, { method: "POST", url: "/servico-produto",
      reply: (c) => ({ status: 201, data: { idProdutoServico: 50, ...JSON.parse(String(c.data)), ativo: true } }) }]);
    await renderTela(<NovoServico />);
    await fireEvent.press(screen.getByText("Salvar Serviço"));
    expect(screen.getByText("Informe o nome do serviço")).toBeOnTheScreen();
    expect(screen.getByText("Informe a descrição")).toBeOnTheScreen();
    expect(screen.getByText("Informe o custo/despesa")).toBeOnTheScreen();
    expect(screen.getByText("Informe o valor de venda")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Ex: Peeling de Diamante"), "Drenagem");
    await fireEvent.changeText(screen.getByPlaceholderText("Detalhes sobre o procedimento e benefícios..."), "Drenagem linfática");
    const [custo, venda] = screen.getAllByPlaceholderText("0,00");
    await fireEvent.changeText(custo, "0");
    await fireEvent.changeText(venda, "0");
    await fireEvent.press(screen.getByText("Salvar Serviço"));
    expect(screen.getAllByText("O valor deve ser maior que zero")).toHaveLength(2);

    await fireEvent.changeText(custo, "35,50");
    await fireEvent.changeText(venda, "1.200,00");
    await fireEvent.press(screen.getByText("Salvar Serviço"));
    expect(await screen.findByText("Serviço adicionado com sucesso")).toBeOnTheScreen();
    expect(chamadas("POST", "/servico-produto")[0].data).toMatchObject({
      nome: "Drenagem", despesa: 35.5, valorVenda: 1200, produto: false, isProduto: false, usuario: { id: 7 },
    });
  });

  test("editar serviço envia PUT e volta para a listagem", async () => {
    parametros.mockReturnValue({ id: "5" });
    mock = mockApi([...listas, { method: "PUT", url: "/servico-produto/5",
      reply: (c) => ({ data: { idProdutoServico: 5, ...JSON.parse(String(c.data)), ativo: true } }) }]);
    await renderTela(<EditarServico />);
    expect(await screen.findByDisplayValue("Limpeza de pele")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("150,00")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByDisplayValue("150,00"), "180");
    await fireEvent.press(screen.getByText("Salvar Alterações"));
    expect(await screen.findByText("Serviço atualizado com sucesso")).toBeOnTheScreen();
    expect(chamadas("PUT", "/servico-produto/5")[0].data).toMatchObject({ valorVenda: 180 });
    expect(router.dismissAll).toHaveBeenCalled();
  });

  test("editar serviço inexistente não renderiza", async () => {
    parametros.mockReturnValue({ id: "77" });
    mock = mockApi(listas);
    await renderTela(<EditarServico />);
    await waitFor(() => expect(mock!.chamadas.length).toBeGreaterThan(0));
    expect(screen.queryByText("Editar Serviço")).not.toBeOnTheScreen();
  });
});

describe("Produtos", () => {
  test("listagem destaca estoque baixo, cadastro incompleto e abre a importação de nota", async () => {
    mock = mockApi(listas);
    await renderTela(<ProdutosListagem />);
    expect(await screen.findByText("Protetor solar FPS 50")).toBeOnTheScreen();
    expect(screen.getByText("3 un")).toBeOnTheScreen();
    expect(screen.getByText("Baixo")).toBeOnTheScreen();
    expect(screen.getByText("Alto")).toBeOnTheScreen();
    expect(screen.getByText("Cadastro incompleto")).toBeOnTheScreen();
    expect(screen.queryByText("Limpeza de pele")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Importar nota fiscal"));
    expect(router.push).toHaveBeenCalledWith("/notas/captura");
    await fireEvent.press(screen.getByText("Protetor solar FPS 50"));
    expect(router.push).toHaveBeenCalledWith("/produtos/9");

    await fireEvent.press(screen.getByText("Inativos"));
    expect(screen.getByText("Máscara facial")).toBeOnTheScreen();
    expect(screen.getByText("Inativo")).toBeOnTheScreen();
  });

  test("falha ao atualizar o estoque é registrada sem quebrar a tela", async () => {
    mock = mockApi([{ method: "GET", url: "/servico-produto", status: 500 }, listas[0], listas[2]]);
    await renderTela(<ProdutosListagem />);
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
    await waitFor(() => expect(console.error).toHaveBeenCalled());
  });

  test("ficha do produto mostra estoque e inativa", async () => {
    parametros.mockReturnValue({ id: "10" });
    mock = mockApi([...listas, { method: "DELETE", url: "/servico-produto/10", status: 204 }]);
    await renderTela(<ProdutoFicha />);
    expect(await screen.findByText("Ficha do Produto")).toBeOnTheScreen();
    expect(screen.getByText("30 unidades")).toBeOnTheScreen();
    expect(screen.getByText("Cadastro incompleto")).toBeOnTheScreen();
    expect(screen.getByText("Vichy")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Editar Ficha"));
    expect(router.push).toHaveBeenCalledWith("/produtos/editar/10");
    await fireEvent.press(screen.getByText("Inativar"));
    const botoes = screen.getAllByText("Inativar");
    await fireEvent.press(botoes[botoes.length - 1]);
    expect(await screen.findByText("Produto inativado com sucesso")).toBeOnTheScreen();
  });

  test("ficha de produto com preço", async () => {
    parametros.mockReturnValue({ id: "9" });
    mock = mockApi(listas);
    await renderTela(<ProdutoFicha />);
    expect(await screen.findByText("R$ 120,00")).toBeOnTheScreen();
    expect(screen.getByText("Uso diário")).toBeOnTheScreen();
  });

  test("ficha de produto inexistente não renderiza", async () => {
    parametros.mockReturnValue({ id: "999" });
    mock = mockApi(listas);
    await renderTela(<ProdutoFicha />);
    await waitFor(() => expect(mock!.chamadas.length).toBeGreaterThan(0));
    expect(screen.queryByText("Ficha do Produto")).not.toBeOnTheScreen();
  });

  test("novo produto valida a quantidade e salva como produto", async () => {
    mock = mockApi([...listas, { method: "POST", url: "/servico-produto",
      reply: (c) => ({ status: 201, data: { idProdutoServico: 60, ...JSON.parse(String(c.data)), ativo: true } }) }]);
    await renderTela(<NovoProduto />);
    await fireEvent.press(screen.getByText("Salvar Produto"));
    expect(screen.getByText("Informe o nome do produto")).toBeOnTheScreen();
    expect(screen.getByText("Informe a marca")).toBeOnTheScreen();
    expect(screen.getByText("Informe a categoria")).toBeOnTheScreen();
    expect(screen.getByText("Informe a quantidade")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Ex: Protetor Solar Adcos FPS 50"), "Sérum vitamina C");
    await fireEvent.changeText(screen.getByPlaceholderText("Ex: Adcos"), "Adcos");
    await fireEvent.changeText(screen.getByPlaceholderText("Ex: Hidratação"), "Antioxidante");
    await fireEvent.changeText(screen.getByPlaceholderText("0"), "12");
    const [custo, venda] = screen.getAllByPlaceholderText("0,00");
    await fireEvent.changeText(custo, "0");
    await fireEvent.changeText(venda, "abc");
    await fireEvent.press(screen.getByText("Salvar Produto"));
    expect(screen.getByText("O valor deve ser maior que zero")).toBeOnTheScreen();
    expect(screen.getByText("Informe o valor de venda")).toBeOnTheScreen();

    await fireEvent.changeText(custo, "45");
    await fireEvent.changeText(venda, "99,90");
    await fireEvent.press(screen.getByText("Salvar Produto"));
    expect(await screen.findByText("Produto adicionado com sucesso")).toBeOnTheScreen();
    expect(chamadas("POST", "/servico-produto")[0].data).toMatchObject({
      nome: "Sérum vitamina C", estoque: 12, despesa: 45, valorVenda: 99.9, produto: true, isProduto: true,
    });
  });

  test("editar produto sem preço exige o valor de venda", async () => {
    parametros.mockReturnValue({ id: "10" });
    mock = mockApi([...listas, { method: "PUT", url: "/servico-produto/10",
      reply: (c) => ({ data: { idProdutoServico: 10, ...JSON.parse(String(c.data)), ativo: true } }) }]);
    await renderTela(<EditarProduto />);
    expect(await screen.findByDisplayValue("Creme hidratante")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Salvar Alterações"));
    expect(screen.getByText("Informe o valor de venda")).toBeOnTheScreen();
    const [, venda] = screen.getAllByPlaceholderText("0,00");
    await fireEvent.changeText(venda, "59,90");
    await fireEvent.press(screen.getByText("Salvar Alterações"));
    expect(await screen.findByText("Produto atualizado com sucesso")).toBeOnTheScreen();
    expect(router.dismissAll).toHaveBeenCalled();
  });

  test("editar produto inexistente não renderiza", async () => {
    parametros.mockReturnValue({ id: "999" });
    mock = mockApi(listas);
    await renderTela(<EditarProduto />);
    await waitFor(() => expect(mock!.chamadas.length).toBeGreaterThan(0));
    expect(screen.queryByText("Editar Produto")).not.toBeOnTheScreen();
  });
});

describe("Combos", () => {
  test("listagem mostra desconto, quantidade de itens e combos inativos", async () => {
    mock = mockApi(listas);
    await renderTela(<CombosListagem />);
    expect(await screen.findByText("Combo Verão")).toBeOnTheScreen();
    expect(screen.getByText("-10% OFF")).toBeOnTheScreen();
    expect(screen.getByText("2 itens")).toBeOnTheScreen();
    expect(screen.getByText("R$ 243,00")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Combo Verão"));
    expect(router.push).toHaveBeenCalledWith("/combos/3");
    await fireEvent.press(screen.getByText("Inativos"));
    expect(screen.getByText("Combo Antigo")).toBeOnTheScreen();
    expect(screen.getByText("1 item")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Todos"));
    expect(screen.getByText("Mostrando 2 de 2 combos cadastrados")).toBeOnTheScreen();
  });

  test("ficha do combo lista os itens inclusos (inativos marcados)", async () => {
    parametros.mockReturnValue({ id: "4" });
    mock = mockApi(listas);
    await renderTela(<ComboFicha />);
    expect(await screen.findByText("Ficha do Combo")).toBeOnTheScreen();
    expect(screen.getByText("Serviços Inclusos")).toBeOnTheScreen();
    expect(screen.getByText(/Peeling antigo \(inativo\)/)).toBeOnTheScreen();
    expect(screen.getByText("0%")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Editar Ficha"));
    expect(router.push).toHaveBeenCalledWith("/combos/editar/4");
  });

  test("ficha de combo inexistente não renderiza", async () => {
    parametros.mockReturnValue({ id: "999" });
    mock = mockApi(listas);
    await renderTela(<ComboFicha />);
    await waitFor(() => expect(mock!.chamadas.length).toBeGreaterThan(0));
    expect(screen.queryByText("Ficha do Combo")).not.toBeOnTheScreen();
  });

  test("novo combo exige serviço, calcula o desconto e salva", async () => {
    mock = mockApi([...listas, { method: "POST", url: "/combo",
      reply: () => ({ status: 201, data: { idCombo: 20, nome: "Combo Pele", valorFinal: 243, desconto: 10, ativo: true } }) }]);
    await renderTela(<NovoCombo />);
    await waitFor(() => expect(chamadas("GET", "/servico-produto").length).toBeGreaterThan(0));

    await fireEvent.press(screen.getByText("Salvar Combo"));
    expect(await screen.findByText("Confira os campos do combo")).toBeOnTheScreen();
    expect(screen.getByText("Informe o nome do combo")).toBeOnTheScreen();
    expect(screen.getByText("Inclua pelo menos 1 serviço")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("+ Serviço"));
    expect(screen.getByText("Adicionar serviços")).toBeOnTheScreen();
    expect(screen.queryByText("Peeling antigo")).not.toBeOnTheScreen(); // inativo não é opção
    await fireEvent.press(screen.getByText("Limpeza de pele"));
    await fireEvent.press(screen.getByText("Confirmar"));
    expect(screen.queryByText("Inclua pelo menos 1 serviço")).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByText("+ Produto"));
    expect(screen.getByText("Adicionar produtos")).toBeOnTheScreen();
    expect(screen.queryByText("Creme hidratante")).not.toBeOnTheScreen(); // sem preço não entra
    await fireEvent.press(screen.getByText("Protetor solar FPS 50"));
    await fireEvent.press(screen.getByText("Protetor solar FPS 50")); // desmarca
    await fireEvent.press(screen.getByText("Protetor solar FPS 50")); // marca de novo
    await fireEvent.press(screen.getByText("Confirmar"));
    expect(screen.getByText("Soma dos itens: R$ 270,00")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Ex: Combo Noiva Premium"), "Combo Pele");
    await fireEvent.changeText(screen.getByPlaceholderText("0"), "150");
    await fireEvent.press(screen.getByText("Salvar Combo"));
    expect(screen.getByText("Use um valor entre 0 e 100")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("0"), "10");
    expect(screen.getByDisplayValue("243,00")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Salvar Combo"));
    expect(await screen.findByText("Combo adicionado com sucesso")).toBeOnTheScreen();
    expect(chamadas("POST", "/combo")[0].data).toEqual({
      nome: "Combo Pele", descricao: "", valorFinal: 243, desconto: 10, idsServicos: [5], idsProdutos: [9],
    });
    expect(router.back).toHaveBeenCalled();
  });

  test("seletor sem opções mostra aviso e pode ser fechado", async () => {
    mock = mockApi([listas[0], { method: "GET", url: "/servico-produto", data: [] }, listas[2]]);
    await renderTela(<NovoCombo />);
    await waitFor(() => expect(chamadas("GET", "/servico-produto").length).toBeGreaterThan(0));
    await fireEvent.press(screen.getByText("+ Serviço"));
    expect(screen.getByText("Nenhum serviço ativo disponível")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Confirmar"));
    await fireEvent.press(screen.getByText("+ Produto"));
    expect(screen.getByText("Nenhum produto ativo disponível")).toBeOnTheScreen();
  });

  test("editar combo mantém o valor salvo até mudar itens ou desconto", async () => {
    parametros.mockReturnValue({ id: "3" });
    mock = mockApi([...listas, { method: "PUT", url: "/combo/3",
      reply: (c) => ({ data: { idCombo: 3, nome: "Combo Verão", valorFinal: JSON.parse(String(c.data)).valorFinal, ativo: true } }) }]);
    await renderTela(<EditarCombo />);
    expect(await screen.findByDisplayValue("Combo Verão")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("10")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("243,00")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByDisplayValue("10"), "20");
    expect(screen.getByDisplayValue("216,00")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Salvar Alterações"));
    expect(await screen.findByText("Combo atualizado com sucesso")).toBeOnTheScreen();
    expect(chamadas("PUT", "/combo/3")[0].data).toMatchObject({ desconto: 20, valorFinal: 216, idsServicos: [5], idsProdutos: [9] });
    expect(router.dismissAll).toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Cancelar"));
    expect(router.back).toHaveBeenCalled();
  });

  test("editar combo inexistente não renderiza", async () => {
    parametros.mockReturnValue({ id: "999" });
    mock = mockApi(listas);
    await renderTela(<EditarCombo />);
    await waitFor(() => expect(mock!.chamadas.length).toBeGreaterThan(0));
    expect(screen.queryByText("Editar Combo")).not.toBeOnTheScreen();
  });
});
