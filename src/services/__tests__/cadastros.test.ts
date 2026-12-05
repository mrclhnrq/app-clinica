// Serviços de cadastro (clientes, combos, serviços, custos, usuário e login)
// testados contra uma API simulada: confere URL, método, corpo enviado e conversão da resposta.
import * as authService from "@/services/authService";
import * as clienteService from "@/services/clienteService";
import * as comboService from "@/services/comboService";
import * as custoService from "@/services/custoService";
import * as servicoService from "@/services/servicoService";
import * as usuarioService from "@/services/usuarioService";
import { mockApi } from "@/test-utils/mockApi";

let mock: ReturnType<typeof mockApi> | undefined;
afterEach(() => mock?.restaurar());

describe("authService", () => {
  test("login envia e-mail e senha", async () => {
    mock = mockApi([{ method: "POST", url: "/usuarios/login", data: { userId: 1, nome: "Ana", email: "ana@x.com", token: "t", role: "ADMIN" } }]);
    const r = await authService.login("ana@x.com", "Senha@123");
    expect(r.token).toBe("t");
    expect(mock.chamadas[0].data).toEqual({ email: "ana@x.com", senha: "Senha@123" });
  });
});

describe("clienteService", () => {
  test("listar busca todos os status e converte o DTO", async () => {
    mock = mockApi([{
      method: "GET", url: "/cliente",
      data: [{ id: 5, nomeCompleto: "Ana &amp; Bia", email: "a@b.com", telefone: "11999999999", cpf: null, dataNascimento: null, ativo: null }],
    }]);
    const [cliente] = await clienteService.listar();
    expect(mock.chamadas[0].params).toEqual({ status: "TODOS" });
    expect(cliente).toEqual({ id: "5", nome: "Ana & Bia", email: "a@b.com", telefone: "11999999999", cpf: "", dataNascimento: null, ativo: true });
  });

  test("204 sem corpo vira lista vazia", async () => {
    mock = mockApi([{ url: "/cliente", status: 204, data: "" }]);
    expect(await clienteService.listar()).toEqual([]);
  });

  test("criar, atualizar, inativar e reativar", async () => {
    const dto = { id: 8, nomeCompleto: "Bia", email: "b@b.com", telefone: "1", cpf: "1", dataNascimento: "2000-01-01", ativo: true };
    mock = mockApi([
      { method: "POST", url: "/cliente", data: dto },
      { method: "PUT", url: "/cliente/8", data: dto },
      { method: "DELETE", url: "/cliente/8", status: 204 },
      { method: "PATCH", url: "/cliente/8/reativar", data: dto },
    ]);
    const input = { nome: "Bia", email: "b@b.com", telefone: "1", cpf: "1", dataNascimento: "2000-01-01" };
    expect((await clienteService.criar(input)).id).toBe("8");
    expect(mock.chamadas[0].data).toEqual({ nomeCompleto: "Bia", email: "b@b.com", telefone: "1", cpf: "1", dataNascimento: "2000-01-01" });
    await clienteService.atualizar("8", input);
    await clienteService.inativar("8");
    expect((await clienteService.reativar("8")).nome).toBe("Bia");
    expect(mock.chamadas.map((c) => c.method)).toEqual(["POST", "PUT", "DELETE", "PATCH"]);
  });
});

describe("comboService", () => {
  const dto = {
    idCombo: 3, nome: "Combo Pele", descricao: null, valorFinal: 199.9, desconto: null, ativo: true,
    servicos: [{ idProdutoServico: 1, nome: "Limpeza", valorVenda: 150 }],
    produtos: [{ idProdutoServico: 2, nome: "Protetor solar", valorVenda: 89.9, ativo: false }],
  };

  test("listar converte serviços e produtos do combo", async () => {
    mock = mockApi([{ url: "/combo", data: [dto] }]);
    const [combo] = await comboService.listar();
    expect(combo).toMatchObject({ id: "3", descricao: "", desconto: 0, valorFinal: 199.9 });
    expect(combo.servicos[0]).toEqual({ id: "1", nome: "Limpeza", valorVenda: 150, ativo: true });
    expect(combo.produtos[0].ativo).toBe(false);
  });

  test("criar envia ids numéricos", async () => {
    mock = mockApi([{ method: "POST", url: "/combo", data: dto }, { method: "PUT", url: "/combo/3", data: dto },
      { method: "DELETE", url: "/combo/3" }, { method: "PATCH", url: "/combo/3/reativar", data: dto }]);
    const input = { nome: "Combo Pele", descricao: "", valorFinal: 199.9, desconto: 10, servicoIds: ["1"], produtoIds: ["2"] };
    await comboService.criar(input);
    expect(mock.chamadas[0].data).toEqual({ nome: "Combo Pele", descricao: "", valorFinal: 199.9, desconto: 10, idsServicos: [1], idsProdutos: [2] });
    await comboService.atualizar("3", input);
    await comboService.inativar("3");
    expect((await comboService.reativar("3")).id).toBe("3");
  });

  test("204 sem corpo vira lista vazia", async () => {
    mock = mockApi([{ url: "/combo", status: 204, data: "" }]);
    expect(await comboService.listar()).toEqual([]);
  });
});

