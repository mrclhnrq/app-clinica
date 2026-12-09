// Integração da tela de Funcionários (modo administrador): lista, busca, ficha, cadastro, edição e exclusão.
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import FuncionariosScreen from "@/app/(autenticado)/funcionarios";
import { mockApi, type Rota } from "@/test-utils/mockApi";
import { renderComProvedores } from "@/test-utils/render";

const camila = { idFuncionario: 1, nome: "Camila Soares", CPF: "52998224725", telefone: "(11) 98888-7777", email: "camila@clinica.com", descricao: "Esteticista" };
const bruno = { idFuncionario: 2, nome: "Bruno", cpf: "11144477735", telefone: "11977776666", email: "bruno@clinica.com", descricao: "" };

const lista: Rota = { method: "GET", url: /^\/funcionarios(\?busca=.*)?$/, reply: (c) => ({
  data: String(c.url).includes("busca=") ? [camila].filter((f) => f.nome.toLowerCase().includes(decodeURIComponent(String(c.url).split("busca=")[1]).toLowerCase())) : [camila, bruno],
}) };

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => mock?.restaurar());
const chamadas = (method: string, url: string) => mock!.chamadas.filter((c) => c.method === method && c.url === url);

const SENHA = "Senha@123";

async function preencher(campos: Record<string, string>) {
  for (const [placeholder, valor] of Object.entries(campos)) {
    await fireEvent.changeText(screen.getByPlaceholderText(placeholder), valor);
  }
}

