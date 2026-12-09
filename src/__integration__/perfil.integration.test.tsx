// Integração das telas da sessão: Home (menu por perfil), Meu Perfil, Editar Perfil, Alterar Senha e Sobre.
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import Home from "@/app/(autenticado)/home";
import MeuPerfil from "@/app/(autenticado)/mais/index";
import EditarPerfil from "@/app/(autenticado)/mais/editar";
import AlterarSenha from "@/app/(autenticado)/mais/alterar-senha";
import SobreApp from "@/app/(autenticado)/mais/sobre";
import AutenticadoLayout from "@/app/(autenticado)/_layout";
import { escolherFotoDaGaleria } from "@/utils/fotoPerfil";
import { mockApi, type Rota } from "@/test-utils/mockApi";
import { instalarStorage, removerStorage, renderTela, sessaoLogada } from "@/test-utils/telas";

jest.mock("@/utils/fotoPerfil", () => ({ escolherFotoDaGaleria: jest.fn() }));
const galeria = escolherFotoDaGaleria as jest.Mock;

const usuarioDto = { id: 7, nomeCompleto: "Fernanda Lima", email: "fernanda@clinica.com", telefone: "11987654321", role: "ADMIN", fotoPerfil: null };
const buscarUsuario: Rota = { method: "GET", url: "/usuarios/7", data: usuarioDto };

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => {
  mock?.restaurar();
  removerStorage();
});
const chamadas = (method: string, url: string) => mock!.chamadas.filter((c) => c.method === method && c.url === url);