describe("servicoService", () => {
  test("listar devolve só procedimentos (exclui produtos)", async () => {
    mock = mockApi([{
      url: "/servico-produto",
      data: [
        { idProdutoServico: 1, nome: "Limpeza de pele", despesa: 40, valorVenda: 150, isProduto: false },
        { idProdutoServico: 2, nome: "Protetor solar", valorVenda: 89.9, isProduto: true },
        { idProdutoServico: 3, nome: "Peeling", produto: false },
      ],
    }]);
    const servicos = await servicoService.listar();
    expect(servicos.map((s) => s.nome)).toEqual(["Limpeza de pele", "Peeling"]);
    expect(servicos[1]).toMatchObject({ valorCusto: 0, valorVenda: 0, descricao: "", ativo: true });
  });

  test("criar marca como serviço e vincula o usuário", async () => {
    mock = mockApi([
      { method: "POST", url: "/servico-produto", data: { idProdutoServico: 9, nome: "Peeling" } },
      { method: "PUT", url: "/servico-produto/9", data: { idProdutoServico: 9, nome: "Peeling" } },
      { method: "PATCH", url: "/servico-produto/9/reativar", data: { idProdutoServico: 9, nome: "Peeling" } },
      { method: "DELETE", url: "/servico-produto/9" },
    ]);
    const input = { nome: "Peeling", descricao: "Químico", valorCusto: 30, valorVenda: 200 };
    await servicoService.criar(input, 4);
    expect(mock.chamadas[0].data).toEqual({
      nome: "Peeling", descricao: "Químico", despesa: 30, valorVenda: 200, produto: false, isProduto: false, usuario: { id: 4 },
    });
    await servicoService.atualizar("9", input);
    expect(mock.chamadas[1].data).not.toHaveProperty("usuario");
    expect((await servicoService.reativar("9")).id).toBe("9");
    await servicoService.inativar("9");
  });
});

describe("custoService", () => {
  test("custos fixos", async () => {
    const dto = { idCustoFixo: 1, nome: "Aluguel", descricao: "Sala", valorMensal: 2500 };
    mock = mockApi([
      { method: "GET", url: "/custos-fixos", data: [dto] },
      { method: "POST", url: "/custos-fixos", data: dto },
      { method: "PUT", url: "/custos-fixos/1", data: dto },
      { method: "DELETE", url: "/custos-fixos/1" },
    ]);
    expect((await custoService.listarCustosFixos())[0].idCustoFixo).toBe("1");
    const input = { nome: "Aluguel", descricao: "Sala", valorMensal: 2500 };
    expect((await custoService.criarCustoFixo(input)).nome).toBe("Aluguel");
    await custoService.atualizarCustoFixo("1", input);
    await custoService.excluirCustoFixo("1");
    expect(mock.chamadas.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET /custos-fixos", "POST /custos-fixos", "PUT /custos-fixos/1", "DELETE /custos-fixos/1",
    ]);
  });

  test("custos extras", async () => {
    const dto = { idCustoExtra: 2, nome: "Manutenção", descricao: "Ar", valor: 300, data: "2026-11-10" };
    mock = mockApi([
      { method: "GET", url: "/custos-extras", data: [dto] },
      { method: "POST", url: "/custos-extras", data: dto },
      { method: "PUT", url: "/custos-extras/2", data: dto },
      { method: "DELETE", url: "/custos-extras/2" },
    ]);
    expect((await custoService.listarCustosExtras())[0].idCustoExtra).toBe("2");
    const input = { nome: "Manutenção", descricao: "Ar", valor: 300, data: "2026-11-10" };
    await custoService.criarCustoExtra(input);
    await custoService.atualizarCustoExtra("2", input);
    await custoService.excluirCustoExtra("2");
    expect(mock.chamadas).toHaveLength(4);
  });

  test("204 sem corpo vira lista vazia", async () => {
    mock = mockApi([{ url: "/custos-fixos", status: 204, data: "" }, { url: "/custos-extras", status: 204, data: "" }]);
    expect(await custoService.listarCustosFixos()).toEqual([]);
    expect(await custoService.listarCustosExtras()).toEqual([]);
  });
});

describe("usuarioService", () => {
  test("buscar converte o perfil", async () => {
    mock = mockApi([{ url: "/usuarios/1", data: { id: 1, nome: "Ana", email: "a@x.com", role: "admin", fotoPerfil: "" } }]);
    expect(await usuarioService.buscar(1)).toEqual({ id: 1, nome: "Ana", email: "a@x.com", telefone: "", role: "ADMIN", fotoPerfil: null });
  });

  test("atualizar só envia a foto quando ela muda e devolve o token novo", async () => {
    mock = mockApi([{ method: "PUT", url: "/usuarios/1", data: { id: 1, nomeCompleto: "Ana", email: "nova@x.com", token: "novo" } }]);
    const r = await usuarioService.atualizar(1, { nome: "Ana", email: "nova@x.com", telefone: "11" });
    expect(r.novoToken).toBe("novo");
    expect(mock.chamadas[0].data).toEqual({ nomeCompleto: "Ana", email: "nova@x.com", telefone: "11" });
    await usuarioService.atualizar(1, { nome: "Ana", email: "nova@x.com", telefone: "11", fotoPerfil: "" });
    expect(mock.chamadas[1].data).toHaveProperty("fotoPerfil", "");
  });

  test("atualizar sem token novo devolve null", async () => {
    mock = mockApi([{ method: "PUT", url: "/usuarios/1", data: { id: 1, nome: "Ana" } }]);
    expect((await usuarioService.atualizar(1, { nome: "Ana", email: "a@x.com", telefone: "" })).novoToken).toBeNull();
  });

  test("alterarSenha", async () => {
    mock = mockApi([{ method: "POST", url: "/usuarios/1/alterar-senha", status: 204 }]);
    await usuarioService.alterarSenha(1, "Antiga@1", "Nova@123");
    expect(mock.chamadas[0].data).toEqual({ senhaAtual: "Antiga@1", novaSenha: "Nova@123" });
  });
});