describe("Funcionários", () => {
  test("lista, busca no servidor e abre a ficha", async () => {
    mock = mockApi([lista, { method: "GET", url: "/funcionarios/1", data: camila }]);
    await renderComProvedores(<FuncionariosScreen />);
    expect(await screen.findByText("Camila Soares")).toBeOnTheScreen();
    expect(screen.getByText("MODO ADMINISTRADOR")).toBeOnTheScreen();
    expect(screen.getByText("CS")).toBeOnTheScreen();
    expect(screen.getByText("Mostrando 2 funcionários")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByPlaceholderText("Buscar funcionários..."), "cam");
    expect(await screen.findByText("Mostrando 1 funcionário")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText("Buscar funcionários..."), "zé");
    expect(await screen.findByText("Nenhum funcionário encontrado.")).toBeOnTheScreen();
    expect(mock.chamadas.some((c) => c.url === "/funcionarios?busca=z%C3%A9")).toBe(true);
    await fireEvent.changeText(screen.getByPlaceholderText("Buscar funcionários..."), "");

    await fireEvent.press(await screen.findByText("Camila Soares"));
    expect(await screen.findByText("Ficha do Funcionário")).toBeOnTheScreen();
    expect(screen.getByText("camila@clinica.com")).toBeOnTheScreen();
    expect(screen.getByText("52998224725")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(await screen.findByText("Funcionários")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(router.back).toHaveBeenCalled();
  });

  test("lista vazia e erro com nova tentativa", async () => {
    let tentativas = 0;
    mock = mockApi([{ method: "GET", url: "/funcionarios", reply: () => (++tentativas === 1 ? { status: 403 } : { status: 204, data: "" }) }]);
    await renderComProvedores(<FuncionariosScreen />);
    expect(await screen.findByText(/Apenas administradores podem gerenciar funcionários./)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(/Toque para tentar novamente/));
    expect(await screen.findByText("Nenhum funcionário cadastrado.")).toBeOnTheScreen();
  });

  test("cadastra funcionário validando cada regra antes de enviar", async () => {
    mock = mockApi([lista, { method: "POST", url: "/funcionarios", reply: (c) => ({ status: 201, data: { idFuncionario: 3, ...JSON.parse(String(c.data)) } }) }]);
    await renderComProvedores(<FuncionariosScreen />);
    await screen.findByText("Camila Soares");
    await fireEvent.press(screen.getByLabelText("Novo funcionário"));
    expect(screen.getByText("Novo Funcionário")).toBeOnTheScreen();

    const salvar = () => fireEvent.press(screen.getByText("Cadastrar Funcionário"));
    await salvar();
    expect(await screen.findByText("Nome deve ter entre 3 e 150 caracteres.")).toBeOnTheScreen();
    await preencher({ "Ex.: Camila Soares Santos": "Ana Paula", "000.000.000-00": "111.111.111-11" });
    await salvar();
    expect(await screen.findByText("Informe um CPF válido.")).toBeOnTheScreen();
    await preencher({ "000.000.000-00": "390.533.447-05", "camila@clinica.com.br": "ana@" });
    await salvar();
    expect(await screen.findByText("Informe um e-mail válido (até 255 caracteres).")).toBeOnTheScreen();
    await preencher({ "camila@clinica.com.br": "ana@clinica.com", "(11) 98888-7777": "123" });
    await salvar();
    expect(await screen.findByText("Informe um telefone válido com 8 a 20 caracteres.")).toBeOnTheScreen();
    await preencher({ "(11) 98888-7777": "(11) 95555-4444" });
    await salvar();
    expect(await screen.findByText("Descrição é obrigatória e deve ter até 255 caracteres.")).toBeOnTheScreen();
    await preencher({ "Ex.: Esteticista": "Recepcionista" });
    const [senha, confirmar] = screen.getAllByPlaceholderText("••••••••");
    await fireEvent.changeText(senha, "fraca");
    await salvar();
    expect(await screen.findByText(/Senha deve ter de 8 a 20 caracteres/)).toBeOnTheScreen();
    await fireEvent.changeText(senha, SENHA);
    await fireEvent.changeText(confirmar, "Outra@123");
    await salvar();
    expect(await screen.findByText("A confirmação da senha deve ser igual à senha.")).toBeOnTheScreen();

    await fireEvent.changeText(confirmar, SENHA);
    await preencher({ "camila@clinica.com.br": "CAMILA@clinica.com" });
    await salvar();
    expect(await screen.findByText("Já existe um funcionário com este e-mail ou CPF.")).toBeOnTheScreen();

    await preencher({ "camila@clinica.com.br": "ana@clinica.com" });
    await salvar();
    expect(await screen.findByText("Funcionário cadastrado.")).toBeOnTheScreen();
    expect(chamadas("POST", "/funcionarios")[0].data).toEqual({
      nome: "Ana Paula", email: "ana@clinica.com", telefone: "(11) 95555-4444", descricao: "Recepcionista", cpf: "39053344705", senha: SENHA,
    });
    expect(await screen.findByText("Mostrando 2 funcionários")).toBeOnTheScreen();
  });

  test("edita sem trocar a senha e volta para a ficha", async () => {
    mock = mockApi([lista,
      { method: "GET", url: "/funcionarios/2", data: bruno },
      { method: "PUT", url: "/funcionarios/2", reply: (c) => ({ data: { idFuncionario: 2, ...JSON.parse(String(c.data)) } }) }]);
    await renderComProvedores(<FuncionariosScreen />);
    await fireEvent.press(await screen.findByText("Bruno"));
    expect(await screen.findByText("11144477735")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Editar Ficha"));
    expect(screen.getByText("Editar Funcionário")).toBeOnTheScreen();
    expect(screen.getByText(/Deixe em branco para manter a senha atual./)).toBeOnTheScreen();
    await preencher({ "Ex.: Camila Soares Santos": "Bruno Costa", "Ex.: Esteticista": "Massagista" });
    await fireEvent.press(screen.getByText("Salvar Funcionário"));
    expect(await screen.findByText("Funcionário atualizado.")).toBeOnTheScreen();
    expect(chamadas("PUT", "/funcionarios/2")[0].data).not.toHaveProperty("senha");
    expect(screen.getByText("Ficha do Funcionário")).toBeOnTheScreen();
    expect(screen.getByText("Bruno Costa")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Editar Ficha"));
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(await screen.findByText("Ficha do Funcionário")).toBeOnTheScreen();
  });

  test("exclui após confirmar; erro do back-end vira aviso", async () => {
    let tentativas = 0;
    mock = mockApi([lista,
      { method: "GET", url: "/funcionarios/1", data: { ...camila, CPF: "" } },
      { method: "DELETE", url: "/funcionarios/1", reply: () => (++tentativas === 1 ? { status: 409 } : { status: 204 }) }]);
    await renderComProvedores(<FuncionariosScreen />);
    await fireEvent.press(await screen.findByText("Camila Soares"));
    expect(await screen.findByText("Não informado")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Excluir"));
    expect(screen.getByText("Tem certeza que deseja excluir este funcionário?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Cancelar"));
    await fireEvent.press(screen.getByText("Excluir"));
    let botoes = screen.getAllByText("Excluir");
    await fireEvent.press(botoes[botoes.length - 1]);
    expect(await screen.findByText("Já existe um funcionário com estes dados ou ele está vinculado a outros registros.")).toBeOnTheScreen();

    botoes = screen.getAllByText("Excluir");
    await fireEvent.press(botoes[botoes.length - 1]);
    expect(await screen.findByText("Funcionário excluído.")).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByText("Funcionários")).toBeOnTheScreen());
  });

  test("erro ao abrir a ficha mostra aviso", async () => {
    mock = mockApi([lista, { method: "GET", url: "/funcionarios/1", status: 404 }]);
    await renderComProvedores(<FuncionariosScreen />);
    await fireEvent.press(await screen.findByText("Camila Soares"));
    expect(await screen.findByText("Funcionário não encontrado. Atualize a lista.")).toBeOnTheScreen();
  });
});