describe("Home", () => {
  test("administradora vê todos os atalhos e abre o perfil", async () => {
    sessaoLogada({ role: "ADMIN" });
    await renderTela(<Home />, { cadastros: false });
    expect(await screen.findByText("FL")).toBeOnTheScreen(); // iniciais no avatar
    expect(screen.getByText("Funcionários")).toBeOnTheScreen();
    expect(screen.getByText("Custos")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Dashboard"));
    expect(router.push).toHaveBeenCalledWith("/dashboard");
    await fireEvent.press(screen.getByLabelText("Meu perfil"));
    expect(router.push).toHaveBeenCalledWith("/mais");
  });

  test("funcionária não vê Funcionários nem Custos", async () => {
    sessaoLogada({ role: "USER", fotoPerfil: "data:image/jpeg;base64,abc" });
    await renderTela(<Home />, { cadastros: false });
    expect(await screen.findByLabelText("Foto de Fernanda Lima")).toBeOnTheScreen();
    expect(screen.queryByText("Funcionários")).not.toBeOnTheScreen();
    expect(screen.queryByText("Custos")).not.toBeOnTheScreen();
    expect(screen.getByText("Lembretes")).toBeOnTheScreen();
  });

  test("sem sessão mostra o ícone padrão", async () => {
    instalarStorage();
    await renderTela(<Home />, { cadastros: false });
    expect(screen.getByLabelText("Meu perfil")).toBeOnTheScreen();
    expect(screen.queryByText("Funcionários")).not.toBeOnTheScreen();
  });
});

describe("Layout autenticado", () => {
  test("sem sessão redireciona para o login", async () => {
    instalarStorage();
    await renderTela(<AutenticadoLayout />, { cadastros: false });
    expect(screen.getByText("redirect:/")).toBeOnTheScreen();
  });

  test("com sessão monta os cadastros sem redirecionar", async () => {
    sessaoLogada();
    mock = mockApi([
      { method: "GET", url: "/cliente", data: [] }, { method: "GET", url: "/servico-produto", data: [] }, { method: "GET", url: "/combo", data: [] },
    ]);
    await renderTela(<AutenticadoLayout />, { cadastros: false });
    await waitFor(() => expect(chamadas("GET", "/cliente")).toHaveLength(1));
    expect(screen.queryByText("redirect:/")).not.toBeOnTheScreen();
  });
});

describe("Meu Perfil", () => {
  test("carrega os dados do servidor, navega pelo menu e sai", async () => {
    sessaoLogada({ nome: "Fer" });
    mock = mockApi([buscarUsuario]);
    await renderTela(<MeuPerfil />, { cadastros: false });
    expect(await screen.findByText("(11) 98765-4321")).toBeOnTheScreen();
    expect(screen.getByText("Fernanda Lima")).toBeOnTheScreen(); // nome atualizado a partir do servidor
    expect(screen.getByText("ADMINISTRADOR")).toBeOnTheScreen();

    for (const [item, rota] of [["Editar Perfil", "/mais/editar"], ["Alterar Senha", "/mais/alterar-senha"],
      ["Importar Nota Fiscal", "/notas/captura"], ["Sobre o App", "/mais/sobre"]]) {
      await fireEvent.press(screen.getByText(item));
      expect(router.push).toHaveBeenCalledWith(rota);
    }
    await fireEvent.press(screen.getByText("Notificações"));
    expect(screen.getByText("Em breve")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Sair"));
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  test("erro ao buscar o perfil mostra aviso", async () => {
    sessaoLogada();
    mock = mockApi([{ method: "GET", url: "/usuarios/7", status: 500 }]);
    await renderTela(<MeuPerfil />, { cadastros: false });
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
  });

  test("sem sessão não renderiza", async () => {
    instalarStorage();
    await renderTela(<MeuPerfil />, { cadastros: false });
    expect(screen.queryByText("Meu Perfil")).not.toBeOnTheScreen();
  });
});

describe("Editar Perfil", () => {
  test("valida, troca a foto e salva com token novo quando o e-mail muda", async () => {
    const storage = sessaoLogada();
    galeria.mockResolvedValueOnce(null).mockResolvedValueOnce("data:image/jpeg;base64,nova");
    mock = mockApi([buscarUsuario, { method: "PUT", url: "/usuarios/7",
      reply: (c) => ({ data: { ...usuarioDto, ...JSON.parse(String(c.data)), token: "token-novo" } }) }]);
    await renderTela(<EditarPerfil />, { cadastros: false });
    const nome = await screen.findByDisplayValue("Fernanda Lima");
    expect(screen.getByDisplayValue("(11) 98765-4321")).toBeOnTheScreen();

    await fireEvent.changeText(nome, "Fe");
    await fireEvent.changeText(screen.getByDisplayValue("fernanda@clinica.com"), "email-invalido");
    await fireEvent.changeText(screen.getByPlaceholderText("(11) 99999-0000"), "119");
    await fireEvent.press(screen.getByText("Salvar"));
    expect(screen.getByText("Informe o nome completo (3 a 150 caracteres)")).toBeOnTheScreen();
    expect(screen.getByText("Informe um e-mail válido")).toBeOnTheScreen();
    expect(screen.getByText("Informe DDD + número")).toBeOnTheScreen();

    await fireEvent.changeText(nome, "Fer*nanda");
    await fireEvent.press(screen.getByText("Salvar"));
    expect(screen.getByText("O nome não pode conter aspas, ponto e vírgula ou *")).toBeOnTheScreen();

    await fireEvent.changeText(nome, "Fernanda  Lima Souza");
    await fireEvent.changeText(screen.getByDisplayValue("email-invalido"), "Nova@Clinica.com");
    expect(screen.getByText("Você passará a entrar no app com este novo e-mail.")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText("(11) 99999-0000"), "11912345678");

    await fireEvent.press(screen.getByLabelText("Alterar foto de perfil"));
    await fireEvent.press(screen.getByText("Escolher da galeria")); // cancelou na galeria
    await waitFor(() => expect(galeria).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByLabelText("Alterar foto de perfil"));
    expect(screen.queryByText("Remover foto")).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Escolher da galeria"));
    expect(await screen.findByLabelText("Foto de Fernanda  Lima Souza")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Salvar"));
    expect(await screen.findByText("Perfil atualizado com sucesso")).toBeOnTheScreen();
    expect(chamadas("PUT", "/usuarios/7")[0].data).toEqual({
      nomeCompleto: "Fernanda Lima Souza", email: "nova@clinica.com", telefone: "(11) 91234-5678", fotoPerfil: "data:image/jpeg;base64,nova",
    });
    expect(storage.get("token")).toBe("token-novo");
    expect(JSON.parse(storage.get("auth_user")!)).toMatchObject({ nome: "Fernanda Lima Souza", email: "nova@clinica.com" });
    expect(router.back).toHaveBeenCalled();
  });

  test("remove a foto e trata e-mail em uso (409)", async () => {
    sessaoLogada({ fotoPerfil: "data:image/jpeg;base64,antiga" });
    mock = mockApi([{ method: "GET", url: "/usuarios/7", data: { ...usuarioDto, fotoPerfil: "data:image/jpeg;base64,antiga" } },
      { method: "PUT", url: "/usuarios/7", status: 409, data: { message: "E-mail já cadastrado" } }]);
    await renderTela(<EditarPerfil />, { cadastros: false });
    await screen.findByDisplayValue("Fernanda Lima");
    await fireEvent.press(screen.getByLabelText("Alterar foto de perfil"));
    await fireEvent.press(screen.getByText("Remover foto"));
    expect(screen.queryByLabelText("Foto de Fernanda Lima")).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Salvar"));
    expect(await screen.findByText("Este e-mail já está em uso")).toBeOnTheScreen();
    expect(screen.getByText("E-mail já cadastrado")).toBeOnTheScreen();
    expect(chamadas("PUT", "/usuarios/7")[0].data).toMatchObject({ fotoPerfil: "" });

    await fireEvent.press(screen.getByText("Cancelar"));
    expect(router.back).toHaveBeenCalled();
  });

  test("erro da galeria vira aviso", async () => {
    sessaoLogada();
    galeria.mockRejectedValueOnce(new Error("Sem permissão para a galeria"));
    mock = mockApi([buscarUsuario]);
    await renderTela(<EditarPerfil />, { cadastros: false });
    await screen.findByDisplayValue("Fernanda Lima");
    await fireEvent.press(screen.getByLabelText("Alterar foto de perfil"));
    await fireEvent.press(screen.getByText("Escolher da galeria"));
    expect(await screen.findByText("Sem permissão para a galeria")).toBeOnTheScreen();
  });

  test("falha ao carregar o perfil volta para a tela anterior", async () => {
    sessaoLogada();
    mock = mockApi([{ method: "GET", url: "/usuarios/7", status: 404 }]);
    await renderTela(<EditarPerfil />, { cadastros: false });
    expect(await screen.findByText("Registro não encontrado.")).toBeOnTheScreen();
    expect(router.back).toHaveBeenCalled();
  });
});

describe("Alterar Senha", () => {
  test("valida a política, avisa senha atual incorreta e salva", async () => {
    sessaoLogada();
    let tentativas = 0;
    mock = mockApi([{ method: "POST", url: "/usuarios/7/alterar-senha",
      reply: () => (++tentativas === 1 ? { status: 400, data: { message: "Senha atual incorreta" } } : { status: 204 }) }]);
    await renderTela(<AlterarSenha />, { cadastros: false });
    const [atual, nova, confirmar] = screen.getAllByDisplayValue("");

    await fireEvent.press(screen.getByText("Salvar Nova Senha"));
    expect(await screen.findByText("Confira os campos destacados")).toBeOnTheScreen();
    expect(screen.getByText("Informe sua senha atual")).toBeOnTheScreen();
    expect(screen.getByText("A nova senha não atende à política de senha")).toBeOnTheScreen();

    await fireEvent.changeText(atual, "Antiga@123");
    await fireEvent.changeText(nova, "Antiga@123");
    await fireEvent.changeText(confirmar, "Diferente@1");
    await fireEvent.press(screen.getByText("Salvar Nova Senha"));
    expect(screen.getByText("A nova senha deve ser diferente da atual")).toBeOnTheScreen();
    expect(screen.getByText("As senhas não coincidem")).toBeOnTheScreen();

    await fireEvent.changeText(nova, "Nova@2026x");
    await fireEvent.changeText(confirmar, "Nova@2026x");
    await fireEvent.press(screen.getByText("Salvar Nova Senha"));
    expect(await screen.findAllByText("Senha atual incorreta")).toHaveLength(2); // campo + aviso do servidor

    await fireEvent.changeText(atual, "Certa@123");
    await fireEvent.press(screen.getByText("Salvar Nova Senha"));
    expect(await screen.findByText("Senha alterada com sucesso")).toBeOnTheScreen();
    expect(chamadas("POST", "/usuarios/7/alterar-senha")[1].data).toEqual({ senhaAtual: "Certa@123", novaSenha: "Nova@2026x" });
    expect(router.back).toHaveBeenCalled();
  });

  test("erro de servidor mostra a mensagem sem marcar a senha atual", async () => {
    sessaoLogada();
    mock = mockApi([{ method: "POST", url: "/usuarios/7/alterar-senha", status: 500 }]);
    await renderTela(<AlterarSenha />, { cadastros: false });
    const [atual, nova, confirmar] = screen.getAllByDisplayValue("");
    await fireEvent.changeText(atual, "Antiga@123");
    await fireEvent.changeText(nova, "Nova@2026x");
    await fireEvent.changeText(confirmar, "Nova@2026x");
    await fireEvent.press(screen.getByText("Salvar Nova Senha"));
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
    expect(screen.queryByText("Senha atual incorreta")).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(router.back).toHaveBeenCalled();
  });
});

describe("Sobre o App", () => {
  test("mostra o título e volta", async () => {
    await renderTela(<SobreApp />, { cadastros: false, auth: false });
    expect(screen.getByText("Sobre o App")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Voltar"));
    expect(router.back).toHaveBeenCalled();
  });
});
