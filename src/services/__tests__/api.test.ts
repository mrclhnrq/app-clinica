import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { api, getAuthToken, getErrorMessage, ordemServicoApi, setAuthToken, setUnauthorizedHandler } from "@/services/api";
import { mockApi, mockSemConexao } from "@/test-utils/mockApi";

function erroHttp(status: number, data?: unknown) {
  const config = { headers: {} } as InternalAxiosRequestConfig;
  return new AxiosError(`HTTP ${status}`, String(status), config, undefined, {
    status, statusText: "", headers: {}, config, data,
  });
}

afterEach(() => {
  setAuthToken(null);
  setUnauthorizedHandler(null);
});

describe("getErrorMessage", () => {
  test("erro que não é do axios", () => {
    expect(getErrorMessage(new Error("x"))).toBe("Ocorreu um erro inesperado.");
  });

  test("tempo esgotado e sem conexão", () => {
    const config = { headers: {} } as InternalAxiosRequestConfig;
    expect(getErrorMessage(new AxiosError("t", "ECONNABORTED", config))).toMatch(/demorou para responder/);
    expect(getErrorMessage(new AxiosError("n", "ERR_NETWORK", config))).toMatch(/Não foi possível conectar/);
  });

  test("mensagem personalizada por status tem prioridade", () => {
    expect(getErrorMessage(erroHttp(401), { 401: "E-mail ou senha inválidos" })).toBe("E-mail ou senha inválidos");
  });

  test.each([
    [401, "Sessão expirada. Faça login novamente."],
    [403, "Você não tem permissão para esta ação."],
    [500, "Erro no servidor. Tente novamente em instantes."],
    [404, "Registro não encontrado."],
    [400, "Dados inválidos. Confira os campos."],
    [409, "Não foi possível concluir a operação."],
  ])("status %p sem mensagem da API", (status, esperado) => {
    expect(getErrorMessage(erroHttp(status))).toBe(esperado);
  });

  test("não expõe detalhes internos em 500, mesmo com mensagem", () => {
    expect(getErrorMessage(erroHttp(500, { message: "NullPointerException em X" }))).toBe(
      "Erro no servidor. Tente novamente em instantes."
    );
  });

  test("usa a mensagem da API principal ({ message }) e do microsserviço ({ erro })", () => {
    expect(getErrorMessage(erroHttp(400, { message: "Nome obrigatório" }))).toBe("Nome obrigatório");
    expect(getErrorMessage(erroHttp(409, { erro: "OS já concluída" }))).toBe("OS já concluída");
    expect(getErrorMessage(erroHttp(422, { detail: "Detalhe" }))).toBe("Detalhe");
  });

  test("junta os erros de validação ({ errors })", () => {
    const data = { message: "Erro de validação", errors: [{ defaultMessage: "E-mail inválido" }, "CPF inválido", { x: 1 }] };
    expect(getErrorMessage(erroHttp(400, data))).toBe("Erro de validação\nE-mail inválido\nCPF inválido");
    expect(getErrorMessage(erroHttp(400, { errors: ["Só validação"] }))).toBe("Só validação");
  });
});

describe("clientes HTTP", () => {
  test("enviam o token JWT nas duas APIs", async () => {
    const mock = mockApi([{ url: "/cliente", data: [] }], [{ url: "/ordens-servico", data: { content: [] } }]);
    setAuthToken("abc.def.ghi");
    expect(getAuthToken()).toBe("abc.def.ghi");
    await api.get("/cliente");
    await ordemServicoApi.get("/ordens-servico");
    expect(mock.chamadas.map((c) => c.headers.Authorization)).toEqual(["Bearer abc.def.ghi", "Bearer abc.def.ghi"]);
    mock.restaurar();
  });

  test("sem token não envia Authorization", async () => {
    const mock = mockApi([{ url: "/cliente", data: [] }]);
    await api.get("/cliente");
    expect(mock.chamadas[0].headers.Authorization).toBeUndefined();
    mock.restaurar();
  });

  test("401 fora do login chama o handler de sessão expirada", async () => {
    const handler = jest.fn();
    setUnauthorizedHandler(handler);
    const mock = mockApi([{ url: "/cliente", status: 401 }, { url: "/usuarios/login", status: 401 }]);
    await expect(api.get("/cliente")).rejects.toThrow();
    expect(handler).toHaveBeenCalledTimes(1);
    await expect(api.post("/usuarios/login", {})).rejects.toThrow();
    expect(handler).toHaveBeenCalledTimes(1); // login com senha errada não derruba a sessão
    mock.restaurar();
  });

  test("queda de rede gera mensagem amigável", async () => {
    const restaurar = mockSemConexao();
    const erro = await api.get("/cliente").catch((e) => e);
    expect(getErrorMessage(erro)).toMatch(/Não foi possível conectar ao servidor/);
    restaurar();
  });
});
