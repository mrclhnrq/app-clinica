// Integração: tela de Login + AuthContext + cliente HTTP real (axios com interceptors),
// com o back-end simulado. Cobre o fluxo completo de entrar e de sessão expirada.
import { Pressable, Text } from "react-native";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import Login from "@/app/index";
import { useAuth } from "@/context/AuthContext";
import { api, getAuthToken, setAuthToken } from "@/services/api";
import { mockApi } from "@/test-utils/mockApi";
import { renderComProvedores } from "@/test-utils/render";

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => {
  mock?.restaurar();
  setAuthToken(null);
});

const loginOk = {
  method: "POST", url: "/usuarios/login",
  data: { userId: 1, nome: "Fernanda", email: "fernanda@clinica.com", token: "jwt.valido.123", role: "ADMIN" },
};

async function preencher(email: string, senha: string) {
  await fireEvent.changeText(screen.getByPlaceholderText("Digite seu e-mail"), email);
  await fireEvent.changeText(screen.getByPlaceholderText("Digite sua senha"), senha);
  await fireEvent.press(screen.getByText("Entrar"));
}

describe("Login", () => {
  test("campos vazios mostram aviso sem chamar a API", async () => {
    mock = mockApi([]);
    await renderComProvedores(<Login />, { comAuth: true });
    await fireEvent.press(screen.getByText("Entrar"));
    expect(screen.getByText("Informe e-mail e senha")).toBeOnTheScreen();
    expect(mock.chamadas).toHaveLength(0);
  });

  test("e-mail inválido", async () => {
    mock = mockApi([]);
    await renderComProvedores(<Login />, { comAuth: true });
    await preencher("fernanda@", "Senha@123");
    expect(screen.getByText("Informe um e-mail válido")).toBeOnTheScreen();
  });

  test("credenciais inválidas mostram a mensagem genérica e a dica de bloqueio", async () => {
    mock = mockApi([{ method: "POST", url: "/usuarios/login", status: 401, data: { message: "Usuário não existe" } }]);
    await renderComProvedores(<Login />, { comAuth: true });
    await preencher("fernanda@clinica.com", "errada");
    expect(await screen.findByText("E-mail ou senha inválidos")).toBeOnTheScreen();
    expect(screen.getByText(/Após 5 tentativas incorretas/)).toBeOnTheScreen();
    expect(screen.queryByText("Usuário não existe")).not.toBeOnTheScreen(); // não revela se o e-mail existe
    expect(router.replace).not.toHaveBeenCalled();
  });

  test("servidor fora do ar mostra erro de conexão", async () => {
    mock = mockApi([{ method: "POST", url: "/usuarios/login", status: 503 }]);
    await renderComProvedores(<Login />, { comAuth: true });
    await preencher("fernanda@clinica.com", "Senha@123");
    expect(await screen.findByText("Erro no servidor. Tente novamente em instantes.")).toBeOnTheScreen();
  });

  test("login válido guarda o token, envia para a Home e o token segue nas próximas chamadas", async () => {
    mock = mockApi([loginOk, { url: "/usuarios/1", data: { id: 1, nome: "Fernanda", fotoPerfil: "data:image/jpeg;base64,AA" } },
      { url: "/cliente", data: [] }]);
    await renderComProvedores(<Login />, { comAuth: true });
    await preencher("  fernanda@clinica.com ", "Senha@123");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(autenticado)/home"));
    expect(mock.chamadas[0].data).toEqual({ email: "fernanda@clinica.com", senha: "Senha@123" });
    expect(getAuthToken()).toBe("jwt.valido.123");

    await api.get("/cliente");
    const ultima = mock.chamadas[mock.chamadas.length - 1];
    expect(ultima.headers.Authorization).toBe("Bearer jwt.valido.123");
  });
});

// Componente de apoio: mostra quem está logado e permite entrar e disparar uma chamada.
function PainelSessao() {
  const { user, signIn } = useAuth();
  return (
    <>
      <Text>{user ? `Logado: ${user.nome}` : "Deslogado"}</Text>
      <Pressable onPress={() => signIn("fernanda@clinica.com", "Senha@123")}><Text>Entrar agora</Text></Pressable>
      <Pressable onPress={() => api.get("/cliente").catch(() => undefined)}><Text>Buscar clientes</Text></Pressable>
    </>
  );
}

describe("Sessão expirada", () => {
  test("um 401 em qualquer tela desloga e avisa com toast", async () => {
    mock = mockApi([loginOk, { url: "/usuarios/1", data: { id: 1 } }, { url: "/cliente", status: 401 }]);
    await renderComProvedores(<PainelSessao />, { comAuth: true });

    await fireEvent.press(screen.getByText("Entrar agora"));
    expect(await screen.findByText("Logado: Fernanda")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Buscar clientes"));
    expect(await screen.findByText("Deslogado")).toBeOnTheScreen();
    expect(screen.getByText("Sessão expirada. Faça login novamente.")).toBeOnTheScreen();
    expect(getAuthToken()).toBeNull();
  });
});
