// Integração do fluxo de custos (fixos e extras): listagem, detalhe, cadastro, edição e exclusão.
import { Alert } from "react-native";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import Custos from "@/app/(autenticado)/custos/index";
import DetalheCusto from "@/app/(autenticado)/custos/detalhe";
import FormularioCusto from "@/app/(autenticado)/custos/formulario";
import { mockApi, type Rota } from "@/test-utils/mockApi";
import { renderComProvedores } from "@/test-utils/render";

const parametros = useLocalSearchParams as jest.Mock;

const fixos = [
  { idCustoFixo: 1, nome: "Aluguel", descricao: "Sala comercial", valorMensal: 2500 },
  { idCustoFixo: 2, nome: "Internet", descricao: "", valorMensal: 120.5 },
];
const extras = [{ idCustoExtra: 10, nome: "Conserto da maca", descricao: "Troca do estofado", valor: 380, data: "2026-11-05" }];

const listas: Rota[] = [
  { method: "GET", url: "/custos-fixos", data: fixos },
  { method: "GET", url: "/custos-extras", data: extras },
];

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => mock?.restaurar());
const chamadas = (method: string, url: string) => mock!.chamadas.filter((c) => c.method === method && c.url === url);

/** Responde ao Alert de confirmação apertando o botão com o texto informado. */
function responderAlerta(texto: string) {
  return jest.spyOn(Alert, "alert").mockImplementation((_titulo, _mensagem, botoes) => {
    botoes?.find((b) => b.text === texto)?.onPress?.();
  });
}

