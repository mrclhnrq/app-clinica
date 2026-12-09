// Testes do AuthContext: login, sessão salva, troca de token, sessão expirada (401) e uso fora do provedor.
import { Pressable, Text } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { api } from "@/services/api";
import { useAuth } from "@/context/AuthContext";
import { mockApi } from "@/test-utils/mockApi";
import { instalarStorage, removerStorage, renderTela } from "@/test-utils/telas";

function Sessao() {
  const { user, signIn, signOut, atualizarUsuario, trocarToken } = useAuth();
  return (
    <>
      <Text>{user ? `${user.userId}|${user.nome}|${user.email}|${user.role}|${user.fotoPerfil ?? "sem-foto"}` : "deslogado"}</Text>
      <Pressable onPress={() => void signIn("fernanda@clinica.com", "Senha@123").catch(() => undefined)}><Text>entrar</Text></Pressable>
      <Pressable onPress={signOut}><Text>sair</Text></Pressable>
      <Pressable onPress={() => atualizarUsuario({ nome: "Novo Nome" })}><Text>atualizar</Text></Pressable>
      <Pressable onPress={() => trocarToken("token-2")}><Text>trocar token</Text></Pressable>
      <Pressable onPress={() => void api.get("/qualquer").catch(() => undefined)}><Text>requisitar</Text></Pressable>
    </>
  );
}

const jwt = (claims: Record<string, unknown>) => `cab.${btoa(JSON.stringify(claims)).replace(/=+$/, "")}.ass`;

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => {
  mock?.restaurar();
  removerStorage();
});

test("login guarda token e usuário e busca a foto em segundo plano", async () => {
  const storage = instalarStorage();
  mock = mockApi([
    { method: "POST", url: "/usuarios/login", data: { token: "token-1", userId: 7, nome: "Fernanda", email: "fernanda@clinica.com", role: "ADMIN" } },
    { method: "GET", url: "/usuarios/7", data: { id: 7, nomeCompleto: "Fernanda", fotoPerfil: "data:image/jpeg;base64,x" } },
  ]);
  await renderTela(<Sessao />, { cadastros: false });
  expect(screen.getByText("deslogado")).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("entrar"));
  expect(await screen.findByText("7|Fernanda|fernanda@clinica.com|ADMIN|data:image/jpeg;base64,x")).toBeOnTheScreen();
  expect(storage.get("token")).toBe("token-1");

  await fireEvent.press(screen.getByText("atualizar"));
  expect(screen.getByText(/7\|Novo Nome\|/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("trocar token"));
  expect(storage.get("token")).toBe("token-2");
  await fireEvent.press(screen.getByText("requisitar"));
  await waitFor(() => expect(mock!.chamadas.at(-1)?.headers.Authorization).toBe("Bearer token-2"));

  await fireEvent.press(screen.getByText("sair"));
  expect(screen.getByText("deslogado")).toBeOnTheScreen();
  expect(storage.has("token")).toBe(false);
  await fireEvent.press(screen.getByText("atualizar")); // sem usuário não faz nada
  expect(screen.getByText("deslogado")).toBeOnTheScreen();
});

test("falha ao buscar a foto não impede o login", async () => {
  instalarStorage();
  mock = mockApi([
    { method: "POST", url: "/usuarios/login", data: { token: "t", userId: 7, nome: "Fer", email: "f@c.com", role: "USER" } },
    { method: "GET", url: "/usuarios/7", status: 500 },
  ]);
  await renderTela(<Sessao />, { cadastros: false });
  await fireEvent.press(screen.getByText("entrar"));
  expect(await screen.findByText("7|Fer|f@c.com|USER|sem-foto")).toBeOnTheScreen();
});

test("restaura a sessão a partir do token quando o usuário salvo está corrompido", async () => {
  const storage = instalarStorage({ token: jwt({ sub: "12", email: "ana@c.com", name: "Ana", role: "USER" }), auth_user: "{quebrado" });
  await renderTela(<Sessao />, { cadastros: false });
  expect(await screen.findByText("12|Ana|ana@c.com|USER|sem-foto")).toBeOnTheScreen();
  expect(storage.has("auth_user")).toBe(false);
});

test("token sem dados válidos ainda permite testar com um JWT colado", async () => {
  instalarStorage({ token: "token-sem-formato" });
  await renderTela(<Sessao />, { cadastros: false });
  expect(await screen.findByText("0||||sem-foto")).toBeOnTheScreen();
});

test("token com claims incompletas cai no usuário vazio", async () => {
  instalarStorage({ token: jwt({ id: 3, nome: "Sem email" }) });
  await renderTela(<Sessao />, { cadastros: false });
  expect(await screen.findByText("0||||sem-foto")).toBeOnTheScreen();
});

test("sem token salvo continua deslogado", async () => {
  instalarStorage({ auth_user: JSON.stringify({ userId: 1 }) });
  await renderTela(<Sessao />, { cadastros: false });
  expect(screen.getByText("deslogado")).toBeOnTheScreen();
});

test("401 em qualquer requisição encerra a sessão uma única vez", async () => {
  instalarStorage({ token: "t", auth_user: JSON.stringify({ userId: 7, nome: "Fer", email: "f@c.com", role: "ADMIN", fotoPerfil: null }) });
  mock = mockApi([{ method: "GET", url: "/qualquer", status: 401 }]);
  await renderTela(<Sessao />, { cadastros: false });
  expect(await screen.findByText(/^7\|Fer/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("requisitar"));
  expect(await screen.findByText("Sessão expirada. Faça login novamente.")).toBeOnTheScreen();
  expect(screen.getByText("deslogado")).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("requisitar")); // já deslogado: não avisa de novo
  await waitFor(() => expect(mock!.chamadas).toHaveLength(2));
});

test("useAuth fora do AuthProvider lança erro claro", async () => {
  await expect(render(<Sessao />)).rejects.toThrow("useAuth deve ser usado dentro de AuthProvider");
});