describe("Listagem de custos", () => {
  test("alterna entre fixos e extras e abre o detalhe e o cadastro", async () => {
    mock = mockApi(listas);
    await renderComProvedores(<Custos />);
    expect(await screen.findByText("Aluguel")).toBeOnTheScreen();
    expect(screen.getByText("Sem descrição")).toBeOnTheScreen();
    expect(screen.getByText(/R\$\s2\.500,00/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Aluguel"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/custos/detalhe", params: { tipo: "fixo", id: "1" } });
    await fireEvent.press(screen.getByText("+ Adicionar custo fixo"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/custos/formulario", params: { tipo: "fixo" } });

    await fireEvent.press(screen.getByText("Custos Extras"));
    expect(screen.getByText("Conserto da maca")).toBeOnTheScreen();
    expect(screen.getByText("05/11/2026")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Conserto da maca"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/custos/detalhe", params: { tipo: "extra", id: "10" } });
    await fireEvent.press(screen.getByText("+ Adicionar custo extra"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/custos/formulario", params: { tipo: "extra" } });

    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(router.back).toHaveBeenCalled();
  });

  test("lista vazia mostra o aviso", async () => {
    mock = mockApi([{ method: "GET", url: "/custos-fixos", data: "" }, { method: "GET", url: "/custos-extras", data: [] }]);
    await renderComProvedores(<Custos />);
    expect(await screen.findByText("Nenhum custo cadastrado nesta categoria.")).toBeOnTheScreen();
  });

  test("erro de carregamento mostra a mensagem e o aviso", async () => {
    mock = mockApi([{ method: "GET", url: "/custos-fixos", status: 500 }]);
    await renderComProvedores(<Custos />);
    expect(await screen.findAllByText("Não foi possível carregar os custos.")).toHaveLength(2); // texto + aviso
  });
});

describe("Detalhe do custo", () => {
  test("custo fixo: mostra os dados, edita e exclui após confirmar", async () => {
    parametros.mockReturnValue({ tipo: "fixo", id: "1" });
    mock = mockApi([...listas, { method: "DELETE", url: "/custos-fixos/1", status: 204 }]);
    const alerta = responderAlerta("Excluir");
    await renderComProvedores(<DetalheCusto />);
    expect(await screen.findByText("CUSTO FIXO")).toBeOnTheScreen();
    expect(screen.getByText("por mês")).toBeOnTheScreen();
    expect(screen.getByText("Sala comercial")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Editar custo"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/custos/formulario", params: { tipo: "fixo", id: "1" } });

    await fireEvent.press(screen.getByText("Excluir custo"));
    expect(alerta).toHaveBeenCalledWith("Excluir custo", expect.any(String), expect.any(Array));
    expect(await screen.findByText("Custo excluído com sucesso.")).toBeOnTheScreen();
    expect(chamadas("DELETE", "/custos-fixos/1")).toHaveLength(1);
    expect(router.replace).toHaveBeenCalledWith("/custos");
  });

  test("custo extra: mostra a data; falha ao excluir mostra o erro", async () => {
    parametros.mockReturnValue({ tipo: "extra", id: "10" });
    mock = mockApi([...listas, { method: "DELETE", url: "/custos-extras/10", status: 500 }]);
    responderAlerta("Excluir");
    await renderComProvedores(<DetalheCusto />);
    expect(await screen.findByText("CUSTO EXTRA")).toBeOnTheScreen();
    expect(screen.getByText("2026-11-05")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Excluir custo"));
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
    expect(router.replace).not.toHaveBeenCalled();
  });

  test("cancelar a confirmação não exclui", async () => {
    parametros.mockReturnValue({ tipo: "fixo", id: "2" });
    mock = mockApi(listas);
    responderAlerta("Cancelar");
    await renderComProvedores(<DetalheCusto />);
    expect(await screen.findByText("Nenhuma descrição informada.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Excluir custo"));
    expect(chamadas("DELETE", "/custos-fixos/2")).toHaveLength(0);
  });

  test.each([
    [{ tipo: "fixo", id: "99" }, "Custo fixo não encontrado."],
    [{ tipo: "extra", id: "99" }, "Custo extra não encontrado."],
    [{ tipo: "fixo" }, "Identificador do custo não informado."],
  ])("custo inexistente %j volta com aviso", async (params, mensagem) => {
    parametros.mockReturnValue(params);
    mock = mockApi(listas);
    await renderComProvedores(<DetalheCusto />);
    expect(await screen.findByText(mensagem)).toBeOnTheScreen();
    expect(router.back).toHaveBeenCalled();
  });

  test("erro ao carregar mostra a mensagem na tela", async () => {
    parametros.mockReturnValue({ tipo: "fixo", id: "1" });
    mock = mockApi([{ method: "GET", url: "/custos-fixos", status: 500 }]);
    await renderComProvedores(<DetalheCusto />);
    expect(await screen.findByText("Não foi possível carregar os dados deste custo.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(router.back).toHaveBeenCalled();
  });
});

describe("Formulário de custo", () => {
  test("novo custo fixo valida nome e valor e cadastra", async () => {
    parametros.mockReturnValue({ tipo: "fixo" });
    mock = mockApi([{ method: "POST", url: "/custos-fixos", reply: (c) => ({ status: 201, data: { idCustoFixo: 3, ...JSON.parse(String(c.data)) } }) }]);
    await renderComProvedores(<FormularioCusto />);
    expect(await screen.findByText("Novo custo fixo")).toBeOnTheScreen();
    expect(screen.getByText("Valor mensal (R$) *")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Cadastrar custo"));
    expect(await screen.findByText("Informe o nome do custo.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText("Ex.: Aluguel"), "  Energia ");
    await fireEvent.press(screen.getByText("Cadastrar custo"));
    expect(await screen.findByText("Informe o valor do custo.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText("0,00"), "-5");
    await fireEvent.press(screen.getByText("Cadastrar custo"));
    expect(await screen.findByText("Informe um valor maior que zero.")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("0,00"), "310,90");
    await fireEvent.changeText(screen.getByPlaceholderText("Descreva o custo"), "Conta de luz ");
    await fireEvent.press(screen.getByText("Cadastrar custo"));
    expect(await screen.findByText("Custo fixo cadastrado com sucesso.")).toBeOnTheScreen();
    expect(chamadas("POST", "/custos-fixos")[0].data).toEqual({ nome: "Energia", descricao: "Conta de luz", valorMensal: 310.9 });
    expect(router.replace).toHaveBeenCalledWith("/custos");
  });

  test("novo custo extra formata e valida a data", async () => {
    parametros.mockReturnValue({ tipo: "extra" });
    mock = mockApi([{ method: "POST", url: "/custos-extras", status: 201, data: { idCustoExtra: 11, nome: "Tinta", descricao: "", valor: 90, data: "2026-12-01" } }]);
    await renderComProvedores(<FormularioCusto />);
    expect(await screen.findByText("Novo custo extra")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText("Ex.: Aluguel"), "Tinta");
    await fireEvent.changeText(screen.getByPlaceholderText("0,00"), "90");

    await fireEvent.changeText(screen.getByPlaceholderText("DD-MM-AAAA"), "3");
    expect(screen.getByDisplayValue("3")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText("DD-MM-AAAA"), "312");
    expect(screen.getByDisplayValue("31-2")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Cadastrar custo"));
    expect(await screen.findByText("Informe a data no formato DD-MM-AAAA.")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("DD-MM-AAAA"), "31022026");
    expect(screen.getByDisplayValue("31-02-2026")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Cadastrar custo"));
    expect(await screen.findByText("Informe uma data válida.")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("DD-MM-AAAA"), "01/12/2026");
    await fireEvent.press(screen.getByText("Cadastrar custo"));
    expect(await screen.findByText("Custo extra cadastrado com sucesso.")).toBeOnTheScreen();
    expect(chamadas("POST", "/custos-extras")[0].data).toEqual({ nome: "Tinta", descricao: "", valor: 90, data: "2026-12-01" });
  });

  test("editar custo fixo carrega os dados e salva", async () => {
    parametros.mockReturnValue({ tipo: "fixo", id: "1" });
    mock = mockApi([...listas, { method: "PUT", url: "/custos-fixos/1", reply: (c) => ({ data: { idCustoFixo: 1, ...JSON.parse(String(c.data)) } }) }]);
    await renderComProvedores(<FormularioCusto />);
    expect(await screen.findByDisplayValue("Aluguel")).toBeOnTheScreen();
    expect(screen.getByText("Editar custo fixo")).toBeOnTheScreen();
    expect(screen.getByDisplayValue("2500")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByDisplayValue("2500"), "2700");
    await fireEvent.press(screen.getByText("Salvar alterações"));
    expect(await screen.findByText("Custo fixo atualizado com sucesso.")).toBeOnTheScreen();
    expect(chamadas("PUT", "/custos-fixos/1")[0].data).toMatchObject({ valorMensal: 2700 });
  });

  test("editar custo extra converte a data e trata erro do back-end", async () => {
    parametros.mockReturnValue({ tipo: "extra", id: "10" });
    let tentativas = 0;
    mock = mockApi([...listas, { method: "PUT", url: "/custos-extras/10", reply: (c) => (++tentativas === 1
      ? { status: 400, data: { message: "Data fora do período" } }
      : { data: { idCustoExtra: 10, ...JSON.parse(String(c.data)) } }) }]);
    await renderComProvedores(<FormularioCusto />);
    expect(await screen.findByDisplayValue("05-11-2026")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Salvar alterações"));
    expect(await screen.findByText("Data fora do período")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Salvar alterações"));
    expect(await screen.findByText("Custo extra atualizado com sucesso.")).toBeOnTheScreen();
    expect(chamadas("PUT", "/custos-extras/10")[1].data).toEqual({
      nome: "Conserto da maca", descricao: "Troca do estofado", valor: 380, data: "2026-11-05",
    });
  });

  test.each([
    [{ tipo: "fixo", id: "99" }, "Custo fixo não encontrado."],
    [{ tipo: "extra", id: "99" }, "Custo extra não encontrado."],
  ])("edição de custo inexistente %j volta com aviso", async (params, mensagem) => {
    parametros.mockReturnValue(params);
    mock = mockApi(listas);
    await renderComProvedores(<FormularioCusto />);
    expect(await screen.findByText(mensagem)).toBeOnTheScreen();
    expect(router.back).toHaveBeenCalled();
  });

  test("erro ao carregar a edição e cancelar volta", async () => {
    parametros.mockReturnValue({ tipo: "fixo", id: "1" });
    mock = mockApi([{ method: "GET", url: "/custos-fixos", status: 500 }]);
    await renderComProvedores(<FormularioCusto />);
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Cancelar"));
    expect(router.back).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("Voltar"));
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(2));
  });
});
